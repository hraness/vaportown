import type { BuildlogPromptEvent, BuildlogProvider, BuildlogTokenUsage, BuildlogWorkerTokenUsage } from "@vaportown/contracts";
import { buildlogCodexHumanStarts, inspectBuildlogProviderTranscript } from "./buildlog-providers.js";

type Row = Record<string, unknown>;
interface Counters { readonly inputTokens: number; readonly cachedInputTokens: number; readonly outputTokens: number }
export interface BuildlogTokenObservation extends Counters {
  readonly promptId: string;
  readonly sessionKey: string;
  readonly provider: BuildlogProvider;
  readonly usageRecords: number;
}
const PROVIDERS = ["antigravity", "codex", "claude"] as const;
const object = (value: unknown): Row => value !== null && typeof value === "object" && !Array.isArray(value) ? value as Row : {};
const count = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
const providerOf = (event: BuildlogPromptEvent): BuildlogProvider => event.provider ?? "antigravity";
function rowsOf(raw: string): Row[] {
  const result: Row[] = [];
  for (const line of raw.split("\n")) {
    try { const row = object(JSON.parse(line)); if (Object.keys(row).length) result.push(row); } catch { /* Partial active-log tails have no usage yet. */ }
  }
  return result;
}
function counters(input: unknown, cached: unknown, output: unknown): Counters | null {
  return count(input) && count(cached) && count(output) && cached <= input && Number.isSafeInteger(input + output)
    ? { inputTokens: input, cachedInputTokens: cached, outputTokens: output } : null;
}
function plus(a: Counters, b: Counters): Counters | null {
  return counters(a.inputTokens + b.inputTokens, a.cachedInputTokens + b.cachedInputTokens, a.outputTokens + b.outputTokens);
}
function inWindow(timestamp: number, events: readonly BuildlogPromptEvent[]): BuildlogPromptEvent | undefined {
  // At an exact shared boundary the later human request owns the observation.
  return events.findLast(event => Number.isFinite(timestamp) && timestamp >= event.timestampMs &&
    timestamp <= (event.observedEndMs ?? event.timestampMs));
}

/**
 * Read usage only inside already-published parent-turn windows. No request text,
 * native identity, source path, or later observation is projected.
 *
 * AGY emits per-response fresh input + cache reads + output (its own accounting
 * routine adds those three). SYSTEM CHECKPOINT/compaction rows are excluded.
 * Codex total_token_usage is cumulative; input already includes cached input,
 * and output already includes reasoning. Duplicate snapshots add zero. A reset
 * or missing origin establishes a new baseline without claiming its first cost.
 * Claude assistant usage is per message: input excludes cache read/creation,
 * which are added once; streamed representations of one message are not summed.
 */
export function projectBuildlogTokenUsage(raw: string, provider: BuildlogProvider,
  sessionEvents: readonly BuildlogPromptEvent[]): readonly BuildlogTokenObservation[] {
  return projectUsage(rowsOf(raw), raw, provider, sessionEvents);
}

function projectUsage(rows: Row[], raw: string, provider: BuildlogProvider,
  sessionEvents: readonly BuildlogPromptEvent[]): readonly BuildlogTokenObservation[] {
  const events = sessionEvents.filter(event => providerOf(event) === provider).sort((a, b) => a.timestampMs - b.timestampMs);
  if (!events.length) return [];
  if (new Set(events.map(event => event.sessionKey)).size !== 1) throw new Error("Token projection requires one admitted parent source.");
  const observations = new Map<string, BuildlogTokenObservation>();
  const record = (event: BuildlogPromptEvent | undefined, usage: Counters) => {
    if (!event) return;
    const prior = observations.get(event.id);
    const total = prior ? plus(prior, usage) : usage;
    if (!total) throw new Error("Recorded token counters exceed the exact integer range.");
    observations.set(event.id, { ...total, promptId: event.id, sessionKey: event.sessionKey, provider,
      usageRecords: (prior?.usageRecords ?? 0) + 1 });
  };
  if (provider === "antigravity") {
    if (rows.some(row => String(row.source).toLowerCase() === "subagent")) return [];
    const seen = new Set<string>();
    for (const row of rows) {
      if (row.source !== "MODEL" || row.type !== "PLANNER_RESPONSE" ||
          !count(row.input_tokens) || !count(row.cache_read_tokens)) continue;
      const usage = counters(row.input_tokens + row.cache_read_tokens, row.cache_read_tokens, row.output_tokens);
      if (!usage) continue;
      // A step index can be reused by a different real call. Only an exact
      // transport mirror is redundant; content stays private inside this set.
      const identity = JSON.stringify(row);
      if (seen.has(identity)) continue;
      seen.add(identity);
      record(inWindow(Date.parse(String(row.created_at)), events), usage);
    }
  } else if (provider === "codex") {
    if (inspectBuildlogProviderTranscript(raw, provider).excludedHistory) return [];
    const origin = rows[0]?.type === "session_meta" && typeof object(rows[0]?.payload).id === "string";
    let previous: Counters | null = origin ? { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 } : null;
    let previousTimestamp = Number.NEGATIVE_INFINITY;
    for (const row of rows) {
      const payload = object(row.payload);
      if (row.type !== "event_msg" || payload.type !== "token_count") continue;
      const timestamp = Date.parse(String(row.timestamp));
      const total = object(object(payload.info).total_token_usage);
      const usage = counters(total.input_tokens, total.cached_input_tokens, total.output_tokens);
      if (!Number.isFinite(timestamp) || timestamp < previousTimestamp) continue;
      if (!usage) { previous = null; previousTimestamp = timestamp; continue; }
      const delta = previous ? counters(usage.inputTokens - previous.inputTokens,
        usage.cachedInputTokens - previous.cachedInputTokens, usage.outputTokens - previous.outputTokens) : null;
      previous = usage; previousTimestamp = timestamp;
      if (delta && (delta.inputTokens || delta.outputTokens)) record(inWindow(timestamp, events), delta);
    }
  } else {
    if (inspectBuildlogProviderTranscript(raw, provider).excludedHistory) return [];
    const messages = new Map<string, { event: BuildlogPromptEvent; usage: Counters }>();
    for (const row of rows) {
      if (row.type !== "assistant") continue;
      const event = inWindow(Date.parse(String(row.timestamp)), events);
      if (!event) continue;
      const message = object(row.message), usage = object(message.usage);
      const cached = usage.cache_read_input_tokens ?? 0, written = usage.cache_creation_input_tokens ?? 0;
      if (!count(usage.input_tokens) || !count(cached) || !count(written)) continue;
      const normalized = counters(usage.input_tokens + cached + written, cached, usage.output_tokens);
      if (!normalized) continue;
      const id = typeof message.id === "string" ? message.id : typeof row.uuid === "string" ? row.uuid : JSON.stringify(row);
      const prior = messages.get(id);
      if (!prior) messages.set(id, { event, usage: normalized });
      else if (normalized.inputTokens >= prior.usage.inputTokens && normalized.cachedInputTokens >= prior.usage.cachedInputTokens &&
          normalized.outputTokens >= prior.usage.outputTokens) messages.set(id, { event: prior.event, usage: normalized });
    }
    for (const { event, usage } of messages.values()) record(event, usage);
  }
  return [...observations.values()].sort((a, b) => a.promptId.localeCompare(b.promptId));
}

export function summarizeBuildlogTokenUsage(observations: readonly BuildlogTokenObservation[],
  events: readonly BuildlogPromptEvent[]): readonly BuildlogTokenUsage[] {
  const admitted = new Map(events.map(event => [event.id, event]));
  const unique = new Map<string, BuildlogTokenObservation>();
  for (const observation of observations) {
    const event = admitted.get(observation.promptId);
    if (!event || event.sessionKey !== observation.sessionKey || providerOf(event) !== observation.provider ||
        !counters(observation.inputTokens, observation.cachedInputTokens, observation.outputTokens) ||
        !count(observation.usageRecords) || observation.usageRecords < 1 || unique.has(observation.promptId)) continue;
    unique.set(observation.promptId, observation);
  }
  return PROVIDERS.map(provider => {
    const selected = [...unique.values()].filter(observation => observation.provider === provider);
    let total: Counters = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
    for (const observation of selected) {
      const next = plus(total, observation);
      if (!next) throw new Error("Recorded token counters exceed the exact integer range.");
      total = next;
    }
    const usageRecords = selected.reduce((sum, observation) => sum + observation.usageRecords, 0);
    if (!Number.isSafeInteger(usageRecords)) throw new Error("Recorded usage count exceeds the exact integer range.");
    return { provider, inputTokens: selected.length ? total.inputTokens : null,
      cachedInputTokens: selected.length ? total.cachedInputTokens : null, outputTokens: selected.length ? total.outputTokens : null,
      coveredPrompts: selected.length, coveredSessions: new Set(selected.map(observation => observation.sessionKey)).size,
      usageRecords };
  });
}

/** Validate public cache boundaries before compiling optional local usage. */
export function isBuildlogTokenUsageLedger(value: unknown, events: readonly BuildlogPromptEvent[]): value is readonly BuildlogTokenUsage[] {
  if (!Array.isArray(value) || value.length !== PROVIDERS.length) return false;
  return PROVIDERS.every((provider, index) => {
    const row = object(value[index]), population = events.filter(event => providerOf(event) === provider);
    if (Object.keys(row).sort().join(",") !== "cachedInputTokens,coveredPrompts,coveredSessions,inputTokens,outputTokens,provider,usageRecords" ||
        row.provider !== provider || !count(row.coveredPrompts) || row.coveredPrompts > population.length ||
        !count(row.coveredSessions) || row.coveredSessions > new Set(population.map(event => event.sessionKey)).size ||
        row.coveredSessions > row.coveredPrompts || !count(row.usageRecords)) return false;
    return row.coveredPrompts === 0
      ? row.coveredSessions === 0 && row.usageRecords === 0 && row.inputTokens === null && row.cachedInputTokens === null && row.outputTokens === null
      : row.coveredSessions > 0 && row.usageRecords >= row.coveredPrompts && counters(row.inputTokens, row.cachedInputTokens, row.outputTokens) !== null;
  });
}

/** Exact tool-result envelope, never prose, a supplied path, or a mentioned identifier. */
export function buildlogAntigravitySpawns(raw: string, events: readonly BuildlogPromptEvent[]) {
  const spawns: { id: string; timestampMs: number; event: BuildlogPromptEvent }[] = [];
  let invoked = false;
  for (const row of rowsOf(raw)) {
    if (row.source === "MODEL" && row.type === "PLANNER_RESPONSE") {
      invoked = Array.isArray(row.tool_calls) && row.tool_calls.some(call => object(call).name === "invoke_subagent");
    }
    if (!invoked || row.source !== "MODEL" || row.type !== "GENERIC" || typeof row.content !== "string") continue;
    const match = /^Created At: [^\n]+\nCompleted At: [^\n]+\nCreated the following subagent:\n(\{[^}]*\})/.exec(row.content);
    if (!match) continue;
    let id: unknown;
    try { id = object(JSON.parse(match[1]!)).conversationId; } catch { continue; }
    const timestampMs = Date.parse(String(row.created_at)), event = inWindow(timestampMs, events);
    if (typeof id === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id) && event) {
      spawns.push({ id, timestampMs, event });
    }
  }
  return spawns;
}

/** A newly launched Antigravity transcript contains a single delegated task.
 * Stop at its first user input if the conversation is subsequently repurposed. */
export function projectBuildlogAntigravityWorker(raw: string, spawnMs: number, event: BuildlogPromptEvent, through: number) {
  if (!inWindow(spawnMs, [event])) return undefined;
  const all = rowsOf(raw);
  const takeover = all.findIndex(row => row.type === "USER_INPUT");
  const rows = takeover < 0 ? all : all.slice(0, takeover);
  const bounded = { ...event, timestampMs: spawnMs, observedEndMs: through };
  return projectUsage(rows, raw, "antigravity", [bounded])[0];
}

export function isBuildlogWorkerUsageLedger(value: unknown, events: readonly BuildlogPromptEvent[]): value is readonly BuildlogWorkerTokenUsage[] {
  if (!Array.isArray(value) || value.length !== PROVIDERS.length) return false;
  return PROVIDERS.every((provider, index) => {
    const row = object(value[index]);
    if (Object.keys(row).sort().join(",") !== "cachedInputTokens,coveredSessions,discoveredSessions,inputTokens,outputTokens,provider,usageRecords" ||
        row.provider !== provider || !count(row.discoveredSessions) || !count(row.coveredSessions) ||
        row.coveredSessions > row.discoveredSessions || !count(row.usageRecords) ||
        row.discoveredSessions > 0 && !events.some(event => providerOf(event) === provider)) return false;
    return row.coveredSessions ? row.usageRecords >= row.coveredSessions && counters(row.inputTokens, row.cachedInputTokens, row.outputTokens) !== null
      : row.usageRecords === 0 && row.inputTokens === null && row.cachedInputTokens === null && row.outputTokens === null;
  });
}

/** Native response receipts can arrive after the last visible assistant action.
 * Bind a real provider turn to an observed request first, then follow that exact ID
 * through the shared cutoff. Never infer a join from another conversation's clock. */
export function buildlogCodexReceiptTurns(raw: string, nativeId: string, events: readonly BuildlogPromptEvent[]) {
  const turns = new Map<string, { event: BuildlogPromptEvent; until: number }[]>();
  const admitted = new Set(events.map(event => event.timestampMs));
  const excluded = buildlogCodexHumanStarts(raw).filter(start => !admitted.has(start)).sort((a, b) => a - b);
  for (const row of rowsOf(raw)) {
    if (row.type !== "token_usage_record") continue;
    const payload = object(row.payload);
    if (payload.thread_id !== nativeId || typeof payload.turn_id !== "string" || payload.turn_id !== payload.root_turn_id) continue;
    const event = inWindow(Date.parse(String(row.timestamp)), events);
    if (!event) continue;
    const group = turns.get(payload.turn_id) ?? [];
    if (group.some(item => item.event.id === event.id)) continue;
    group.push({ event, until: excluded.find(stamp => stamp > event.timestampMs) ?? Infinity });
    group.sort((a, b) => a.event.timestampMs - b.event.timestampMs);
    turns.set(payload.turn_id, group);
  }
  return turns;
}

export function projectBuildlogCodexReceipts(raw: string, nativeId: string, turns: ReadonlyMap<string, readonly { event: BuildlogPromptEvent; until: number }[]>,
  through: number, workerStart?: number): readonly BuildlogTokenObservation[] {
  const rows = rowsOf(raw), meta = object(rows[0]?.payload);
  if (rows[0]?.type !== "session_meta" || meta.id !== nativeId) return [];
  let boundary = 0;
  if (workerStart !== undefined) {
    if (meta.thread_source !== "subagent" || Date.parse(String(meta.timestamp)) !== workerStart) return [];
    const own = rows.find(row => row.type === "event_msg" && object(row.payload).type === "thread_settings_applied" &&
      object(row.payload).thread_id === nativeId);
    if (!count(own?.ordinal) || (meta.forked_from_id !== undefined || meta.subagent_history_start_ordinal !== undefined) &&
        own.ordinal !== meta.subagent_history_start_ordinal) return [];
    boundary = own.ordinal;
  } else if (inspectBuildlogProviderTranscript(raw, "codex").excludedHistory) return [];
  const receipts = new Map<string, string>(), observed = new Map<string, BuildlogTokenObservation>();
  for (const row of rows) {
    if (row.type !== "token_usage_record" || !count(row.ordinal) || row.ordinal < boundary) continue;
    const payload = object(row.payload), time = Date.parse(String(row.timestamp)), usage = object(payload.usage);
    if (payload.thread_id !== nativeId || typeof payload.turn_id !== "string" || typeof payload.root_turn_id !== "string" ||
        typeof payload.response_id !== "string" || !payload.response_id || !Number.isFinite(time) || time > through) continue;
    if (workerStart === undefined && payload.turn_id !== payload.root_turn_id || workerStart !== undefined && time < workerStart) continue;
    const event = turns.get(payload.root_turn_id)?.findLast(item => time >= item.event.timestampMs && time < item.until)?.event;
    const delta = counters(usage.input_tokens, usage.cached_input_tokens, usage.output_tokens);
    if (!event || time < event.timestampMs || !delta) continue;
    const fingerprint = JSON.stringify([event.id, payload.turn_id, delta]);
    const prior = receipts.get(payload.response_id);
    if (prior !== undefined) {
      if (prior !== fingerprint) throw new Error("Conflicting native token receipts.");
      continue;
    }
    receipts.set(payload.response_id, fingerprint);
    const previous = observed.get(event.id);
    const sum = previous ? plus(previous, delta) : delta;
    if (!sum) throw new Error("Recorded token counters exceed the exact integer range.");
    observed.set(event.id, { ...sum, provider: "codex", sessionKey: event.sessionKey, promptId: event.id,
      usageRecords: (previous?.usageRecords ?? 0) + 1 });
  }
  return [...observed.values()];
}

/** Sidechain Claude worker launched inside an admitted parent turn and bounded by the shared cutoff. */
export function projectBuildlogClaudeWorker(
  raw: string,
  parentNativeId: string,
  parentEvents: readonly BuildlogPromptEvent[],
  through: number,
): BuildlogTokenObservation | undefined {
  const events = parentEvents.filter(event => providerOf(event) === "claude").sort((a, b) => a.timestampMs - b.timestampMs);
  if (!events.length) return undefined;
  const rows = rowsOf(raw);
  if (!rows.some(row => row.isSidechain === true && typeof row.agentId === "string")) return undefined;
  if (!rows.some(row => row.sessionId === parentNativeId) ||
      rows.some(row => row.sessionId !== undefined && row.sessionId !== parentNativeId)) return undefined;
  const timestamps = rows.map(row => Date.parse(String(row.timestamp))).filter(Number.isFinite);
  if (!timestamps.length) return undefined;
  const spawnMs = Math.min(...timestamps);
  if (spawnMs > through) return undefined;
  const event = inWindow(spawnMs, events);
  if (!event) return undefined;
  const messages = new Map<string, Counters>();
  for (const row of rows) {
    if (row.type !== "assistant") continue;
    const timestamp = Date.parse(String(row.timestamp));
    if (!Number.isFinite(timestamp) || timestamp < spawnMs || timestamp > through) continue;
    const message = object(row.message), usage = object(message.usage);
    const cached = usage.cache_read_input_tokens ?? 0, written = usage.cache_creation_input_tokens ?? 0;
    if (!count(usage.input_tokens) || !count(cached) || !count(written)) continue;
    const normalized = counters(usage.input_tokens + cached + written, cached, usage.output_tokens);
    if (!normalized) continue;
    const id = typeof message.id === "string" ? message.id : typeof row.uuid === "string" ? row.uuid : JSON.stringify(row);
    const prior = messages.get(id);
    if (!prior || (normalized.inputTokens >= prior.inputTokens &&
        normalized.cachedInputTokens >= prior.cachedInputTokens &&
        normalized.outputTokens >= prior.outputTokens)) {
      messages.set(id, normalized);
    }
  }
  if (!messages.size) return undefined;
  let total: Counters = { inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
  for (const usage of messages.values()) {
    const next = plus(total, usage);
    if (!next) throw new Error("Recorded token counters exceed the exact integer range.");
    total = next;
  }
  return {
    ...total,
    promptId: event.id,
    sessionKey: event.sessionKey,
    provider: "claude",
    usageRecords: messages.size,
  };
}
