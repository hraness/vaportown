import type { BuildlogCommit, BuildlogPromptEvent, BuildlogProvider, BuildlogProviderSource, BuildlogRepo } from "@vaportown/contracts";
import { isVaporBuildlogRequest, parseBuildlogTranscript } from "./buildlog-transcript.js";

type Row = Record<string, unknown>;
type NativeProvider = Exclude<BuildlogProvider, "antigravity">;
export interface BuildlogProviderTranscriptInfo {
  readonly nativeId?: string;
  readonly cwd?: string;
  readonly excludedHistory: boolean;
  readonly hasExplicitVaporRequest: boolean;
}

function object(value: unknown): Row {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
}
function rowsOf(raw: string): Row[] {
  const rows: Row[] = [];
  for (const line of raw.split("\n")) {
    try { const row = object(JSON.parse(line)); if (Object.keys(row).length) rows.push(row); } catch { /* An active log may end mid-row. */ }
  }
  return rows;
}
function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.flatMap(value => {
    const part = object(value);
    return ["text", "input_text", "output_text"].includes(String(part.type)) && typeof part.text === "string" ? [part.text] : [];
  }).join("\n");
}

/** Transport images and instruction envelopes are not words submitted in a task prompt. */
function humanText(content: unknown): string | null {
  const input = textOf(content).trim();
  const replyTag = "<send_user_message_question_reply>";
  if (input.startsWith(replyTag)) {
    try {
      const closing = input.indexOf("</send_user_message_question_reply>", replyTag.length);
      if (closing < 0) return null;
      const replies: unknown = JSON.parse(input.slice(replyTag.length, closing));
      if (!Array.isArray(replies)) return null;
      const answers = replies.map(reply => object(reply).answer).filter((answer): answer is string => typeof answer === "string");
      return answers.join("\n").trim() || null;
    } catch { return null; }
  }
  const chunks: string[] = [];
  let cursor = 0;
  for (let start = input.indexOf("<image ", cursor); start >= 0; start = input.indexOf("<image ", cursor)) {
    const end = input.indexOf("</image>", start);
    if (end < 0) return null;
    chunks.push(input.slice(cursor, start));
    cursor = end + "</image>".length;
  }
  chunks.push(input.slice(cursor));
  const text = chunks.join("").replace(/\[Image #[0-9]{1,6}\]/g, "").trim();
  if (!text || /^(?:# AGENTS\.md instructions|<INSTRUCTIONS>|<user_instructions>|<developer_instructions>|<environment_context>|<environment_details>|<turn_aborted>|<local-command-|<command-name>|<system-reminder>|<task-notification>|\[Message\]|PR watch:|This session is being continued|The following is a summary|You are a subagent|Message Type: (?:NEW_TASK|MESSAGE))/i.test(text)) return null;
  return text;
}
function codexMeta(rows: readonly Row[]): Row {
  return object(rows.find(row => row.type === "session_meta")?.payload);
}
function codexExcluded(meta: Row): boolean {
  const source = object(meta.source);
  // Forked files contain copied parent requests with rewritten timestamps. Until
  // an independent human boundary is available, exclude their inherited history.
  return meta.thread_source === "subagent" || "subagent" in source ||
    typeof meta.agent_path === "string" || typeof meta.parent_thread_id === "string" ||
    typeof meta.forked_from_id === "string";
}
function codexRequest(row: Row): { text: string; format: string; identity?: string } | null {
  const payload = object(row.payload);
  if (row.type === "event_msg" && payload.type === "user_message") {
    const text = humanText(payload.message);
    return text === null ? null : { text, format: "event", ...(typeof payload.id === "string" ? { identity: payload.id } : {}) };
  }
  if (row.type !== "response_item" || payload.type !== "message" || payload.role !== "user") return null;
  const text = humanText(payload.content);
  return text === null ? null : { text, format: "response", ...(typeof payload.id === "string" ? { identity: payload.id } : {}) };
}
function claudeRequest(row: Row): string | null {
  if (row.type !== "user" || row.isMeta === true || row.isCompactSummary === true) return null;
  if (typeof row.turnOrigin === "string" && !["human", "user"].includes(row.turnOrigin)) return null;
  if (["system", "agent", "tool", "hook", "automation", "task-notification", "task_notification"].includes(String(object(row.origin).kind))) return null;
  const message = object(row.message);
  if (message.role !== undefined && message.role !== "user") return null;
  if (Array.isArray(message.content) && message.content.some(part => object(part).type === "tool_result")) return null;
  return humanText(message.content);
}

export function inspectBuildlogProviderTranscript(raw: string, provider: NativeProvider): BuildlogProviderTranscriptInfo {
  const rows = rowsOf(raw);
  if (provider === "codex") {
    const meta = codexMeta(rows);
    const first = rows.map(codexRequest).find(request => request !== null);
    return {
      ...(typeof meta.id === "string" ? { nativeId: meta.id } : {}),
      ...(typeof meta.cwd === "string" ? { cwd: meta.cwd } : {}),
      excludedHistory: codexExcluded(meta),
      hasExplicitVaporRequest: first !== undefined && isVaporBuildlogRequest(first.text),
    };
  }
  const first = rows.map(claudeRequest).find(request => request !== null);
  const identity = rows.find(row => typeof row.sessionId === "string") ?? {};
  const workspace = rows.find(row => typeof row.cwd === "string") ?? {};
  return {
    ...(typeof identity.sessionId === "string" ? { nativeId: identity.sessionId } : {}),
    ...(typeof workspace.cwd === "string" ? { cwd: workspace.cwd } : {}),
    excludedHistory: rows.some(row => row.isSidechain === true || typeof row.agentId === "string"),
    hasExplicitVaporRequest: first !== undefined && isVaporBuildlogRequest(first),
  };
}

function normalizedCodex(rows: readonly Row[]): Row[] {
  const result: Row[] = [];
  const seenItems = new Set<string>();
  const seenCalls = new Set<string>();
  let previous: { text: string; format: string; timestampMs: number; paired: boolean } | null = null;
  for (const [index, row] of rows.entries()) {
    const payload = object(row.payload);
    const timestamp = typeof row.timestamp === "string" ? row.timestamp : "";
    const timestampMs = Date.parse(timestamp);
    const request = codexRequest(row);
    if (request) {
      if (request.identity && seenItems.has(request.identity)) continue;
      if (request.identity) seenItems.add(request.identity);
      if (previous && previous.text === request.text && previous.format !== request.format && !previous.paired &&
          Number.isFinite(timestampMs) && Math.abs(previous.timestampMs - timestampMs) <= 2000) {
        previous.paired = true;
        continue;
      }
      previous = { text: request.text, format: request.format, timestampMs, paired: false };
      result.push({ source: "USER_EXPLICIT", type: "USER_INPUT", content: request.text, created_at: timestamp,
        step_index: Number.isSafeInteger(row.ordinal) ? row.ordinal : index });
      continue;
    }
    if (row.type === "response_item") {
      const type = String(payload.type);
      if (type === "message" && payload.role === "assistant") {
        if (typeof payload.id === "string" && seenItems.has(payload.id)) continue;
        if (typeof payload.id === "string") seenItems.add(payload.id);
        result.push({ source: "MODEL", type: "PLANNER_RESPONSE", content: textOf(payload.content), created_at: timestamp });
      } else if (["function_call", "custom_tool_call"].includes(type)) {
        const id = typeof payload.call_id === "string" ? payload.call_id : typeof payload.id === "string" ? payload.id : `row-${index}`;
        if (seenCalls.has(id)) continue;
        seenCalls.add(id);
        result.push({ source: "MODEL", type: "PLANNER_RESPONSE", tool_calls: [{}], created_at: timestamp });
      } else if (["reasoning", "function_call_output", "custom_tool_call_output", "agent_message"].includes(type)) {
        // Tool outputs and delegated agent messages contribute elapsed time only.
        result.push({ source: "MODEL", type: "GENERIC", created_at: timestamp });
      }
    } else if (row.type === "event_msg" && ["task_complete", "turn_aborted"].includes(String(payload.type))) {
      result.push({ source: "MODEL", type: "GENERIC", created_at: timestamp });
    }
  }
  return result;
}
function normalizedClaude(rows: readonly Row[]): Row[] {
  const result: Row[] = [];
  const seenRows = new Set<string>();
  const seenCalls = new Set<string>();
  for (const [index, row] of rows.entries()) {
    if (typeof row.uuid === "string" && seenRows.has(row.uuid)) continue;
    if (typeof row.uuid === "string") seenRows.add(row.uuid);
    const timestamp = typeof row.timestamp === "string" ? row.timestamp : "";
    const request = claudeRequest(row);
    if (request !== null) {
      result.push({ source: "USER_EXPLICIT", type: "USER_INPUT", content: request, created_at: timestamp, step_index: index });
      continue;
    }
    if (row.type !== "assistant" && row.type !== "user") continue;
    const message = object(row.message);
    if (row.type === "assistant") {
      const calls: Row[] = [];
      if (Array.isArray(message.content)) for (const part of message.content) {
        const item = object(part);
        if (item.type !== "tool_use") continue;
        const id = typeof item.id === "string" ? item.id : `row-${index}-${calls.length}`;
        if (!seenCalls.has(id)) { seenCalls.add(id); calls.push({}); }
      }
      result.push({ source: "MODEL", type: "PLANNER_RESPONSE", content: textOf(message.content), tool_calls: calls, created_at: timestamp });
    } else if (
      (Array.isArray(message.content) && message.content.some(part => object(part).type === "tool_result")) ||
      row.turnOrigin === "task_notification" ||
      ["task-notification", "task_notification"].includes(String(object(row.origin).kind))
    ) {
      result.push({ source: "MODEL", type: "GENERIC", created_at: timestamp });
    }
  }
  return result;
}

/** Human boundaries for receipt attribution, including off-project requests. */
export function buildlogCodexHumanStarts(raw: string): readonly number[] {
  return normalizedCodex(rowsOf(raw)).filter(row => row.type === "USER_INPUT").map(row => Date.parse(String(row.created_at))).filter(Number.isFinite);
}

export function parseBuildlogCodexTranscript(raw: string, sessionKey: string, repos: readonly BuildlogRepo[],
  commits: readonly BuildlogCommit[], minimumTimestampMs: number, initialScope = false, maximumTimestampMs = Number.POSITIVE_INFINITY, reviewedStarts?: ReadonlySet<number>): readonly BuildlogPromptEvent[] {
  const rows = rowsOf(raw);
  if (codexExcluded(codexMeta(rows))) return [];
  const qualifiedKey = sessionKey.startsWith("codex:") ? sessionKey : `codex:${sessionKey}`;
  return parseBuildlogTranscript(normalizedCodex(rows).filter(row => Date.parse(String(row.created_at)) <= maximumTimestampMs).map(row => JSON.stringify(row)).join("\n"), qualifiedKey,
    repos, commits, minimumTimestampMs, { provider: "codex", initialScope, nativeRequests: true, ...(reviewedStarts ? { reviewedStarts } : {}) });
}

export function parseBuildlogClaudeTranscript(raw: string, sessionKey: string, repos: readonly BuildlogRepo[],
  commits: readonly BuildlogCommit[], minimumTimestampMs: number, initialScope = false, maximumTimestampMs = Number.POSITIVE_INFINITY, reviewedStarts?: ReadonlySet<number>): readonly BuildlogPromptEvent[] {
  const rows = rowsOf(raw);
  if (rows.some(row => row.isSidechain === true || typeof row.agentId === "string")) return [];
  const qualifiedKey = sessionKey.startsWith("claude:") ? sessionKey : `claude:${sessionKey}`;
  return parseBuildlogTranscript(normalizedClaude(rows).filter(row => Date.parse(String(row.created_at)) <= maximumTimestampMs).map(row => JSON.stringify(row)).join("\n"), qualifiedKey,
    repos, commits, minimumTimestampMs, { provider: "claude", initialScope, nativeRequests: true, ...(reviewedStarts ? { reviewedStarts } : {}) });
}

export function summarizeBuildlogProviders(events: readonly BuildlogPromptEvent[]): readonly BuildlogProviderSource[] {
  return (["antigravity", "codex", "claude"] as const).map(provider => {
    const selected = events.filter(event => (event.provider ?? "antigravity") === provider);
    return { provider, status: selected.length ? "recorded" : "ready", promptCount: selected.length,
      sessionCount: new Set(selected.map(event => event.sessionKey)).size };
  });
}
