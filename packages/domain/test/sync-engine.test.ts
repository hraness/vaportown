import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareHlc,
  computeWatermarkSeq,
  containsSyncSecret,
  evaluateSyncPushQuota,
  formatHlc,
  mergeEntityEnvelope,
  observeHlc,
  parseHlc,
  tickHlc,
  validatePluginTableSpec,
  validateSyncOpSafety,
} from "../src/index.js";

describe("HLC & Sync Engine pure kernel", () => {
  it("ticks and observes HLC causally with zero Date.now()", () => {
    let now = 1_765_000_000_000;
    const clock = { nowMs: () => now };
    const t1 = tickHlc(null, clock, "mac");
    const t2 = tickHlc(t1, clock, "mac");
    assert.equal(compareHlc(t2, t1), 1);
    assert.equal(parseHlc(t2)?.counter, 1);

    // Remote clock ahead of local wall clock
    const future = formatHlc({ ms: now + 5_000, counter: 3, device: "0000000000000002" });
    const t3 = observeHlc(t2, future, clock, "mac");
    assert.equal(compareHlc(t3, future), 1);
    assert.equal(parseHlc(t3)?.ms, now + 5_000);
    assert.equal(parseHlc(t3)?.counter, 4);
  });

  it("preserves unknown fields across older clients and rejects stale fences", () => {
    const h1 = formatHlc({ ms: 1000, counter: 0, device: "0000000000000001" });
    const h2 = formatHlc({ ms: 2000, counter: 0, device: "0000000000000002" });
    const h3 = formatHlc({ ms: 3000, counter: 0, device: "0000000000000001" });

    const r1 = mergeEntityEnvelope(null, {
      localSeq: 1,
      namespace: "core",
      table: "tasks",
      pk: "t1",
      op: "upsert",
      hlc: h1,
      fence: 2,
      changedCols: { title: "v1", state: "working", futureFacet: { a: 1 } },
      envelope: { id: "t1", title: "v1", state: "working", futureFacet: { a: 1 } },
    });
    assert.equal(r1.applied, true);

    // Older client updates title without knowing about futureFacet
    const r2 = mergeEntityEnvelope(r1.state, {
      localSeq: 2,
      namespace: "core",
      table: "tasks",
      pk: "t1",
      op: "upsert",
      hlc: h2,
      fence: 2,
      changedCols: { title: "v2" },
      envelope: { id: "t1", title: "v2", state: "working" },
    });
    assert.equal(r2.applied, true);
    assert.equal(r2.state.envelope["title"], "v2");
    assert.deepEqual(r2.state.envelope["futureFacet"], { a: 1 });

    // Zombie worker with higher HLC but lower fence=1 is ignored
    const r3 = mergeEntityEnvelope(r2.state, {
      localSeq: 3,
      namespace: "core",
      table: "tasks",
      pk: "t1",
      op: "upsert",
      hlc: h3,
      fence: 1,
      changedCols: { state: "clobbered" },
      envelope: { id: "t1", state: "clobbered" },
    });
    assert.equal(r3.applied, false);
    assert.equal(r3.reason, "stale_fence");
    assert.equal(r3.state.envelope["state"], "working");
  });

  it("keeps an independently newer field when an offline client coalesces two revisions", () => {
    const h = (ms: number) => formatHlc({ ms, counter: 0, device: "0000000000000001" });
    const base = { localSeq: 1, namespace: "core", table: "tasks", pk: "task", op: "upsert" } as const;
    const current = mergeEntityEnvelope(null, { ...base, hlc: h(20), changedCols: { title: "live" }, envelope: {} });
    const op = { ...base, localSeq: 2, hlc: h(30), changedCols: { title: "offline", state: "ready" },
      envelope: { _col_hlcs: { title: h(10), state: h(30) } } };
    const merged = mergeEntityEnvelope(current.state, op);
    assert.deepEqual(merged.state.envelope, { title: "live", state: "ready" });
    assert.deepEqual(merged.state.colHlcs, { title: h(20), state: h(30) });
    assert.equal(validateSyncOpSafety({ ...op, hlc: h(29) }).ok, false);
  });

  it("enforces append-only lineage for posts and decisions", () => {
    const h1 = formatHlc({ ms: 1000, counter: 0, device: "0000000000000001" });
    const h2 = formatHlc({ ms: 2000, counter: 0, device: "0000000000000002" });
    const created = mergeEntityEnvelope(null, {
      localSeq: 1,
      namespace: "core",
      table: "decisions",
      pk: "d1",
      op: "upsert",
      hlc: h1,
      changedCols: { body: "Ship isolated D1" },
      envelope: { id: "d1", body: "Ship isolated D1" },
    });
    assert.equal(created.applied, true);
    assert.equal(
      validateSyncOpSafety({
        localSeq: 2,
        namespace: "core",
        table: "decisions",
        pk: "d1",
        op: "delete",
        hlc: h2,
        changedCols: {},
        envelope: {},
      }).ok,
      false,
    );
    const mutated = mergeEntityEnvelope(created.state, {
      localSeq: 3,
      namespace: "core",
      table: "decisions",
      pk: "d1",
      op: "upsert",
      hlc: h2,
      changedCols: { body: "Rewritten history" },
      envelope: { id: "d1", body: "Rewritten history" },
    });
    assert.equal(mutated.applied, false);
    assert.equal(mutated.reason, "append_only");
  });

  it("scrubs secrets and validates additive-only plugin schemas", () => {
    for (const prefix of ["cfat", "cfut", "cfk"]) {
      assert.equal(containsSyncSecret({ prompt: prefix + "_" + "x".repeat(46) }), true);
    }
    const tok = ["vpt", "secret123456"].join("_");
    assert.equal(containsSyncSecret({ nested: { note: tok } }), true);
    assert.equal(containsSyncSecret({ config_dir: "/Users/me/.claude" }), true);
    assert.equal(containsSyncSecret({ transcript_path: "/tmp/t.jsonl" }), true);

    assert.equal(
      validatePluginTableSpec({
        namespace: "plugin:notes",
        table: "items",
        columns: [
          { name: "id", type: "TEXT" },
          { name: "body", type: "TEXT" },
        ],
        indexes: [{ name: "idx_items_id", columns: ["id"] }],
      }).ok,
      true,
    );
    assert.equal(
      validatePluginTableSpec({
        namespace: "plugin:notes",
        table: "items",
        columns: [{ name: "id", type: "TEXT" }],
        ddl: "CREATE VIRTUAL TABLE items_fts USING fts5(id)",
      }).ok,
      false,
    );
    assert.equal(
      validatePluginTableSpec({
        namespace: "plugin:notes",
        table: "items",
        columns: [{ name: "id", type: "TEXT" }],
        indexes: [
          { name: "i1", columns: ["id"] },
          { name: "i2", columns: ["id"] },
          { name: "i3", columns: ["id"] },
          { name: "i4", columns: ["id"] },
        ],
      }).ok,
      false,
    );
  });

  it("enforces token buckets and 30-day offline device watermark GC", () => {
    const now = 1_765_000_000_000;
    const counters = {
      d1Bytes: 0,
      r2Bytes: 0,
      monthlyWriteOps: 0,
      monthlyBlobPuts: 0,
      quotaPeriodYm: "2025-12",
    };
    const burstOk = evaluateSyncPushQuota({
      counters,
      buckets: {},
      opsByNamespace: { "plugin:loop": 500 },
      totalWriteOps: 500,
      deltaD1Bytes: 1024,
      nowMs: now,
    });
    assert.equal(burstOk.allowed, true);

    const tripped = evaluateSyncPushQuota({
      counters: burstOk.nextCounters,
      buckets: burstOk.nextBuckets,
      opsByNamespace: { "plugin:loop": 1 },
      totalWriteOps: 1,
      deltaD1Bytes: 64,
      nowMs: now,
    });
    assert.equal(tripped.allowed, false);
    assert.equal(tripped.rateLimited, true);

    // Core namespace remains unaffected by rogue plugin rate limit
    const coreStillOk = evaluateSyncPushQuota({
      counters: burstOk.nextCounters,
      buckets: tripped.nextBuckets,
      opsByNamespace: { core: 5 },
      totalWriteOps: 5,
      deltaD1Bytes: 256,
      nowMs: now,
    });
    assert.equal(coreStillOk.allowed, true);

    const dayMs = 24 * 60 * 60 * 1000;
    const wm = computeWatermarkSeq(
      [
        { deviceId: "mac", ackedSeq: 120, updatedAtMs: now },
        { deviceId: "linux", ackedSeq: 115, updatedAtMs: now - 2 * dayMs },
        { deviceId: "old-iphone", ackedSeq: 3, updatedAtMs: now - 31 * dayMs },
      ],
      120,
      now,
    );
    assert.equal(wm, 115);
  });
});
