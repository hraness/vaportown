import type { BuildlogCommit, BuildlogDelivery, BuildlogDeliveryAttribution, BuildlogPromptEvent, BuildlogPullRequest } from "@vaportown/contracts";

export function commitKey(repo: string, sha: string): string {
  return `${repo}:${sha}`;
}

/**
 * Observational attribution, never a nearest-prompt guess. A receipt must match
 * an indexed main-branch merge commit, and exactly one human turn must report
 * that PR after its real GitHub merge time. Historical mentions cannot qualify.
 */
export function attributeBuildlogDeliveries(
  commits: readonly BuildlogCommit[],
  promptEvents: readonly BuildlogPromptEvent[],
  pullRequests: readonly BuildlogPullRequest[],
): BuildlogDeliveryAttribution {
  const indexed = new Map(commits.map((c) => [commitKey(c.repo, c.sha), c]));
  const verified = new Map<string, BuildlogPullRequest>();
  for (const pr of pullRequests) {
    const commit = indexed.get(commitKey(pr.repo, pr.mergeCommitSha));
    const mergedMs = Date.parse(pr.mergedAt);
    const createdMs = Date.parse(pr.createdAt);
    if (commit?.prNumber !== pr.number || !Number.isFinite(mergedMs) ||
        !Number.isFinite(createdMs) || createdMs > mergedMs) continue;
    verified.set(`${pr.repo}#${pr.number}`, pr);
  }
  const deliveries: BuildlogDelivery[] = [];
  let ambiguousPullRequests = 0;
  let unlinkedPullRequests = 0;
  for (const pr of verified.values()) {
    const mergedMs = Date.parse(pr.mergedAt);
    const candidates = new Map<string, BuildlogPromptEvent>();
    for (const p of promptEvents) {
      if (p.timestampMs > mergedMs || (p.observedEndMs ?? p.timestampMs) < mergedMs) continue;
      if (p.reportedPullRequests?.some((r) => r.repo === pr.repo && r.number === pr.number &&
          r.observedAtMs >= mergedMs && r.observedAtMs <= (p.observedEndMs ?? p.timestampMs))) {
        candidates.set(p.id, p);
      }
    }
    if (candidates.size > 1) {
      ambiguousPullRequests += 1;
      continue;
    }
    const p = candidates.values().next().value;
    if (!p) {
      unlinkedPullRequests += 1;
      continue;
    }
    deliveries.push({
      promptId: p.id,
      sessionKey: p.sessionKey,
      promptTimestamp: p.timestamp,
      promptWords: p.words,
      pullRequest: pr,
      minutesToMerge: (mergedMs - p.timestampMs) / 60_000,
    });
  }
  deliveries.sort((a, b) => Date.parse(a.pullRequest.mergedAt) - Date.parse(b.pullRequest.mergedAt) ||
    a.pullRequest.repo.localeCompare(b.pullRequest.repo) || a.pullRequest.number - b.pullRequest.number);
  return { deliveries, verifiedPullRequests: verified.size, ambiguousPullRequests, unlinkedPullRequests };
}
