import { parseSeeds } from "../support/dst-seeds.ts";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { it } from "node:test";
import { createCloudflareD1ProvisionerAdapter } from "../../packages/adapters/src/index.ts";
import {
  SYNC_D1_MAX_BYTES,
  SYNC_MAX_MONTHLY_BLOB_PUTS,
  SYNC_MAX_MONTHLY_WRITE_OPS,
  SYNC_R2_MAX_BYTES,
  type HlcStamp,
  type SyncChange,
  type SyncOp,
  type SyncPullResponse,
  type SyncPushResponse,
  type UserD1DatabasePort,
  type UserD1PreparedStatementPort,
  type UserD1ResultPort,
  type UserSyncQuota,
} from "../../packages/contracts/src/index.ts";
import { observeHlc, tickHlc } from "../../packages/domain/src/index.ts";
import { createD1BillingStore } from "../../apps/web/src/server/billing-store.ts";
import { UserPoolDO } from "../../apps/web/src/server/user-pool-do.ts";
import { createSqliteD1Shim } from "../support/relay-runtime.ts";

function createIsolatedMemoryUserD1(): { raw: DatabaseSync; d1: UserD1DatabasePort } {
  const raw = new DatabaseSync(":memory:");
  const makeStmt = (sql: string, bound: unknown[] = []): UserD1PreparedStatementPort => ({
    bind(...values: unknown[]) {
      return makeStmt(sql, values);
    },
    async first<T = Record<string, unknown>>(colName?: string): Promise<T | null> {
      const row = raw.prepare(sql).get(...(bound as never[])) as Record<string, unknown> | undefined;
      if (!row) return null;
      return (colName !== undefined ? (row[colName] ?? null) : row) as T | null;
    },
    async all<T = Record<string, unknown>>(): Promise<UserD1ResultPort<T>> {
      const rows = raw.prepare(sql).all(...(bound as never[])) as T[];
      return { results: rows, success: true, meta: { changes: 0, size_after: Number(raw.prepare("PRAGMA page_count").get()!.page_count) * 4096 } };
    },
    async run<T = Record<string, unknown>>(): Promise<UserD1ResultPort<T>> {
      const res = raw.prepare(sql).run(...(bound as never[]));
      return {
        results: [],
        success: true,
        meta: { changes: Number(res.changes), last_row_id: Number(res.lastInsertRowid) },
      };
    },
  });
  return {
    raw,
    d1: {
      prepare(q) {
        return makeStmt(q);
      },
      async batch<T = unknown>(stmts: readonly UserD1PreparedStatementPort[]) {
        raw.exec("BEGIN IMMEDIATE");
        try {
          const out: UserD1ResultPort<T>[] = [];
          for (const s of stmts) out.push(await s.run<T>());
          raw.exec("COMMIT");
          return out;
        } catch (err) {
          raw.exec("ROLLBACK");
          throw err;
        }
      },
    },
  };
}

interface ReplicaState {
  readonly id: "mac" | "linux" | "iphone";
  readonly skewMs: number;
  hlc: HlcStamp | null;
  localSeq: number;
  sinceSeq: number;
  online: boolean;
  outbox: SyncOp[];
  entities: Map<string, { deleted: boolean; fence: number; envelope: Record<string, unknown> }>;
}

function applyServerChangesToReplica(replica: ReplicaState, changes: readonly SyncChange[], nowMs: number): void {
  const clock = { nowMs: () => nowMs + replica.skewMs };
  for (const ch of changes) {
    replica.hlc = observeHlc(replica.hlc, ch.hlc, clock, replica.id);
    const key = `${ch.namespace}:${ch.table}:${ch.pk}`;
    if (ch.op === "delete") {
      replica.entities.set(key, { deleted: true, fence: ch.fence, envelope: {} });
    } else {
      replica.entities.set(key, {
        deleted: false,
        fence: ch.fence,
        envelope: structuredClone(ch.envelope),
      });
    }
    if (ch.serverSeq > replica.sinceSeq) {
      replica.sinceSeq = ch.serverSeq;
    }
  }
}

async function simulateSeed(seed: number): Promise<string> {
  let rngState = seed >>> 0;
  const rand = () => {
    rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
    return rngState;
  };

  let nowMs = 1_765_000_000_000;
  const { db: controlRaw, d1: controlD1 } = createSqliteD1Shim();
  const userDbs: DatabaseSync[] = [];

  try {
    controlRaw.exec("INSERT INTO users VALUES ('acct_dst', 'dst@vapor.town', 1, 1)");
    const billing = createD1BillingStore(controlD1);
    await billing.upsertSubscription({
      accountId: "acct_dst",
      plan: "pro",
      status: "active",
      updatedAtMs: nowMs,
    });
    for (const devId of ["mac", "linux", "iphone"] as const) {
      await billing.insertDevice({
        id: devId,
        accountId: "acct_dst",
        name: devId,
        kind: devId === "iphone" ? "ios" : devId,
        hostId: devId === "iphone" ? null : devId,
        tokenHash: `tok_${devId}`,
        apnsToken: null,
        apnsEnvironment: null,
        lastSeenAtMs: nowMs,
        createdAtMs: nowMs,
        revokedAtMs: null,
      });
    }

    const provisioner = createCloudflareD1ProvisionerAdapter({
      localDatabaseFactory: () => {
        const mem = createIsolatedMemoryUserD1();
        userDbs.push(mem.raw);
        return mem.d1;
      },
    });

    const doInstance = new UserPoolDO(
      {},
      {
        DB: controlD1,
        __d1Provisioner: provisioner,
        __nowMs: () => nowMs,
      },
    );

    const doFetch = (path: string, deviceId: string, init?: RequestInit) =>
      doInstance.fetch(
        new Request(`https://vapor.town${path}`, {
          ...init,
          headers: {
            "x-vapor-account-id": "acct_dst",
            "x-vapor-device-id": deviceId,
            ...(init?.headers ?? {}),
          },
        }),
      );

    const replicas: Record<"mac" | "linux" | "iphone", ReplicaState> = {
      mac: { id: "mac", skewMs: 0, hlc: null, localSeq: 0, sinceSeq: 0, online: true, outbox: [], entities: new Map() },
      linux: { id: "linux", skewMs: -1200, hlc: null, localSeq: 0, sinceSeq: 0, online: true, outbox: [], entities: new Map() },
      iphone: { id: "iphone", skewMs: 950, hlc: null, localSeq: 0, sinceSeq: 0, online: true, outbox: [], entities: new Map() },
    };
    const ids = ["mac", "linux", "iphone"] as const;

    const maxSeenFenceByTask = new Map<string, number>();
    const committedDecisions = new Map<string, string>();
    let highestWatermark = 0;
    let sawRateLimitedPlugin = false;
    let sawOfflineGc = false;

    const queueLocalEdit = (r: ReplicaState, opKind: "task" | "decision" | "delete_note") => {
      const clock = { nowMs: () => nowMs + r.skewMs };
      r.hlc = tickHlc(r.hlc, clock, r.id);
      const seq = ++r.localSeq;

      if (opKind === "decision") {
        const decId = `dec-${(rand() % 4) + 1}`;
        const body = `Decision by ${r.id} #${seq}`;
        r.outbox.push({
          localSeq: seq,
          namespace: "core",
          table: "decisions",
          pk: decId,
          op: "upsert",
          hlc: r.hlc,
          changedCols: { id: decId, body },
          envelope: { id: decId, body },
        });
        return;
      }

      if (opKind === "delete_note") {
        const noteId = `note-${(rand() % 3) + 1}`;
        const del = rand() % 3 === 0;
        r.outbox.push({
          localSeq: seq,
          namespace: "core",
          table: "notes",
          pk: noteId,
          op: del ? "delete" : "upsert",
          hlc: r.hlc,
          changedCols: del ? {} : { text: `note-${r.id}-${seq}` },
          envelope: del ? {} : { id: noteId, text: `note-${r.id}-${seq}`, unknownExt: r.id },
        });
        return;
      }

      const taskId = `task-${(rand() % 3) + 1}`;
      const knownMax = maxSeenFenceByTask.get(taskId) ?? 1;
      // Deliberately inject occasional stale zombie fences (knownMax - 1) alongside valid advances
      const fence = rand() % 4 === 0 ? Math.max(0, knownMax - 1) : knownMax + (rand() % 2);
      const col = rand() % 2 === 0 ? "headline" : "state";
      const val = col === "state" ? (rand() % 2 === 0 ? "working" : "waiting") : `on-${r.id}-${seq}`;
      r.outbox.push({
        localSeq: seq,
        namespace: "core",
        table: "tasks",
        pk: taskId,
        op: "upsert",
        hlc: r.hlc,
        fence,
        changedCols: { [col]: val, facets: { editedBy: r.id } },
        envelope: {
          id: taskId,
          [col]: val,
          facets: { editedBy: r.id },
          ...(r.id === "mac" ? { macOnlyField: `v2-${taskId}` } : {}),
        },
      });
    };

    const pushReplica = async (r: ReplicaState, allowReorder: boolean) => {
      if (!r.online || r.outbox.length === 0) return;
      let batch = [...r.outbox];
      if (allowReorder && batch.length > 1 && rand() % 2 === 0) {
        batch = batch.reverse();
      }
      // Network drop injection (20% drop before reaching server; outbox retained for retry)
      if (allowReorder && rand() % 5 === 0) return;

      const res = await doFetch("/api/relay/v1/sync/push", r.id, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ deviceId: r.id, ops: batch }),
      });
      if (res.status === 409) {
        // Drop append-only conflict op from outbox and retry remaining one-by-one
        const remaining: SyncOp[] = [];
        for (const single of r.outbox) {
          const singleRes = await doFetch("/api/relay/v1/sync/push", r.id, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ deviceId: r.id, ops: [single] }),
          });
          if (singleRes.status === 200) {
            const body = (await singleRes.json()) as SyncPushResponse;
            if (body.rejectedQuota) remaining.push(single);
          }
        }
        r.outbox = remaining;
        return;
      }
      assert.equal(res.status, 200);
      const body = (await res.json()) as SyncPushResponse;
      if (!body.rejectedQuota) {
        // Occasional duplicate push retry despite success (10% duplicate packet fault)
        if (allowReorder && rand() % 10 === 0) {
          await doFetch("/api/relay/v1/sync/push", r.id, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ deviceId: r.id, ops: batch }),
          });
        }
        r.outbox = [];
      }
    };

    const pullReplica = async (r: ReplicaState) => {
      if (!r.online) return;
      while (true) {
        const res = await doFetch(
          `/api/relay/v1/sync/pull?sinceSeq=${r.sinceSeq}&limit=25&deviceId=${r.id}`,
          r.id,
        );
        assert.equal(res.status, 200);
        const body = (await res.json()) as SyncPullResponse;
        assert.ok(body.watermarkSeq >= highestWatermark, "watermarkSeq must be monotonic");
        highestWatermark = body.watermarkSeq;
        applyServerChangesToReplica(r, body.changes, nowMs);
        if (body.changes.length < 25) break;
      }
    };

    const checkTickInvariants = async (tick: number) => {
      const qRes = await doFetch("/api/relay/v1/sync/quota", "mac");
      assert.equal(qRes.status, 200);
      const quota = (await qRes.json()) as UserSyncQuota;
      assert.ok(quota.d1Bytes >= 0 && quota.d1Bytes <= SYNC_D1_MAX_BYTES, `seed=${seed} tick=${tick} d1Bytes overflow`);
      assert.ok(quota.r2Bytes >= 0 && quota.r2Bytes <= SYNC_R2_MAX_BYTES, `seed=${seed} tick=${tick} r2Bytes overflow`);
      assert.ok(quota.monthlyWriteOps >= 0 && quota.monthlyWriteOps <= SYNC_MAX_MONTHLY_WRITE_OPS, `seed=${seed} tick=${tick} writeOps overflow`);
      assert.ok(quota.monthlyBlobPuts >= 0 && quota.monthlyBlobPuts <= SYNC_MAX_MONTHLY_BLOB_PUTS, `seed=${seed} tick=${tick} blobPuts overflow`);

      if (userDbs[0]) {
        const entities = userDbs[0]
          .prepare("SELECT table_name, pk, fence, deleted, envelope_json FROM _vapor_entities WHERE namespace = 'core'")
          .all() as Array<{ table_name: string; pk: string; fence: number; deleted: number; envelope_json: string }>;
        for (const row of entities) {
          if (row.table_name === "tasks") {
            const prevFence = maxSeenFenceByTask.get(row.pk) ?? 0;
            assert.ok(row.fence >= prevFence, `seed=${seed} tick=${tick} task fence regressed on ${row.pk}`);
            maxSeenFenceByTask.set(row.pk, row.fence);
          }
          if (row.table_name === "decisions") {
            assert.equal(row.deleted, 0, "decisions must never be tombstoned");
            const prevJson = committedDecisions.get(row.pk);
            if (prevJson !== undefined) {
              assert.equal(row.envelope_json, prevJson, `seed=${seed} tick=${tick} decision lineage mutated`);
            } else {
              committedDecisions.set(row.pk, row.envelope_json);
            }
          }
        }
      }
    };

    // Main deterministic simulation loop (60 ticks)
    for (let tick = 0; tick < 60; tick++) {
      nowMs += 500 + (rand() % 2_000);

      // Phase 1 (tick 18..36): take iPhone offline; at tick 32 jump >31 days to trigger 30-day watermark GC!
      if (tick === 18) replicas.iphone.online = false;
      if (tick === 32) {
        nowMs += 31 * 24 * 60 * 60 * 1000;
      }
      if (tick === 38) replicas.iphone.online = true;

      // Phase 2 (tick 25): runaway plugin write loop (>500 burst) must trip token bucket without blocking core!
      if (tick === 25) {
        const runawayOps: SyncOp[] = Array.from({ length: 520 }, (_, idx) => {
          replicas.linux.hlc = tickHlc(replicas.linux.hlc, { nowMs: () => nowMs }, "linux");
          return {
            localSeq: ++replicas.linux.localSeq,
            namespace: "plugin:runaway",
            table: "metrics",
            pk: `m-${idx}`,
            op: "upsert",
            hlc: replicas.linux.hlc,
            changedCols: { v: idx },
            envelope: { v: idx },
          };
        });
        for (let start = 0; start < 500; start += 100) {
          const res = await doFetch("/api/relay/v1/sync/push", "linux", {
            method: "POST", body: JSON.stringify({ ops: runawayOps.slice(start, start + 100) }),
          });
          assert.equal((await res.json() as SyncPushResponse).accepted, 100);
        }
        const runawayRes = await doFetch("/api/relay/v1/sync/push", "linux", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ deviceId: "linux", ops: runawayOps.slice(500) }),
        });
        assert.equal(runawayRes.status, 200);
        const runawayBody = (await runawayRes.json()) as SyncPushResponse;
        assert.equal(runawayBody.rejectedQuota, true);
        assert.equal(runawayBody.quota.rateLimited, true);
        sawRateLimitedPlugin = true;

        // Verify core push on Mac immediately succeeds despite plugin:runaway trip!
        queueLocalEdit(replicas.mac, "task");
        await pushReplica(replicas.mac, false);
        assert.equal(replicas.mac.outbox.length, 0);
      }

      const target = replicas[ids[rand() % 3]!];
      const roll = rand() % 6;
      if (roll <= 2) {
        const kind = roll === 0 ? "task" : roll === 1 ? "delete_note" : "decision";
        queueLocalEdit(target, kind);
      } else if (roll === 3) {
        await pushReplica(target, true);
      } else {
        await pullReplica(target);
      }

      if (tick === 34) {
        // Push + pull on Mac & Linux after >30d jump so watermark advances past offline iPhone
        queueLocalEdit(replicas.mac, "task");
        await pushReplica(replicas.mac, false);
        await pullReplica(replicas.linux);
        queueLocalEdit(replicas.linux, "delete_note");
        await pushReplica(replicas.linux, false);
        await pullReplica(replicas.mac);
        if (highestWatermark > replicas.iphone.sinceSeq) {
          sawOfflineGc = true;
        }
      }

      await checkTickInvariants(tick);
    }

    assert.equal(sawRateLimitedPlugin, true);
    assert.equal(sawOfflineGc, true);

    // Final healing barrier: bring all 3 replicas online, flush outboxes cleanly, and pull to quiescence
    nowMs += 60_000;
    for (const id of ids) {
      replicas[id].online = true;
      await pushReplica(replicas[id], false);
    }
    for (const id of ids) {
      await pullReplica(replicas[id]);
    }
    await checkTickInvariants(999);

    // Convergence invariant: Mac, Linux, and iPhone must have 100% identical materialized core entities!
    const snapshotReplica = (r: ReplicaState) =>
      Array.from(r.entities.entries())
        .filter(([k]) => k.startsWith("core:"))
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));

    const macState = snapshotReplica(replicas.mac);
    const linuxState = snapshotReplica(replicas.linux);
    const iphoneState = snapshotReplica(replicas.iphone);

    assert.deepEqual(linuxState, macState, `seed=${seed}: Linux diverged from Mac`);
    assert.deepEqual(iphoneState, macState, `seed=${seed}: 30-day offline iPhone diverged from Mac`);
    assert.equal(replicas.linux.sinceSeq, replicas.mac.sinceSeq);
    assert.equal(replicas.iphone.sinceSeq, replicas.mac.sinceSeq);

    return createHash("sha256")
      .update(JSON.stringify({ macState, headSeq: replicas.mac.sinceSeq, highestWatermark }))
      .digest("hex");
  } finally {
    for (const udb of userDbs) udb.close();
    controlRaw.close();
  }
}

it("converges Mac + Linux + iPhone replicas across drops, reorderings, runaway plugin loops, and 30-day offline GC", async () => {
  for (const seed of parseSeeds(250)) {
    const first = await simulateSeed(seed);
    const second = await simulateSeed(seed);
    assert.equal(second, first, `Non-deterministic DST execution for DST_SEED=${seed}`);
  }
});
