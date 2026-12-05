import type { BuildlogCiExample, BuildlogCommit, BuildlogPullRequest } from "@vaportown/contracts";

const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
const positiveId = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const name = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const time = (value: unknown) => typeof value === "string" ? Date.parse(value) : NaN;
const sha = (value: unknown) => typeof value === "string" && /^[0-9a-f]{40}$/.test(value);

/** Require all public timing to fit its recorded clock and immutable merge receipt. */
export function isBuildlogCiExample(value: unknown, pulls: readonly BuildlogPullRequest[],
  commits: ReadonlyMap<string, BuildlogCommit>): value is BuildlogCiExample {
  if (!record(value) || !name(value.repo) || !positiveId(value.number) || !sha(value.headSha) || !sha(value.mergeCommitSha) ||
      !positiveId(value.runId) || !positiveId(value.runAttempt) || !name(value.runName) ||
      !Array.isArray(value.jobs) || !value.jobs.length || !Array.isArray(value.skippedJobs) || !value.skippedJobs.every(name)) return false;
  const merge = commits.get(`${value.repo}:${value.mergeCommitSha}`);
  const receipt = pulls.find(pr => pr.repo === value.repo && pr.number === value.number);
  if (!merge || merge.prNumber !== value.number || !receipt || receipt.mergeCommitSha !== value.mergeCommitSha ||
      receipt.createdAt !== value.openedAt || receipt.mergedAt !== value.mergedAt) return false;
  const created = time(value.runCreatedAt), merged = time(value.mergedAt);
  if (!(time(value.openedAt) <= created && created <= merged)) return false;
  const ids = new Set<number>();
  let last = created;
  for (const job of value.jobs) {
    if (!record(job) || !positiveId(job.id) || ids.has(job.id) || !name(job.name)) return false;
    const available = time(job.createdAt), start = time(job.startedAt), finish = time(job.completedAt);
    if (!(created <= available && available <= start && start <= finish)) return false;
    ids.add(job.id);
    last = Math.max(last, finish);
  }
  return value.timing === (last <= merged ? "before-merge" : "overlaps-merge");
}
