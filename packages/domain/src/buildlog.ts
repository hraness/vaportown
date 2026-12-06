import { isBuildlogCiExample } from "./buildlog-ci.js";
import type {
  BuildlogChapter,
  BuildlogChapterInput,
  BuildlogCiExample,
  BuildlogChaptersFile,
  BuildlogCommit,
  BuildlogDataset,
  BuildlogOperatorStats,
  BuildlogPromptEvent,
  BuildlogProviderSource,
  BuildlogPullRequest,
  BuildlogRepo,
  BuildlogRepoSummary,
  BuildlogSeriesPoint,
  BuildlogTokenUsage,
  BuildlogTrailCapture,
  BuildlogWorkerTokenUsage,
  BuildlogVelocityBucket,
} from "@vaportown/contracts";
import { attributeBuildlogDeliveries, commitKey } from "./buildlog-attribution.js";
import { analyzeBuildlogCycles } from "./buildlog-cycle.js";
import { createBuildlogEssayAnalysis } from "./buildlog-essay.js";
import { formatBuildlogFuel, summarizeBuildlogTrail } from "./buildlog-trail.js";
import { resolveBuildlogFoundations } from "./buildlog-foundations.js";

export { attributeBuildlogDeliveries, commitKey };

export function extractPrNumber(subject: string): number | undefined {
  const match = subject.match(/\(#(\d+)\)\s*$/);
  if (!match?.[1]) return undefined;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

export function compareCommitsChronological(
  a: BuildlogCommit,
  b: BuildlogCommit,
): number {
  if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
  if (a.repo !== b.repo) return a.repo.localeCompare(b.repo);
  return a.sha.localeCompare(b.sha);
}

/**
 * Pure idempotent cache merge: keeps all existing cached commits intact and appends
 * only unseen `(repo, sha)` pairs, sorted deterministically in chronological order.
 */
export function mergeCommitCache(
  existing: readonly BuildlogCommit[],
  incoming: readonly BuildlogCommit[],
): readonly BuildlogCommit[] {
  const byKey = new Map<string, BuildlogCommit>();
  for (const commit of existing) {
    byKey.set(commitKey(commit.repo, commit.sha), commit);
  }
  for (const commit of incoming) {
    const key = commitKey(commit.repo, commit.sha);
    if (!byKey.has(key)) {
      byKey.set(key, commit);
    }
  }
  return Array.from(byKey.values()).sort(compareCommitsChronological);
}

export function mergePromptCache(
  existing: readonly BuildlogPromptEvent[],
  incoming: readonly BuildlogPromptEvent[],
): readonly BuildlogPromptEvent[] {
  const byId = new Map<string, BuildlogPromptEvent>();
  for (const ev of existing) {
    byId.set(ev.id, ev);
  }
  for (const ev of incoming) {
    if (!byId.has(ev.id)) {
      byId.set(ev.id, ev);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    if (a.timestampMs !== b.timestampMs) return a.timestampMs - b.timestampMs;
    return a.id.localeCompare(b.id);
  });
}

export function parseIsoTzOffsetMinutes(iso: string): number {
  const match = iso.match(/([+-])(\d{2}):(\d{2})$/);
  if (!match?.[1] || !match[2] || !match[3]) return 0;
  const sign = match[1] === "-" ? -1 : 1;
  return sign * (Number.parseInt(match[2], 10) * 60 + Number.parseInt(match[3], 10));
}

function formatShiftedHHMM(ms: number, tzOffsetMinutes: number): string {
  const d = new Date(ms + tzOffsetMinutes * 60_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function computeMultiMetricSeries(
  commits: readonly BuildlogCommit[],
  promptEvents: readonly BuildlogPromptEvent[],
  bucketMinutes = 15,
  tzOffsetMinutes = 0,
): readonly BuildlogSeriesPoint[] {
  if (commits.length === 0 && promptEvents.length === 0) return [];
  const stepMs = Math.max(1, Math.floor(bucketMinutes)) * 60_000;

  const sortedCommits = [...commits].sort(compareCommitsChronological);
  const sortedPrompts = [...promptEvents].sort((a, b) => a.timestampMs - b.timestampMs);

  const minMs = Math.min(
    sortedCommits[0]?.timestampMs ?? Number.POSITIVE_INFINITY,
    sortedPrompts[0]?.timestampMs ?? Number.POSITIVE_INFINITY,
  );
  const maxMs = Math.max(
    sortedCommits[sortedCommits.length - 1]?.timestampMs ?? 0,
    sortedPrompts[sortedPrompts.length - 1]?.timestampMs ?? 0,
  );

  const offsetMs = tzOffsetMinutes * 60_000;
  const startFloor = Math.floor((minMs + offsetMs) / stepMs) * stepMs - offsetMs;
  const endCeil = Math.floor((maxMs + offsetMs) / stepMs) * stepMs - offsetMs + stepMs;

  const buckets: {
    startMs: number;
    endMs: number;
    label: string;
    commits: number;
    insertions: number;
    deletions: number;
    prompts: number;
    promptWords: number;
    sessions: Set<string>;
  }[] = [];

  for (let t = startFloor; t < endCeil; t += stepMs) {
    buckets.push({
      startMs: t,
      endMs: t + stepMs,
      label: bucketMinutes >= 1440
        ? new Date(t + offsetMs).toISOString().slice(0, 10)
        : formatShiftedHHMM(t, tzOffsetMinutes),
      commits: 0,
      insertions: 0,
      deletions: 0,
      prompts: 0,
      promptWords: 0,
      sessions: new Set<string>(),
    });
  }

  for (const c of sortedCommits) {
    const idx = Math.floor((c.timestampMs - startFloor) / stepMs);
    const b = buckets[idx];
    if (!b) continue;
    b.commits += 1;
    b.insertions += c.insertions;
    b.deletions += c.deletions;
  }

  for (const p of sortedPrompts) {
    const idx = Math.floor((p.timestampMs - startFloor) / stepMs);
    const b = buckets[idx];
    if (!b) continue;
    b.prompts += 1;
    b.promptWords += p.words;
    b.sessions.add(p.sessionKey);
  }

  let cumulativeInsertions = 0;
  let cumulativeCommits = 0;
  return buckets.map((b) => {
    cumulativeInsertions += b.insertions;
    cumulativeCommits += b.commits;
    return {
      startMs: b.startMs,
      endMs: b.endMs,
      label: b.label,
      commits: b.commits,
      insertions: b.insertions,
      deletions: b.deletions,
      cumulativeInsertions,
      cumulativeCommits,
      prompts: b.prompts,
      promptWords: b.promptWords,
      activeSessions: b.sessions.size,
    };
  });
}

export function computeOperatorStats(
  commits: readonly BuildlogCommit[],
  promptEvents: readonly BuildlogPromptEvent[],
  pullRequests: readonly BuildlogPullRequest[] = [],
): BuildlogOperatorStats {
  const sortedPrompts = [...promptEvents].sort((a, b) => a.timestampMs - b.timestampMs);
  const sortedCommits = [...commits].sort(compareCommitsChronological);
  const totalPrompts = sortedPrompts.length;
  const uniqueSessions = new Set(sortedPrompts.map((p) => p.sessionKey)).size;
  const totalWords = sortedPrompts.reduce((s, p) => s + p.words, 0);
  const sortedWords = sortedPrompts.map((p) => p.words).sort((a, b) => a - b);
  const medianWords = quantile(sortedWords, 0.5) ?? 0;
  const shortPrompts = sortedPrompts.filter((p) => p.words <= 15).length;
  const shortPromptsPct =
    totalPrompts > 0 ? Math.round((shortPrompts / totalPrompts) * 100) : 0;

  let rapidBurstsUnder2m = 0;
  let fastestCrossSessionSwitchSec = 0;
  for (let i = 1; i < sortedPrompts.length; i++) {
    const prev = sortedPrompts[i - 1]!;
    const curr = sortedPrompts[i]!;
    const gapSec = Math.max(0, Math.round((curr.timestampMs - prev.timestampMs) / 1000));
    if (gapSec <= 120) rapidBurstsUnder2m += 1;
    if (
      curr.sessionKey !== prev.sessionKey &&
      (fastestCrossSessionSwitchSec === 0 || gapSec < fastestCrossSessionSwitchSec)
    ) {
      fastestCrossSessionSwitchSec = gapSec;
    }
  }

  let peakConcurrentSessions = 0;
  let peakConcurrentAt = "";
  for (const p of sortedPrompts) {
    const active = new Set<string>();
    for (const other of sortedPrompts) {
      if (Math.abs(other.timestampMs - p.timestampMs) <= 7.5 * 60_000) {
        active.add(other.sessionKey);
      }
    }
    if (active.size > peakConcurrentSessions) {
      peakConcurrentSessions = active.size;
      peakConcurrentAt = p.timestamp.length >= 16 ? p.timestamp.slice(11, 16) : "";
    }
  }

  const totalInsertions = sortedCommits.reduce((s, c) => s + c.insertions, 0);
  const linesAddedPerPrompt =
    totalPrompts > 0 ? Math.round(totalInsertions / totalPrompts) : 0;
  const linesAddedPerWord =
    totalWords > 0 ? Math.round((totalInsertions / totalWords) * 10) / 10 : 0;

  let peakIns15m = 0;
  let peakLinesPerMinAt = "";
  for (const c of sortedCommits) {
    let sum = 0;
    for (const other of sortedCommits) {
      if (
        other.timestampMs >= c.timestampMs &&
        other.timestampMs < c.timestampMs + 15 * 60_000
      ) {
        sum += other.insertions;
      }
    }
    if (sum > peakIns15m) {
      peakIns15m = sum;
      peakLinesPerMinAt = c.timestamp.length >= 16 ? c.timestamp.slice(11, 16) : "";
    }
  }

  const attribution = attributeBuildlogDeliveries(commits, promptEvents, pullRequests);
  const latencies = attribution.deliveries.map((d) => d.minutesToMerge);
  const shippingPrompts = new Map<string, { lines: number; words: number }>();
  for (const d of attribution.deliveries) {
    const prior = shippingPrompts.get(d.promptId);
    shippingPrompts.set(d.promptId, {
      lines: (prior?.lines ?? 0) + d.pullRequest.insertions + d.pullRequest.deletions,
      words: d.promptWords,
    });
  }
  const shipped = [...shippingPrompts.values()].sort((a, b) => b.lines - a.lines);
  const sessions = new Map<string, { start: number; end: number }>();
  for (const p of sortedPrompts) {
    const prior = sessions.get(p.sessionKey);
    const observedEnd = Math.max(p.timestampMs, p.observedEndMs ?? p.timestampMs);
    sessions.set(p.sessionKey, {
      start: Math.min(prior?.start ?? p.timestampMs, p.timestampMs),
      end: Math.max(prior?.end ?? observedEnd, observedEnd),
    });
  }
  const sessionMinutes = [...sessions.values()].map((s) => (s.end - s.start) / 60_000);
  const durations = sortedPrompts.flatMap((p) =>
    p.turnDurationSec !== undefined && Number.isFinite(p.turnDurationSec) && p.turnDurationSec >= 0
      ? [p.turnDurationSec]
      : [],
  );
  const totalToolCalls = sortedPrompts.reduce((sum, p) => sum + (p.toolCalls ?? 0), 0);

  return {
    totalPrompts,
    uniqueSessions,
    totalWords,
    avgPromptWords: totalPrompts > 0 ? totalWords / totalPrompts : 0,
    medianWords,
    shortPromptsPct,
    avgSessionMinutes: mean(sessionMinutes),
    medianSessionMinutes: quantile(sessionMinutes, 0.5),
    avgPromptsPerSession: uniqueSessions > 0 ? totalPrompts / uniqueSessions : 0,
    observedTurns: durations.length,
    medianTurnCookSec: quantile(durations, 0.5),
    avgTurnCookSec: mean(durations),
    p90TurnCookSec: quantile(durations, 0.9),
    totalToolCalls,
    avgToolCallsPerPrompt: totalPrompts > 0 ? totalToolCalls / totalPrompts : 0,
    matchedMergesCount: latencies.length,
    medianPromptToMergeMin: quantile(latencies, 0.5),
    p25PromptToMergeMin: quantile(latencies, 0.25),
    p75PromptToMergeMin: quantile(latencies, 0.75),
    p90PromptToMergeMin: quantile(latencies, 0.9),
    shippingPromptsCount: shipped.length,
    medianLinesPerShippingPrompt: quantile(shipped.map((s) => s.lines), 0.5),
    avgLinesPerShippingPrompt: mean(shipped.map((s) => s.lines)),
    maxSinglePromptLines: shipped[0]?.lines ?? null,
    maxSinglePromptWords: shipped[0]?.words ?? null,
    rapidBurstsUnder2m,
    fastestCrossSessionSwitchSec,
    peakConcurrentSessions,
    peakConcurrentAt,
    linesAddedPerPrompt,
    linesAddedPerWord,
    peakLinesPerMin15m: Math.round(peakIns15m / 15),
    peakLinesPerMinAt,
  };
}

/** Linear-interpolated quantile. Unknown samples stay null rather than becoming zero. */
function quantile(values: readonly number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (sorted.length - 1) * p;
  const low = sorted[Math.floor(index)]!;
  const high = sorted[Math.ceil(index)]!;
  return low + (high - low) * (index - Math.floor(index));
}

function mean(values: readonly number[]): number | null {
  return values.length > 0 ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function findUnsummarizedCommits(
  commits: readonly BuildlogCommit[],
  chapters: readonly BuildlogChapterInput[],
): readonly BuildlogCommit[] {
  const covered = new Set<string>();
  for (const chapter of chapters) {
    for (const ref of chapter.commits) {
      covered.add(commitKey(ref.repo, ref.sha));
    }
  }
  return commits
    .filter((c) => !covered.has(commitKey(c.repo, c.sha)))
    .sort(compareCommitsChronological);
}

function formatUtcHHMM(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function computeVelocityBuckets(
  commits: readonly BuildlogCommit[],
  bucketMinutes = 30,
): readonly BuildlogVelocityBucket[] {
  if (commits.length === 0) return [];
  const stepMs = Math.max(1, Math.floor(bucketMinutes)) * 60_000;
  const sorted = [...commits].sort(compareCommitsChronological);
  const firstMs = sorted[0]!.timestampMs;
  const lastMs = sorted[sorted.length - 1]!.timestampMs;

  const startFloor = Math.floor(firstMs / stepMs) * stepMs;
  const endCeil = Math.floor(lastMs / stepMs) * stepMs + stepMs;

  const buckets: {
    startMs: number;
    endMs: number;
    label: string;
    total: number;
    byRepo: Record<string, number>;
  }[] = [];

  for (let t = startFloor; t < endCeil; t += stepMs) {
    buckets.push({
      startMs: t,
      endMs: t + stepMs,
      label: formatUtcHHMM(t),
      total: 0,
      byRepo: {},
    });
  }

  for (const commit of sorted) {
    const idx = Math.floor((commit.timestampMs - startFloor) / stepMs);
    const bucket = buckets[idx];
    if (!bucket) continue;
    bucket.total += 1;
    bucket.byRepo[commit.repo] = (bucket.byRepo[commit.repo] ?? 0) + 1;
  }

  return buckets;
}

export interface CompileBuildlogResult {
  readonly dataset: BuildlogDataset;
  readonly errors: readonly string[];
  readonly unsummarized: readonly BuildlogCommit[];
}

export function compileBuildlogDataset(
  repos: readonly BuildlogRepo[],
  commits: readonly BuildlogCommit[],
  chaptersFile: BuildlogChaptersFile,
  bucketMinutes = 30,
  promptEvents: readonly BuildlogPromptEvent[] = [],
  pullRequests: readonly BuildlogPullRequest[] = [],
  sources: readonly BuildlogProviderSource[] = [],
  tokenUsage: readonly BuildlogTokenUsage[] = [],
  workerTokenUsage: readonly BuildlogWorkerTokenUsage[] = [],
  ciCandidates: readonly unknown[] = [],
  trail?: BuildlogTrailCapture,
): CompileBuildlogResult {
  const errors: string[] = [];
  const repoMap = new Map<string, BuildlogRepo>();
  for (const repo of repos) {
    if (repoMap.has(repo.id)) {
      errors.push(`Duplicate repo id "${repo.id}" in repos manifest.`);
    }
    repoMap.set(repo.id, repo);
  }

  const sortedCommits = [...commits].sort(compareCommitsChronological);
  const commitMap = new Map<string, BuildlogCommit>();
  for (const commit of sortedCommits) {
    if (!repoMap.has(commit.repo)) {
      errors.push(`Commit ${commit.sha} references unknown repo "${commit.repo}".`);
    }
    commitMap.set(commitKey(commit.repo, commit.sha), commit);
  }

  const seenChapterIds = new Set<string>();
  const assignedCommits = new Map<string, string>();
  const compiledChapters: BuildlogChapter[] = [];

  for (const ch of chaptersFile.chapters) {
    if (seenChapterIds.has(ch.id)) {
      errors.push(`Duplicate chapter id "${ch.id}".`);
    }
    seenChapterIds.add(ch.id);

    const chapterCommits: BuildlogCommit[] = [];
    for (const ref of ch.commits) {
      const key = commitKey(ref.repo, ref.sha);
      const found = commitMap.get(key);
      if (!found) {
        errors.push(`Chapter "${ch.id}" references missing commit ${key}.`);
        continue;
      }
      const priorChapter = assignedCommits.get(key);
      if (priorChapter) {
        errors.push(
          `Commit ${key} is assigned to both "${priorChapter}" and "${ch.id}".`,
        );
      } else {
        assignedCommits.set(key, ch.id);
      }
      chapterCommits.push(found);
    }

    for (const hl of ch.highlights) {
      const key = commitKey(hl.repo, hl.sha);
      if (!commitMap.has(key)) {
        errors.push(`Highlight "${hl.label}" in "${ch.id}" references missing commit ${key}.`);
      }
    }

    chapterCommits.sort(compareCommitsChronological);
    const first = chapterCommits[0];
    const last = chapterCommits[chapterCommits.length - 1];
    const windowStartMs = first ? first.timestampMs : 0;
    const windowEndMs = last ? last.timestampMs : 0;
    const durationMinutes =
      first && last ? Math.max(1, Math.round((windowEndMs - windowStartMs) / 60_000)) : 0;

    const repoSet = new Set<string>();
    let insertions = 0;
    let deletions = 0;
    let filesChanged = 0;
    for (const c of chapterCommits) {
      repoSet.add(c.repo);
      insertions += c.insertions;
      deletions += c.deletions;
      filesChanged += c.filesChanged;
    }

    compiledChapters.push({
      id: ch.id,
      index: ch.index,
      title: ch.title,
      strategy: ch.strategy,
      narrative: ch.narrative,
      highlights: ch.highlights,
      ...(ch.prompts && ch.prompts.length > 0 ? { prompts: ch.prompts } : {}),
      tags: ch.tags,
      editor: ch.editor,
      editedAt: ch.editedAt,
      windowStart: first?.timestamp ?? "",
      windowEnd: last?.timestamp ?? "",
      windowStartMs,
      windowEndMs,
      durationMinutes,
      commitCount: chapterCommits.length,
      reposTouched: Array.from(repoSet),
      insertions,
      deletions,
      filesChanged,
      commits: chapterCommits,
    });
  }

  const capturedRepoIds = new Set(sortedCommits.map(commit => commit.repo));
  const repoSummaries: BuildlogRepoSummary[] = repos
    .filter(repo => capturedRepoIds.has(repo.id))
    .map((repo) => {
      const repoCommits = sortedCommits.filter((c) => c.repo === repo.id);
      let insertions = 0;
      let deletions = 0;
      let filesChanged = 0;
      for (const c of repoCommits) {
        insertions += c.insertions;
        deletions += c.deletions;
        filesChanged += c.filesChanged;
      }
      const firstCommitMs = repoCommits[0]?.timestampMs ?? Number.MAX_SAFE_INTEGER;
      const lastCommitMs = repoCommits[repoCommits.length - 1]?.timestampMs ?? 0;
      return {
        repo,
        commitCount: repoCommits.length,
        firstCommitMs,
        lastCommitMs,
        insertions,
        deletions,
        filesChanged,
      };
    })
    .sort((a, b) => {
      if (a.firstCommitMs !== b.firstCommitMs) return a.firstCommitMs - b.firstCommitMs;
      return a.repo.id.localeCompare(b.repo.id);
    });

  const unsummarized = findUnsummarizedCommits(sortedCommits, chaptersFile.chapters);
  const firstAll = sortedCommits[0];
  const lastAll = sortedCommits[sortedCommits.length - 1];
  const spanStartMs = firstAll?.timestampMs ?? 0;
  const spanEndMs = lastAll?.timestampMs ?? 0;
  const spanMinutes =
    firstAll && lastAll ? Math.max(1, Math.round((spanEndMs - spanStartMs) / 60_000)) : 0;
  const commitsPerHour =
    spanMinutes > 0
      ? Math.round((sortedCommits.length / (spanMinutes / 60)) * 10) / 10
      : sortedCommits.length;

  let totalInsertions = 0;
  let totalDeletions = 0;
  let totalFilesChanged = 0;
  for (const c of sortedCommits) {
    totalInsertions += c.insertions;
    totalDeletions += c.deletions;
    totalFilesChanged += c.filesChanged;
  }

  const ciExamples: BuildlogCiExample[] = [];
  for (const entry of ciCandidates) {
    if (!isBuildlogCiExample(entry, pullRequests, commitMap) ||
        ciExamples.some(prior => prior.repo === entry.repo && prior.number === entry.number)) {
      errors.push("CI example does not match a unique indexed pull request, merge commit and valid job timetable.");
      continue;
    }
    ciExamples.push(entry);
  }

  const dataset: BuildlogDataset = {
    schemaVersion: 1,
    meta: chaptersFile.meta,
    ...(ciExamples.length ? { ciExamples } : {}),
    stats: {
      totalCommits: sortedCommits.length,
      totalRepos: repoSummaries.length,
      totalChapters: compiledChapters.length,
      coveredCommits: assignedCommits.size,
      unsummarizedCommits: unsummarized.length,
      spanStart: firstAll?.timestamp ?? "",
      spanEnd: lastAll?.timestamp ?? "",
      spanStartMs,
      spanEndMs,
      spanMinutes,
      commitsPerHour,
      totalInsertions,
      totalDeletions,
      totalFilesChanged,
    },
    repos: repoSummaries,
    velocityBuckets: computeVelocityBuckets(sortedCommits, bucketMinutes),
    chapters: compiledChapters,
    ...(promptEvents.length > 0
      ? {
          operator: {
            ...(trail ? { trail } : {}),
            stats: computeOperatorStats(sortedCommits, promptEvents, pullRequests),
            events: [...promptEvents].sort((a, b) => a.timestampMs - b.timestampMs),
            habits: chaptersFile.habits ?? [],
            featuredQuotes: chaptersFile.featuredQuotes ?? [],
            attribution: attributeBuildlogDeliveries(sortedCommits, promptEvents, pullRequests),
            sources,
            ...(tokenUsage.length ? { tokenUsage } : {}),
            ...(workerTokenUsage.length ? { workerTokenUsage } : {}),
          },
        }
      : {}),
  };

  return { dataset, errors, unsummarized };
}

export interface BuildlogFilter {
  readonly repo: string | null;
  readonly query: string;
}

export interface FilteredBuildlogChapter {
  readonly chapter: BuildlogChapter;
  readonly matchingCommits: readonly BuildlogCommit[];
  readonly narrativeMatched: boolean;
}

export function filterBuildlogChapters(
  chapters: readonly BuildlogChapter[],
  filter: BuildlogFilter,
): readonly FilteredBuildlogChapter[] {
  const q = filter.query.trim().toLowerCase();
  const results: FilteredBuildlogChapter[] = [];

  for (const chapter of chapters) {
    const repoCommits = filter.repo
      ? chapter.commits.filter((c) => c.repo === filter.repo)
      : chapter.commits;

    if (filter.repo && repoCommits.length === 0) {
      continue;
    }

    if (!q) {
      results.push({
        chapter,
        matchingCommits: repoCommits,
        narrativeMatched: true,
      });
      continue;
    }

    const haystack = [
      chapter.title,
      chapter.strategy,
      ...chapter.narrative,
      ...chapter.tags,
      ...chapter.highlights.map((h) => `${h.label} ${h.detail}`),
    ]
      .join(" ")
      .toLowerCase();

    const narrativeMatched = haystack.includes(q);
    const matchingCommits = repoCommits.filter(
      (c) =>
        c.subject.toLowerCase().includes(q) ||
        c.repo.toLowerCase().includes(q) ||
        c.shortSha.toLowerCase().includes(q) ||
        (c.prNumber !== undefined && `#${c.prNumber}`.includes(q)),
    );

    if (narrativeMatched || matchingCommits.length > 0) {
      results.push({
        chapter,
        matchingCommits: matchingCommits.length > 0 ? matchingCommits : repoCommits,
        narrativeMatched,
      });
    }
  }

  return results;
}

export function renderBuildlogMarkdown(
  dataset: BuildlogDataset,
  siteOrigin = "https://vapor.town",
): string {
  const origin = siteOrigin.replace(/\/+$/, "");
  const lines: string[] = [
    `# ${dataset.meta.title}`,
    "",
    `> ${dataset.meta.subtitle}`,
    "",
    dataset.meta.thesis,
    "",
    `- **Canonical URL**: ${origin}/buildlog`,
    `- **JSON Feed**: ${origin}/buildlog.json`,
    `- **Commits**: ${dataset.stats.totalCommits} across ${dataset.stats.totalRepos} repositories (${dataset.stats.commitsPerHour} commits/hr)`,
    `- **Chapters**: ${dataset.stats.totalChapters} strategic waves (${dataset.stats.coveredCommits}/${dataset.stats.totalCommits} commits covered)`,
    `- **Diff Volume**: +${dataset.stats.totalInsertions.toLocaleString("en-US")} / -${dataset.stats.totalDeletions.toLocaleString("en-US")} across ${dataset.stats.totalFilesChanged.toLocaleString("en-US")} file changes`,
    `- **Updated**: ${dataset.meta.updatedAt}`,
    "",
  ];

  const metrics: string[] = [];
  if (dataset.operator) {
    const { stats, attribution } = dataset.operator;
    const minutes = (value: number | null) => value === null ? "unavailable" : `${Number(value.toFixed(2))} min`;
    const count = (value: number | null) => value === null ? "unavailable" : value.toLocaleString("en-US", { maximumFractionDigits: 1 });
    metrics.push(
      "## Delivery & Prompt Metrics",
      "",
      `- **Prompt to merged PR, median**: ${minutes(stats.medianPromptToMergeMin)} (middle 50% ${minutes(stats.p25PromptToMergeMin)}–${minutes(stats.p75PromptToMergeMin)}; p90 ${minutes(stats.p90PromptToMergeMin)})`,
      `- **Attribution coverage**: ${attribution.deliveries.length}/${attribution.verifiedPullRequests} verified merged PRs linked to one human turn; ${attribution.ambiguousPullRequests} ambiguous; ${attribution.unlinkedPullRequests} unlinked`,
      `- **Lines changed per linked prompt, median**: ${count(stats.medianLinesPerShippingPrompt)} across ${stats.shippingPromptsCount} linked prompts; additions plus deletions, summed once per prompt`,
      `- **Prompt length**: ${count(stats.avgPromptWords)} words on average; ${count(stats.medianWords)} median; ${stats.totalPrompts} human prompts across ${stats.uniqueSessions} scoped parent sessions`,
      `- **Observed session span, average**: ${minutes(stats.avgSessionMinutes)}; includes idle gaps and CI waits`,
      `- **Observed turn span, median**: ${minutes(stats.medianTurnCookSec === null ? null : stats.medianTurnCookSec / 60)} across ${stats.observedTurns} observed turns`,
      "",
      "Delivery times use GitHub mergedAt and an exact indexed merge commit, with a delivery report in the same observed human turn. Ambiguous or historical mentions are excluded. Session and turn spans are elapsed observations, including waits. Diff volume includes generated and vendored text. Percentiles use linear interpolation.",
      "",
    );
    const cycle = analyzeBuildlogCycles(createBuildlogEssayAnalysis(dataset.operator.events, attribution));
    metrics.push("### The delivery clock", "",
      "| Recorded interval | Sample | Median | 90th percentile |",
      "| :--- | ---: | ---: | ---: |");
    const timings = [
      ["Request → PR opened", cycle.stages.requestToOpen, "PRs"],
      ["PR opened → merged", cycle.stages.openToMerge, "PRs"],
      ["Merge → first assistant report", cycle.stages.mergeToReport, "PRs"],
      ["Request → first assistant report", cycle.stages.requestToReport, "PRs"],
      ["Last linked report → next captured request", cycle.feedback.reportToNext, "turns"],
      ["Request → next captured request after feedback", cycle.feedback.requestToNext, "turns"],
    ] as const;
    for (const [label, distribution, unit] of timings) {
      metrics.push(`| ${label} | ${distribution.count} ${unit} | ${minutes(distribution.median)} | ${minutes(distribution.p90)} |`);
    }
    metrics.push("",
      `Across ${cycle.stages.requestToOpen.count} PRs opened during their linked turns, the longest interval was before opening for ${cycle.longestStageCounts.requestToOpen}, open to merge for ${cycle.longestStageCounts.openToMerge}, and merge to report for ${cycle.longestStageCounts.mergeToReport}. The remaining counts are ${cycle.longestStageCounts.tied} tied, ${cycle.alreadyOpen} already open and ${cycle.incomplete} incomplete.`,
      "",
      `Of ${cycle.linkedTurns} linked turns, ${cycle.feedbackPairs} had a subsequent captured request in the same conversation after all linked PRs were reported. ${cycle.noNextTurns} had no later captured request, ${cycle.overlappingTurns} had overlapping feedback, and ${cycle.incompleteTurns} lacked a complete trace. This measures the observed feedback cadence. Reasoning, active editing, review and waiting can share an interval.`,
      "");
    if (dataset.operator.sources?.length) {
      const names = { antigravity: "Antigravity", codex: "Codex", claude: "Claude" };
      metrics.push("### Captured Sources", "", "| Source | Human prompts | Sessions | Capture state |", "| :--- | ---: | ---: | :--- |");
      for (const source of dataset.operator.sources) {
        metrics.push(`| ${names[source.provider]} | ${source.promptCount} | ${source.sessionCount} | ${source.status === "recorded" ? "Captured" : "Prepared; no captured activity"} |`);
      }
      metrics.push("", "Empty sources have no estimated delivery or change-size measurements. Source populations differ in task mix and capture coverage. Native user-event mirrors, forked histories, system input, and tool results are excluded from human prompt counts.", "");
    }
    if (dataset.operator.tokenUsage?.length) {
      const names = { antigravity: "Antigravity", codex: "Codex", claude: "Claude" };
      metrics.push("### Reported Agent Token Usage", "", "| Source | Input (including cache) | Cached input subset | Reported output | Measured prompts | Parent sessions |", "| :--- | ---: | ---: | ---: | ---: | ---: |");
      for (const usage of dataset.operator.tokenUsage) {
        metrics.push(`| ${names[usage.provider]} | ${count(usage.inputTokens)} | ${count(usage.cachedInputTokens)} | ${count(usage.outputTokens)} | ${usage.coveredPrompts} | ${usage.coveredSessions} |`);
      }
      metrics.push("", "Parent counts follow measured human turns. Identified Codex responses can arrive after the parent’s last visible action. Input includes repeated cache reads. Codex output includes reasoning.", "");
      if (dataset.operator.workerTokenUsage?.length) {
        metrics.push("#### Linked task workers", "", "| Source | Input (including cache) | Cached input subset | Reported output | Measured / discovered workers |", "| :--- | ---: | ---: | ---: | ---: |");
        for (const usage of dataset.operator.workerTokenUsage) {
          metrics.push(`| ${names[usage.provider]} | ${count(usage.inputTokens)} | ${count(usage.cachedInputTokens)} | ${count(usage.outputTokens)} | ${usage.coveredSessions} / ${usage.discoveredSessions} |`);
        }
        metrics.push("", "Worker usage follows Antigravity launch receipts, Codex response IDs, and Claude sidechain transcripts rooted in a measured parent turn. A worker can finish after its parent replies. The cutoff is the last observation in the capture. Independent projects, approval reviewers and system compaction fall outside the measurement.", "");
      }
    }
    if (dataset.operator.trail) {
      const trail = summarizeBuildlogTrail(dataset.operator.trail, dataset.chapters, attribution);
      metrics.push("### Fuel for captured work", "",
        `Trail matched ${trail.total.exchanges} of ${dataset.operator.events.length} reviewed turns. The matched receipts contain ${trail.total.calls} model usage records and ${trail.total.pricedCalls} have a reference price. One fuel equals one cent of standard API token usage. Price basis: \`${dataset.operator.trail.basis}\`.`,
        "", "| Work | Matched turns | Priced / observed records | Reference fuel | Timed tool calls |", "| :--- | ---: | ---: | ---: | ---: |");
      for (const row of [trail.total, ...trail.waves]) {
        metrics.push(`| ${row.title} | ${row.exchanges} | ${row.pricedCalls} / ${row.calls} | ${formatBuildlogFuel(row.microfuel)} | ${row.timedTools} / ${row.toolCalls} |`);
      }
      metrics.push("", "Each turn enters one wave when its verified deliveries belong to that wave. Other measured turns appear in Other captured work. Tool time sums paired parent tool calls and can overlap. Unpriced usage remains outside the fuel sum.", "");
    }
    metrics.push("### Reading the Capture", "",
      `The median linked return reaches a merged PR in ${minutes(stats.medianPromptToMergeMin)}. The middle half spans ${minutes(stats.p25PromptToMergeMin)} to ${minutes(stats.p75PromptToMergeMin)}, and the 90th percentile reaches ${minutes(stats.p90PromptToMergeMin)}. The distribution preserves those differences alongside its sample size.`,
      "",
      "The visual edition keeps the whole capture in view while a smaller time window is explored. Its provider plots share their axes. A selected prompt connects its changed lines and word count to a scrubbable clock containing the recorded request, merge, report, and last observation. Generated text remains part of the diff and can account for much of an individual return.",
      "",
      "A prompt may begin a project, redirect an existing conversation, or authorize the next step. The measured turn can include work begun earlier. Open the linked PRs to understand that context. Raw conversations stay local; only timing, counts, and public delivery evidence enter the static capture.",
      "");
  }
  const repositories: string[] = [];
  repositories.push("## Repositories", "");

  for (const r of dataset.repos) {
    repositories.push(
      `- [**${r.repo.github}**](https://github.com/${r.repo.github}) — ${r.repo.role} (${r.commitCount} commits, +${r.insertions}/-${r.deletions})`,
    );
  }

  repositories.push("");

  if (dataset.operator?.habits.length) {
    lines.push("## How the work is steered", "");
    for (const pattern of dataset.operator.habits) {
      lines.push(`### ${pattern.title}`, "", pattern.summary, "");
      if (pattern.quotes[0]) lines.push(`> ${pattern.quotes[0]}`, "");
    }
    lines.push("A short follow-up carries earlier context. The useful instruction identifies the next decision and keeps the result available to later work.", "");
  }

  const foundations = resolveBuildlogFoundations(dataset);
  lines.push(
    "## Foundations & Ratchets",
    "",
    "Each check matches the failure class it prevents while keeping local tests under seconds and parallel Linux CI under a minute. When an audit or bug fix lands, the check or bound tightens in git so later changes inherit the constraint.",
    "",
    "### Five-layer verification stack",
    "",
  );
  for (const layer of foundations.layers) {
    lines.push(
      `#### ${layer.index}. ${layer.name} (${layer.scope})`,
      "",
      `**Principle:** ${layer.headline}.`,
      "",
      layer.approach,
      "",
      `- **Tools**: ${layer.tools}`,
      `- **Boundary**: ${layer.boundary}`,
    );
    for (const payoff of layer.payoffs) {
      lines.push(`- **Payoff — ${payoff.label}** ([${payoff.receiptBadge}](${payoff.receiptUrl}), Wave ${payoff.chapterIndex}): ${payoff.detail}`);
    }
    lines.push("");
  }
  lines.push("### The ratchet loop", "");
  for (const step of foundations.loop) {
    lines.push(`${Number(step.index)}. **${step.label}** — ${step.detail}`);
  }
  lines.push("");
  if (foundations.ratchets.length > 0) {
    lines.push(
      "### Recorded CI budget ratchets",
      "",
      "| Check | Earlier bound | Ratcheted bound | Measured result | How it moved | Receipts |",
      "| :--- | ---: | ---: | ---: | :--- | :--- |",
    );
    for (const row of foundations.ratchets) {
      const links = row.prs.map((pr) => `[#${pr}](https://github.com/vaportown/${row.repo}/pull/${pr})`).join(", ");
      lines.push(`| ${row.measure} | ${row.before} | **${row.after}** | ${row.observed} | ${row.mechanism} | ${links} |`);
    }
    lines.push(
      "",
      "Ceilings step down as bundle weight, warm-test duration, or p99 latency drops; throughput floors step up as zero-I/O parsers speed up. When headroom exceeds 20%, CI prints a ratchet hint; shared Linux runner jitter is calibrated upward when evidence requires it.",
      "",
    );
  }

  for (const ch of dataset.chapters) {
    lines.push(`## ${ch.index}. ${ch.title}`);
    lines.push("");
    lines.push(`**Strategy:** ${ch.strategy}`);
    lines.push("");
    lines.push(
      `_Window: ${ch.windowStart} → ${ch.windowEnd} · ${ch.commitCount} commits across ${ch.reposTouched.join(", ")}_`,
    );
    lines.push("");
    for (const para of ch.narrative) {
      lines.push(para);
      lines.push("");
    }
    if (ch.prompts && ch.prompts.length > 0) {
      lines.push("### Operator Prompts");
      lines.push("");
      for (const pq of ch.prompts) {
        const provenance = pq.sourceKind === "conversation" ? "curated conversation excerpt" : `${pq.words}w prompt excerpt`;
        lines.push(`> "${pq.quote}" — _${pq.timestamp.slice(11, 16)} (${provenance} · ${pq.habit})_`);
        lines.push("");
      }
    }
    if (ch.highlights.length > 0) {
      lines.push("### Key Inflection Points");
      lines.push("");
      for (const hl of ch.highlights) {
        const refCommit = ch.commits.find(
          (c) => c.repo === hl.repo && c.sha === hl.sha,
        );
        const link = refCommit?.prUrl ?? refCommit?.commitUrl;
        const badge = hl.prNumber ? `${hl.repo}#${hl.prNumber}` : `${hl.repo}@${hl.sha.slice(0, 7)}`;
        lines.push(
          link
            ? `- **${hl.label}** ([${badge}](${link})): ${hl.detail}`
            : `- **${hl.label}** (${badge}): ${hl.detail}`,
        );
      }
      lines.push("");
    }
    lines.push("### Commits");
    lines.push("");
    for (const c of ch.commits) {
      const prSuffix = c.prNumber && c.prUrl ? ` ([PR #${c.prNumber}](${c.prUrl}))` : "";
      lines.push(
        `- \`${c.timestamp}\` **${c.repo}** [\`${c.shortSha}\`](${c.commitUrl}) — ${c.subject}${prSuffix}`,
      );
    }
    lines.push("");
  }

  if (dataset.ciExamples?.length) {
    metrics.push("### CI timing on selected budget changes", "",
      "Each row follows the final-head pull request workflow on a change to a recorded CI ceiling. Jobs can overlap. The elapsed column spans workflow creation to the last executed job’s finish.", "",
      "| Pull request | Executed / skipped jobs | Elapsed | Last finisher relative to merge |", "| :--- | ---: | ---: | :--- |");
    for (const example of dataset.ciExamples) {
      const repository = dataset.repos.find(item => item.repo.id === example.repo)!.repo.github;
      const end = Math.max(...example.jobs.map(job => Date.parse(job.completedAt)));
      const seconds = (end - Date.parse(example.runCreatedAt)) / 1000;
      const mergeGap = (Date.parse(example.mergedAt) - end) / 1000;
      const relation = mergeGap === 0 ? "at merge" : `${Math.abs(mergeGap)} s ${mergeGap > 0 ? "before" : "after"} merge`;
      metrics.push(`| [${example.repo} #${example.number}](https://github.com/${repository}/pull/${example.number}) | ${example.jobs.length} / ${example.skippedJobs.length} | [${seconds} s](https://github.com/${repository}/actions/runs/${example.runId}/attempts/${example.runAttempt}) | ${relation} |`);
    }
    metrics.push("");
  }

  lines.push(...repositories, ...metrics);

  return `${lines.join("\n").trimEnd()}\n`;
}
