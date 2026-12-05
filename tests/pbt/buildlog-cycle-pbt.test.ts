import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogDelivery, BuildlogPromptEvent } from "@vaportown/contracts";
import { analyzeBuildlogCycles, createBuildlogEssayAnalysis } from "../../packages/domain/src/index.js";

const minute = 60_000;
const epoch = Date.parse("2026-12-04T12:00:00Z");
const at = (m: number) => new Date(epoch + m * minute).toISOString();
function prompt(id: string, request: number, sessionKey = "parent"): BuildlogPromptEvent {
  return { id, timestamp: at(request), timestampMs: Date.parse(at(request)), sessionKey, words: 1, chars: 2 };
}
function delivery(p: BuildlogPromptEvent, n: number, open: number, merge: number): BuildlogDelivery {
  return { promptId: p.id, sessionKey: p.sessionKey, promptTimestamp: p.timestamp, promptWords: p.words,
    minutesToMerge: (Date.parse(at(merge)) - p.timestampMs) / minute, pullRequest: {
      repo: "fixture", number: n, createdAt: at(open), mergedAt: at(merge), url: `https://github.com/example/fixture/pull/${n}`,
      mergeCommitSha: String(n).padStart(40, "0"), insertions: 7, deletions: 3, filesChanged: 1,
    } };
}
const report = (n: number, m: number) => ({ repo: "fixture", number: n, observedAtMs: Date.parse(at(m)) });
function analyze(events: BuildlogPromptEvent[], deliveries: BuildlogDelivery[]) {
  return analyzeBuildlogCycles(createBuildlogEssayAnalysis(events, { deliveries, verifiedPullRequests: deliveries.length,
    ambiguousPullRequests: 0, unlinkedPullRequests: 0 }));
}

describe("observed development cycle", () => {
  it("keeps per-PR legs on a common cohort; counts a multi-PR turn's final reported delivery once", () => {
    const start = { ...prompt("a", 10), observedEndMs: Date.parse(at(41)),
      reportedPullRequests: [report(1, 15), report(1, 28), report(1, 30), report(2, 40)] };
    const d = analyze([prompt("other", 23, "different-parent"), prompt("next", 45), start],
      [delivery(start, 1, 11, 20), delivery(start, 2, 8, 35)]);
    assert.equal(d.traces.length, 2);
    assert.equal(d.stages.requestToOpen.count, 1);
    assert.equal(d.alreadyOpen, 1);
    assert.equal(d.traces[1]!.openMs - d.traces[1]!.requestMs, -2 * minute);
    assert.equal(d.stages.requestToReport.median, 18);
    assert.equal(d.longestStageCounts.openToMerge, 1);
    assert.equal(d.feedback.reportToNext.median, 5);
    assert.equal(d.feedback.requestToNext.median, 35);
    assert.equal(d.feedbackPairs, 1);
    assert.equal(d.rounds[0]!.lastReportMs, Date.parse(at(40)));
  });

  it("keeps missing reports, open-before-request, overlap and missing next request distinct", () => {
    const visible = { ...prompt("visible", 0), observedEndMs: Date.parse(at(25)), reportedPullRequests: [report(1, 20)] };
    const incomplete = { ...prompt("partial", 10), observedEndMs: Date.parse(at(20)), reportedPullRequests: [report(2, 16)] };
    const end = { ...prompt("last", 50), observedEndMs: Date.parse(at(55)), reportedPullRequests: [report(4, 53)] };
    const d = analyze([end, incomplete, visible, { ...prompt("unrelated", 70), provider: "codex" }],
      [delivery(visible, 1, 5, 10), delivery(incomplete, 2, 12, 15), delivery(incomplete, 3, 14, 18), delivery(end, 4, 51, 52)]);
    assert.equal(d.incomplete, 1);
    assert.equal(d.incompleteTurns, 1);
    assert.equal(d.overlappingTurns, 1);
    assert.equal(d.noNextTurns, 1);
    assert.equal(d.longestStageCounts.tied, 1);
    assert.equal(d.linkedTurns, 3);
    assert.equal(d.feedback.reportToNext.median, null);
  });

  it("conserves stage duration, populations and the sign of pre-existing PRs", () => {
    fc.assert(fc.property(fc.record({ start: fc.integer({ min: -5, max: 20 }), filed: fc.integer({ min: 0, max: 20 }),
      reported: fc.integer({ min: 0, max: 20 }), next: fc.integer({ min: 0, max: 60 }) }), x => {
      const merged = Math.max(0, x.start) + x.filed;
      const returned = merged + x.reported;
      const event = { ...prompt("start", 100), observedEndMs: Date.parse(at(100 + returned)),
        reportedPullRequests: [report(1, 100 + returned), report(1, 100 + returned)] };
      const d = analyze([event, prompt("next", 100 + x.next + 1)], [delivery(event, 1, 100 + x.start, 100 + merged)]);
      const t = d.traces[0]!;
      assert.equal(t.reportMs - t.requestMs, (t.openMs - t.requestMs) + (t.mergeMs - t.openMs) + (t.reportMs - t.mergeMs));
      assert.equal(d.alreadyOpen, Number(x.start < 0));
      assert.equal(d.stages.requestToOpen.count + d.alreadyOpen + d.incomplete, 1);
      assert.equal(Object.values(d.longestStageCounts).reduce((a,b) => a+b), d.stages.requestToOpen.count);
      assert.equal(d.feedbackPairs + d.overlappingTurns + d.incompleteTurns + d.noNextTurns, d.linkedTurns);
      assert.equal(d.feedback.reportToNext.median, x.next + 1 < returned ? null : x.next + 1 - returned);
    }), { numRuns: 200 });
  });
});
