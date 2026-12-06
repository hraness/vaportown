export type BuildlogRepoLayer = "core" | "native" | "web" | "tooling";

export interface BuildlogRepo {
  readonly id: string;
  readonly github: string;
  readonly branch: string;
  readonly role: string;
  readonly layer: BuildlogRepoLayer;
  readonly color: string;
}

export interface BuildlogCommit {
  readonly repo: string;
  readonly sha: string;
  readonly shortSha: string;
  readonly timestamp: string;
  readonly timestampMs: number;
  readonly subject: string;
  readonly prNumber?: number | undefined;
  readonly filesChanged: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly commitUrl: string;
  readonly prUrl?: string | undefined;
}

export interface BuildlogCommitRef {
  readonly repo: string;
  readonly sha: string;
}

export type BuildlogProvider = "antigravity" | "codex" | "claude";

export interface BuildlogProviderSource {
  readonly provider: BuildlogProvider;
  readonly status: "recorded" | "ready";
  readonly promptCount: number;
  readonly sessionCount: number;
}

/** Observed parent-agent usage; input includes the cached-input subset. */
export interface BuildlogTokenUsage {
  readonly provider: BuildlogProvider;
  readonly inputTokens: number | null;
  readonly cachedInputTokens: number | null;
  /** Provider-reported output; reasoning is already included where reported. */
  readonly outputTokens: number | null;
  readonly coveredPrompts: number;
  readonly coveredSessions: number;
  /** Usage records, not a cross-provider count of model calls. */
  readonly usageRecords: number;
}

/** Delegated conversations linked to a captured parent turn by provider evidence. */
export interface BuildlogWorkerTokenUsage extends Omit<BuildlogTokenUsage, "coveredPrompts"> {
  readonly discoveredSessions: number;
}

export interface BuildlogTokensCache {
  readonly schemaVersion: 1 | 2 | 3;
  readonly eventIds?: readonly string[];
  readonly scope: "captured-parent-turns";
  readonly workerTokenUsage?: readonly BuildlogWorkerTokenUsage[];
  readonly eventsSha256: string;
  readonly tokenUsage: readonly BuildlogTokenUsage[];
}

export interface BuildlogPromptEvent {
  readonly id: string;
  readonly sessionKey: string;
  readonly timestamp: string;
  readonly timestampMs: number;
  readonly words: number;
  readonly chars: number;
  /** Older published events omit this field and belong to Antigravity. */
  readonly provider?: BuildlogProvider | undefined;
  readonly turnDurationSec?: number | undefined;
  readonly toolCalls?: number | undefined;
  readonly observedEndMs?: number | undefined;
  readonly reportedPullRequests?: readonly BuildlogPullRequestReport[] | undefined;
}

export interface BuildlogPullRequestReport {
  readonly repo: string;
  readonly number: number;
  readonly observedAtMs: number;
}

/** Immutable, public GitHub evidence, fetched once after a pull request merges. */
export interface BuildlogPullRequest {
  readonly repo: string;
  readonly number: number;
  readonly url: string;
  readonly createdAt: string;
  readonly mergedAt: string;
  readonly mergeCommitSha: string;
  readonly insertions: number;
  readonly deletions: number;
  readonly filesChanged: number;
}

/** An executed job from one attempt of an exact-head pull request workflow. */
export interface BuildlogCiJob {
  readonly id: number;
  readonly name: string;
  readonly createdAt: string;
  readonly startedAt: string;
  readonly completedAt: string;
}

export interface BuildlogCiExample {
  readonly repo: string;
  readonly number: number;
  readonly headSha: string;
  readonly mergeCommitSha: string;
  readonly openedAt: string;
  readonly mergedAt: string;
  readonly runId: number;
  readonly runAttempt: number;
  readonly runName: string;
  readonly runCreatedAt: string;
  readonly timing: "before-merge" | "overlaps-merge";
  readonly skippedJobs: readonly string[];
  readonly jobs: readonly BuildlogCiJob[];
}

export interface BuildlogPullRequestsCache {
  readonly schemaVersion: 1;
  readonly updatedAt: string;
  readonly pullRequests: readonly BuildlogPullRequest[];
}

export interface BuildlogDelivery {
  readonly promptId: string;
  readonly sessionKey: string;
  readonly promptTimestamp: string;
  readonly promptWords: number;
  readonly pullRequest: BuildlogPullRequest;
  readonly minutesToMerge: number;
}

export interface BuildlogDeliveryAttribution {
  readonly deliveries: readonly BuildlogDelivery[];
  readonly verifiedPullRequests: number;
  readonly ambiguousPullRequests: number;
  readonly unlinkedPullRequests: number;
}

export interface BuildlogPromptQuote {
  readonly id: string;
  readonly timestamp: string;
  readonly sessionKey: string;
  readonly quote: string;
  readonly words: number;
  readonly outcome: string;
  readonly habit: string;
  /** Composite editorial excerpts must not be cited as one measured prompt. */
  readonly sourceKind?: "prompt" | "conversation" | undefined;
}

export interface BuildlogHabitPattern {
  readonly id: string;
  readonly title: string;
  readonly metric: string;
  readonly summary: string;
  readonly quotes: readonly string[];
}

export interface BuildlogOperatorStats {
  readonly totalPrompts: number;
  readonly uniqueSessions: number;
  readonly totalWords: number;
  readonly avgPromptWords: number;
  readonly medianWords: number;
  readonly shortPromptsPct: number;
  readonly avgSessionMinutes: number | null;
  readonly medianSessionMinutes: number | null;
  readonly avgPromptsPerSession: number;
  readonly observedTurns: number;
  readonly medianTurnCookSec: number | null;
  readonly avgTurnCookSec: number | null;
  readonly p90TurnCookSec: number | null;
  readonly totalToolCalls: number;
  readonly avgToolCallsPerPrompt: number;
  readonly matchedMergesCount: number;
  readonly medianPromptToMergeMin: number | null;
  readonly p25PromptToMergeMin: number | null;
  readonly p75PromptToMergeMin: number | null;
  readonly p90PromptToMergeMin: number | null;
  readonly shippingPromptsCount: number;
  readonly medianLinesPerShippingPrompt: number | null;
  readonly avgLinesPerShippingPrompt: number | null;
  readonly maxSinglePromptLines: number | null;
  readonly maxSinglePromptWords: number | null;
  readonly rapidBurstsUnder2m: number;
  readonly fastestCrossSessionSwitchSec: number;
  readonly peakConcurrentSessions: number;
  readonly peakConcurrentAt: string;
  readonly linesAddedPerPrompt: number;
  readonly linesAddedPerWord: number;
  readonly peakLinesPerMin15m: number;
  readonly peakLinesPerMinAt: string;
}

export interface BuildlogTrailReceipt {
  readonly promptId: string;
  readonly calls: number;
  readonly workerCalls: number;
  readonly pricedCalls: number;
  readonly microfuel: number | null;
  readonly tokenRecords: number;
  readonly inputTokens: number;
  readonly cachedInputTokens: number;
  readonly outputTokens: number;
  readonly toolCalls: number;
  readonly timedTools: number;
  readonly toolMs: number;
}

export interface BuildlogTrailCapture {
  readonly schema: "vapor-trail.buildlog.scoped.v1";
  readonly eventsSha256: string;
  readonly basis: string;
  readonly receipts: readonly BuildlogTrailReceipt[];
}

export interface BuildlogOperatorTelemetry {
  readonly trail?: BuildlogTrailCapture;
  readonly stats: BuildlogOperatorStats;
  readonly events: readonly BuildlogPromptEvent[];
  readonly habits: readonly BuildlogHabitPattern[];
  readonly featuredQuotes: readonly BuildlogPromptQuote[];
  readonly attribution: BuildlogDeliveryAttribution;
  readonly sources?: readonly BuildlogProviderSource[] | undefined;
  readonly tokenUsage?: readonly BuildlogTokenUsage[] | undefined;
  readonly workerTokenUsage?: readonly BuildlogWorkerTokenUsage[] | undefined;
}

export interface BuildlogSeriesPoint {
  readonly startMs: number;
  readonly endMs: number;
  readonly label: string;
  readonly commits: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly cumulativeInsertions: number;
  readonly cumulativeCommits: number;
  readonly prompts: number;
  readonly promptWords: number;
  readonly activeSessions: number;
}

export interface BuildlogChapterHighlight {
  readonly label: string;
  readonly detail: string;
  readonly repo: string;
  readonly sha: string;
  readonly prNumber?: number | undefined;
}

export interface BuildlogChapterInput {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly strategy: string;
  readonly narrative: readonly string[];
  readonly highlights: readonly BuildlogChapterHighlight[];
  readonly prompts?: readonly BuildlogPromptQuote[] | undefined;
  readonly tags: readonly string[];
  readonly commits: readonly BuildlogCommitRef[];
  readonly editor: string;
  readonly editedAt: string;
}

export interface BuildlogChapter {
  readonly id: string;
  readonly index: string;
  readonly title: string;
  readonly strategy: string;
  readonly narrative: readonly string[];
  readonly highlights: readonly BuildlogChapterHighlight[];
  readonly prompts?: readonly BuildlogPromptQuote[] | undefined;
  readonly tags: readonly string[];
  readonly editor: string;
  readonly editedAt: string;
  readonly windowStart: string;
  readonly windowEnd: string;
  readonly windowStartMs: number;
  readonly windowEndMs: number;
  readonly durationMinutes: number;
  readonly commitCount: number;
  readonly reposTouched: readonly string[];
  readonly insertions: number;
  readonly deletions: number;
  readonly filesChanged: number;
  readonly commits: readonly BuildlogCommit[];
}

export interface BuildlogVelocityBucket {
  readonly startMs: number;
  readonly endMs: number;
  readonly label: string;
  readonly total: number;
  readonly byRepo: Readonly<Record<string, number>>;
}

export interface BuildlogRepoSummary {
  readonly repo: BuildlogRepo;
  readonly commitCount: number;
  readonly firstCommitMs: number;
  readonly lastCommitMs: number;
  readonly insertions: number;
  readonly deletions: number;
  readonly filesChanged: number;
}

export interface BuildlogMeta {
  readonly title: string;
  readonly subtitle: string;
  readonly thesis: string;
  readonly editorialVoice: string;
  readonly updatedAt: string;
}

export interface BuildlogStats {
  readonly totalCommits: number;
  readonly totalRepos: number;
  readonly totalChapters: number;
  readonly coveredCommits: number;
  readonly unsummarizedCommits: number;
  readonly spanStart: string;
  readonly spanEnd: string;
  readonly spanStartMs: number;
  readonly spanEndMs: number;
  readonly spanMinutes: number;
  readonly commitsPerHour: number;
  readonly totalInsertions: number;
  readonly totalDeletions: number;
  readonly totalFilesChanged: number;
}

export interface BuildlogDataset {
  readonly schemaVersion: 1;
  readonly meta: BuildlogMeta;
  readonly stats: BuildlogStats;
  readonly repos: readonly BuildlogRepoSummary[];
  readonly velocityBuckets: readonly BuildlogVelocityBucket[];
  readonly chapters: readonly BuildlogChapter[];
  readonly operator?: BuildlogOperatorTelemetry | undefined;
  readonly ciExamples?: readonly BuildlogCiExample[];
}

export interface BuildlogRepoWatermark {
  readonly lastSeenSha: string;
  readonly lastSyncedAt: string;
  readonly commitCount: number;
}

export interface BuildlogCommitCache {
  readonly schemaVersion: 1;
  readonly updatedAt: string;
  readonly watermarks: Readonly<Record<string, BuildlogRepoWatermark>>;
  readonly commits: readonly BuildlogCommit[];
}

export interface BuildlogChaptersFile {
  readonly schemaVersion: 1;
  readonly meta: BuildlogMeta;
  readonly habits?: readonly BuildlogHabitPattern[] | undefined;
  readonly featuredQuotes?: readonly BuildlogPromptQuote[] | undefined;
  readonly chapters: readonly BuildlogChapterInput[];
}

export interface BuildlogPromptSessionWatermark {
  readonly mtimeMs: number;
  readonly lastTimestampMs: number;
  readonly promptCount: number;
  readonly parserVersion?: number | undefined;
  readonly provider?: BuildlogProvider | undefined;
}

export interface BuildlogPromptsCache {
  readonly schemaVersion: 1;
  readonly updatedAt: string;
  readonly commitCacheUpdatedAt?: string | undefined;
  readonly minimumTimestampMs?: number | undefined;
  readonly watermarks: Readonly<Record<string, BuildlogPromptSessionWatermark>>;
  readonly events: readonly BuildlogPromptEvent[];
  readonly sources?: readonly BuildlogProviderSource[] | undefined;
}
