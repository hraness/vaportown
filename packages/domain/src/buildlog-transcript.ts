import type {
  BuildlogCommit,
  BuildlogPromptEvent,
  BuildlogProvider,
  BuildlogPullRequest,
  BuildlogPullRequestReport,
  BuildlogRepo,
} from "@vaportown/contracts";

export const BUILDLOG_TRANSCRIPT_PARSER_VERSION = 5;

const VAPOR_REQUEST = /\bvapor(?:\.town|town|-(?:browser|mac|diagrams|music|forum|plugin-claude-reset))?\b|\brex dispatch\b/i;
const UNRELATED_REQUEST = /ohputer\.com|dawn website|dawn posthog|ra project from hraness|delete all the blog posts/i;
const DELIVERY_REPORT = /\b(?:merged|shipped|delivered)\b/i;

type Row = Record<string, unknown>;

function contentOf(row: Row): string {
  if (typeof row.content === "string") return row.content;
  if (row.content && typeof row.content === "object") {
    const content = row.content as Row;
    if (typeof content.text === "string") return content.text;
    if (typeof content.user_response === "string") return content.user_response;
  }
  return "";
}

function requestOf(row: Row, nativeRequests = false): string | null {
  if (String(row.type).toUpperCase() !== "USER_INPUT") return null;
  const content = contentOf(row);
  if (nativeRequests) {
    const request = content.trim();
    return request && !/^(?:\[Message\]|PR watch:|<SYSTEM)/i.test(request) ? request : null;
  }
  const opening = "<USER_REQUEST>";
  const start = content.indexOf(opening);
  if (start < 0) return null;
  const bodyStart = start + opening.length;
  const end = content.indexOf("</USER_REQUEST>", bodyStart);
  if (end < 0) return null;
  const request = content.slice(bodyStart, end).trim();
  if (!request || /^(?:\[Message\]|PR watch:|<SYSTEM)/i.test(request)) return null;
  return request;
}

function timestampOf(row: Row, nativeRequests: boolean): string {
  const authoritative = typeof row.created_at === "string" ? row.created_at : "";
  if (nativeRequests || !Number.isFinite(Date.parse(authoritative))) return authoritative;
  const content = contentOf(row);
  const requestStart = content.indexOf("<USER_REQUEST>");
  const requestEnd = requestStart < 0 ? -1 : content.indexOf("</USER_REQUEST>", requestStart + "<USER_REQUEST>".length);
  if (requestEnd < 0) return authoritative;
  const metadataStart = content.indexOf("<ADDITIONAL_METADATA>", requestEnd + "</USER_REQUEST>".length);
  if (metadataStart < 0) return authoritative;
  const bodyStart = metadataStart + "<ADDITIONAL_METADATA>".length;
  const metadataEnd = content.indexOf("</ADDITIONAL_METADATA>", bodyStart);
  if (metadataEnd < 0) return authoritative;
  const local = content.slice(bodyStart, metadataEnd).match(/The current local time is:\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2}))/)?.[1];
  return local !== undefined && Date.parse(local) === Date.parse(authoritative) ? local : authoritative;
}

export function isVaporBuildlogRequest(request: string): boolean {
  return VAPOR_REQUEST.test(request) && !UNRELATED_REQUEST.test(request);
}

function readRows(raw: string): Row[] {
  const rows: Row[] = [];
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    try {
      const row: unknown = JSON.parse(line);
      if (row && typeof row === "object" && !Array.isArray(row)) rows.push(row as Row);
    } catch {
      // A running transcript may end with a partially written JSON line.
    }
  }
  return rows;
}

/** Admission inspects the owner's first request, never references in tool output. */
export function hasVaporBuildlogFirstRequest(raw: string): boolean {
  for (const row of readRows(raw)) {
    const request = requestOf(row);
    if (request !== null) return isVaporBuildlogRequest(request);
  }
  return false;
}

function deliveryReferences(
  content: string,
  observedAtMs: number,
  repos: readonly BuildlogRepo[],
  commits: readonly BuildlogCommit[],
): BuildlogPullRequestReport[] {
  if (!DELIVERY_REPORT.test(content)) return [];
  const refs = new Map<string, BuildlogPullRequestReport>();
  const add = (repo: string, number: number) => {
    if (commits.some((c) => c.repo === repo && c.prNumber === number)) {
      refs.set(`${repo}#${number}`, { repo, number, observedAtMs });
    }
  };
  for (const repo of repos) {
    const slugs = new Set([repo.github]);
    if (repo.github === `vaportown/${repo.id}`) slugs.add(`hraness/${repo.id}`);
    const prefixes = [
      ...[...slugs].flatMap((slug) => [`https://github.com/${slug}/pull/`, `${slug}#`]),
      `${repo.id}#`,
    ];
    for (const prefix of prefixes) {
      let from = 0;
      for (let start = content.indexOf(prefix, from); start >= 0; start = content.indexOf(prefix, from)) {
        from = start + prefix.length;
        if (start > 0 && /[A-Za-z0-9_./-]/.test(content[start - 1]!)) continue;
        let end = from;
        while (end < content.length && end - from < 10 && content[end]! >= "0" && content[end]! <= "9") end++;
        if (end > from && !/[A-Za-z0-9_]/.test(content[end] ?? "")) add(repo.id, Number(content.slice(from, end)));
      }
    }
  }
  for (const match of content.matchAll(/\b[0-9a-f]{7,40}\b/g)) {
    const matching = commits.filter((c) => c.sha.startsWith(match[0]));
    if (matching.length === 1 && matching[0]?.prNumber !== undefined) {
      add(matching[0].repo, matching[0].prNumber);
    }
  }
  return [...refs.values()].sort((a, b) => a.repo.localeCompare(b.repo) || a.number - b.number);
}

/**
 * Pure, privacy-preserving projection of an admitted parent transcript. Session
 * span and turn span are observed elapsed time, including waits, never CPU time.
 */
export function parseBuildlogTranscript(
  raw: string,
  sessionKey: string,
  repos: readonly BuildlogRepo[],
  commits: readonly BuildlogCommit[],
  minimumTimestampMs: number,
  options: { readonly provider?: BuildlogProvider; readonly initialScope?: boolean; readonly nativeRequests?: boolean; readonly reviewedStarts?: ReadonlySet<number>; readonly through?: number } = {},
): readonly BuildlogPromptEvent[] {
  const rows = readRows(raw);
  if (rows.some((row) => String(row.source).toLowerCase() === "subagent" ||
    (String(row.type).toUpperCase() === "USER_INPUT" && /\byou are (?:a )?subagent\b/i.test(contentOf(row))))) {
    return [];
  }
  type Turn = {
    event: BuildlogPromptEvent;
    endMs: number;
    toolCalls: number;
    sawActivity: boolean;
    reports: Map<string, BuildlogPullRequestReport>;
  };
  const turns: Turn[] = [];
  let current: Turn | null = null;
  let vaporScope = options.initialScope ?? false;
  for (const row of rows) {
    if (options.through !== undefined && Date.parse(String(row.created_at)) > options.through) continue;
    const request = requestOf(row, options.nativeRequests);
    if (request !== null) {
      current = null;
      const timestamp = timestampOf(row, options.nativeRequests ?? false);
      const timestampMs = Date.parse(timestamp);
      if (options.reviewedStarts) {
        vaporScope = options.reviewedStarts.has(timestampMs);
      } else {
        if (UNRELATED_REQUEST.test(request)) { vaporScope = false; continue; }
        if (isVaporBuildlogRequest(request)) vaporScope = true;
      }
      if (!vaporScope || !Number.isFinite(timestampMs) || timestampMs < minimumTimestampMs) continue;
      const suffix = Number.isInteger(row.step_index) ? `:${row.step_index}` : "";
      current = {
        event: {
          id: `${sessionKey}:${timestampMs}${suffix}`,
          sessionKey,
          timestamp,
          timestampMs,
          words: request.split(/\s+/).length,
          chars: request.length,
          provider: options.provider ?? "antigravity",
        },
        endMs: timestampMs,
        toolCalls: 0,
        sawActivity: false,
        reports: new Map(),
      };
      turns.push(current);
      continue;
    }
    if (!current || row.source !== "MODEL") continue;
    const timestampMs = typeof row.created_at === "string" ? Date.parse(row.created_at) : NaN;
    if (!Number.isFinite(timestampMs) || timestampMs < current.event.timestampMs) continue;
    current.sawActivity = true;
    current.endMs = Math.max(current.endMs, timestampMs);
    if (Array.isArray(row.tool_calls)) current.toolCalls += row.tool_calls.length;
    if (row.type === "PLANNER_RESPONSE") {
      for (const report of deliveryReferences(contentOf(row), timestampMs, repos, commits)) {
        current.reports.set(`${report.repo}#${report.number}`, report);
      }
    }
  }
  return turns.map(({ event, endMs, toolCalls, sawActivity, reports }) => ({
    ...event,
    toolCalls,
    ...(sawActivity ? { observedEndMs: endMs, turnDurationSec: (endMs - event.timestampMs) / 1000 } : {}),
    ...(reports.size ? { reportedPullRequests: [...reports.values()].sort((a, b) => a.repo.localeCompare(b.repo) || a.number - b.number) } : {}),
  }));
}

/** Admit only receipts independently tied to the exact cached merge commit. */
export function mergeBuildlogPullRequests(
  existing: readonly BuildlogPullRequest[],
  incoming: readonly BuildlogPullRequest[],
  commits: readonly BuildlogCommit[],
): readonly BuildlogPullRequest[] {
  const byKey = new Map<string, BuildlogPullRequest>();
  for (const receipt of [...existing, ...incoming]) {
    const key = `${receipt.repo}#${receipt.number}`;
    if (byKey.has(key)) continue;
    const createdMs = Date.parse(receipt.createdAt);
    const mergedMs = Date.parse(receipt.mergedAt);
    if (!Number.isFinite(createdMs) || !Number.isFinite(mergedMs) || mergedMs < createdMs) continue;
    if (![receipt.number, receipt.insertions, receipt.deletions, receipt.filesChanged].every(Number.isSafeInteger) ||
      receipt.number < 1 || receipt.insertions < 0 || receipt.deletions < 0 || receipt.filesChanged < 0) continue;
    const commit = commits.find((c) => c.repo === receipt.repo && c.prNumber === receipt.number && c.sha === receipt.mergeCommitSha);
    if (!commit) continue;
    const expectedUrl = commit.prUrl ?? commit.commitUrl.replace(/\/commit\/[0-9a-f]{40}$/, `/pull/${receipt.number}`);
    const canonicalizeOrg = (u: string) => u.replace(/^https:\/\/github\.com\/hraness\//, "https://github.com/vaportown/");
    if (canonicalizeOrg(receipt.url) !== canonicalizeOrg(expectedUrl)) continue;
    byKey.set(key, { ...receipt, url: canonicalizeOrg(expectedUrl) });
  }
  return [...byKey.values()].sort((a, b) => a.repo.localeCompare(b.repo) || a.number - b.number);
}
