import type { BuildlogChapter, BuildlogDeliveryAttribution, BuildlogPromptEvent, BuildlogTrailCapture, BuildlogTrailReceipt } from "@vaportown/contracts";

function keys(value: unknown, expected: string): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).sort().join(",") === expected;
}
const natural = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** Reject unexpected fields at the private-to-public boundary, including inside a valid receipt. */
export function isBuildlogTrailCapture(value: unknown, events: readonly BuildlogPromptEvent[], digest: string): value is BuildlogTrailCapture {
  if (!keys(value, "basis,eventsSha256,receipts,schema") || value.schema !== "vapor-trail.buildlog.scoped.v1" ||
      !/^[a-f0-9]{64}$/.test(digest) || value.eventsSha256 !== digest || !Array.isArray(value.receipts) ||
      typeof value.basis !== "string" || !/^models\.dev\/\d{4}-\d{2}-\d{2}\/standard-text-v[1-9]\d*$/.test(value.basis)) return false;
  const admitted = new Map(events.map((event, i) => [event.id, i]));
  let previous = -1;
  const totals = makeGroup("");

  return value.receipts.every((row: unknown) => {
    if (!keys(row, "cachedInputTokens,calls,inputTokens,microfuel,outputTokens,pricedCalls,promptId,timedTools,tokenRecords,toolCalls,toolMs,workerCalls") ||
        !natural(row.tokenRecords) || !natural(row.inputTokens) || !natural(row.cachedInputTokens) || row.cachedInputTokens > row.inputTokens ||
        !natural(row.outputTokens) || (!row.tokenRecords && (row.inputTokens !== 0 || row.outputTokens !== 0)) ||
        typeof row.promptId !== "string" || !natural(row.calls) || !natural(row.pricedCalls) || row.tokenRecords > row.calls || row.pricedCalls > row.tokenRecords ||
        !natural(row.workerCalls) || row.workerCalls > row.calls || !natural(row.toolCalls) || !natural(row.timedTools) ||
        row.timedTools > row.toolCalls || !natural(row.toolMs) || (!row.timedTools && row.toolMs !== 0) ||
        (row.pricedCalls ? !natural(row.microfuel) : row.microfuel !== null)) return false;
    const index = admitted.get(row.promptId);
    if (index === undefined || index <= previous) return false;
    previous = index;
    const receipt = row as unknown as BuildlogTrailReceipt;
    add(totals, receipt);
    return [totals.calls, totals.workerCalls, totals.pricedCalls, totals.microfuel ?? 0, totals.toolCalls, totals.timedTools,
      totals.toolMs, totals.inputTokens + totals.outputTokens].every(Number.isSafeInteger);
  });
}

function makeGroup(title: string) {
  return { title, exchanges: 0, calls: 0, workerCalls: 0, pricedCalls: 0, microfuel: null as number | null, toolCalls: 0, timedTools: 0, toolMs: 0, tokenRecords: 0, inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
}
function add(group: ReturnType<typeof makeGroup>, row: BuildlogTrailReceipt) {
  group.exchanges++;
  for (const key of ["calls", "workerCalls", "pricedCalls", "toolCalls", "timedTools", "toolMs", "tokenRecords", "inputTokens", "cachedInputTokens", "outputTokens"] as const) group[key] += row[key];
  if (row.microfuel !== null) group.microfuel = (group.microfuel ?? 0) + row.microfuel;
}

/** Assign each measured turn once. Multiple waves or an absent PR link stay in Other captured work. */
export function summarizeBuildlogTrail(capture: BuildlogTrailCapture, chapters: readonly BuildlogChapter[], attribution: BuildlogDeliveryAttribution) {
  const byCommit = new Map(chapters.flatMap(ch => ch.commits.map(commit => [`${commit.repo}:${commit.sha}`, ch.id] as const)));
  const byTurn = new Map<string, Set<string>>();
  for (const delivery of attribution.deliveries) {
    const wave = byCommit.get(`${delivery.pullRequest.repo}:${delivery.pullRequest.mergeCommitSha}`);
    const set = byTurn.get(delivery.promptId) ?? new Set<string>();
    set.add(wave ?? ""); byTurn.set(delivery.promptId, set);
  }
  const total = makeGroup("All captured work");
  const other = makeGroup("Other captured work");
  const groups = new Map(chapters.map(ch => [ch.id, makeGroup(`Wave ${ch.index} · ${ch.title}`)]));
  for (const receipt of capture.receipts) {
    add(total, receipt);
    const set = byTurn.get(receipt.promptId);
    const wave = set?.size === 1 ? [...set][0] : undefined;
    add((wave && groups.get(wave)) || other, receipt);
  }
  return { total, waves: [...groups.values(), other].filter(row => row.exchanges > 0) };
}

export function formatBuildlogFuel(microfuel: number | null): string {
  return microfuel === null ? "—" : (microfuel / 1_000_000).toLocaleString("en-US", { maximumFractionDigits: microfuel > 0 && microfuel < 10_000 ? 6 : 2 });
}
