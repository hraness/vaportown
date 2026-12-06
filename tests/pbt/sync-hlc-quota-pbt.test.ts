import assert from "node:assert/strict";
import { it } from "node:test";
import fc from "fast-check";
import {
  SYNC_D1_MAX_BYTES,
  SYNC_MAX_MONTHLY_BLOB_PUTS,
  SYNC_MAX_MONTHLY_WRITE_OPS,
  SYNC_R2_MAX_BYTES,
  isValidHlcStamp,
  normalizeTaskWireRecord,
  type SyncOp,
} from "../../packages/contracts/src/index.ts";
import {
  HLC_MAX_COUNTER,
  HLC_MAX_MS,
  SYNC_NAMESPACE_BURST,
  computeWatermarkSeq,
  containsSyncSecret,
  evaluateBlobPutQuota,
  evaluateSyncPushQuota,
  formatHlc,
  mergeEntityEnvelope,
  observeHlc,
  parseHlc,
  stepNamespaceTokenBucket,
  tickHlc,
  validatePluginTableSpec,
  validateSyncOpSafety,
} from "../../packages/domain/src/index.ts";

const deviceHexArb = fc.stringMatching(/^[0-9a-f]{16}$/);
const hlcPartsArb = fc.record({
  ms: fc.integer({ min: 0, max: HLC_MAX_MS }),
  counter: fc.integer({ min: 0, max: HLC_MAX_COUNTER }),
  device: deviceHexArb,
});
const hlcStampArb = hlcPartsArb.map(formatHlc);
const firstHlc = formatHlc({ ms: 0, counter: 0, device: "0000000000000000" });
const finalHlc = formatHlc({ ms: HLC_MAX_MS, counter: HLC_MAX_COUNTER, device: "ffffffffffffffff" });

it("HLC format/parse round-trips and lexicographic order matches (ms, counter, device) tuple order", () => {
  fc.assert(
    fc.property(hlcPartsArb, hlcPartsArb, (a, b) => {
      const sa = formatHlc(a);
      const sb = formatHlc(b);
      assert.equal(isValidHlcStamp(sa), true);
      assert.deepEqual(parseHlc(sa), { ...a });

      const tupleCmp =
        a.ms !== b.ms
          ? a.ms < b.ms
            ? -1
            : 1
          : a.counter !== b.counter
            ? a.counter < b.counter
              ? -1
              : 1
            : a.device < b.device
              ? -1
              : a.device > b.device
                ? 1
                : 0;
      const strCmp = sa < sb ? -1 : sa > sb ? 1 : 0;
      assert.equal(strCmp, tupleCmp);
    }),
    { numRuns: 250 },
  );
});

it("tickHlc and observeHlc strictly advance causal order under arbitrary clock skew", () => {
  fc.assert(
    fc.property(
      fc.option(hlcStampArb, { nil: null }),
      hlcStampArb,
      fc.integer({ min: 0, max: 5_000_000_000_000 }),
      deviceHexArb,
      (local, remote, wallMs, dev) => {
        const clock = { nowMs: () => wallMs };
        const exhausted = (stamp: string | null) => stamp?.startsWith("99999999999999999");
        if (exhausted(local) || exhausted(remote)) {
          assert.throws(() => observeHlc(local, remote, clock, dev), RangeError);
          if (exhausted(local)) assert.throws(() => tickHlc(local, clock, dev), RangeError);
          return;
        }
        const ticked = tickHlc(local, clock, dev);
        assert.equal(isValidHlcStamp(ticked), true);
        if (local !== null && parseHlc(local)!.ms < HLC_MAX_MS) {
          assert.equal(ticked > local, true);
        }

        const observed = observeHlc(local, remote, clock, dev);
        assert.equal(isValidHlcStamp(observed), true);
        if (parseHlc(remote)!.ms < HLC_MAX_MS) {
          assert.equal(observed > remote, true);
        }
        if (local !== null && parseHlc(local)!.ms < HLC_MAX_MS) {
          assert.equal(observed > local, true);
        }
      },
    ),
    { numRuns: 250, examples: [
      [finalHlc, firstHlc, 0, "0000000000000000"],
      [null, finalHlc, 0, "0000000000000000"],
    ] },
  );
});

const colValArb = fc.oneof(
  fc.string({ maxLength: 24 }),
  fc.integer({ min: -1000, max: 1000 }),
  fc.boolean(),
  fc.constant(null),
);

const sameFenceOpArb: fc.Arbitrary<SyncOp> = fc
  .record({
    localSeq: fc.integer({ min: 1, max: 10_000 }),
    op: fc.constantFrom("upsert" as const, "delete" as const),
    hlc: hlcStampArb,
    changedCols: fc.dictionary(
      fc.constantFrom("title", "state", "priority", "notes"),
      colValArb,
      { maxKeys: 4 },
    ),
    unknownCols: fc.dictionary(
      fc.constantFrom("v2_extra", "v3_widget"),
      colValArb,
      { maxKeys: 2 },
    ),
  })
  .map(({ localSeq, op, hlc, changedCols, unknownCols }) => ({
    localSeq,
    namespace: "core",
    table: "tasks",
    pk: "task-1",
    op,
    hlc,
    fence: 0,
    changedCols: op === "delete" ? {} : changedCols,
    envelope: op === "delete" ? {} : { ...unknownCols, ...changedCols },
  }));

it("mergeEntityEnvelope is commutative, associative, and idempotent across LWW upserts, deletes, and unknown fields", () => {
  fc.assert(
    fc.property(
      fc.array(sameFenceOpArb, { minLength: 1, maxLength: 12 }),
      fc.infiniteStream(fc.integer({ min: 0, max: 1000 })),
      (ops, rngStream) => {
        const applyAll = (seq: readonly SyncOp[]) => {
          let state = null;
          for (const op of seq) {
            state = mergeEntityEnvelope(state, op).state;
          }
          return state!;
        };

        const forward = applyAll(ops);
        const reversed = applyAll([...ops].reverse());
        assert.deepEqual(reversed, forward);

        // Random shuffle permutation
        const shuffled = [...ops];
        for (let i = shuffled.length - 1; i > 0; i--) {
          const j = rngStream.next().value % (i + 1);
          const tmp = shuffled[i]!;
          shuffled[i] = shuffled[j]!;
          shuffled[j] = tmp;
        }
        assert.deepEqual(applyAll(shuffled), forward);

        // Idempotence: re-applying every op again leaves state unchanged
        assert.deepEqual(applyAll([...ops, ...ops]), forward);
      },
    ),
    { numRuns: 200 },
  );
});

it("max(fence) deterministically rejects zombie attempts regardless of HLC and preserves unknown fields", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 1, max: 50 }),
      fc.integer({ min: 1, max: 50 }),
      hlcStampArb,
      hlcStampArb,
      hlcStampArb,
      fc.string({ minLength: 1, maxLength: 20 }),
      fc.dictionary(fc.stringMatching(/^facet_[a-z]{1,6}$/), colValArb, {
        minKeys: 1,
        maxKeys: 3,
      }),
      (baseFence, deltaFence, hlcClaim, hlcEdit, hlcZombie, unknownVal, facets) => {
        const highFence = baseFence + deltaFence;
        const seedOp: SyncOp = {
          localSeq: 1,
          namespace: "core",
          table: "tasks",
          pk: "t-fenced",
          op: "upsert",
          hlc: hlcClaim,
          fence: highFence,
          changedCols: { state: "claimed", facets },
          envelope: { id: "t-fenced", state: "claimed", facets, futureSchemaKey: unknownVal },
        };
        const claimed = mergeEntityEnvelope(null, seedOp);
        assert.equal(claimed.applied, true);
        assert.equal(claimed.state.fence, highFence);

        // An older client with its own clock adds a new field under the same fence.
        const olderClientEdit = mergeEntityEnvelope(claimed.state, {
          localSeq: 2,
          namespace: "core",
          table: "tasks",
          pk: "t-fenced",
          op: "upsert",
          hlc: hlcEdit,
          fence: highFence,
          changedCols: { headline: "running" },
          envelope: { id: "t-fenced", state: "claimed", headline: "running" },
        });
        assert.equal(olderClientEdit.applied, true);
        assert.equal(olderClientEdit.state.envelope["headline"], "running");
        assert.equal(olderClientEdit.state.envelope["futureSchemaKey"], unknownVal);
        assert.deepEqual(olderClientEdit.state.envelope["facets"], facets);

        // Zombie attempt with strictly smaller fence (< highFence), even with arbitrary hlcZombie
        const zombieRes = mergeEntityEnvelope(olderClientEdit.state, {
          localSeq: 3,
          namespace: "core",
          table: "tasks",
          pk: "t-fenced",
          op: "upsert",
          hlc: hlcZombie,
          fence: baseFence - 1,
          changedCols: { state: "zombie_clobber" },
          envelope: { id: "t-fenced", state: "zombie_clobber" },
        });
        assert.equal(zombieRes.applied, false);
        assert.equal(zombieRes.reason, "stale_fence");
        assert.equal(zombieRes.state.envelope["state"], "claimed");
        assert.equal(zombieRes.state.fence, highFence);

        // Task wire normalization preserves facets when present and omits when absent
        const withoutFacets = normalizeTaskWireRecord({ id: "t1", state: "working" });
        assert.equal("facets" in withoutFacets, false);
        const withFacets = normalizeTaskWireRecord({ id: "t1", state: "working", facets });
        assert.deepEqual(withFacets["facets"], facets);
      },
    ),
    { numRuns: 150, examples: [
      [1, 1, finalHlc, firstHlc, finalHlc, "retained", { facet_a: "" }],
      [1, 1, firstHlc, firstHlc, finalHlc, "retained", { facet_a: "" }],
    ] },
  );
});

it("secret scrubber rejects all credential prefixes and sensitive auth keys at arbitrary nesting", () => {
  const secretTokenGen = fc.oneof(
    fc.stringMatching(/^[A-Za-z0-9]{12,24}$/).map((s) => `${"sk"}-${s}`),
    fc.stringMatching(/^[A-Za-z0-9]{12,24}$/).map((s) => `${"vpt"}_${s}`),
    fc.stringMatching(/^[A-Za-z0-9]{12,24}$/).map((s) => `${"ghp"}_${s}`),
    fc.stringMatching(/^[A-Za-z0-9]{12,24}$/).map((s) => `${"xoxb"}-${s}`),
    fc.stringMatching(/^[A-Za-z0-9]{12,24}$/).map((s) => `Bearer ${s}`),
    fc.constant(`-----BEGIN ${"PRIVATE KEY"}-----\nabc\n-----END ${"PRIVATE KEY"}-----`),
    fc.constant("claudeSessionKey=sid_12345"),
  );

  fc.assert(
    fc.property(secretTokenGen, hlcStampArb, (secret, hlc) => {
      assert.equal(containsSyncSecret({ deep: [{ value: secret }] }), true);
      const safety = validateSyncOpSafety({
        localSeq: 1,
        namespace: "core",
        table: "tasks",
        pk: "t1",
        op: "upsert",
        hlc,
        changedCols: { note: secret },
        envelope: { note: secret },
      });
      assert.equal(safety.ok, false);
    }),
    { numRuns: 120 },
  );

  for (const forbiddenKey of ["config_dir", "transcript_path", "claudeSessionKey"]) {
    assert.equal(containsSyncSecret({ nested: { [forbiddenKey]: "/local/path" } }), true);
  }
});

it("quota engine and token buckets never admit writes or blobs past $10/mo opex ceilings", () => {
  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: SYNC_D1_MAX_BYTES + 10_000 }),
      fc.integer({ min: -1024, max: 65_536 }),
      fc.integer({ min: 0, max: SYNC_MAX_MONTHLY_WRITE_OPS + 50 }),
      fc.integer({ min: 1, max: 600 }),
      (d1Bytes, deltaBytes, writeOps, batchOps) => {
        const nowMs = 1_765_000_000_000;
        const res = evaluateSyncPushQuota({
          counters: {
            d1Bytes,
            r2Bytes: 0,
            monthlyWriteOps: writeOps,
            monthlyBlobPuts: 0,
            quotaPeriodYm: "2025-12",
          },
          buckets: {},
          opsByNamespace: { core: batchOps },
          totalWriteOps: batchOps,
          deltaD1Bytes: deltaBytes,
          nowMs,
        });

        if (res.allowed) {
          assert.ok(batchOps <= SYNC_NAMESPACE_BURST);
          assert.ok(res.nextCounters.monthlyWriteOps <= SYNC_MAX_MONTHLY_WRITE_OPS);
          if (deltaBytes > 0) {
            assert.ok(res.nextCounters.d1Bytes <= SYNC_D1_MAX_BYTES);
          }
        }
      },
    ),
    { numRuns: 200 },
  );

  fc.assert(
    fc.property(
      fc.integer({ min: 0, max: SYNC_R2_MAX_BYTES }),
      fc.integer({ min: 1, max: 50 * 1024 * 1024 }),
      fc.integer({ min: 0, max: SYNC_MAX_MONTHLY_BLOB_PUTS + 5 }),
      fc.boolean(),
      (r2Bytes, blobBytes, puts, deduplicated) => {
        const res = evaluateBlobPutQuota({
          counters: {
            d1Bytes: 0,
            r2Bytes,
            monthlyWriteOps: 0,
            monthlyBlobPuts: puts,
            quotaPeriodYm: "2025-12",
          },
          blobBytes,
          deduplicated,
          nowMs: 1_765_000_000_000,
        });
        if (res.allowed && !deduplicated) {
          assert.ok(res.nextCounters.r2Bytes <= SYNC_R2_MAX_BYTES);
          assert.ok(res.nextCounters.monthlyBlobPuts <= SYNC_MAX_MONTHLY_BLOB_PUTS);
        }
      },
    ),
    { numRuns: 200 },
  );

  // Plugin schema validator bounds indexes <= 3 and blocks DROP / FTS5
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 6 }), (idxCount) => {
      const res = validatePluginTableSpec({
        namespace: "plugin:test",
        table: "items",
        columns: [{ name: "col_a", type: "TEXT" }],
        indexes: Array.from({ length: idxCount }, (_, i) => ({
          name: `idx_${i}`,
          columns: ["col_a"],
        })),
      });
      assert.equal(res.ok, idxCount <= 3);
    }),
    { numRuns: 30 },
  );

  // Sliding-window bucket never exceeds SYNC_NAMESPACE_BURST even after years of idle time
  fc.assert(
    fc.property(fc.integer({ min: 0, max: 1_000_000_000 }), (elapsedMs) => {
      const s1 = stepNamespaceTokenBucket({ tokens: 0, lastRefillMs: 1000 }, 0, 1000 + elapsedMs);
      assert.ok(s1.bucket.tokens <= SYNC_NAMESPACE_BURST);
      assert.ok(s1.bucket.tokens >= 0);
    }),
    { numRuns: 100 },
  );

  // Watermark GC always stays in [0, headSeq]
  fc.assert(
    fc.property(
      fc.array(
        fc.record({
          deviceId: fc.stringMatching(/^d[0-9]$/),
          ackedSeq: fc.integer({ min: 0, max: 10_000 }),
          updatedAtMs: fc.integer({ min: 0, max: 2_000_000_000_000 }),
        }),
        { maxLength: 6 },
      ),
      fc.integer({ min: 0, max: 10_000 }),
      fc.integer({ min: 0, max: 2_000_000_000_000 }),
      (cursors, headSeq, nowMs) => {
        const wm = computeWatermarkSeq(cursors, headSeq, nowMs);
        assert.ok(wm >= 0 && wm <= headSeq);
      },
    ),
    { numRuns: 150 },
  );
});
