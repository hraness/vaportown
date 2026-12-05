import type {
  BuildlogCommit,
  BuildlogDelivery,
  BuildlogDeliveryAttribution,
  BuildlogPromptEvent,
  BuildlogPullRequest,
  BuildlogSeriesPoint,
} from "@vaportown/contracts";
import { attributeBuildlogDeliveries } from "./buildlog-attribution.js";

export const BUILDLOG_ESSAY_PROVIDERS = ["antigravity", "codex", "claude"] as const;
export type BuildlogEssayProvider = (typeof BUILDLOG_ESSAY_PROVIDERS)[number];
export type BuildlogEssayEvent = BuildlogPromptEvent & {
  readonly provider?: BuildlogEssayProvider | undefined;
};

/** Missing provider is the original, explicitly admitted Antigravity projection. */
export function buildlogProviderOf(event: BuildlogEssayEvent): BuildlogEssayProvider {
  return event.provider ?? "antigravity";
}

export interface BuildlogDistribution {
  readonly count: number;
  readonly min: number | null;
  readonly q25: number | null;
  readonly median: number | null;
  readonly q75: number | null;
  readonly p90: number | null;
  readonly max: number | null;
  readonly mean: number | null;
}

/** Finite observations only; empty populations have no inferred measurement. */
export function summarizeBuildlogDistribution(values: readonly number[]): BuildlogDistribution {
  // Adding 0 turns -0 into 0. The two compare equal, so the sort would otherwise leave them in
  // input order and min and max would depend on it.
  const sorted = values.filter(Number.isFinite).map(value => value + 0).sort((a, b) => a - b);
  const at = (p: number): number | null => {
    if (!sorted.length) return null;
    const index = (sorted.length - 1) * p;
    const lower = sorted[Math.floor(index)]!;
    const fraction = index - Math.floor(index);
    return lower * (1 - fraction) + sorted[Math.ceil(index)]! * fraction;
  };
  return {
    count: sorted.length,
    min: sorted[0] ?? null,
    q25: at(0.25), median: at(0.5), q75: at(0.75), p90: at(0.9),
    max: sorted.at(-1) ?? null,
    mean: sorted.length ? sorted.reduce((sum, value) => sum + value / sorted.length, 0) : null,
  };
}

export interface BuildlogEssayDelivery extends BuildlogDelivery {
  readonly provider: BuildlogEssayProvider;
  readonly prompt: BuildlogEssayEvent;
}

export interface BuildlogPromptOutcome {
  readonly promptId: string;
  readonly provider: BuildlogEssayProvider;
  readonly sessionKey: string;
  readonly timestamp: string;
  readonly timestampMs: number;
  readonly observedEndMs: number | null;
  readonly words: number;
  readonly chars: number;
  readonly toolCalls: number;
  readonly deliveries: readonly BuildlogEssayDelivery[];
  readonly insertions: number | null;
  readonly deletions: number | null;
  readonly changedLines: number | null;
  readonly firstMergeMs: number | null;
  readonly lastMergeMs: number | null;
  readonly lastMergeMinutes: number | null;
}

export interface BuildlogEssaySummary {
  readonly prompts: number;
  readonly sessions: number;
  readonly linkedPrompts: number;
  readonly mergedPRs: number;
  readonly words: number;
  readonly toolCalls: number;
  readonly avgPromptsPerSession: number | null;
  readonly promptWords: BuildlogDistribution;
  readonly latencyMinutes: BuildlogDistribution;
  readonly changedLines: BuildlogDistribution;
  readonly sessionMinutes: BuildlogDistribution;
  readonly turnMinutes: BuildlogDistribution;
}

export interface BuildlogEssayProviderSummary extends BuildlogEssaySummary {
  readonly provider: BuildlogEssayProvider;
  readonly sampleState: "observed" | "empty";
}

export interface BuildlogEssayAnalysis {
  readonly attribution: BuildlogDeliveryAttribution;
  readonly providers: readonly BuildlogEssayProviderSummary[];
  readonly totals: BuildlogEssaySummary;
  readonly outcomes: readonly BuildlogPromptOutcome[];
  readonly linkedOutcomes: readonly BuildlogPromptOutcome[];
  readonly deliveries: readonly BuildlogEssayDelivery[];
  readonly unmappedDeliveries: number;
  /** Shared raw-value domains across all sources, including empty source rows. */
  readonly sharedDomains: {
    readonly latencyMinutes: readonly [number, number];
    readonly changedLines: readonly [number, number];
    readonly promptWords: readonly [number, number];
  };
}

function summarizeOutcomes(outcomes: readonly BuildlogPromptOutcome[]): BuildlogEssaySummary {
  const sessions = new Map<string, { start: number; end: number }>();
  for (const outcome of outcomes) {
    const key = `${outcome.provider}:${outcome.sessionKey}`;
    const previous = sessions.get(key);
    sessions.set(key, {
      start: Math.min(previous?.start ?? outcome.timestampMs, outcome.timestampMs),
      end: Math.max(previous?.end ?? outcome.timestampMs, outcome.observedEndMs ?? outcome.timestampMs),
    });
  }
  const deliveries = outcomes.flatMap(outcome => outcome.deliveries);
  return {
    prompts: outcomes.length,
    sessions: sessions.size,
    linkedPrompts: outcomes.filter(outcome => outcome.deliveries.length > 0).length,
    mergedPRs: deliveries.length,
    words: outcomes.reduce((sum, outcome) => sum + outcome.words, 0),
    toolCalls: outcomes.reduce((sum, outcome) => sum + outcome.toolCalls, 0),
    avgPromptsPerSession: sessions.size ? outcomes.length / sessions.size : null,
    promptWords: summarizeBuildlogDistribution(outcomes.map(outcome => outcome.words)),
    latencyMinutes: summarizeBuildlogDistribution(deliveries.map(delivery => delivery.minutesToMerge)),
    changedLines: summarizeBuildlogDistribution(outcomes.flatMap(outcome => outcome.changedLines === null ? [] : [outcome.changedLines])),
    sessionMinutes: summarizeBuildlogDistribution([...sessions.values()].map(session => (session.end - session.start) / 60_000)),
    turnMinutes: summarizeBuildlogDistribution(outcomes.flatMap(outcome => outcome.observedEndMs === null ? [] : [(outcome.observedEndMs - outcome.timestampMs) / 60_000])),
  };
}

/**
 * Attribution is deliberately supplied before source filtering. Selecting a
 * provider must never turn a cross-provider ambiguous PR into a credited one.
 */
export function createBuildlogEssayAnalysis(
  events: readonly BuildlogEssayEvent[],
  attribution: BuildlogDeliveryAttribution,
): BuildlogEssayAnalysis {
  const uniqueEvents = new Map<string, BuildlogEssayEvent>();
  for (const event of events) {
    const key = JSON.stringify([buildlogProviderOf(event), event.sessionKey, event.id]);
    if (!uniqueEvents.has(key)) uniqueEvents.set(key, event);
  }
  const deliveriesByPrompt = new Map<BuildlogEssayEvent, BuildlogEssayDelivery[]>();
  const eventsByDelivery = new Map<string, BuildlogEssayEvent[]>();
  for (const event of uniqueEvents.values()) {
    const key = JSON.stringify([event.id, event.sessionKey]);
    const candidates = eventsByDelivery.get(key) ?? [];
    candidates.push(event);
    eventsByDelivery.set(key, candidates);
  }
  const deliveries: BuildlogEssayDelivery[] = [];
  let unmappedDeliveries = 0;
  for (const delivery of attribution.deliveries) {
    const candidates = eventsByDelivery.get(JSON.stringify([delivery.promptId, delivery.sessionKey])) ?? [];
    const prompt = candidates.length === 1 ? candidates[0] : undefined;
    if (!prompt) { unmappedDeliveries += 1; continue; }
    const mapped = { ...delivery, provider: buildlogProviderOf(prompt), prompt };
    deliveries.push(mapped);
    const group = deliveriesByPrompt.get(prompt) ?? [];
    group.push(mapped);
    deliveriesByPrompt.set(prompt, group);
  }
  const outcomes: BuildlogPromptOutcome[] = [...uniqueEvents.values()].map(event => {
    const linked = deliveriesByPrompt.get(event) ?? [];
    const mergeTimes = linked.map(delivery => Date.parse(delivery.pullRequest.mergedAt));
    const insertions = linked.length ? linked.reduce((sum, delivery) => sum + delivery.pullRequest.insertions, 0) : null;
    const deletions = linked.length ? linked.reduce((sum, delivery) => sum + delivery.pullRequest.deletions, 0) : null;
    const observedEndMs = Number.isFinite(event.observedEndMs) && event.observedEndMs! >= event.timestampMs ? event.observedEndMs! : null;
    const lastMergeMs = mergeTimes.length ? Math.max(...mergeTimes) : null;
    return {
      promptId: event.id, provider: buildlogProviderOf(event), sessionKey: event.sessionKey,
      timestamp: event.timestamp, timestampMs: event.timestampMs, observedEndMs,
      words: event.words, chars: event.chars, toolCalls: event.toolCalls ?? 0,
      deliveries: linked, insertions, deletions,
      changedLines: insertions === null || deletions === null ? null : insertions + deletions,
      firstMergeMs: mergeTimes.length ? Math.min(...mergeTimes) : null,
      lastMergeMs,
      lastMergeMinutes: lastMergeMs === null ? null : (lastMergeMs - event.timestampMs) / 60_000,
    };
  }).sort((a, b) => a.timestampMs - b.timestampMs || a.provider.localeCompare(b.provider) || a.promptId.localeCompare(b.promptId));
  const totals = summarizeOutcomes(outcomes);
  return {
    attribution, totals, outcomes,
    linkedOutcomes: outcomes.filter(outcome => outcome.deliveries.length > 0),
    deliveries, unmappedDeliveries,
    providers: BUILDLOG_ESSAY_PROVIDERS.map(provider => {
      const group = outcomes.filter(outcome => outcome.provider === provider);
      return { provider, sampleState: group.length ? "observed" : "empty", ...summarizeOutcomes(group) };
    }),
    sharedDomains: {
      latencyMinutes: [0, Math.max(1, totals.latencyMinutes.max ?? 0)],
      changedLines: [0, Math.max(1, totals.changedLines.max ?? 0)],
      promptWords: [0, Math.max(1, totals.promptWords.max ?? 0)],
    },
  };
}

export function analyzeBuildlogEssay(
  commits: readonly BuildlogCommit[],
  events: readonly BuildlogEssayEvent[],
  pullRequests: readonly BuildlogPullRequest[],
): BuildlogEssayAnalysis {
  return createBuildlogEssayAnalysis(events, attributeBuildlogDeliveries(commits, events, pullRequests));
}

export interface BuildlogEssaySelection {
  readonly provider: BuildlogEssayProvider | null;
  readonly summary: BuildlogEssaySummary;
  readonly outcomes: readonly BuildlogPromptOutcome[];
  readonly linkedOutcomes: readonly BuildlogPromptOutcome[];
  readonly deliveries: readonly BuildlogEssayDelivery[];
  /** Coverage belongs to the full capture; unlinked PRs have no inferred owner. */
  readonly globalCoverage: BuildlogDeliveryAttribution;
}

export function selectBuildlogEssayProvider(analysis: BuildlogEssayAnalysis, provider: BuildlogEssayProvider | null): BuildlogEssaySelection {
  return {
    provider,
    summary: provider === null ? analysis.totals : analysis.providers.find(group => group.provider === provider)!,
    outcomes: analysis.outcomes.filter(outcome => provider === null || outcome.provider === provider),
    linkedOutcomes: analysis.linkedOutcomes.filter(outcome => provider === null || outcome.provider === provider),
    deliveries: analysis.deliveries.filter(delivery => provider === null || delivery.provider === provider),
    globalCoverage: analysis.attribution,
  };
}

export type BuildlogTracePhase = "prompt" | "merge" | "report" | "observed-end";
export interface BuildlogTraceStage {
  readonly phase: BuildlogTracePhase;
  readonly timestampMs: number;
  readonly position: number;
}
export interface BuildlogDeliveryTrace {
  readonly promptId: string;
  readonly provider: BuildlogEssayProvider;
  readonly startMs: number;
  readonly endMs: number;
  readonly durationMs: number;
  readonly toolCalls: number;
  readonly delivery: BuildlogDelivery;
  readonly stages: readonly BuildlogTraceStage[];
}

/** Only recorded landmarks; there is no synthesized tool-work interval. */
export function buildBuildlogDeliveryTrace(event: BuildlogEssayEvent, delivery: BuildlogDelivery): BuildlogDeliveryTrace | null {
  if (event.id !== delivery.promptId || event.sessionKey !== delivery.sessionKey) return null;
  const mergeMs = Date.parse(delivery.pullRequest.mergedAt);
  const endMs = event.observedEndMs;
  if (!Number.isFinite(event.timestampMs) || !Number.isFinite(mergeMs) || endMs === undefined || !Number.isFinite(endMs) ||
    mergeMs < event.timestampMs || endMs < mergeMs) return null;
  const reports = (event.reportedPullRequests ?? []).filter(report => report.repo === delivery.pullRequest.repo &&
    report.number === delivery.pullRequest.number && Number.isFinite(report.observedAtMs) && report.observedAtMs >= mergeMs && report.observedAtMs <= endMs);
  if (!reports.length) return null;
  const reportMs = Math.min(...reports.map(report => report.observedAtMs));
  const durationMs = endMs - event.timestampMs;
  const landmark = (phase: BuildlogTracePhase, timestampMs: number): BuildlogTraceStage => ({
    phase, timestampMs, position: durationMs > 0 ? (timestampMs - event.timestampMs) / durationMs : 0,
  });
  return {
    promptId: event.id, provider: buildlogProviderOf(event), startMs: event.timestampMs, endMs, durationMs,
    toolCalls: event.toolCalls ?? 0, delivery,
    stages: [landmark("prompt", event.timestampMs), landmark("merge", mergeMs), landmark("report", reportMs), landmark("observed-end", endMs)],
  };
}

export interface BuildlogTraceFrame {
  readonly progress: number;
  readonly timestampMs: number;
  readonly elapsedMinutes: number;
  readonly phase: BuildlogTracePhase;
  readonly reached: readonly BuildlogTracePhase[];
}

export function scrubBuildlogDeliveryTrace(trace: BuildlogDeliveryTrace, progress: number): BuildlogTraceFrame {
  const bounded = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const timestampMs = trace.startMs + trace.durationMs * bounded;
  const reached = trace.stages.filter(stage => stage.timestampMs <= timestampMs).map(stage => stage.phase);
  return { progress: bounded, timestampMs, elapsedMinutes: (timestampMs - trace.startMs) / 60_000,
    phase: reached.at(-1) ?? "prompt", reached };
}

export interface BuildlogTimeWindow { readonly startMs: number; readonly endMs: number }

/** Clamp a reversible pointer/keyboard selection without inventing new bounds. */
export function clampBuildlogWindow(bounds: BuildlogTimeWindow, selection: BuildlogTimeWindow, minimumSpanMs = 1): BuildlogTimeWindow | null {
  if (!Number.isFinite(bounds.startMs) || !Number.isFinite(bounds.endMs)) return null;
  const low = Math.min(bounds.startMs, bounds.endMs), high = Math.max(bounds.startMs, bounds.endMs);
  if (!Number.isFinite(selection.startMs) || !Number.isFinite(selection.endMs)) return { startMs: low, endMs: high };
  let startMs = Math.max(low, Math.min(high, Math.min(selection.startMs, selection.endMs)));
  let endMs = Math.max(low, Math.min(high, Math.max(selection.startMs, selection.endMs)));
  const requested = Number.isFinite(minimumSpanMs) ? Math.max(0, minimumSpanMs) : 1;
  const minimum = Math.min(high - low, requested);
  if (endMs - startMs < minimum) {
    endMs = Math.min(high, startMs + minimum);
    startMs = Math.max(low, endMs - minimum);
  }
  return { startMs, endMs };
}

export type BuildlogVolumeMeasure = "insertions" | "deletions" | "changed" | "commits";
export interface BuildlogFocusWindow extends BuildlogTimeWindow {
  readonly score: number;
  readonly measure: BuildlogVolumeMeasure;
  readonly buckets: readonly BuildlogSeriesPoint[];
  readonly requestedMinutes: number;
  readonly actualMinutes: number;
}

/**
 * Find the highest-volume contiguous interval using complete observed buckets.
 * Coarser input stays coarse: a daily bucket cannot imply a particular hour.
 * Every zero bucket inside the interval remains in the returned focus data.
 */
export function busiestBuildlogWindow(series: readonly BuildlogSeriesPoint[], windowMinutes = 60, measure: BuildlogVolumeMeasure = "insertions"): BuildlogFocusWindow | null {
  const buckets = series.filter(bucket => Number.isFinite(bucket.startMs) && Number.isFinite(bucket.endMs) && bucket.endMs > bucket.startMs)
    .slice().sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  if (!buckets.length) return null;
  const requestedMinutes = Number.isFinite(windowMinutes) && windowMinutes > 0 ? windowMinutes : 60;
  const durationMs = requestedMinutes * 60_000;
  const value = (bucket: BuildlogSeriesPoint) => measure === "changed" ? bucket.insertions + bucket.deletions : bucket[measure];
  const totals = [0];
  for (const bucket of buckets) totals.push(totals.at(-1)! + value(bucket));
  let bestStart = 0, bestEnd = buckets.length - 1, bestScore = totals.at(-1)!;
  if (buckets.at(-1)!.endMs - buckets[0]!.startMs >= durationMs) {
    bestScore = Number.NEGATIVE_INFINITY;
    let end = 0;
    for (let start = 0; start < buckets.length; start++) {
      end = Math.max(start, end);
      while (end < buckets.length && buckets[end]!.endMs - buckets[start]!.startMs < durationMs) end++;
      if (end === buckets.length) break;
      const score = totals[end + 1]! - totals[start]!;
      if (score > bestScore) { bestStart = start; bestEnd = end; bestScore = score; }
    }
  }
  const selected = buckets.slice(bestStart, bestEnd + 1);
  const startMs = selected[0]!.startMs, endMs = selected.at(-1)!.endMs;
  return { startMs, endMs, score: bestScore, measure, buckets: selected, requestedMinutes, actualMinutes: (endMs - startMs) / 60_000 };
}
