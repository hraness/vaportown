/** Recheck the five published workflow attempts against their native GitHub records. */
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { promisify } from "node:util";

const run = promisify(execFile);
const readLedger = async name => JSON.parse(await readFile(new URL(`../buildlog/${name}.json`, import.meta.url), "utf8"));
const [{ examples }, { repos }] = await Promise.all([readLedger("ci-examples"), readLedger("repos")]);
const gh = async (...args) => JSON.parse((await run("gh", args, { maxBuffer: 8 * 1024 * 1024 })).stdout);

await Promise.all(examples.map(async example => {
  const repository = repos.find(repo => repo.id === example.repo)?.github;
  assert.ok(repository, `Unknown repository ${example.repo}`);
  const attemptPath = `repos/${repository}/actions/runs/${example.runId}/attempts/${example.runAttempt}`;
  const [pr, attempt, jobs] = await Promise.all([
    gh("pr", "view", String(example.number), "--repo", repository, "--json", "headRefOid,headRefName,createdAt,mergedAt,mergeCommit,statusCheckRollup"),
    gh("api", attemptPath),
    gh("api", `${attemptPath}/jobs?per_page=100`),
  ]);
  assert.equal(pr.headRefOid, example.headSha);
  assert.equal(pr.mergeCommit.oid, example.mergeCommitSha);
  assert.equal(pr.createdAt, example.openedAt);
  assert.equal(pr.mergedAt, example.mergedAt);
  assert.equal(attempt.event, "pull_request");
  assert.equal(attempt.head_sha, pr.headRefOid);
  assert.equal(attempt.head_branch, pr.headRefName);
  assert.equal(attempt.run_attempt, example.runAttempt);
  assert.equal(attempt.conclusion, "success");
  assert.equal(attempt.name, example.runName);
  assert.equal(attempt.created_at, example.runCreatedAt);
  assert.equal(jobs.total_count, jobs.jobs.length, "The complete attempt must be available in this bounded sample.");
  const indexed = new Map(example.jobs.map(job => [job.id, job]));
  const skipped = [];
  for (const job of jobs.jobs) {
    const reported = pr.statusCheckRollup.find(check => check.detailsUrl === job.html_url);
    assert.equal(reported?.workflowName, example.runName, "The exact job must appear on the PR’s final-head check rollup.");
    assert.equal(job.run_id, example.runId);
    assert.equal(job.run_attempt, example.runAttempt);
    assert.equal(job.head_sha, example.headSha);
    assert.equal(job.status, "completed");
    assert.equal(job.name, reported.name);
    assert.equal(job.conclusion, reported.conclusion.toLowerCase());
    if (job.conclusion === "skipped") { skipped.push(job.name); continue; }
    assert.equal(job.conclusion, "success");
    assert.deepEqual(indexed.get(job.id), { id: job.id, name: job.name, createdAt: job.created_at,
      startedAt: job.started_at, completedAt: job.completed_at });
    indexed.delete(job.id);
  }
  assert.equal(indexed.size, 0);
  assert.deepEqual(skipped.sort(), [...example.skippedJobs].sort());
  console.log(`Verified ${repository}#${example.number}: run ${example.runId}, attempt ${example.runAttempt}, ${example.jobs.length} executed, ${skipped.length} skipped.`);
}));
