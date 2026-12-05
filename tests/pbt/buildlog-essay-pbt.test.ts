import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogCommit, BuildlogPullRequest, BuildlogSeriesPoint } from "@vaportown/contracts";
import {
  analyzeBuildlogEssay,
  busiestBuildlogWindow,
  buildBuildlogDeliveryTrace,
  clampBuildlogWindow,
  scrubBuildlogDeliveryTrace,
  selectBuildlogEssayProvider,
  summarizeBuildlogDistribution,
} from "../../packages/domain/src/buildlog-essay.js";
import type { BuildlogEssayEvent } from "../../packages/domain/src/buildlog-essay.js";

const base = Date.parse("2026-12-04T12:00:00Z");
const sample = fc.array(fc.record({
  provider: fc.constantFrom("antigravity" as const, "codex" as const),
  minutes: fc.integer({ min: 1, max: 600 }),
  insertions: fc.integer({ min: 0, max: 20_000 }),
  deletions: fc.integer({ min: 0, max: 20_000 }),
}), { minLength: 1, maxLength: 24 }).map(rows => {
  const prs: BuildlogPullRequest[] = rows.map((row, index) => ({
    repo: "vapor", number: index + 1, url: `https://github.com/vaportown/vapor/pull/${index + 1}`,
    createdAt: new Date(base).toISOString(), mergedAt: new Date(base + row.minutes * 60_000).toISOString(),
    mergeCommitSha: (index + 1).toString(16).padStart(40, "0"), insertions: row.insertions, deletions: row.deletions, filesChanged: 1,
  }));
  const commits: BuildlogCommit[] = prs.map(pr => ({
    repo: pr.repo, sha: pr.mergeCommitSha, shortSha: pr.mergeCommitSha.slice(0, 7), timestamp: new Date(base - 60_000).toISOString(),
    timestampMs: base - 60_000, subject: `Ship (#${pr.number})`, prNumber: pr.number,
    insertions: pr.insertions, deletions: pr.deletions, filesChanged: 1, commitUrl: `${pr.url}/commits`,
  }));
  const events: BuildlogEssayEvent[] = (["antigravity", "codex"] as const).flatMap(provider => {
    const owned = prs.filter((_, index) => rows[index]!.provider === provider);
    if (!owned.length) return [];
    return [{ id: `${provider}:prompt`, provider, sessionKey: "local-shared-key", timestamp: new Date(base).toISOString(),
      timestampMs: base, observedEndMs: base + 602 * 60_000, words: 20, chars: 100, toolCalls: 10,
      reportedPullRequests: owned.map(pr => ({ repo: pr.repo, number: pr.number, observedAtMs: Date.parse(pr.mergedAt) + 60_000 })) }];
  });
  return { prs, commits, events };
});

describe("visual essay evidence properties", () => {
  it("preserves quantile ordering, finite samples and input-order independence", () => {
    fc.assert(fc.property(fc.array(fc.double({ min: -1_000_000, max: 1_000_000, noNaN: true, noDefaultInfinity: true }), { maxLength: 40 }), values => {
      const summary = summarizeBuildlogDistribution(values);
      assert.deepEqual(summary, summarizeBuildlogDistribution([...values].reverse()));
      assert.equal(summary.count, values.length);
      if (!values.length) { assert.equal(summary.median, null); return; }
      const ordered = [summary.min!, summary.q25!, summary.median!, summary.q75!, summary.p90!, summary.max!];
      assert.ok(ordered.every(Number.isFinite));
      for (let index = 1; index < ordered.length; index++) assert.ok(ordered[index]! >= ordered[index - 1]! - 1e-8);
      assert.ok(summary.mean! >= summary.min! - 1e-8 && summary.mean! <= summary.max! + 1e-8);
    }), { numRuns: 150, examples: [[[0, -0]]] });
  });

  it("conserves PRs and prompt-grouped changes across source rows and mirrored events", () => {
    fc.assert(fc.property(sample, ({ prs, commits, events }) => {
      const analysis = analyzeBuildlogEssay(commits, [...events, ...events], prs);
      assert.equal(analysis.totals.prompts, events.length);
      assert.equal(analysis.totals.mergedPRs, prs.length);
      assert.equal(analysis.totals.linkedPrompts, events.length);
      assert.equal(analysis.providers.reduce((sum, provider) => sum + provider.prompts, 0), events.length);
      assert.equal(analysis.providers.reduce((sum, provider) => sum + provider.mergedPRs, 0), prs.length);
      assert.equal(analysis.linkedOutcomes.reduce((sum, outcome) => sum + outcome.changedLines!, 0), prs.reduce((sum, pr) => sum + pr.insertions + pr.deletions, 0));
      const claude = selectBuildlogEssayProvider(analysis, "claude");
      assert.equal(claude.summary.prompts, 0);
      assert.equal(claude.summary.latencyMinutes.median, null);
      assert.deepEqual(claude.deliveries, []);
      assert.equal(claude.globalCoverage, analysis.attribution);
      assert.equal(analysis.sharedDomains.latencyMinutes[1], Math.max(...analysis.deliveries.map(delivery => delivery.minutesToMerge)));
    }), { numRuns: 100 });
  });

  it("cannot recover a globally ambiguous PR by selecting one of its sources", () => {
    fc.assert(fc.property(sample, ({ prs, commits, events }) => {
      const original = events[0]!;
      const duplicate: BuildlogEssayEvent = { ...original, provider: original.provider === "codex" ? "antigravity" : "codex", id: "another-source:duplicate" };
      const analysis = analyzeBuildlogEssay(commits, [...events, duplicate], prs);
      const blocked = new Set(original.reportedPullRequests!.map(report => report.number));
      assert.equal(analysis.attribution.ambiguousPullRequests, blocked.size);
      assert.equal(analysis.deliveries.length + analysis.attribution.ambiguousPullRequests + analysis.attribution.unlinkedPullRequests, analysis.attribution.verifiedPullRequests);
      for (const provider of [null, "antigravity", "codex", "claude"] as const) {
        assert.ok(selectBuildlogEssayProvider(analysis, provider).deliveries.every(delivery => !blocked.has(delivery.pullRequest.number)));
      }
    }), { numRuns: 100 });
  });

  it("scrubs monotonically between actual observed timestamps", () => {
    fc.assert(fc.property(sample, fc.double({ min: -1, max: 2, noNaN: true, noDefaultInfinity: true }), fc.double({ min: -1, max: 2, noNaN: true, noDefaultInfinity: true }), ({ prs, commits, events }, first, second) => {
      const analysis = analyzeBuildlogEssay(commits, events, prs);
      for (const delivery of analysis.deliveries) {
        const trace = buildBuildlogDeliveryTrace(delivery.prompt, delivery)!;
        const low = scrubBuildlogDeliveryTrace(trace, Math.min(first, second));
        const high = scrubBuildlogDeliveryTrace(trace, Math.max(first, second));
        assert.ok(low.timestampMs >= trace.startMs && high.timestampMs <= trace.endMs);
        assert.ok(low.timestampMs <= high.timestampMs);
        assert.ok(low.reached.length <= high.reached.length);
        assert.ok(trace.stages.every(stage => stage.position >= 0 && stage.position <= 1));
        for (let index = 1; index < trace.stages.length; index++) assert.ok(trace.stages[index]!.timestampMs >= trace.stages[index - 1]!.timestampMs);
      }
    }), { numRuns: 100 });
  });

  it("keeps reversible focus intervals bounded, nonempty and idempotent", () => {
    fc.assert(fc.property(fc.integer({ min: 1, max: 10_000 }), fc.integer({ min: -20_000, max: 20_000 }), fc.integer({ min: -20_000, max: 20_000 }), fc.integer({ min: 1, max: 20_000 }), (length, first, second, minimum) => {
      const bounds = { startMs: 0, endMs: length };
      const window = clampBuildlogWindow(bounds, { startMs: first, endMs: second }, minimum)!;
      assert.ok(window.startMs >= 0 && window.endMs <= length);
      assert.ok(window.endMs - window.startMs >= Math.min(length, minimum));
      assert.deepEqual(clampBuildlogWindow(bounds, window, minimum), window);
    }), { numRuns: 150 });
  });

  it("finds the exact highest whole-bucket window while retaining zero buckets", () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 0, max: 1000 }), { minLength: 1, maxLength: 40 }), fc.integer({ min: 1, max: 60 }), fc.integer({ min: 1, max: 120 }), (values, grain, minutes) => {
      const series: BuildlogSeriesPoint[] = values.map((insertions, index) => ({
        startMs: base + index * grain * 60_000, endMs: base + (index + 1) * grain * 60_000, label: String(index),
        insertions, deletions: 0, commits: 0, cumulativeInsertions: 0, cumulativeCommits: 0, prompts: 0, promptWords: 0, activeSessions: 0,
      }));
      const peak = busiestBuildlogWindow([...series].reverse(), minutes)!;
      const count = Math.min(values.length, Math.ceil(minutes / grain));
      const scores = values.slice(0, values.length - count + 1).map((_, index) => values.slice(index, index + count).reduce((sum, value) => sum + value, 0));
      const best = Math.max(...scores), start = scores.indexOf(best);
      assert.equal(peak.score, best);
      assert.deepEqual(peak.buckets, series.slice(start, start + count));
      assert.equal(peak.actualMinutes, count * grain);
    }), { numRuns: 150 });
  });
});
