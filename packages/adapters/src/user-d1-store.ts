import type {
  HlcStamp,
  PluginTableSpec,
  SyncChange,
  SyncNamespace,
  SyncOpKind,
  UserD1DatabasePort,
  UserD1PreparedStatementPort,
} from "@vaportown/contracts";
import { wireFieldClocks } from "@vaportown/contracts";
import { chunkRowsForD1, type D1DatabaseLike } from "@vaportown/db";

export interface UserSyncQuotaRow {
  readonly buckets?: Record<string, { tokens: number; lastRefillMs: number }>;
  readonly accountId: string;
  readonly d1DatabaseId: string | null;
  readonly d1Bytes: number;
  readonly r2Bytes: number;
  readonly monthlyWriteOps: number;
  readonly monthlyBlobPuts: number;
  readonly quotaPeriodYm: string;
  readonly headSeq: number;
  readonly watermarkSeq: number;
  readonly updatedAtMs: number;
}

export function createTenantDirectory(db: D1DatabaseLike) {
  return {
    async lookup(accountId: string): Promise<string | null> {
      const row = await db.prepare("SELECT database_id FROM user_sync_databases WHERE account_id=?")
        .bind(accountId).first<{ database_id: string }>();
      return row?.database_id ?? null;
    },
    async register(accountId: string, databaseId: string): Promise<void> {
      await db.prepare("INSERT INTO user_sync_databases (account_id,database_id) VALUES (?,?) ON CONFLICT(account_id) DO NOTHING")
        .bind(accountId, databaseId).run();
      if (await this.lookup(accountId) !== databaseId) throw new Error("Tenant database registration mismatch.");
    },
  };
}

export const USER_D1_SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS _vapor_ledger (id INTEGER PRIMARY KEY CHECK(id = 1), state TEXT NOT NULL CHECK(json_extract(state, '$.d1Bytes') <= 524288000))`,
  `CREATE TABLE IF NOT EXISTS _vapor_entities (
    namespace TEXT NOT NULL,
    table_name TEXT NOT NULL,
    pk TEXT NOT NULL,
    hlc TEXT NOT NULL,
    fence INTEGER NOT NULL DEFAULT 0,
    deleted INTEGER NOT NULL DEFAULT 0,
    col_hlcs_json TEXT NOT NULL,
    envelope_json TEXT NOT NULL,
    bytes INTEGER NOT NULL DEFAULT 0,
    updated_seq INTEGER NOT NULL,
    PRIMARY KEY (namespace, table_name, pk)
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vapor_entities_seq ON _vapor_entities (updated_seq)`,
  `CREATE TABLE IF NOT EXISTS _vapor_changelog (
    server_seq INTEGER PRIMARY KEY,
    namespace TEXT NOT NULL,
    table_name TEXT NOT NULL,
    pk TEXT NOT NULL,
    op TEXT NOT NULL,
    hlc TEXT NOT NULL,
    fence INTEGER NOT NULL DEFAULT 0,
    col_hlcs_json TEXT NOT NULL,
    envelope_json TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS _vapor_device_cursors (
    device_id TEXT PRIMARY KEY,
    acked_seq INTEGER NOT NULL DEFAULT 0,
    updated_at_ms INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vapor_device_activity ON _vapor_device_cursors(updated_at_ms)`,
  `CREATE TABLE IF NOT EXISTS _vapor_blobs_meta (
    sha256 TEXT PRIMARY KEY,
    bytes INTEGER NOT NULL,
    mime TEXT NOT NULL,
    generation TEXT NOT NULL,
    created_at_ms INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS _vapor_blob_refs (
    sha256 TEXT PRIMARY KEY, refs INTEGER NOT NULL CHECK(refs >= 0),
    changed_ms INTEGER NOT NULL, changed_seq INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_vapor_blob_orphans ON _vapor_blob_refs(changed_ms) WHERE refs=0`,
  `CREATE TABLE IF NOT EXISTS _vapor_blob_cleanup (object_key TEXT PRIMARY KEY, bytes INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS _vapor_plugin_schemas (
    namespace TEXT NOT NULL,
    table_name TEXT NOT NULL,
    spec_json TEXT NOT NULL,
    updated_at_ms INTEGER NOT NULL,
    PRIMARY KEY (namespace, table_name)
  )`,
] as const;

export interface StoredEntityRow {
  readonly namespace: SyncNamespace;
  readonly table: string;
  readonly pk: string;
  readonly hlc: HlcStamp;
  readonly fence: number;
  readonly deleted: boolean;
  readonly colHlcs: Record<string, HlcStamp>;
  readonly envelope: Record<string, unknown>;
  readonly bytes: number;
  readonly updatedSeq: number;
}

export interface StoredBlobMetaRow {
  readonly sha256: string;
  readonly bytes: number;
  readonly mime: string;
  readonly generation: string;
  readonly createdAtMs: number;
}

export function entityKey(namespace: string, table: string, pk: string): string {
  return `${namespace}\0${table}\0${pk}`;
}

export function createUserD1Store(db: UserD1DatabasePort) {
  let schemaReady = false;

  async function ensureSchema(): Promise<void> {
    if (schemaReady) return;
    await db.batch(USER_D1_SCHEMA_STATEMENTS.map((sql) => db.prepare(sql)));
    schemaReady = true;
  }

  const saveLedger = (row: UserSyncQuotaRow) => db.prepare(
    "INSERT INTO _vapor_ledger (id,state) VALUES (1,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state"
  ).bind(JSON.stringify(row));

  return {
    ensureSchema,
    saveLedger,
    async physicalSize() {
      await ensureSchema();
      const stats = await db.prepare("SELECT 1").all();
      const bytes = stats.meta.size_after;
      if (typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes < 0) {
        throw new Error("Tenant D1 storage measurement unavailable.");
      }
      return bytes;
    },
    async loadLedger(): Promise<UserSyncQuotaRow | null> {
      await ensureSchema();
      const row = await db.prepare("SELECT state FROM _vapor_ledger WHERE id=1").first<{ state: string }>();
      return row ? JSON.parse(row.state) as UserSyncQuotaRow : null;
    },

    async loadEntities(
      keys: readonly { readonly namespace: string; readonly table: string; readonly pk: string }[],
    ): Promise<Map<string, StoredEntityRow>> {
      await ensureSchema();
      const out = new Map<string, StoredEntityRow>();
      if (keys.length === 0) return out;

      // 3 bound parameters per key => max 33 keys (99 bound params <= 100) per D1 SELECT.
      const chunks = chunkRowsForD1(keys, 3);
      for (const chunk of chunks) {
        const where = chunk
          .map(() => "(namespace = ? AND table_name = ? AND pk = ?)")
          .join(" OR ");
        const binds: unknown[] = [];
        for (const k of chunk) binds.push(k.namespace, k.table, k.pk);
        const res = await db
          .prepare(`SELECT * FROM _vapor_entities WHERE ${where}`)
          .bind(...binds)
          .all<{
            namespace: string;
            table_name: string;
            pk: string;
            hlc: string;
            fence: number;
            deleted: number;
            col_hlcs_json: string;
            envelope_json: string;
            bytes: number;
            updated_seq: number;
          }>();
        for (const r of res.results) {
          out.set(entityKey(r.namespace, r.table_name, r.pk), {
            namespace: r.namespace as SyncNamespace,
            table: r.table_name,
            pk: r.pk,
            hlc: r.hlc,
            fence: Number(r.fence),
            deleted: Boolean(r.deleted),
            colHlcs: JSON.parse(r.col_hlcs_json) as Record<string, HlcStamp>,
            envelope: JSON.parse(r.envelope_json) as Record<string, unknown>,
            bytes: Number(r.bytes),
            updatedSeq: Number(r.updated_seq),
          });
        }
      }
      return out;
    },

    async countProjectionRows(spec: PluginTableSpec): Promise<number> {
      const row = await db.prepare(`SELECT COUNT(*) AS total FROM (
        SELECT pk FROM _vapor_entities WHERE namespace=? AND table_name=? LIMIT 500001
      )`).bind(spec.namespace, spec.table).first<{total: number}>();
      return Number(row?.total ?? 0);
    },

    async loadPluginSchemas(
      specs: readonly Pick<PluginTableSpec, "namespace" | "table">[],
    ): Promise<Map<string, PluginTableSpec>> {
      await ensureSchema();
      const out = new Map<string, PluginTableSpec>();
      if (specs.length === 0) return out;
      const chunks = chunkRowsForD1(specs, 2);
      for (const chunk of chunks) {
        const where = chunk.map(() => "(namespace = ? AND table_name = ?)").join(" OR ");
        const binds: unknown[] = [];
        for (const s of chunk) binds.push(s.namespace, s.table);
        const res = await db
          .prepare(`SELECT namespace, table_name, spec_json FROM _vapor_plugin_schemas WHERE ${where}`)
          .bind(...binds)
          .all<{ namespace: string; table_name: string; spec_json: string }>();
        for (const r of res.results) {
          out.set(`${r.namespace}\0${r.table_name}`, JSON.parse(r.spec_json) as PluginTableSpec);
        }
      }
      return out;
    },

    async commitSyncBatch(opts: {
      readonly ledger: UserSyncQuotaRow;
      readonly blobRefChanges?: Record<string, number>;
      readonly entities: readonly StoredEntityRow[];
      readonly changes: readonly SyncChange[];
      readonly schemaMigrations?: readonly PluginTableSpec[];
      readonly existingSchemas?: ReadonlyMap<string, PluginTableSpec>;
      readonly deviceId: string;
      readonly ackedSeq: number;
      readonly nowMs: number;
    }): Promise<void> {
      await ensureSchema();
      const stmts: UserD1PreparedStatementPort[] = [];

      if (opts.schemaMigrations && opts.schemaMigrations.length > 0) {
        for (const spec of opts.schemaMigrations) {
          const physical = `p:${spec.namespace}:${spec.table}`;
          const physTable = `"${physical}"`;
          const prev = opts.existingSchemas?.get(`${spec.namespace}\0${spec.table}`);
          if (!prev) {
            const colsSql = spec.columns
              .map((c) => `"${c.name}" ${c.type}${c.nullable === false ? " NOT NULL" : ""}`)
              .join(", ");
            stmts.push(
              db.prepare(`CREATE TABLE IF NOT EXISTS ${physTable} (_pk TEXT PRIMARY KEY, ${colsSql})`),
            );
          } else {
            const prevNames = new Set(prev.columns.map((c) => c.name));
            for (const c of spec.columns) {
              if (!prevNames.has(c.name)) {
                stmts.push(db.prepare(`ALTER TABLE ${physTable} ADD COLUMN "${c.name}" ${c.type}`));
              }
            }
          }
          for (const idx of spec.indexes ?? []) {
            const uniqueSql = idx.unique ? "UNIQUE " : "";
            stmts.push(
              db.prepare(
                `CREATE ${uniqueSql}INDEX IF NOT EXISTS "${physical}:${idx.name}" ON ${physTable} (${idx.columns.map(col => `"${col}"`).join(", ")})`,
              ),
            );
          }
        }
        // 4 bound parameters per schema row => max 25 rows per statement.
        for (const chunk of chunkRowsForD1(opts.schemaMigrations, 4)) {
          const placeholders = chunk.map(() => "(?, ?, ?, ?)").join(", ");
          const binds: unknown[] = [];
          for (const s of chunk) {
            binds.push(s.namespace, s.table, JSON.stringify(s), opts.nowMs);
          }
          stmts.push(
            db
              .prepare(
                `INSERT INTO _vapor_plugin_schemas (namespace, table_name, spec_json, updated_at_ms)
                 VALUES ${placeholders}
                 ON CONFLICT(namespace, table_name) DO UPDATE SET
                   spec_json = excluded.spec_json,
                   updated_at_ms = excluded.updated_at_ms`,
              )
              .bind(...binds),
          );
        }
      }

      const projections = new Map(opts.existingSchemas);
      for (const schema of opts.schemaMigrations ?? []) {
        projections.set(`${schema.namespace}\0${schema.table}`, schema);
      }
      for (const row of opts.entities) {
        const schema = projections.get(`${row.namespace}\0${row.table}`);
        if (!schema) continue;
        const physical = `"p:${schema.namespace}:${schema.table}"`;
        if (row.deleted) {
          stmts.push(db.prepare(`DELETE FROM ${physical} WHERE _pk=?`).bind(row.pk));
          continue;
        }
        // Project only named columns. The canonical envelope retains future fields.
        const columns = schema.columns.map(c => `"${c.name}"`);
        const values = schema.columns.map(c => `json_extract(encoded, '$.${c.name}')`);
        const updates = columns.map(c => `${c}=excluded.${c}`);
        stmts.push(db.prepare(`INSERT INTO ${physical} (_pk, ${columns.join(",")})
          SELECT ?, ${values.join(",")} FROM (SELECT ? AS encoded) WHERE true ON CONFLICT(_pk) DO UPDATE SET ${updates.join(",")}`)
          .bind(row.pk, JSON.stringify(row.envelope)));
      }

      // 10 bound parameters per entity => max 10 rows (100 params) per D1 statement.
      for (const chunk of chunkRowsForD1(opts.entities, 10)) {
        const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
        const binds: unknown[] = [];
        for (const e of chunk) {
          binds.push(
            e.namespace,
            e.table,
            e.pk,
            e.hlc,
            e.fence,
            e.deleted ? 1 : 0,
            JSON.stringify(e.colHlcs),
            JSON.stringify(e.envelope),
            e.bytes,
            e.updatedSeq,
          );
        }
        stmts.push(
          db
            .prepare(
              `INSERT INTO _vapor_entities (
                namespace, table_name, pk, hlc, fence, deleted,
                col_hlcs_json, envelope_json, bytes, updated_seq
              ) VALUES ${placeholders}
              ON CONFLICT(namespace, table_name, pk) DO UPDATE SET
                hlc = excluded.hlc,
                fence = excluded.fence,
                deleted = excluded.deleted,
                col_hlcs_json = excluded.col_hlcs_json,
                envelope_json = excluded.envelope_json,
                bytes = excluded.bytes,
                updated_seq = excluded.updated_seq`,
            )
            .bind(...binds),
        );
      }

      // Migrating late or extending a schema projects every live canonical row.
      // Constraints and the schema record commit with the projection, or all roll back.
      for (const spec of opts.schemaMigrations ?? []) {
        const physical = `"p:${spec.namespace}:${spec.table}"`;
        const columns = spec.columns.map(c => `"${c.name}"`);
        const values = spec.columns.map(c => `json_extract(envelope_json, '$.${c.name}')`);
        const updates = columns.map(c => `${c}=excluded.${c}`);
        stmts.push(db.prepare(`INSERT INTO ${physical} (_pk, ${columns.join(",")})
          SELECT pk, ${values.join(",")} FROM _vapor_entities WHERE namespace=? AND table_name=? AND deleted=0
          ON CONFLICT(_pk) DO UPDATE SET ${updates.join(",")}`).bind(spec.namespace, spec.table));
      }

      // Each changelog row binds nine parameters.
      for (const chunk of chunkRowsForD1(opts.changes, 9)) {
        const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?, ?, ?, ?)").join(", ");
        const binds: unknown[] = [];
        for (const c of chunk) {
          binds.push(
            c.serverSeq,
            c.namespace,
            c.table,
            c.pk,
            c.op,
            c.hlc,
            c.fence,
            JSON.stringify(c.colHlcs),
            JSON.stringify(c.envelope),
          );
        }
        stmts.push(
          db
            .prepare(
              `INSERT INTO _vapor_changelog (
                server_seq, namespace, table_name, pk, op, hlc, fence, col_hlcs_json, envelope_json
              ) VALUES ${placeholders}`,
            )
            .bind(...binds),
        );
      }

      if (opts.deviceId) {
        stmts.push(
          db
            .prepare(
              `INSERT INTO _vapor_device_cursors (device_id, acked_seq, updated_at_ms)
               VALUES (?, ?, ?)
               ON CONFLICT(device_id) DO UPDATE SET
                 acked_seq = MAX(_vapor_device_cursors.acked_seq, excluded.acked_seq),
                 updated_at_ms = MAX(_vapor_device_cursors.updated_at_ms, excluded.updated_at_ms)`,
            )
            .bind(opts.deviceId, opts.ackedSeq, opts.nowMs),
        );
      }

      if (opts.blobRefChanges && Object.keys(opts.blobRefChanges).length) {
        stmts.push(db.prepare(`INSERT INTO _vapor_blob_refs(sha256,refs,changed_ms,changed_seq)
          SELECT j.key, COALESCE(r.refs,0)+j.value, ?, ?
          FROM json_each(?) j LEFT JOIN _vapor_blob_refs r ON r.sha256=j.key WHERE j.value!=0
          ON CONFLICT(sha256) DO UPDATE SET refs=excluded.refs, changed_ms=excluded.changed_ms, changed_seq=excluded.changed_seq`)
          .bind(opts.nowMs, opts.ledger.headSeq, JSON.stringify(opts.blobRefChanges)));
      }
      stmts.push(saveLedger(opts.ledger));
      if (stmts.length > 0) {
        await db.batch(stmts);
      }
    },

    async upsertDeviceCursor(
      deviceId: string,
      ackedSeq: number,
      nowMs: number,
    ): Promise<void> {
      await ensureSchema();
      await db
        .prepare(
          `INSERT INTO _vapor_device_cursors (device_id, acked_seq, updated_at_ms)
           VALUES (?, ?, ?)
           ON CONFLICT(device_id) DO UPDATE SET
             acked_seq = MAX(_vapor_device_cursors.acked_seq, excluded.acked_seq),
             updated_at_ms = MAX(_vapor_device_cursors.updated_at_ms, excluded.updated_at_ms)`,
        )
        .bind(deviceId, ackedSeq, nowMs)
        .run();
    },

    async deviceCursor(deviceId: string) {
      const row = await db.prepare("SELECT acked_seq, updated_at_ms FROM _vapor_device_cursors WHERE device_id=?")
        .bind(deviceId).first<{acked_seq: number; updated_at_ms: number}>();
      return row && { ackedSeq: row.acked_seq, updatedAtMs: row.updated_at_ms };
    },
    async listActiveDeviceCursors(activeSinceMs: number): Promise<
      Array<{ readonly deviceId: string; readonly ackedSeq: number; readonly updatedAtMs: number }>
    > {
      await ensureSchema();
      const res = await db
        .prepare("SELECT device_id, acked_seq, updated_at_ms FROM _vapor_device_cursors WHERE updated_at_ms >= ? LIMIT 257").bind(activeSinceMs)
        .all<{ device_id: string; acked_seq: number; updated_at_ms: number }>();
      return res.results.map((r) => ({
        deviceId: r.device_id,
        ackedSeq: Number(r.acked_seq),
        updatedAtMs: Number(r.updated_at_ms),
      }));
    },

    async gcChangelog(
      watermarkSeq: number,
      maxDeleteRows = 250,
    ): Promise<void> {
      await ensureSchema();
      if (watermarkSeq > 0) {
        await db
          .prepare(
            `DELETE FROM _vapor_changelog
             WHERE server_seq IN (
               SELECT server_seq FROM _vapor_changelog
               WHERE server_seq < ?
               ORDER BY server_seq ASC
               LIMIT ?
             )`,
          )
          .bind(watermarkSeq, maxDeleteRows)
          .run();
      }

    },

    async pullChanges(
      sinceSeq: number,
      limit: number,
      watermarkSeq: number,
    ): Promise<SyncChange[]> {
      await ensureSchema();
      const safeSince = Math.max(0, Math.trunc(sinceSeq));
      const safeLimit = Math.max(1, Math.min(500, Math.trunc(limit)));

      // When a device fell behind the 30-day GC watermark, synthesize catchup directly
      // from materialized _vapor_entities (including tombstones) ordered by updated_seq.
      if (watermarkSeq > 0 && safeSince < watermarkSeq - 1) {
        const res = await db
          .prepare(
            `SELECT updated_seq, namespace, table_name, pk, deleted, hlc, fence, col_hlcs_json, envelope_json
             FROM _vapor_entities
             WHERE updated_seq > ?
             ORDER BY updated_seq ASC
             LIMIT ?`,
          )
          .bind(safeSince, safeLimit)
          .all<{
            updated_seq: number;
            namespace: string;
            table_name: string;
            pk: string;
            deleted: number;
            hlc: string;
            fence: number;
            col_hlcs_json: string;
            envelope_json: string;
          }>();
        return res.results.map((r) => ({
          serverSeq: Number(r.updated_seq),
          namespace: r.namespace as SyncNamespace,
          table: r.table_name,
          pk: r.pk,
          op: r.deleted ? "delete" : "upsert",
          hlc: r.hlc,
          fence: Number(r.fence),
          colHlcs: wireFieldClocks(JSON.parse(r.col_hlcs_json) as Record<string,HlcStamp>),
          envelope: r.deleted
            ? {}
            : (JSON.parse(r.envelope_json) as Record<string, unknown>),
        }));
      }

      const res = await db
        .prepare(
          `SELECT server_seq, namespace, table_name, pk, op, hlc, fence, col_hlcs_json, envelope_json
           FROM _vapor_changelog
           WHERE server_seq > ?
           ORDER BY server_seq ASC
           LIMIT ?`,
        )
        .bind(safeSince, safeLimit)
        .all<{
          server_seq: number;
          namespace: string;
          table_name: string;
          pk: string;
          op: string;
          hlc: string;
          fence: number;
          col_hlcs_json: string;
          envelope_json: string;
        }>();
      return res.results.map((r) => ({
        serverSeq: Number(r.server_seq),
        namespace: r.namespace as SyncNamespace,
        table: r.table_name,
        pk: r.pk,
        op: r.op as SyncOpKind,
        hlc: r.hlc,
        fence: Number(r.fence),
        colHlcs: JSON.parse(r.col_hlcs_json) as Record<string,HlcStamp>,
        envelope: JSON.parse(r.envelope_json) as Record<string, unknown>,
      }));
    },

    async getBlobMeta(sha256: string): Promise<StoredBlobMetaRow | null> {
      await ensureSchema();
      const row = await db
        .prepare("SELECT * FROM _vapor_blobs_meta WHERE sha256 = ? LIMIT 1")
        .bind(sha256)
        .first<{
          sha256: string;
          bytes: number;
          mime: string;
          generation: string;
          created_at_ms: number;
        }>();
      return row
        ? {
            sha256: row.sha256,
            bytes: Number(row.bytes),
            mime: row.mime,
            generation: row.generation,
            createdAtMs: Number(row.created_at_ms),
          }
        : null;
    },

    // Queue a single released object after both retention and device acknowledgement.
    // A new upload of the same digest gets another generation even after an uncertain delete.
    async nextReleasedBlob(nowMs: number, watermark: number) {
      const pending = () => db.prepare("SELECT object_key, bytes FROM _vapor_blob_cleanup LIMIT 1")
        .first<{object_key: string; bytes: number}>();
      const earlier = await pending();
      if (earlier) return earlier;
      const orphan = await db.prepare(`SELECT r.sha256, r.changed_seq, m.generation, m.bytes FROM _vapor_blob_refs r
        LEFT JOIN _vapor_blobs_meta m ON r.sha256=m.sha256
        WHERE r.refs=0 AND r.changed_ms <= ?
        ORDER BY r.changed_ms LIMIT 1`).bind(nowMs - 30 * 86_400_000)
        .first<{sha256: string; changed_seq: number; generation: string | null; bytes: number}>();
      if (!orphan || orphan.changed_seq > watermark) return null;
      const batch = [db.prepare("DELETE FROM _vapor_blob_refs WHERE sha256=? AND refs=0").bind(orphan.sha256)];
      if (!orphan.generation) { await db.batch(batch); return null; }
      const object_key = `${orphan.sha256}/${orphan.generation}`;
      batch.push(db.prepare("INSERT INTO _vapor_blob_cleanup(object_key,bytes) VALUES (?,?)").bind(object_key, orphan.bytes),
        db.prepare("DELETE FROM _vapor_blobs_meta WHERE sha256=? AND generation=?").bind(orphan.sha256, orphan.generation));
      await db.batch(batch);
      return { object_key, bytes: orphan.bytes };
    },
    async finishBlobCleanup(row: UserSyncQuotaRow, object: {object_key: string; bytes: number}) {
      await db.batch([db.prepare("DELETE FROM _vapor_blob_cleanup WHERE object_key=?").bind(object.object_key),
        saveLedger({ ...row, r2Bytes: Math.max(0, row.r2Bytes - object.bytes) })]);
    },

    async reserveBlob(
      ledger: UserSyncQuotaRow,
      sha256: string,
      generation: string,
      bytes: number,
      mime: string,
      nowMs: number,
    ): Promise<void> {
      await ensureSchema();
      await db.batch([saveLedger(ledger), db
        .prepare(
          `INSERT INTO _vapor_blobs_meta (sha256, bytes, mime, generation, created_at_ms)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(sha256) DO NOTHING`,
        )
        .bind(sha256, bytes, mime, generation, nowMs)]);
    },
  };
}
