import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogCommit, BuildlogDataset } from "@vaportown/contracts";
import {
  BUILDLOG_BUDGET_RATCHETS,
  BUILDLOG_FOUNDATION_LAYERS,
  computeRatchetTrackGeometry,
  resolveBuildlogFoundations,
} from "../../packages/domain/src/index.js";

const ALL_REFERENCED: readonly { repo: string; sha: string }[] = [
  ...BUILDLOG_FOUNDATION_LAYERS.flatMap((layer) =>
    layer.payoffs.map((payoff) => ({ repo: payoff.repo, sha: payoff.sha })),
  ),
  ...BUILDLOG_BUDGET_RATCHETS.map((ratchet) => ({ repo: ratchet.repo, sha: ratchet.sha })),
];

function makeCommit(repo: string, sha: string, prNumber?: number): BuildlogCommit {
  return {
    repo,
    sha,
    shortSha: sha.slice(0, 7),
    timestamp: "2026-12-04T18:00:00-04:00",
    timestampMs: Date.parse("2026-12-04T18:00:00-04:00"),
    subject: prNumber ? `Change (#${prNumber})` : "Change",
    ...(prNumber !== undefined ? { prNumber, prUrl: `https://github.com/vaportown/${repo}/pull/${prNumber}` } : {}),
    filesChanged: 1,
    insertions: 10,
    deletions: 2,
    commitUrl: `https://github.com/vaportown/${repo}/commit/${sha}`,
  };
}

describe("buildlog foundations & ratchets PBT", () => {
  it("never emits unindexed payoffs or ratchets for arbitrary commit subsets", () => {
    fc.assert(
      fc.property(
        fc.subarray([...ALL_REFERENCED]),
        fc.array(fc.string({ minLength: 40, maxLength: 40 }), { maxLength: 5 }),
        (included, foreignShas) => {
          const seen = new Map<string, BuildlogCommit>();
          for (const item of included) {
            seen.set(`${item.repo}:${item.sha}`, makeCommit(item.repo, item.sha, 42));
          }
          for (const sha of foreignShas) {
            const hex = sha.replace(/[^0-9a-f]/gi, "a").toLowerCase();
            seen.set(`foreign:${hex}`, makeCommit("foreign", hex));
          }
          const commits = [...seen.values()];
          const dataset: BuildlogDataset = {
            schemaVersion: 1,
            meta: { title: "t", subtitle: "s", thesis: "th", editorialVoice: "v", updatedAt: "2026-12-04T00:00:00Z" },
            stats: {
              totalCommits: commits.length,
              totalRepos: 1,
              totalChapters: 1,
              coveredCommits: commits.length,
              unsummarizedCommits: 0,
              spanStart: "2026-12-04T18:00:00-04:00",
              spanEnd: "2026-12-04T18:00:00-04:00",
              spanStartMs: 0,
              spanEndMs: 0,
              spanMinutes: 0,
              commitsPerHour: 0,
              totalInsertions: 0,
              totalDeletions: 0,
              totalFilesChanged: 0,
            },
            repos: [],
            velocityBuckets: [],
            chapters: [
              {
                id: "01-test",
                index: "01",
                title: "Test",
                strategy: "Test",
                narrative: ["Test"],
                highlights: [],
                tags: [],
                editor: "test",
                editedAt: "2026-12-04T18:00:00Z",
                windowStart: "2026-12-04T18:00:00-04:00",
                windowEnd: "2026-12-04T18:00:00-04:00",
                windowStartMs: 0,
                windowEndMs: 0,
                durationMinutes: 1,
                commitCount: commits.length,
                reposTouched: ["vapor"],
                insertions: 0,
                deletions: 0,
                filesChanged: 0,
                commits,
              },
            ],
          };

          const resolved = resolveBuildlogFoundations(dataset);
          assert.equal(resolved.layers.length, 5);
          for (let i = 1; i < resolved.layers.length; i++) {
            assert.ok(resolved.layers[i - 1]!.surfacePct > resolved.layers[i]!.surfacePct, "funnel narrows monotonically");
          }
          for (const layer of resolved.layers) {
            for (const payoff of layer.payoffs) {
              assert.ok(seen.has(`${payoff.repo}:${payoff.sha}`));
            }
          }
          for (const ratchet of resolved.ratchets) {
            assert.ok(seen.has(`${ratchet.repo}:${ratchet.sha}`));
          }
        },
      ),
      { numRuns: 100 },
    );
  });

  it("bounds track geometry inside [0, 100] for arbitrary positive scales and measurements", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("ceiling" as const, "floor" as const),
        fc.double({ min: 0.001, max: 1_000_000, noNaN: true }),
        fc.double({ min: 0, max: 1_000_000, noNaN: true }),
        fc.double({ min: 0, max: 1_000_000, noNaN: true }),
        (direction, scaleMax, boundValue, observedValue) => {
          const g = computeRatchetTrackGeometry({ direction, scaleMax, boundValue, observedValue });
          assert.ok(g.leftPct >= 0 && g.leftPct <= 100);
          assert.ok(g.widthPct >= 0 && g.widthPct <= 100);
          assert.ok(g.leftPct + g.widthPct <= 100.000001);
          assert.ok(g.tickPct >= 0 && g.tickPct <= 100);
        },
      ),
      { numRuns: 200 },
    );
  });
});
