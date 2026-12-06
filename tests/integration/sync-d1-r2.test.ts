import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { SyncAdmission } from "../../apps/web/src/server/sync-admission.ts";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import {
  createCloudflareD1ProvisionerAdapter,
  createTenantDirectory,
  createInMemoryUserBlobStore,
} from "../../packages/adapters/src/index.ts";
import {
  SYNC_D1_MAX_BYTES,
  SYNC_MAX_MONTHLY_BLOB_PUTS,
  SYNC_MAX_MONTHLY_WRITE_OPS,
  SYNC_R2_MAX_BYTES,
  type SyncPullResponse,
  type SyncPushResponse,
  type UserD1DatabasePort,
  type UserD1PreparedStatementPort,
  type UserD1ResultPort,
  type UserSyncQuota,
} from "../../packages/contracts/src/index.ts";
import { formatHlc, tickHlc } from "../../packages/domain/src/index.ts";
import { createD1BillingStore } from "../../apps/web/src/server/billing-store.ts";
import { UserPoolDO, type DurableObjectNamespaceLike } from "../../apps/web/src/server/user-pool-do.ts";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import {
  createMockWebSocketPair,
  createSqliteD1Shim,
  type MockWebSocket,
} from "../support/relay-runtime.ts";

const require = createRequire(import.meta.url);
const wrangler = createRequire(require.resolve("wrangler/package.json"));
const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");
const { build } = wrangler("esbuild") as typeof import("esbuild");

function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function createSqliteUserPort(): { raw: DatabaseSync; port: UserD1DatabasePort } {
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
    port: {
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

describe("Per-User Isolated D1 + R2 Sync & Quota Integration", () => {
  it("keeps cumulative request, read, write and R2 limits across DO restarts", () => {
    const raw = new DatabaseSync(":memory:");
    const sql = { exec(statement: string, ...bindings: (string | number)[]) {
      const rows = raw.prepare(statement).all(...bindings);
      return { toArray: () => rows };
    }};
    try {
      const first = new SyncAdmission(sql);
      assert.ok(first.take("2026-11", "blobRequests", 29_999));
      assert.ok(first.take("2026-11", "blobRequests", 1));
      assert.equal(first.take("2026-11", "blobRequests", 1), false);
      const restarted = new SyncAdmission(sql);
      assert.equal(restarted.take("2026-11", "blobRequests", 1), false);
      for (const [resource, maximum] of [["requests", 500_000], ["readRows", 50_000_000], ["writeRows", 1_500_000]] as const) {
        assert.ok(restarted.take("2026-11", resource, maximum));
        assert.equal(restarted.take("2026-11", resource, 1), false);
      }
      assert.ok(restarted.take("2026-12", "blobRequests", 1));
    } finally { raw.close(); }
  });

  it("enforces Pro 402 gating, lazy Cloudflare D1 provisioning, WS sync_delta, R2 SHA-256 verification/dedupe, and quota circuit breakers", async () => {
    const { db, d1 } = createSqliteD1Shim();
    const userRawDbs = new Map<string, DatabaseSync>();
    try {
      let nowMs = 1_765_100_000_000;
      const cfCreateCalls: Array<{ url: string; name: string }> = [];

      const provisioner = createCloudflareD1ProvisionerAdapter({
        cfAccountId: "0".repeat(32),
        cfApiToken: "test-cf-d1-provision-token",
        fetchImpl: async (input, init) => {
          const url = String(input);
          const body = JSON.parse(String(init?.body ?? "{}")) as { name: string };
          cfCreateCalls.push({ url, name: body.name });
          const fakeUuid = `11111111-2222-3333-4444-${sha256Hex(body.name).slice(0, 12)}`;
          return Response.json({
            success: true,
            result: { uuid: fakeUuid, name: body.name },
          });
        },
        localDatabaseFactory: (databaseId) => {
          const created = createSqliteUserPort();
          userRawDbs.set(databaseId, created.raw);
          return created.port;
        },
      });

      const blobStore = createInMemoryUserBlobStore();
      const socketsByAccount = new Map<string, MockWebSocket[]>();
      const pendingTasks: Promise<unknown>[] = [];
      const doByAccount = new Map<string, UserPoolDO>();

      const doNamespace: DurableObjectNamespaceLike = {
        idFromName(name: string) {
          return name;
        },
        get(id: unknown) {
          const acc = String(id);
          let inst = doByAccount.get(acc);
          if (!inst) {
            const socks: MockWebSocket[] = [];
            socketsByAccount.set(acc, socks);
            inst = new UserPoolDO(
              { waitUntil(p) { pendingTasks.push(p); } },
              {
                DB: d1,
                __d1Provisioner: provisioner,
                __blobStore: blobStore,
                __nowMs: () => nowMs,
                __createWebSocketPair() {
                  const pair = createMockWebSocketPair();
                  socks.push(pair[0]);
                  return pair;
                },
                __createUpgradeResponse() {
                  return new Response(null, { status: 200 });
                },
              },
            );
            doByAccount.set(acc, inst);
          }
          return inst;
        },
      };

      const env: WorkerEnv = {
        DB: d1,
        USER_POOL_DO: doNamespace,
        APP_ORIGIN: "https://vapor.town",
        AUTH_MODE: "dev",
        RELAY_REQUIRE_SUBSCRIPTION: "true",
        __clock: { nowMs: () => nowMs },
      };

      const billing = createD1BillingStore(d1);
      const directory = createTenantDirectory(d1);

      // Seed User A (initially free) and User B (pro)
      db.exec("INSERT INTO users VALUES ('alice', 'alice@vapor.town', 1, 1), ('bob', 'bob@vapor.town', 1, 1)");
      const seedDevice = async (id: string, accountId: string, rawTok: string, kind: "mac" | "ios", hostId: string | null = null) => {
        await billing.insertDevice({
          id,
          accountId,
          name: id,
          kind,
          hostId,
          tokenHash: sha256Hex(rawTok),
          apnsToken: null,
          apnsEnvironment: null,
          lastSeenAtMs: nowMs,
          createdAtMs: nowMs,
          revokedAtMs: null,
        });
      };
      await seedDevice("alice-mac", "alice", "tok-alice-mac", "mac", "mac-a");
      await seedDevice("alice-ios", "alice", "tok-alice-ios", "ios", null);
      await seedDevice("bob-mac", "bob", "tok-bob-mac", "mac", "mac-b");

      const req = (path: string, tok: string, init?: RequestInit) =>
        worker.fetch(
          new Request(`https://vapor.town${path}`, {
            ...init,
            headers: {
              authorization: `Bearer ${tok}`,
              ...(init?.headers ?? {}),
            },
          }),
          env,
        );

      // 1. Pro 402 gating before subscription is active
      for (const [path, method] of [
        ["/api/relay/v1/sync/push", "POST"],
        ["/api/relay/v1/sync/pull", "GET"],
        ["/api/relay/v1/sync/quota", "GET"],
        [`/api/relay/v1/blobs/${"a".repeat(64)}`, "GET"],
      ] as const) {
        const gated = await req(path, "tok-alice-mac", {
          method,
          ...(method === "POST" ? { body: JSON.stringify({ deviceId: "alice-mac", ops: [] }) } : {}),
        });
        assert.equal(gated.status, 402);
        const gatedJson = (await gated.json()) as { error: { code: string } };
        assert.equal(gatedJson.error.code, "SUBSCRIPTION_REQUIRED");
      }

      // Activate Pro for Alice and Bob
      await billing.upsertSubscription({ accountId: "alice", plan: "pro", status: "active", updatedAtMs: nowMs });
      await billing.upsertSubscription({ accountId: "bob", plan: "pro", status: "active", updatedAtMs: nowMs });

      // 2. Empty pull BEFORE first push does NOT lazily provision a D1 database
      const initialPull = (await (await req("/api/relay/v1/sync/pull?sinceSeq=0", "tok-alice-ios")).json()) as SyncPullResponse;
      assert.deepEqual(initialPull, { changes: [], watermarkSeq: 0, headSeq: 0 });
      assert.equal(cfCreateCalls.length, 0);

      // Connect Alice's iPhone WebSocket to receive real-time sync_delta events
      const wsUpgrade = await req("/api/relay/v1/events", "tok-alice-ios", {
        headers: { upgrade: "websocket" },
      });
      assert.equal(wsUpgrade.status, 200);
      const aliceIosSocket = socketsByAccount.get("alice")![0]!;

      // Also connect Alice's Mac agent WS to verify TaskRecord.facets wire preservation + WS sync_push
      const agentUpgrade = await req("/api/relay/agent/ws?hostId=mac-a", "tok-alice-mac", {
        headers: { upgrade: "websocket" },
      });
      assert.equal(agentUpgrade.status, 200);
      const aliceMacSocket = socketsByAccount.get("alice")![1]!;
      aliceMacSocket.send(
        JSON.stringify({
          type: "host_hello",
          hostId: "mac-a",
          hostName: "Alice Mac",
          tasks: [
            { id: "t-plain", state: "working" },
            { id: "t-faceted", state: "working", facets: { lane: "d1-sync", priority: 1 } },
          ],
        }),
      );
      await Promise.all(pendingTasks.splice(0));

      const relayTasks = (await (await req("/api/relay/v1/tasks", "tok-alice-ios")).json()) as Array<Record<string, unknown>>;
      assert.equal("facets" in relayTasks[0]!, false);
      assert.deepEqual(relayTasks[1]!["facets"], { lane: "d1-sync", priority: 1 });

      // 3. First push lazily provisions vapor-u-alice via Cloudflare D1 Control Plane API + chunks >100 bound params!
      let hlc = tickHlc(null, { nowMs: () => nowMs }, "alice-mac");
      const bigBatch = Array.from({ length: 45 }, (_, idx) => {
        hlc = tickHlc(hlc, { nowMs: () => nowMs }, "alice-mac");
        return {
          localSeq: idx + 1,
          namespace: idx % 2 === 0 ? ("core" as const) : ("plugin:kanban" as const),
          table: idx % 2 === 0 ? "tasks" : "cards",
          pk: `item-${idx}`,
          op: "upsert" as const,
          hlc,
          fence: 1,
          changedCols: { title: `Item ${idx}`, facets: { idx } },
          envelope: { id: `item-${idx}`, title: `Item ${idx}`, facets: { idx } },
        };
      });

      const pushRes = await req("/api/relay/v1/sync/push", "tok-alice-mac", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          deviceId: "alice-mac",
          schemaMigrations: [
            {
              namespace: "plugin:kanban",
              table: "cards",
              columns: [
                { name: "title", type: "TEXT" },
                { name: "lane", type: "TEXT", nullable: true },
              ],
              indexes: [{ name: "idx_lane", columns: ["lane"] }],
            },
          ],
          ops: bigBatch,
        }),
      });
      assert.equal(pushRes.status, 200, await pushRes.clone().text());
      const pushBody = (await pushRes.json()) as SyncPushResponse;
      assert.equal(pushBody.accepted, 45);
      assert.equal(pushBody.serverSeq, 45);
      assert.equal(pushBody.rejectedQuota, false);
      assert.equal(cfCreateCalls.length, 1);
      assert.equal(cfCreateCalls[0]!.name, "vapor-u-alice");
      assert.ok(cfCreateCalls[0]!.url.endsWith(`/accounts/${"0".repeat(32)}/d1/database`));

      const aliceDatabaseId = await directory.lookup("alice");
      assert.ok(aliceDatabaseId?.startsWith("11111111-2222-3333-4444-"));

      const tenantA = userRawDbs.get(aliceDatabaseId!)!;
      assert.equal(tenantA.prepare('SELECT title FROM "p:plugin:kanban:cards" WHERE _pk=?').get("item-1")?.title, "Item 1");

      const retry = await req("/api/relay/v1/sync/push", "tok-alice-mac", {
        method: "POST", body: JSON.stringify({ ops: bigBatch }),
      });
      const retryAck = await retry.json() as SyncPushResponse;
      assert.equal(retryAck.accepted, 0);
      assert.equal(retryAck.serverSeq, pushBody.serverSeq);
      assert.equal(retryAck.quota.monthlyWriteOps, pushBody.quota.monthlyWriteOps);
      assert.equal((await req("/api/relay/v1/sync/push", "tok-alice-mac", {
        method: "POST", body: JSON.stringify({ deviceId: "alice-ios", ops: [] }),
      })).status, 403);

      // Verify iPhone WS received real-time sync_delta (and Mac WS did NOT echo to itself since deviceId === alice-mac)
      const iosEvents = aliceIosSocket.peer!.sent.map((s) => JSON.parse(s) as Record<string, unknown>);
      const deltaEvent = iosEvents.find((e) => e["type"] === "sync_delta");
      assert.ok(deltaEvent, "Expected sync_delta on connected iPhone WebSocket");
      assert.equal(deltaEvent["serverSeq"], 45);
      assert.equal((deltaEvent["changes"] as unknown[]).length, 45);

      // 4. WS sync_push from iPhone fans out sync_delta to Alice's Mac agent WS without re-provisioning D1
      const iosHlc = tickHlc(hlc, { nowMs: () => nowMs + 100 }, "alice-ios");
      aliceIosSocket.send(
        JSON.stringify({
          type: "sync_push",
          request_id: "ws-push-1",
          deviceId: "alice-ios",
          ops: [
            {
              localSeq: 1,
              namespace: "core",
              table: "tasks",
              pk: "item-0",
              op: "upsert",
              hlc: iosHlc,
              fence: 2,
              changedCols: { title: "Edited on iPhone" },
              envelope: { id: "item-0", title: "Edited on iPhone" },
            },
          ],
        }),
      );
      await Promise.all(pendingTasks.splice(0));
      assert.equal(cfCreateCalls.length, 1, "Must reuse provisioned d1_database_id on subsequent pushes");

      const iosLastAck = JSON.parse(aliceIosSocket.peer!.sent.at(-1)!) as Record<string, unknown>;
      assert.equal(iosLastAck["type"], "sync_push_ack");
      assert.equal(iosLastAck["request_id"], "ws-push-1");
      assert.equal(iosLastAck["serverSeq"], 46);

      const macDeltas = aliceMacSocket.peer!.sent
        .map((s) => JSON.parse(s) as Record<string, unknown>)
        .filter((e) => e["type"] === "sync_delta");
      assert.equal(macDeltas.length, 1);
      assert.equal(macDeltas[0]!["serverSeq"], 46);

      // Unknown fields (facets from item-0) must still be preserved after iPhone's partial edit!
      const pullAfterEdit = (await (
        await req("/api/relay/v1/sync/pull?sinceSeq=45&limit=10&deviceId=alice-mac", "tok-alice-mac")
      ).json()) as SyncPullResponse;
      assert.equal(pullAfterEdit.changes.length, 1);
      assert.equal(pullAfterEdit.changes[0]!.envelope["title"], "Edited on iPhone");
      assert.equal(pullAfterEdit.changes[0]!.colHlcs["title"], iosHlc);
      assert.equal(pullAfterEdit.changes[0]!.colHlcs["facets"], bigBatch[0]!.hlc);
      assert.deepEqual(pullAfterEdit.changes[0]!.envelope["facets"], { idx: 0 });
      assert.ok(pullAfterEdit.watermarkSeq <= 45);

      // 5. Cross-tenant isolation: Bob sees zero of Alice's data and gets his own isolated vapor-u-bob D1!
      const bobPull = (await (await req("/api/relay/v1/sync/pull?sinceSeq=0", "tok-bob-mac")).json()) as SyncPullResponse;
      assert.deepEqual(bobPull, { changes: [], watermarkSeq: 0, headSeq: 0 });
      const bobPush = await req("/api/relay/v1/sync/push", "tok-bob-mac", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          deviceId: "bob-mac",
          ops: [
            {
              localSeq: 1,
              namespace: "core",
              table: "tasks",
              pk: "bob-only",
              op: "upsert",
              hlc: formatHlc({ ms: nowMs, counter: 0, device: "0000000000000b0b" }),
              changedCols: { title: "Bob secret project" },
              envelope: { id: "bob-only", title: "Bob secret project" },
            },
          ],
        }),
      });
      assert.equal(bobPush.status, 200);
      assert.equal(cfCreateCalls.length, 2);
      assert.equal(cfCreateCalls[1]!.name, "vapor-u-bob");
      assert.equal(userRawDbs.size, 2);

      // 6. Secret-bearing sync ops & invalid plugin schemas (FTS5 / DROP / >3 indexes) are rejected with 400
      const badToken = ["ghp", "1234567890abcdef"].join("_");
      const secretPush = await req("/api/relay/v1/sync/push", "tok-alice-mac", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          deviceId: "alice-mac",
          ops: [
            {
              localSeq: 99,
              namespace: "core",
              table: "tasks",
              pk: "leak",
              op: "upsert",
              hlc: tickHlc(iosHlc, { nowMs: () => nowMs + 200 }, "alice-mac"),
              changedCols: { note: badToken },
              envelope: { note: badToken },
            },
          ],
        }),
      });
      assert.equal(secretPush.status, 400);

      // 7. R2 Blob upload, download, tamper rejection, secret scan, and deduplication
      const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02, 0x03]);
      const pngSha = sha256Hex(pngBytes);

      // Tampered bytes -> 400 SHA256_MISMATCH
      const tamperedRes = await req(`/api/relay/v1/blobs/${pngSha}`, "tok-alice-mac", {
        method: "PUT",
        headers: { "content-type": "image/png" },
        body: new Uint8Array([0x00, 0x01, 0x02]),
      });
      assert.equal(tamperedRes.status, 400);

      // Secret JSON blob -> 400 SECRET_DETECTED
      const secretBlobBytes = new TextEncoder().encode(JSON.stringify({ config_dir: "/Users/alice/.claude" }));
      const secretBlobSha = sha256Hex(secretBlobBytes);
      const secretBlobRes = await req(`/api/relay/v1/blobs/${secretBlobSha}`, "tok-alice-mac", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: secretBlobBytes,
      });
      assert.equal(secretBlobRes.status, 400);

      // Valid binary upload -> 200 (deduplicated: false)
      const put1 = await req(`/api/relay/v1/blobs/${pngSha}`, "tok-alice-mac", {
        method: "PUT",
        headers: { "content-type": "image/png" },
        body: pngBytes,
      });
      assert.equal(put1.status, 200);
      const put1Json = (await put1.json()) as { deduplicated: boolean; quota: UserSyncQuota };
      assert.equal(put1Json.deduplicated, false);
      assert.equal(put1Json.quota.r2Bytes, pngBytes.byteLength);
      assert.equal(put1Json.quota.monthlyBlobPuts, 1);

      // Duplicate upload of same SHA-256 -> deduplicated: true, 0 extra quota charged!
      const put2 = await req(`/api/relay/v1/blobs/${pngSha}`, "tok-alice-ios", {
        method: "PUT",
        headers: { "content-type": "image/png" },
        body: pngBytes,
      });
      assert.equal(put2.status, 200);
      const put2Json = (await put2.json()) as { deduplicated: boolean; quota: UserSyncQuota };
      assert.equal(put2Json.deduplicated, true);
      assert.equal(put2Json.quota.r2Bytes, pngBytes.byteLength);
      assert.equal(put2Json.quota.monthlyBlobPuts, 1);

      // Cross-user blob isolation: Bob gets 404 for Alice's blob
      assert.equal((await req(`/api/relay/v1/blobs/${pngSha}`, "tok-bob-mac")).status, 404);

      // Alice downloads exact bytes
      const getBlob = await req(`/api/relay/v1/blobs/${pngSha}`, "tok-alice-ios");
      assert.equal(getBlob.status, 200);
      assert.equal(getBlob.headers.get("content-type"), "image/png");
      assert.deepEqual(new Uint8Array(await getBlob.arrayBuffer()), pngBytes);

      const pushPayload = (payload: unknown) => req("/api/relay/v1/sync/push", "tok-alice-mac", {
        method: "POST", body: JSON.stringify(payload),
      });
      const notes = [1, 2].map(i => ({
        localSeq: i + 80, namespace: "plugin:notes", table: "items", pk: `memo-${i}`,
        op: "upsert", hlc: iosHlc, changedCols: { title: "same", lane: "archive" }, envelope: {},
      }));
      assert.equal((await pushPayload({ ops: notes })).status, 200);
      const late = { namespace: "plugin:notes", table: "items", columns: [{ name: "title", type: "TEXT" }] };
      const extended = { ...late, columns: [...late.columns, { name: "lane", type: "TEXT" }] };
      for (const spec of [late, extended]) {
        assert.equal((await pushPayload({ ops: [], schemaMigrations: [spec] })).status, 200);
      }
      assert.equal(tenantA.prepare('SELECT COUNT(*) AS n FROM "p:plugin:notes:items" WHERE lane=?').get("archive")!.n, 2);
      const unique = { ...extended, indexes: [{ name: "by_title", columns: ["title"], unique: true }] };
      assert.equal((await pushPayload({ ops: [], schemaMigrations: [unique] })).status, 409);
      assert.deepEqual(JSON.parse(String(tenantA.prepare("SELECT spec_json FROM _vapor_plugin_schemas WHERE namespace=?").get("plugin:notes")!.spec_json)), extended);
      await req("/api/relay/v1/sync/pull?sinceSeq=48&limit=1", "tok-alice-ios");
      const writes = Number(tenantA.prepare("SELECT total_changes() AS n").get()!.n);
      for (let i = 0; i < 5; i++) await req("/api/relay/v1/sync/pull?sinceSeq=48&limit=1", "tok-alice-ios");
      assert.equal(tenantA.prepare("SELECT total_changes() AS n").get()!.n, writes);

      const art = { ...notes[0]!, pk: "photo", changedCols: { icon_sha256: pngSha } };
      assert.equal((await pushPayload({ ops: [art] })).status, 200);
      const removal = { ...art, op: "delete", hlc: tickHlc(art.hlc, { nowMs: () => nowMs + 1 }, "alice-mac"), changedCols: {} };
      const removed = await (await pushPayload({ ops: [removal] })).json() as SyncPushResponse;
      const lastGeneration = tenantA.prepare("SELECT generation FROM _vapor_blobs_meta WHERE sha256=?").get(pngSha)!.generation;
      await req(`/api/relay/v1/sync/pull?sinceSeq=${removed.serverSeq}`, "tok-alice-ios");
      assert.equal((await req(`/api/relay/v1/blobs/${pngSha}`, "tok-alice-ios")).status, 200);
      nowMs += 31 * 86_400_000;
      await req(`/api/relay/v1/sync/pull?sinceSeq=${removed.serverSeq}`, "tok-alice-ios");
      assert.equal((await req(`/api/relay/v1/blobs/${pngSha}`, "tok-alice-ios")).status, 404);
      assert.equal((await (await req("/api/relay/v1/sync/quota", "tok-alice-ios")).json() as UserSyncQuota).r2Bytes, 0);
      assert.equal((await req(`/api/relay/v1/blobs/${pngSha}`, "tok-alice-mac", { method: "PUT", body: pngBytes })).status, 200);
      assert.notEqual(tenantA.prepare("SELECT generation FROM _vapor_blobs_meta WHERE sha256=?").get(pngSha)!.generation, lastGeneration);

      // 8. Quota circuit breakers: push trips cleanly with rejectedQuota: true (HTTP 200, never 500), blob PUT trips 429
      const tenant = userRawDbs.get(aliceDatabaseId!)!;
      const currentLedger = JSON.parse(String(tenant.prepare("SELECT state FROM _vapor_ledger WHERE id=1").get()!.state));
      tenant.prepare("UPDATE _vapor_ledger SET state=? WHERE id=1").run(JSON.stringify({
        ...currentLedger,
        d1Bytes: SYNC_D1_MAX_BYTES,
        r2Bytes: SYNC_R2_MAX_BYTES,
        monthlyWriteOps: SYNC_MAX_MONTHLY_WRITE_OPS,
        monthlyBlobPuts: SYNC_MAX_MONTHLY_BLOB_PUTS,
        updatedAtMs: nowMs,
      }));

      const trippedPush = await req("/api/relay/v1/sync/push", "tok-alice-mac", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          deviceId: "alice-mac",
          ops: [
            {
              localSeq: 200,
              namespace: "core",
              table: "tasks",
              pk: "over-cap",
              op: "upsert",
              hlc: tickHlc(iosHlc, { nowMs: () => nowMs + 500 }, "alice-mac"),
              changedCols: { title: "Blocked cleanly" },
              envelope: { id: "over-cap", title: "Blocked cleanly" },
            },
          ],
        }),
      });
      assert.equal(trippedPush.status, 200);
      const trippedPushBody = (await trippedPush.json()) as SyncPushResponse;
      assert.equal(trippedPushBody.rejectedQuota, true);
      assert.equal(trippedPushBody.accepted, 0);

      const newBlob = new Uint8Array([0xde, 0xad, 0xbe, 0xef, 0x00]);
      const trippedBlob = await req(`/api/relay/v1/blobs/${sha256Hex(newBlob)}`, "tok-alice-mac", {
        method: "PUT",
        body: newBlob,
      });
      assert.equal(trippedBlob.status, 429);
      const trippedBlobBody = (await trippedBlob.json()) as { rejectedQuota: boolean };
      assert.equal(trippedBlobBody.rejectedQuota, true);
    } finally {
      for (const udb of userRawDbs.values()) udb.close();
      db.close();
    }
  });

  it("runs the sync data plane against separate D1 and R2 bindings inside workerd", async () => {
    const bundled = await build({
      stdin: { resolveDir: process.cwd(), contents: `
        export { default } from "./apps/web/src/worker";
        import { UserPoolDO as Pool } from "./apps/web/src/worker";
        export class UserPoolDO extends Pool {
          async fetch(req) { try { return await super.fetch(req) } catch (error) { return new Response(String(error), {status: 500}); } }
          constructor(ctx, env) {
            super(ctx, { ...env, __fetchImpl: async (url, init) => {
              const payload = JSON.parse(init.body);
              if (url.endsWith("/d1/database")) {
                if (payload.name !== "vapor-u-wk_user") throw new Error("Unexpected tenant target");
                return Response.json({ success: true, result: { name: payload.name, uuid: "11111111-aaaa-bbbb-cccc-000000000001" } });
              }
              if (!url.endsWith("/11111111-aaaa-bbbb-cccc-000000000001/query")) throw new Error("Unexpected D1 route");
              const stmts = payload.batch.map(({ sql, params }) => env.TENANT_DB.prepare(sql).bind(...params));
              return Response.json({ success: true, result: await env.TENANT_DB.batch(stmts) });
            } });
          }
        }
      ` },
      bundle: true,
      format: "esm",
      platform: "browser",
      write: false,
      logLevel: "silent",
    });
    const mf = new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script: bundled.outputFiles[0]!.text,
        compatibilityDate: "2026-04-01",
        compatibilityFlags: ["nodejs_compat"],
        bindings: {
          CF_ACCOUNT_ID: "0".repeat(32),
          CF_D1_API_TOKEN: "fixture-token",
          APP_ORIGIN: "https://vapor.town",
          AUTH_MODE: "live",
          RELAY_REQUIRE_SUBSCRIPTION: "true",
        },
        d1Databases: ["DB", "TENANT_DB"],
        r2Buckets: ["USER_BLOBS"],
        durableObjects: {
          USER_POOL_DO: { className: "UserPoolDO", useSQLite: true },
        },
      }),
    );

    try {
      const db = await mf.getD1Database("DB");
      for (const file of [
        "0001_init_auth.sql",
        "0002_billing_relay_push.sql",
        "0003_checkout_attempts.sql",
        "0004_user_d1_and_sync_quotas.sql",
      ]) {
        const stmts = readFileSync(`packages/db/migrations/${file}`, "utf8")
          .replace(/^\s*--.*$/gm, "")
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean);
        await db.batch(stmts.map((s) => db.prepare(s)));
      }

      await db.prepare("INSERT INTO users VALUES ('wk_user', 'wk@vapor.town', 1, 1)").run();
      await db.prepare("INSERT INTO subscriptions (account_id, plan, status, updated_at_ms) VALUES ('wk_user', 'pro', 'active', 1)").run();
      const tokHash = sha256Hex("wk-device-token");
      await db
        .prepare("INSERT INTO devices (id, account_id, name, kind, host_id, token_hash, last_seen_at_ms, created_at_ms) VALUES ('wk_dev', 'wk_user', 'Mac', 'mac', 'mac1', ?, 1, 1)")
        .bind(tokHash)
        .run();

      const events = await mf.dispatchFetch("https://vapor.town/api/relay/v1/sync/events", {
        headers: { authorization: "Bearer wk-device-token", upgrade: "websocket" },
      });
      assert.equal(events.status, 101);
      const ws = events.webSocket!;
      ws.accept();
      const response = new Promise<string>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error("No hibernating socket pong")), 5_000);
        ws.addEventListener("message", (event: { data: string }) => {
          clearTimeout(timer);
          resolve(event.data);
        }, { once: true });
      });
      ws.send(JSON.stringify({ type: "ping" }));
      assert.equal(JSON.parse(await response).type, "pong");
      ws.close();

      const hlc = formatHlc({ ms: 1_765_000_000_000, counter: 0, device: "0000000000000001" });
      const pushRes = await mf.dispatchFetch("https://vapor.town/api/relay/v1/sync/push", {
        method: "POST",
        headers: {
          authorization: "Bearer wk-device-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          deviceId: "wk_dev",
          ops: [
            {
              localSeq: 1,
              namespace: "core",
              table: "tasks",
              pk: "wk-t1",
              op: "upsert",
              hlc,
              fence: 1,
              changedCols: { title: "Workerd isolated sync" },
              envelope: { id: "wk-t1", title: "Workerd isolated sync" },
            },
          ],
        }),
      });
      assert.equal(pushRes.status, 200, await pushRes.clone().text());
      const pushJson = (await pushRes.json()) as SyncPushResponse;
      assert.equal(pushJson.accepted, 1);

      const pullRes = await mf.dispatchFetch("https://vapor.town/api/relay/v1/sync/pull?sinceSeq=0", {
        headers: { authorization: "Bearer wk-device-token" },
      });
      assert.equal(pullRes.status, 200);
      const pullJson = (await pullRes.json()) as SyncPullResponse;
      assert.equal(pullJson.changes.length, 1);
      assert.equal(pullJson.changes[0]!.envelope["title"], "Workerd isolated sync");

      const payload = new Uint8Array([0x00, 0xca, 0xfe, 0xba, 0xbe]);
      const sha = sha256Hex(payload);
      const r2Put = await mf.dispatchFetch(`https://vapor.town/api/relay/v1/blobs/${sha}`, {
        method: "PUT",
        headers: {
          authorization: "Bearer wk-device-token",
          "content-type": "application/octet-stream",
        },
        body: payload,
      });
      assert.equal(r2Put.status, 200);

      const r2Get = await mf.dispatchFetch(`https://vapor.town/api/relay/v1/blobs/${sha}`, {
        headers: { authorization: "Bearer wk-device-token" },
      });
      assert.equal(r2Get.status, 200);
      assert.deepEqual(new Uint8Array(await r2Get.arrayBuffer()), payload);
    } finally {
      await mf.dispose();
    }
  });
});
