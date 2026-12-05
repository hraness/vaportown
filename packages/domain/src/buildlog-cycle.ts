import type { BuildlogEssayAnalysis, BuildlogEssayDelivery, BuildlogPromptOutcome } from "./buildlog-essay.js";
import { buildBuildlogDeliveryTrace, summarizeBuildlogDistribution } from "./buildlog-essay.js";

const MINUTE_MS = 60_000;
export type BuildlogCycleStage = "requestToOpen" | "openToMerge" | "mergeToReport";

export interface BuildlogCycleTrace {
  readonly delivery: BuildlogEssayDelivery;
  readonly requestMs: number;
  readonly openMs: number;
  readonly mergeMs: number;
  /** Earliest qualifying assistant report for this exact merged PR. */
  readonly reportMs: number;
  readonly nextRequestMs: number | null;
}

/** All linked PRs retain their own clocks, but a multi-PR human turn has only
 * one next request. Use its last first-report as the observed feedback boundary. */
export function analyzeBuildlogCycles(analysis: BuildlogEssayAnalysis) {
  const traces: BuildlogCycleTrace[] = [];
  const rounds: { outcome: BuildlogPromptOutcome; lastReportMs: number; nextRequestMs: number | null }[] = [];
  const sessions = new Map<string, BuildlogPromptOutcome[]>();
  for (const outcome of analysis.outcomes) {
    const key = JSON.stringify([outcome.provider, outcome.sessionKey]);
    const session = sessions.get(key) ?? [];
    session.push(outcome);
    sessions.set(key, session);
  }

  let incomplete = analysis.unmappedDeliveries, incompleteTurns = 0;
  for (const session of sessions.values()) {
    // createBuildlogEssayAnalysis orders outcomes by recorded human request time.
    for (const [index, outcome] of session.entries()) {
      if (!outcome.deliveries.length) continue;
      const nextRequestMs = session[index + 1]?.timestampMs ?? null;
      const reports: number[] = [];
      for (const delivery of outcome.deliveries) {
        const observation = buildBuildlogDeliveryTrace(delivery.prompt, delivery);
        const report = observation?.stages.find(stage => stage.phase === "report");
        const openMs = Date.parse(delivery.pullRequest.createdAt);
        const mergeMs = Date.parse(delivery.pullRequest.mergedAt);
        if (!report || !Number.isFinite(openMs) || openMs > mergeMs) {
          incomplete++;
          continue;
        }
        traces.push({ delivery, requestMs: outcome.timestampMs, openMs, mergeMs, reportMs: report.timestampMs, nextRequestMs });
        reports.push(report.timestampMs);
      }
      if (reports.length === outcome.deliveries.length) {
        rounds.push({ outcome, lastReportMs: Math.max(...reports), nextRequestMs });
      } else {
        incompleteTurns++;
      }
    }
  }
  traces.sort((a, b) => a.requestMs - b.requestMs || a.mergeMs - b.mergeMs ||
    a.delivery.pullRequest.repo.localeCompare(b.delivery.pullRequest.repo) || a.delivery.pullRequest.number - b.delivery.pullRequest.number);
  const ordered = traces.filter(trace => trace.openMs >= trace.requestMs);
  const longestStageCounts = { requestToOpen: 0, openToMerge: 0, mergeToReport: 0, tied: 0 };
  for (const row of ordered) {
    const legs = { requestToOpen: row.openMs - row.requestMs, openToMerge: row.mergeMs - row.openMs, mergeToReport: row.reportMs - row.mergeMs };
    const max = Math.max(...Object.values(legs));
    const winners = (Object.keys(legs) as BuildlogCycleStage[]).filter(stage => legs[stage] === max);
    longestStageCounts[winners.length === 1 ? winners[0]! : "tied"]++;
  }
  const feedbackGaps: number[] = [], requestIntervals: number[] = [];
  let noNextTurns = 0, overlappingTurns = 0;
  for (const round of rounds) {
    if (round.nextRequestMs === null) { noNextTurns++; continue; }
    if (round.nextRequestMs < round.lastReportMs) { overlappingTurns++; continue; }
    feedbackGaps.push((round.nextRequestMs - round.lastReportMs) / MINUTE_MS);
    requestIntervals.push((round.nextRequestMs - round.outcome.timestampMs) / MINUTE_MS);
  }
  return {
    traces, rounds, alreadyOpen: traces.length - ordered.length, incomplete, linkedTurns: analysis.linkedOutcomes.length,
    incompleteTurns, feedbackPairs: feedbackGaps.length, overlappingTurns, noNextTurns, longestStageCounts,
    stages: {
      requestToOpen: summarizeBuildlogDistribution(ordered.map(t => (t.openMs - t.requestMs) / MINUTE_MS)),
      openToMerge: summarizeBuildlogDistribution(ordered.map(t => (t.mergeMs - t.openMs) / MINUTE_MS)),
      mergeToReport: summarizeBuildlogDistribution(ordered.map(t => (t.reportMs - t.mergeMs) / MINUTE_MS)),
      requestToReport: summarizeBuildlogDistribution(ordered.map(t => (t.reportMs - t.requestMs) / MINUTE_MS)),
    },
    feedback: {
      reportToNext: summarizeBuildlogDistribution(feedbackGaps),
      requestToNext: summarizeBuildlogDistribution(requestIntervals),
    },
  };
}

export type BuildlogCycleAnalysis = ReturnType<typeof analyzeBuildlogCycles>;
