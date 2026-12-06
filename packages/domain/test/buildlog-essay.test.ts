import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BuildlogCommit, BuildlogPullRequest, BuildlogSeriesPoint } from "@vaportown/contracts";
import {
  analyzeBuildlogEssay,
  busiestBuildlogWindow,
  buildBuildlogDeliveryTrace,
  clampBuildlogWindow,
  createBuildlogEssayAnalysis,
  scrubBuildlogDeliveryTrace,
  selectBuildlogEssayProvider,
  summarizeBuildlogDistribution,
} from "../src/buildlog-essay.js";
import type { BuildlogEssayEvent, BuildlogEssayProvider } from "../src/buildlog-essay.js";

const base = Date.parse("2026-12-04T12:00:00Z");
const at = (minutes: number) => new Date(base + minutes * 60_000).toISOString();
function receipt(number: number, minutes: number, insertions: number, deletions: number): BuildlogPullRequest {
  return { repo: "vapor", number, url: `https://github.com/vaportown/vapor/pull/${number}`, createdAt: at(1), mergedAt: at(minutes),
    mergeCommitSha: number.toString(16).padStart(40, "0"), insertions, deletions, filesChanged: 2 };
}
function commit(pr: BuildlogPullRequest): BuildlogCommit {
  return { repo: pr.repo, sha: pr.mergeCommitSha, shortSha: pr.mergeCommitSha.slice(0, 7), timestamp: at(-5), timestampMs: base - 300_000,
    subject: `Task (#${pr.number})`, prNumber: pr.number, insertions: pr.insertions, deletions: pr.deletions,
    filesChanged: pr.filesChanged, commitUrl: `https://github.com/vaportown/vapor/commit/${pr.mergeCommitSha}` };
}
function event(provider: BuildlogEssayProvider, prs: readonly BuildlogPullRequest[], words: number): BuildlogEssayEvent {
  return { id: `${provider}:prompt`, provider, sessionKey: "same-local-key", timestamp: at(0), timestampMs: base,
    observedEndMs: base + 40 * 60_000, words, chars: words * 5, toolCalls: 4,
    reportedPullRequests: prs.map(pr => ({ repo: pr.repo, number: pr.number, observedAtMs: Date.parse(pr.mergedAt) + 60_000 })) };
}
function fixture() {
  const prs = [receipt(1, 10, 100, 20), receipt(2, 30, 200, 30), receipt(3, 20, 300, 40), receipt(4, 15, 999, 1)];
  const events = [event("antigravity", [prs[0]!, prs[1]!, prs[3]!], 12), event("codex", [prs[2]!, prs[3]!], 24)];
  return { prs, events, analysis: analyzeBuildlogEssay(prs.map(commit), events, prs) };
}
function bucket(index: number, insertions: number, minutes = 15): BuildlogSeriesPoint {
  return { startMs: base + index * minutes * 60_000, endMs: base + (index + 1) * minutes * 60_000,
    label: String(index), insertions, deletions: 0, commits: insertions > 0 ? 1 : 0,
    cumulativeInsertions: 0, cumulativeCommits: 0, prompts: 0, promptWords: 0, activeSessions: 0 };
}

describe("buildlog visual essay analysis", () => {
  it("shows distribution shape with interpolated quantiles and no fabricated empty measurement", () => {
    assert.deepEqual(summarizeBuildlogDistribution([30, 10, Number.NaN, Number.POSITIVE_INFINITY]), {
      count: 2, min: 10, q25: 15, median: 20, q75: 25, p90: 28, max: 30, mean: 20,
    });
    assert.deepEqual(summarizeBuildlogDistribution([]), {
      count: 0, min: null, q25: null, median: null, q75: null, p90: null, max: null, mean: null,
    });
    const extreme = summarizeBuildlogDistribution([-Number.MAX_VALUE, Number.MAX_VALUE]);
    assert.equal(extreme.median, 0);
    assert.equal(extreme.mean, 0);
    assert.ok(Number.isFinite(extreme.q25));
  });

  it("attributes globally before source selection, preserving cross-provider ambiguity", () => {
    const { analysis } = fixture();
    assert.equal(analysis.attribution.verifiedPullRequests, 4);
    assert.equal(analysis.attribution.ambiguousPullRequests, 1);
    assert.equal(analysis.deliveries.length, 3);
    const agy = selectBuildlogEssayProvider(analysis, "antigravity");
    const codex = selectBuildlogEssayProvider(analysis, "codex");
    assert.deepEqual(agy.deliveries.map(delivery => delivery.pullRequest.number), [1, 2]);
    assert.deepEqual(codex.deliveries.map(delivery => delivery.pullRequest.number), [3]);
    assert.equal(agy.globalCoverage, analysis.attribution);
    assert.equal(codex.globalCoverage.ambiguousPullRequests, 1);
    assert.equal(analysis.totals.sessions, 2, "Same local session key cannot combine different sources.");
  });

  it("groups changes once per linked prompt while keeping latency per delivered PR", () => {
    const { analysis } = fixture();
    assert.equal(analysis.totals.mergedPRs, 3);
    assert.equal(analysis.totals.linkedPrompts, 2);
    assert.equal(analysis.totals.latencyMinutes.median, 20);
    assert.equal(analysis.totals.changedLines.median, 345);
    assert.equal(analysis.linkedOutcomes[0]!.changedLines, 350);
    assert.equal(analysis.linkedOutcomes[0]!.lastMergeMinutes, 30);
    assert.equal(analysis.totals.words, 36);
    assert.equal(analysis.totals.toolCalls, 8);
  });

  it("keeps Claude empty with shared axes and leaves unlinked prompt outcomes unknown", () => {
    const { analysis, events } = fixture();
    const empty = selectBuildlogEssayProvider(analysis, "claude");
    assert.equal(empty.summary.prompts, 0);
    assert.equal(empty.summary.latencyMinutes.median, null);
    assert.equal(empty.summary.changedLines.count, 0);
    assert.deepEqual(empty.outcomes, []);
    assert.deepEqual(analysis.sharedDomains.latencyMinutes, [0, 30]);
    assert.equal(analysis.providers.find(provider => provider.provider === "claude")!.sampleState, "empty");
    const unmatched = createBuildlogEssayAnalysis([{ ...events[0]!, reportedPullRequests: [] }], {
      deliveries: [], verifiedPullRequests: 4, ambiguousPullRequests: 0, unlinkedPullRequests: 4,
    });
    assert.equal(unmatched.outcomes[0]!.changedLines, null);
    assert.equal(unmatched.totals.changedLines.count, 0);
  });

  it("treats legacy provider-less events as Antigravity and ignores mirrored event duplicates", () => {
    const { events } = fixture();
    const { provider: _provider, ...legacy } = events[0]!;
    const analysis = createBuildlogEssayAnalysis([legacy, legacy], { deliveries: [], verifiedPullRequests: 0, ambiguousPullRequests: 0, unlinkedPullRequests: 0 });
    assert.equal(analysis.totals.prompts, 1);
    assert.equal(analysis.providers[0]!.prompts, 1);
    assert.equal(analysis.outcomes[0]!.provider, "antigravity");
  });

  it("scrubs actual observation landmarks without inventing intermediate activity", () => {
    const { analysis } = fixture();
    const delivery = analysis.deliveries.find(value => value.pullRequest.number === 1)!;
    const trace = buildBuildlogDeliveryTrace(delivery.prompt, delivery)!;
    assert.deepEqual(trace.stages.map(stage => [stage.phase, stage.timestampMs]), [
      ["prompt", base], ["merge", base + 10 * 60_000], ["report", base + 11 * 60_000], ["observed-end", base + 40 * 60_000],
    ]);
    assert.equal(scrubBuildlogDeliveryTrace(trace, 0).phase, "prompt");
    assert.equal(scrubBuildlogDeliveryTrace(trace, 0.25).phase, "merge");
    assert.equal(scrubBuildlogDeliveryTrace(trace, 0.5).phase, "report");
    assert.equal(scrubBuildlogDeliveryTrace(trace, 1).phase, "observed-end");
    assert.equal(scrubBuildlogDeliveryTrace(trace, 2).timestampMs, trace.endMs);
    assert.equal(trace.toolCalls, 4);
    assert.equal(buildBuildlogDeliveryTrace({ ...delivery.prompt, observedEndMs: undefined }, delivery), null);
    assert.equal(buildBuildlogDeliveryTrace({ ...delivery.prompt, reportedPullRequests: [] }, delivery), null);
    assert.equal(buildBuildlogDeliveryTrace({ ...delivery.prompt, id: "another-prompt" }, delivery), null);
  });

  it("handles zero-duration observations without a fictional time spread", () => {
    const pr = { ...receipt(1, 1, 0, 0), createdAt: at(0), mergedAt: at(0) };
    const prompt = { ...event("codex", [], 1), observedEndMs: base,
      reportedPullRequests: [{ repo: "vapor", number: 1, observedAtMs: base }] };
    const delivery = { promptId: prompt.id, sessionKey: prompt.sessionKey, promptTimestamp: prompt.timestamp,
      promptWords: prompt.words, pullRequest: pr, minutesToMerge: 0 };
    const trace = buildBuildlogDeliveryTrace(prompt, delivery)!;
    assert.equal(trace.durationMs, 0);
    assert.ok(trace.stages.every(stage => stage.position === 0));
    assert.equal(scrubBuildlogDeliveryTrace(trace, 1).elapsedMinutes, 0);
  });

  it("finds a complete busiest hour and preserves its quiet buckets", () => {
    const series = [0, 0, 1, 0, 0, 5, 0, 7].map((value, index) => bucket(index, value));
    const peak = busiestBuildlogWindow(series)!;
    assert.equal(peak.startMs, base + 60 * 60_000);
    assert.equal(peak.endMs, base + 120 * 60_000);
    assert.equal(peak.actualMinutes, 60);
    assert.equal(peak.score, 12);
    assert.deepEqual(peak.buckets.map(value => value.insertions), [0, 5, 0, 7]);
    const daily = busiestBuildlogWindow([bucket(0, 12, 1440)])!;
    assert.equal(daily.actualMinutes, 1440, "Daily evidence cannot identify a particular busy hour.");
    assert.equal(busiestBuildlogWindow([]), null);
  });

  it("clamps reversed and out-of-range selections while retaining a minimum visible interval", () => {
    const bounds = { startMs: 0, endMs: 100 };
    assert.deepEqual(clampBuildlogWindow(bounds, { startMs: 200, endMs: 150 }, 20), { startMs: 80, endMs: 100 });
    assert.deepEqual(clampBuildlogWindow(bounds, { startMs: 90, endMs: -20 }, 20), { startMs: 0, endMs: 90 });
    assert.deepEqual(clampBuildlogWindow(bounds, { startMs: 10, endMs: 20 }, 200), bounds);
    assert.deepEqual(clampBuildlogWindow(bounds, { startMs: Number.NaN, endMs: 20 }), bounds);
    assert.equal(clampBuildlogWindow({ startMs: Number.NaN, endMs: 0 }, bounds), null);
  });
});
