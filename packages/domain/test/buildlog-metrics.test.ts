import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BuildlogCommit, BuildlogPromptEvent, BuildlogPullRequest } from "@vaportown/contracts";
import { attributeBuildlogDeliveries, computeMultiMetricSeries, computeOperatorStats } from "../src/buildlog.js";

const base = Date.parse("2026-12-04T12:00:00Z");
const iso = (minutes: number) => new Date(base + minutes * 60_000).toISOString();
function receipt(number = 1, mergedMinutes = 10): BuildlogPullRequest {
  return { repo: "vapor", number, url: `https://github.com/vaportown/vapor/pull/${number}`,
    createdAt: iso(1), mergedAt: iso(mergedMinutes), mergeCommitSha: String(number).padStart(40, "a"),
    insertions: 100, deletions: 20, filesChanged: 3 };
}
function commit(pr: BuildlogPullRequest): BuildlogCommit {
  return { repo: pr.repo, sha: pr.mergeCommitSha, shortSha: pr.mergeCommitSha.slice(0, 7),
    timestamp: iso(-10), timestampMs: base - 600_000, subject: `Task (#${pr.number})`, prNumber: pr.number,
    filesChanged: pr.filesChanged, insertions: pr.insertions, deletions: pr.deletions,
    commitUrl: `https://github.com/vaportown/${pr.repo}/commit/${pr.mergeCommitSha}`, prUrl: pr.url };
}
function prompt(prs: readonly BuildlogPullRequest[], changes: Partial<BuildlogPromptEvent> = {}): BuildlogPromptEvent {
  return { id: "one", sessionKey: "session-one", timestamp: iso(0), timestampMs: base,
    words: 10, chars: 50, observedEndMs: base + 3_600_000, turnDurationSec: 3600, toolCalls: 4,
    reportedPullRequests: prs.map(pr => ({ repo: pr.repo, number: pr.number, observedAtMs: Date.parse(pr.mergedAt) + 1000 })),
    ...changes };
}

describe("buildlog delivery evidence and descriptive metrics", () => {
  it("groups daily volume at local midnight across UTC midnight, preserving local day labels", () => {
    const example = commit(receipt());
    const commits = ["2026-12-04T19:59:59-04:00", "2026-12-04T20:00:00-04:00", "2026-12-04T23:59:59-04:00", "2026-12-05T00:00:00-04:00"].map(
      (timestamp, i) => ({ ...example, sha: String(i).padStart(40, "a"), timestamp, timestampMs: Date.parse(timestamp) }),
    );
    const series = computeMultiMetricSeries(commits, [], 1440, -240);
    assert.deepEqual(series.map(p => [p.label, p.commits]), [["2026-12-04", 3], ["2026-12-05", 1]]);
    assert.equal(series[0]!.startMs, Date.parse("2026-12-04T00:00:00-04:00"));
  });

  it("uses actual GitHub merge time even when the commit author time predates the prompt", () => {
    const pr = receipt();
    const result = attributeBuildlogDeliveries([commit(pr)], [prompt([pr])], [pr]);
    assert.equal(result.deliveries.length, 1);
    assert.equal(result.deliveries[0]!.minutesToMerge, 10);
  });

  it("excludes ambiguous cross-session attribution and deduplicates reports within a turn", () => {
    const pr = receipt(), first = prompt([pr, pr]);
    assert.equal(attributeBuildlogDeliveries([commit(pr)], [first], [pr, pr]).deliveries.length, 1);
    const result = attributeBuildlogDeliveries([commit(pr)], [first, prompt([pr], { id: "two", sessionKey: "session-two" })], [pr]);
    assert.equal(result.ambiguousPullRequests, 1);
    assert.equal(result.deliveries.length, 0);
  });

  it("leaves historical mentions, reports before merge, unknown commits and missing evidence unlinked", () => {
    const pr = receipt();
    const reports = [
      prompt([pr], { timestampMs: base + 11 * 60_000, timestamp: iso(11) }),
      prompt([pr], { reportedPullRequests: [{ repo: pr.repo, number: 1, observedAtMs: base + 5 * 60_000 }] }),
      prompt([pr], { observedEndMs: base + 9 * 60_000 }),
      prompt([]),
    ];
    for (const p of reports) {
      const result = attributeBuildlogDeliveries([commit(pr)], [p], [pr]);
      assert.equal(result.deliveries.length, 0);
      assert.equal(result.unlinkedPullRequests, 1);
    }
    assert.equal(attributeBuildlogDeliveries([], [prompt([pr])], [pr]).verifiedPullRequests, 0);
    assert.equal(attributeBuildlogDeliveries([commit(pr)], [prompt([pr])], [{ ...pr, mergedAt: "invalid" }]).verifiedPullRequests, 0);
    assert.equal(attributeBuildlogDeliveries([commit(pr)], [prompt([pr])], [{ ...pr, createdAt: iso(20) }]).verifiedPullRequests, 0);
  });

  it("groups multiple delivered PR diffs once per prompt, with interpolated percentiles", () => {
    const prs = [receipt(1, 10), receipt(2, 30)];
    const stats = computeOperatorStats(prs.map(commit), [prompt(prs)], prs);
    assert.equal(stats.matchedMergesCount, 2);
    assert.equal(stats.shippingPromptsCount, 1);
    assert.equal(stats.medianLinesPerShippingPrompt, 240);
    assert.equal(stats.avgLinesPerShippingPrompt, 240);
    assert.equal(stats.medianPromptToMergeMin, 20);
    assert.equal(stats.p25PromptToMergeMin, 15);
    assert.equal(stats.p75PromptToMergeMin, 25);
    assert.equal(stats.p90PromptToMergeMin, 28);
    assert.equal(stats.maxSinglePromptWords, 10);
  });

  it("preserves slow deliveries, elapsed session gaps and explicit zero duration", () => {
    const pr = receipt(1, 180);
    const first = prompt([pr], { observedEndMs: base + 200 * 60_000, turnDurationSec: 12_000 });
    const second = prompt([], { id: "two", timestamp: iso(210), timestampMs: base + 210 * 60_000,
      observedEndMs: base + 240 * 60_000, turnDurationSec: 0, words: 30 });
    const stats = computeOperatorStats([commit(pr)], [first, second], [pr]);
    assert.equal(stats.medianPromptToMergeMin, 180);
    assert.equal(stats.avgSessionMinutes, 240);
    assert.equal(stats.avgPromptWords, 20);
    assert.equal(stats.medianWords, 20);
    assert.equal(stats.medianTurnCookSec, 6000);
    assert.equal(stats.observedTurns, 2);
    assert.equal(stats.avgToolCallsPerPrompt, 4);
  });

  it("represents unavailable timing and delivery metrics as null", () => {
    const stats = computeOperatorStats([], []);
    assert.equal(stats.medianPromptToMergeMin, null);
    assert.equal(stats.medianLinesPerShippingPrompt, null);
    assert.equal(stats.medianTurnCookSec, null);
    assert.equal(stats.avgSessionMinutes, null);
    assert.equal(stats.maxSinglePromptLines, null);
    assert.equal(stats.matchedMergesCount, 0);
    for (const value of Object.values(stats)) if (typeof value === "number") assert.ok(Number.isFinite(value));
  });
});
