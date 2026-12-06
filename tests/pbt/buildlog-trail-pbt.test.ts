import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogPromptEvent, BuildlogTrailCapture, BuildlogTrailReceipt } from "@vaportown/contracts";
import { compileBuildlogDataset } from "../../packages/domain/src/buildlog.js";
import { isBuildlogTrailCapture, summarizeBuildlogTrail } from "../../packages/domain/src/buildlog-trail.js";

const digest = "a".repeat(64);
const event = (id: string): BuildlogPromptEvent => ({ id, sessionKey: "session", timestamp: "", timestampMs: 0, words: 1, chars: 1 });
const evidence = fc.record({ count: fc.integer({ min: 0, max: 10000 }), cost: fc.integer({ min: 0, max: 1000000 }), priced: fc.boolean() });
function capture(rows: readonly BuildlogTrailReceipt[]): BuildlogTrailCapture {
  return { schema: "vapor-trail.buildlog.scoped.v1", basis: "models.dev/2026-12-06/standard-text-v1", eventsSha256: digest, receipts: rows };
}
const attribution = { deliveries: [], verifiedPullRequests: 0, ambiguousPullRequests: 0, unlinkedPullRequests: 0 };

describe("public Trail measurement boundary", () => {
  it("eligible projects without a captured commit do not change a historical snapshot", () => {
    const catalog = [{ id: "vapor-trail", github: "vaportown/vapor-trail", branch: "main", layer: "tooling" as const, role: "Trail", color: "#8d6542" }];
    const chapters = { schemaVersion: 1 as const, meta: { title: "Frozen", subtitle: "", thesis: "", editorialVoice: "", updatedAt: "" }, chapters: [] };
    assert.deepEqual(compileBuildlogDataset(catalog, [], chapters), compileBuildlogDataset([], [], chapters));
  });
  it("rejects overflow across otherwise valid receipts, including input plus output", () => {
    const eventList = [event("one"), event("two")];
    const receipt = { promptId: "one", calls: 1, pricedCalls: 0, microfuel: null, workerCalls: 0, tokenRecords: 1,
      inputTokens: Number.MAX_SAFE_INTEGER, cachedInputTokens: 0, outputTokens: 0, toolCalls: 1, timedTools: 1, toolMs: 0 };
    const second = { ...receipt, promptId: "two", inputTokens: 1 };
    assert.ok(!isBuildlogTrailCapture(capture([receipt, second]), eventList, digest));
    assert.ok(!isBuildlogTrailCapture(capture([{ ...receipt, outputTokens: 1 }]), eventList, digest));
    assert.ok(!isBuildlogTrailCapture(capture([{ ...receipt, inputTokens: 0, toolMs: Number.MAX_SAFE_INTEGER },
      { ...second, toolMs: 1 }]), eventList, digest));
  });
  it("admits an ordered subset, preserves unpriced and zero prices, and counts unlinked work once", () => {
    fc.assert(fc.property(fc.array(evidence, { maxLength: 20 }), items => {
      const events = items.map((_, i) => event("turn" + i));
      const rows = items.map(({ count, cost, priced }, i) => ({
        promptId: events[i]!.id, calls: count, pricedCalls: count && priced ? 1 : 0, microfuel: count && priced ? cost : null,
        workerCalls: 0, tokenRecords: count, inputTokens: count, cachedInputTokens: 0, outputTokens: count,
        toolCalls: count, timedTools: 0, toolMs: 0,
      }));
      const value = capture(rows);
      assert.ok(isBuildlogTrailCapture(value, events, digest));
      const { total, waves } = summarizeBuildlogTrail(value, [], attribution);
      assert.equal(total.exchanges, rows.length);
      assert.equal(total.calls, rows.reduce((sum, row) => sum + row.calls, 0));
      assert.equal(total.microfuel, rows.some(r => r.microfuel !== null) ? rows.reduce((sum, r) => sum + (r.microfuel ?? 0), 0) : null);
      assert.equal(waves.length, rows.length ? 1 : 0);
      if (rows[0]) {
        assert.equal(isBuildlogTrailCapture(capture([rows[0], rows[0]]), events, digest), false);
        assert.equal(isBuildlogTrailCapture(capture([{ ...rows[0], promptId: "outside" }]), events, digest), false);
        for (const key of ["text", "account", "prompt", "model", "toolName", "arguments"]) {
          assert.equal(isBuildlogTrailCapture(capture([Object.assign({}, rows[0], { [key]: "private" })]), events, digest), false);
        }
      }
      assert.equal(isBuildlogTrailCapture(value, events, "b".repeat(64)), false);
    }));
  });
});
