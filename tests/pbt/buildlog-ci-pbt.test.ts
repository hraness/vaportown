import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import type { BuildlogCiExample, BuildlogCommit, BuildlogPullRequest } from "@vaportown/contracts";
import { isBuildlogCiExample } from "../../packages/domain/src/buildlog-ci.js";

const origin = Date.parse("2026-12-04T12:00:00Z");
const at = (seconds: number) => new Date(origin + seconds * 1000).toISOString();
const sha = "a".repeat(40);
const merge: BuildlogCommit = { repo: "vapor", sha, shortSha: sha.slice(0, 7), timestamp: at(99), timestampMs: origin + 99_000,
  subject: "Set a tested limit (#3)", prNumber: 3, filesChanged: 1, insertions: 2, deletions: 2, commitUrl: "https://github.com/vaportown/vapor" };
const commits = new Map([[`vapor:${sha}`, merge]]);
const pull: BuildlogPullRequest = { repo: "vapor", number: 3, url: "https://github.com/vaportown/vapor/pull/3",
  createdAt: at(0), mergedAt: at(99), mergeCommitSha: sha, insertions: 2, deletions: 2, filesChanged: 1 };

describe("historical CI proof", () => {
  it("qualifies the interval by the latest executed finish and exact indexed merge", () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: 10, max: 160 }), { minLength: 1, maxLength: 8 }), finishTimes => {
      const example: BuildlogCiExample = { repo: "vapor", number: 3, headSha: "b".repeat(40), mergeCommitSha: sha,
        openedAt: at(0), mergedAt: at(99), runId: 652, runAttempt: 1, runName: "CI", runCreatedAt: at(1),
        timing: Math.max(...finishTimes) <= 99 ? "before-merge" : "overlaps-merge", skippedJobs: ["Optional test"],
        jobs: finishTimes.map((s, i) => ({ id: i + 1, name: "Test " + i, createdAt: at(3), startedAt: at(10), completedAt: at(s) })) };
      assert.ok(isBuildlogCiExample(example, [pull], commits));
      assert.equal(isBuildlogCiExample({ ...example, timing: example.timing === "overlaps-merge" ? "before-merge" : "overlaps-merge" }, [pull], commits), false);
      assert.equal(isBuildlogCiExample(example, [{ ...pull, mergeCommitSha: example.headSha }], commits), false);
      assert.equal(isBuildlogCiExample(example, [pull], new Map()), false);
      assert.equal(isBuildlogCiExample({ ...example, jobs: [...example.jobs, example.jobs[0]] }, [pull], commits), false);
      assert.equal(isBuildlogCiExample({ ...example, jobs: [{ ...example.jobs[0], startedAt: at(0) }] }, [pull], commits), false);
    }), { numRuns: 150 });
  });
});
