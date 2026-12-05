import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogCommit } from "@vaportown/contracts";
import {
  commitKey,
  computeMultiMetricSeries,
  computeVelocityBuckets,
  mergeCommitCache,
  mergePromptCache,
} from "@vaportown/domain";

const hexShaArb = fc.stringMatching(/^[0-9a-f]{40}$/);
const repoArb = fc.constantFrom("vapor", "vaportown", "vapor-mac", "vapor-browser");

const commitArb: fc.Arbitrary<BuildlogCommit> = fc
  .record({
    repo: repoArb,
    sha: hexShaArb,
    timestampMs: fc.integer({
      min: Date.parse("2026-12-04T12:00:00Z"),
      max: Date.parse("2026-12-04T20:00:00Z"),
    }),
    subject: fc.string({ minLength: 1, maxLength: 80 }),
    filesChanged: fc.integer({ min: 0, max: 50 }),
    insertions: fc.integer({ min: 0, max: 5000 }),
    deletions: fc.integer({ min: 0, max: 5000 }),
  })
  .map((c) => ({
    ...c,
    shortSha: c.sha.slice(0, 7),
    timestamp: new Date(c.timestampMs).toISOString(),
    commitUrl: `https://github.com/vaportown/${c.repo}/commit/${c.sha}`,
  }));

describe("buildlog pure boundary properties", () => {
  it("mergeCommitCache is idempotent, monotonic, unique, and chronologically sorted", () => {
    fc.assert(
      fc.property(
        fc.array(commitArb, { maxLength: 30 }),
        fc.array(commitArb, { maxLength: 30 }),
        (existing, incoming) => {
          const once = mergeCommitCache(existing, incoming);
          const twice = mergeCommitCache(once, incoming);

          assert.deepEqual(once, twice);

          const keys = new Set(once.map((c) => commitKey(c.repo, c.sha)));
          assert.equal(keys.size, once.length);

          for (const e of existing) {
            assert.equal(keys.has(commitKey(e.repo, e.sha)), true);
          }

          for (let i = 1; i < once.length; i++) {
            assert.ok(once[i - 1]!.timestampMs <= once[i]!.timestampMs);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("computeVelocityBuckets conserves total commit counts across all buckets", () => {
    fc.assert(
      fc.property(
        fc.array(commitArb, { maxLength: 40 }),
        fc.integer({ min: 5, max: 120 }),
        (commits, bucketMinutes) => {
          const buckets = computeVelocityBuckets(commits, bucketMinutes);
          const sumTotals = buckets.reduce((acc, b) => acc + b.total, 0);
          assert.equal(sumTotals, commits.length);

          for (const b of buckets) {
            const byRepoSum = Object.values(b.byRepo).reduce((a, n) => a + n, 0);
            assert.equal(byRepoSum, b.total);
            assert.ok(b.endMs > b.startMs);
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("computeMultiMetricSeries conserves commits, insertions, and prompts across any granularity", () => {
    const promptArb = fc
      .record({
        sessionKey: fc.constantFrom("s1", "s2", "s3"),
        timestampMs: fc.integer({
          min: Date.parse("2026-12-04T12:00:00Z"),
          max: Date.parse("2026-12-04T20:00:00Z"),
        }),
        words: fc.integer({ min: 1, max: 300 }),
      })
      .map((p) => ({
        id: `${p.sessionKey}:${p.timestampMs}`,
        sessionKey: p.sessionKey,
        timestamp: new Date(p.timestampMs).toISOString(),
        timestampMs: p.timestampMs,
        words: p.words,
        chars: p.words * 5,
      }));

    fc.assert(
      fc.property(
        fc.array(commitArb, { maxLength: 30 }),
        fc.array(promptArb, { maxLength: 30 }),
        fc.constantFrom(5, 15, 30, 60),
        (commits, rawPrompts, bucketMinutes) => {
          const prompts = mergePromptCache([], rawPrompts);
          const series = computeMultiMetricSeries(commits, prompts, bucketMinutes, -240);

          const totalCommits = series.reduce((s, pt) => s + pt.commits, 0);
          const totalInsertions = series.reduce((s, pt) => s + pt.insertions, 0);
          const totalPrompts = series.reduce((s, pt) => s + pt.prompts, 0);

          assert.equal(totalCommits, commits.length);
          assert.equal(
            totalInsertions,
            commits.reduce((s, c) => s + c.insertions, 0),
          );
          assert.equal(totalPrompts, prompts.length);

          if (series.length > 0) {
            assert.equal(series[series.length - 1]!.cumulativeCommits, commits.length);
            assert.equal(series[series.length - 1]!.cumulativeInsertions, totalInsertions);
          }
        },
      ),
      { numRuns: 100 },
    );
  });
});
