import { useState } from "react";
import type { BuildlogDistribution, BuildlogEssayAnalysis, BuildlogEssayProvider } from "@vaportown/domain";
import { PROVIDERS, ProviderMark, compact, duration, usePlotWidth } from "./essay";

interface Observation { key: string; provider: BuildlogEssayProvider; value: number; promptId: string }

function Distribution({ analysis, metric, activeProvider, selectedPromptId, onSelectPrompt }: {
  analysis: BuildlogEssayAnalysis; metric: "latency" | "size"; activeProvider: BuildlogEssayProvider | null;
  selectedPromptId: string | null; onSelectPrompt: (id: string) => void;
}) {
  const [scale, setScale] = useState<"linear" | "log">("linear");
  const { ref, width } = usePlotWidth(500);
  const isTime = metric === "latency";
  const data: Observation[] = isTime ? analysis.deliveries.map(d => ({
    key: `${d.pullRequest.repo}#${d.pullRequest.number}`, provider: d.provider, value: d.minutesToMerge, promptId: d.promptId,
  })) : analysis.linkedOutcomes.map(p => ({ key: p.promptId, provider: p.provider, value: p.changedLines!, promptId: p.promptId }));
  const max = Math.max(1, ...data.map(d => d.value));
  const left = width < 420 ? 85 : 100, right = width - 14;
  const transform = (value: number) => scale === "log" ? Math.log10(1 + value) / Math.log10(1 + max) : value / max;
  const x = (value: number) => left + transform(value) * (right - left);
  const display = (value: number | null) => value === null ? "—" : isTime ? duration(value) : compact(value);
  const population = activeProvider ? analysis.providers.find(p => p.provider === activeProvider)! : analysis.totals;
  const stats = isTime ? population.latencyMinutes : population.changedLines;
  const statFor = (provider: BuildlogEssayProvider): BuildlogDistribution => {
    const group = analysis.providers.find(p => p.provider === provider)!;
    return isTime ? group.latencyMinutes : group.changedLines;
  };
  const ticks = scale === "log" ? [0, ...[1, 10, 100, 1000, 10000, 100000].filter(v => v <= max)] : [0, max / 2, max];
  const chooseNearest = (clientX: number, clientY: number, svg: SVGSVGElement) => {
    const box = svg.getBoundingClientRect();
    const px = (clientX - box.left) / box.width * width;
    const py = (clientY - box.top) / box.height * 258;
    const row = Math.max(0, Math.min(2, Math.round((py - 36) / 66)));
    const provider = analysis.providers[row]!.provider;
    if (activeProvider && activeProvider !== provider) return;
    const nearest = data.filter(d => d.provider === provider).sort((a, b) => Math.abs(x(a.value) - px) - Math.abs(x(b.value) - px))[0];
    if (nearest) onSelectPrompt(nearest.promptId);
  };
  return <figure className="be-distribution be-figure">
    <div className="be-figure-heading"><div><span className="be-kicker">{isTime ? "ONE MARK / LINKED PR" : "ONE MARK / LINKED PROMPT"}</span>
      <h3>{isTime ? "Time to a merged PR" : "The size of a prompt’s return"}</h3></div>
      <p><strong>{display(stats.median)}</strong><span>{activeProvider ? PROVIDERS[activeProvider].label : "All-source"} median</span><span>n = {stats.count}</span></p></div>
    <div className="be-scale-control" role="group" aria-label={`${isTime ? "Delivery time" : "Change size"} scale`}>
      <button type="button" aria-pressed={scale === "linear"} onClick={() => setScale("linear")}>Linear</button>
      <button type="button" aria-pressed={scale === "log"} onClick={() => setScale("log")}>Log</button>
      <span>{scale === "log" ? "log₁₀(1 + value)" : "Equal distance, equal change"}</span>
    </div>
    <div ref={ref}><svg viewBox={`0 0 ${width} 258`} role="img" className="be-distribution-plot"
      aria-label={`${isTime ? "Delivery latency" : "Changed lines per prompt"} distributions by provider, on a shared ${scale} scale`}
      onClick={e => chooseNearest(e.clientX, e.clientY, e.currentTarget)}>
      {ticks.map((tick, i) => <g key={tick}><line className="be-grid" x1={x(tick)} x2={x(tick)} y1="13" y2="210" />
        <text className="be-axis" x={x(tick)} y="237" textAnchor={i === 0 ? "start" : i === ticks.length - 1 ? "end" : "middle"}>{display(tick)}</text></g>)}
      {analysis.providers.map(({ provider }, row) => {
        const cy = 36 + row * 66, group = statFor(provider), points = data.filter(d => d.provider === provider).sort((a, b) => a.value - b.value || a.key.localeCompare(b.key));
        const highlighted = !activeProvider || activeProvider === provider;
        return <g key={provider}>
          <text x="0" y={cy - 1} className="be-provider-label">{PROVIDERS[provider].label}</text>
          <text x="0" y={cy + 15} className="be-axis">{group.count ? `n = ${group.count}` : "no sample"}</text>
          {group.count ? <g opacity={highlighted ? 1 : .28}>
            <line x1={x(group.min!)} x2={x(group.max!)} y1={cy} y2={cy} stroke="var(--rule)" />
            <rect x={x(group.q25!)} y={cy - 10} width={Math.max(1, x(group.q75!) - x(group.q25!))} height="20" fill={PROVIDERS[provider].color} opacity=".13" />
            {points.map((d, i) => <g key={d.key} className="be-observation"><title>{`${PROVIDERS[provider].label}: ${display(d.value)} · select this observation`}</title>
              <ProviderMark provider={provider} x={x(d.value)} y={cy + (i % 7 - 3) * 2.4} size={selectedPromptId === d.promptId ? 4.8 : 2.8} selected={selectedPromptId === d.promptId} /></g>)}
            <line x1={x(group.median!)} x2={x(group.median!)} y1={cy - 15} y2={cy + 15} stroke="currentColor" strokeWidth="1.5" />
          </g> : <text className="be-empty-label" x={left + 8} y={cy + 3}>{provider === "claude" ? "Prepared · no sample" : "No linked returns"}</text>}
        </g>;
      })}
    </svg></div>
    <figcaption>The band holds the middle half; the stroke marks the median. {isTime ? "Elapsed time is measured to GitHub’s merge timestamp." : "All PR additions and deletions are summed once per linked prompt."} Tap a mark to inspect its prompt below.</figcaption>
  </figure>;
}

export function EssayDistributions(props: {
  analysis: BuildlogEssayAnalysis; activeProvider: BuildlogEssayProvider | null; selectedPromptId: string | null; onSelectPrompt: (id: string) => void;
}) {
  return <div className="be-distribution-grid"><Distribution {...props} metric="latency" /><Distribution {...props} metric="size" /></div>;
}
