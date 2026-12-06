import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogCommit, BuildlogPromptEvent, BuildlogPullRequest } from "@vaportown/contracts";
import { attributeBuildlogDeliveries, computeMultiMetricSeries, computeOperatorStats } from "@vaportown/domain";

const base = Date.parse("2026-12-04T12:00:00Z");
const sample = fc.array(fc.record({
  minutes: fc.integer({ min: 1, max: 600 }),
  insertions: fc.integer({ min: 0, max: 20_000 }),
  deletions: fc.integer({ min: 0, max: 20_000 }),
}), { minLength: 1, maxLength: 20 }).map(rows => {
  const prs: BuildlogPullRequest[] = rows.map((r, i) => ({
    repo: "vapor", number: i + 1, url: `https://github.com/vaportown/vapor/pull/${i + 1}`,
    createdAt: new Date(base).toISOString(), mergedAt: new Date(base + r.minutes * 60_000).toISOString(),
    mergeCommitSha: (i + 1).toString(16).padStart(40, "0"), insertions: r.insertions, deletions: r.deletions, filesChanged: 1,
  }));
  const commits: BuildlogCommit[] = prs.map(pr => ({
    repo: pr.repo, sha: pr.mergeCommitSha, shortSha: pr.mergeCommitSha.slice(0, 7),
    timestamp: new Date(base - 60_000).toISOString(), timestampMs: base - 60_000, subject: `task (#${pr.number})`, prNumber: pr.number,
    insertions: pr.insertions, deletions: pr.deletions, filesChanged: 1, commitUrl: `${pr.url}/commits`,
  }));
  const prompts: BuildlogPromptEvent[] = [0, 1, 2].flatMap(group => {
    const owned = prs.filter((_, i) => i % 3 === group);
    if (!owned.length) return [];
    return [{ id: `p${group}`, sessionKey: `s${group}`, timestamp: new Date(base).toISOString(), timestampMs: base,
      words: 10, chars: 50, observedEndMs: base + 601 * 60_000,
      reportedPullRequests: owned.map(pr => ({ repo: pr.repo, number: pr.number, observedAtMs: Date.parse(pr.mergedAt) })),
    }];
  });
  return { prs, commits, prompts };
});

describe("buildlog attribution invariants", () => {
  it("assigns daily buckets to the event's calendar date at any fixed UTC offset", () => {
    fc.assert(fc.property(sample, fc.integer({ min: -720, max: 840 }), ({ commits }, offset) => {
      const series = computeMultiMetricSeries(commits, [], 1440, offset);
      for (const c of commits) {
        const localDay = new Date(c.timestampMs + offset * 60_000).toISOString().slice(0, 10);
        const bucket = series.find(p => c.timestampMs >= p.startMs && c.timestampMs < p.endMs);
        assert.equal(bucket?.label, localDay);
        assert.equal((bucket!.startMs + offset * 60_000) % 86_400_000, 0);
      }
      assert.equal(series.reduce((sum, p) => sum + p.commits, 0), commits.length);
    }), { numRuns: 100 });
  });

  it("conserves PRs and diff volume, independent of input order and duplicate receipts", () => {
    fc.assert(fc.property(sample, ({ prs, commits, prompts }) => {
      const result = attributeBuildlogDeliveries(commits, prompts, prs);
      assert.equal(result.deliveries.length, prs.length);
      assert.equal(new Set(result.deliveries.map(d => d.pullRequest.number)).size, prs.length);
      assert.deepEqual(attributeBuildlogDeliveries([...commits].reverse(), [...prompts].reverse(), [...prs, ...prs].reverse()), result);
      const stats = computeOperatorStats(commits, prompts, prs);
      const volume = prs.reduce((sum, p) => sum + p.insertions + p.deletions, 0);
      assert.ok(Math.abs(stats.avgLinesPerShippingPrompt! * stats.shippingPromptsCount - volume) < 1e-8);
      const latencies = result.deliveries.map(d => d.minutesToMerge);
      assert.ok(stats.medianPromptToMergeMin! >= Math.min(...latencies));
      assert.ok(stats.p90PromptToMergeMin! <= Math.max(...latencies));
    }), { numRuns: 100 });
  });

  it("never assigns a PR twice and partitions verified coverage under ambiguity", () => {
    fc.assert(fc.property(sample, ({ prs, commits, prompts }) => {
      const duplicate = { ...prompts[0]!, id: "ambiguous", sessionKey: "another-session" };
      const result = attributeBuildlogDeliveries(commits, [...prompts, duplicate], prs);
      assert.ok(result.ambiguousPullRequests > 0);
      assert.equal(result.deliveries.length + result.unlinkedPullRequests + result.ambiguousPullRequests, result.verifiedPullRequests);
      const affected = new Set(duplicate.reportedPullRequests!.map(r => r.number));
      assert.ok(result.deliveries.every(d => !affected.has(d.pullRequest.number)));
    }), { numRuns: 100 });
  });
});
