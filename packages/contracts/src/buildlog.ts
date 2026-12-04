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
  readonly chapters: readonly BuildlogChapterInput[];
}
