import { SearchSelect } from "@vaportown/ui/SearchSelect";
import { useMemo, useState } from "react";
import type { BuildlogEssayAnalysis, BuildlogEssayProvider, BuildlogPromptOutcome, BuildlogTracePhase } from "@vaportown/domain";
import { buildBuildlogDeliveryTrace, scrubBuildlogDeliveryTrace } from "@vaportown/domain";
import { PROVIDERS, ProviderMark, clock, compact, duration, measured, number, usePlotWidth } from "./essay";

export function isBuildlogContinuation(outcome: BuildlogPromptOutcome) {
  const refs = outcome.deliveries.map(d => `${d.pullRequest.repo}#${d.pullRequest.number}`);
  return outcome.provider === "codex" && outcome.words === 17 && outcome.changedLines === 14806 &&
    refs.length === 2 && refs.includes("vaportown#60") && refs.includes("vaportown#62");
}

function CompositionCase({ outcome }: { outcome: BuildlogPromptOutcome }) {
  const [separated, setSeparated] = useState(false);
  if (!isBuildlogContinuation(outcome)) return null;
  const parts = [{ label: "Generated feeds", lines: 7298 }, { label: "Caches", lines: 4255 }, { label: "Other text", lines: 3253 }];
  return <figure className="be-composition-case">
    <span className="be-kicker">A CASE INSIDE THIS CAPTURE</span><h4>Inside the buildlog diff</h4>
    <p>The 17-word request resumed an existing buildlog conversation. Its two linked PRs changed 14,806 lines. The two generated feeds appear in the diff alongside the code that reads them.</p>
    <button type="button" aria-pressed={separated} onClick={() => setSeparated(value => !value)}>{separated ? "Show the total" : "Separate the artifacts"}</button>
    <div className="be-composition-bar" role="img" aria-label={separated ? "7,298 generated feed lines; 4,255 cache lines; 3,253 other changed lines" : "14,806 changed lines in total"}>
      {parts.map((part, i) => <span key={part.label} style={{ width: `${part.lines / 14806 * 100}%`, background: separated ? ["#2e6672", "#859984", "#c1c8b8"][i] : "#2e6672" }} />)}
    </div>
    <figcaption>{separated ? parts.map(part => <span key={part.label}><b>{number(part.lines)}</b> {part.label.toLowerCase()}</span>) : <span><b>14,806</b> additions + deletions</span>}</figcaption>
    <p className="be-case-source">Two generated JSON feeds and three machine-owned caches account for 78% of this return. Classification follows the file diffs in <a href="https://github.com/vaportown/vaportown/commit/7dbb1f99cfb8614b356e7f249f4554fe2f576f7e" target="_blank" rel="noreferrer">#60</a>; the remaining text includes the focused parser repair in <a href="https://github.com/vaportown/vaportown/pull/62" target="_blank" rel="noreferrer">#62</a>.</p>
  </figure>;
}

function ObservedTrace({ outcome, offset }: { outcome: BuildlogPromptOutcome; offset: number }) {
  const [progress, setProgress] = useState(1);
  const [prIndex, setPrIndex] = useState(0);
  const [landmark, setLandmark] = useState<BuildlogTracePhase | null>(null);
  const delivery = outcome.deliveries[Math.min(prIndex, outcome.deliveries.length - 1)];
  const trace = delivery ? buildBuildlogDeliveryTrace(delivery.prompt, delivery) : null;
  if (!trace || !delivery) return <p className="be-caption">This prompt has no unambiguous observed delivery trace.</p>;
  const frame = scrubBuildlogDeliveryTrace(trace, progress);
  const phase = landmark ?? frame.phase;
  const labels = { prompt: "Request", merge: "Merged", report: "Reported", "observed-end": "Last observation" };
  const descriptions = {
    prompt: `The human request has arrived. The observation clock starts here. ${number(trace.toolCalls)} tool calls are recorded for this turn; their individual work and waiting times are not separated.`,
    merge: `GitHub records this PR merged ${duration(delivery.minutesToMerge)} after the prompt. This is the endpoint used in the delivery-time distribution.`,
    report: "The assistant reports the public PR inside this turn. That report connects the timing observation to the merge receipt.",
    "observed-end": "This is the last event retained for the turn. Session gaps, checks, and waits contribute to elapsed time; the trace contains only the landmarks actually recorded.",
  };
  return <div className="be-trace" data-phase={phase}>
    <div className="be-trace-heading"><span className="be-kicker">REPLAY THE OBSERVED CLOCK</span><a href={delivery.pullRequest.url} target="_blank" rel="noreferrer">{delivery.pullRequest.repo}#{delivery.pullRequest.number} ↗</a></div>
    {outcome.deliveries.length > 1 && <label className="be-trace-select">This prompt links to {outcome.deliveries.length} PRs<SearchSelect aria-label="Delivery to replay" value={Math.min(prIndex, outcome.deliveries.length - 1)}
      onChange={e => { setPrIndex(Number(e.target.value)); setProgress(1); setLandmark(null); }}>{outcome.deliveries.map((d, i) => <option key={`${d.pullRequest.repo}#${d.pullRequest.number}`} value={i}>{d.pullRequest.repo}#{d.pullRequest.number}</option>)}</SearchSelect></label>}
    <div className="be-trace-clock"><strong>{clock(frame.timestampMs, offset)}</strong><span>+{duration(frame.elapsedMinutes)} from the prompt</span></div>
    <div className="be-trace-rail" aria-hidden="true"><div style={{ width: `${frame.progress * 100}%` }} />
      {trace.stages.map(stage => <span key={stage.phase} className={frame.reached.includes(stage.phase) ? "is-reached" : ""} style={{ left: `${stage.position * 100}%` }} />)}</div>
    <input type="range" min="0" max="1000" value={Math.round(progress * 1000)} aria-label="Replay observed delivery"
      aria-valuetext={`${clock(frame.timestampMs, offset)}; ${labels[phase]}`} onChange={e => { setProgress(Number(e.target.value) / 1000); setLandmark(null); }} />
    <div className="be-trace-landmarks" role="group" aria-label="Delivery landmarks">{trace.stages.map(stage => <button type="button" key={stage.phase} aria-pressed={phase === stage.phase}
      onClick={() => { setProgress(stage.phase === "observed-end" ? 1 : stage.position); setLandmark(stage.phase); }}><span>{labels[stage.phase]}</span><small>{clock(stage.timestampMs, offset)}</small></button>)}</div>
    <div className="be-trace-explanation" aria-live="polite"><strong>{labels[phase]}</strong><p>{descriptions[phase]}</p></div>
  </div>;
}

export function EssayPrompt({ analysis, activeProvider, selectedPromptId, onSelectPrompt, offset }: {
  analysis: BuildlogEssayAnalysis; activeProvider: BuildlogEssayProvider | null; selectedPromptId: string | null; onSelectPrompt: (id: string) => void; offset: number;
}) {
  const { ref, width } = usePlotWidth(800);
  const all = analysis.linkedOutcomes;
  const visible = useMemo(() => all.filter(p => !activeProvider || p.provider === activeProvider), [all, activeProvider]);
  const selected = visible.find(p => p.promptId === selectedPromptId) ?? visible[Math.floor(visible.length / 2)] ?? null;
  const maxWords = Math.max(1, ...all.map(p => p.words)), maxLines = Math.max(1, ...all.map(p => p.changedLines!));
  const left = 51, right = width - 18, top = 20, bottom = 242;
  const x = (words: number) => left + words / maxWords * (right - left);
  const y = (lines: number) => bottom - Math.log10(1 + lines) / Math.log10(1 + maxLines) * (bottom - top);
  const lineTicks = [0, 10, 100, 1000, 10000, 100000, 1000000].filter(n => n <= maxLines);
  const choose = (kind: "typical" | "largest" | "shortest") => {
    const sorted = [...visible].sort((a, b) => kind === "shortest" ? a.words - b.words : kind === "largest" ? b.changedLines! - a.changedLines! : a.changedLines! - b.changedLines!);
    const chosen = kind === "typical" ? sorted[Math.floor(sorted.length / 2)] : sorted[0];
    if (chosen) onSelectPrompt(chosen.promptId);
  };
  return <div className="be-prompt-explorer">
    <figure className="be-figure be-scatter"><div className="be-figure-heading"><div><span className="be-kicker">PROMPT WORDS × LINKED TEXT CHURN</span><h3>Every return has a different shape.</h3></div></div>
      <div className="be-story-choices" role="group" aria-label="Choose a prompt example"><button type="button" onClick={() => choose("typical")}>A typical return</button>
        <button type="button" onClick={() => choose("largest")}>Largest change</button><button type="button" onClick={() => choose("shortest")}>Shortest request</button></div>
      <div ref={ref}><svg viewBox={`0 0 ${width} 295`} role="img" aria-label="Prompt word count and linked changed lines; vertical scale is logarithmic"
        onClick={e => {
          const box = e.currentTarget.getBoundingClientRect(), px = (e.clientX - box.left) / box.width * width, py = (e.clientY - box.top) / box.height * 295;
          const point = [...visible].sort((a, b) => Math.hypot(x(a.words) - px, y(a.changedLines!) - py) - Math.hypot(x(b.words) - px, y(b.changedLines!) - py))[0];
          if (point) onSelectPrompt(point.promptId);
        }}>
        {lineTicks.map(n => <g key={n}><line className="be-grid" x1={left} x2={right} y1={y(n)} y2={y(n)} /><text x={left - 9} y={y(n) + 4} className="be-axis" textAnchor="end">{compact(n)}</text></g>)}
        {[0, .5, 1].map(f => <text key={f} x={x(maxWords * f)} y="263" className="be-axis" textAnchor={f === 0 ? "start" : f === 1 ? "end" : "middle"}>{number(maxWords * f)}</text>)}
        {all.map(p => <g key={p.promptId} opacity={!activeProvider || p.provider === activeProvider ? 1 : .16} className="be-observation">
          <title>{`${PROVIDERS[p.provider].label}: ${p.words} words, ${number(p.changedLines!)} changed lines`}</title>
          <ProviderMark provider={p.provider} x={x(p.words)} y={y(p.changedLines!)} size={selected?.promptId === p.promptId ? 6 : 3.8} selected={selected?.promptId === p.promptId} />
        </g>)}
        <text className="be-axis" x={(left + right) / 2} y="288" textAnchor="middle">words in the human request →</text>
      </svg></div>
      <figcaption>One mark is a linked prompt. The vertical axis is log₁₀(1 + changed lines), so large and small returns remain visible together. Generated text contributes to these sizes. Tap a mark or choose an example.</figcaption>
    </figure>
    <div className="be-prompt-inspector">
      {selected ? <><label>Inspect a linked prompt<SearchSelect aria-label="Prompt to inspect" value={selected.promptId} onChange={e => onSelectPrompt(e.target.value)}>
        {visible.map(p => <option value={p.promptId} key={p.promptId}>{clock(p.timestampMs, offset)} · {PROVIDERS[p.provider].label} · {p.words} words · {number(p.changedLines!)} lines</option>)}</SearchSelect></label>
        <div className="be-inspector-facts"><div><span>Words</span><strong>{selected.words}</strong></div><div><span>Changed lines</span><strong>{measured(selected.changedLines)}</strong></div>
          <div><span>Linked PRs</span><strong>{selected.deliveries.length}</strong></div></div>
        <ObservedTrace key={selected.promptId} outcome={selected} offset={offset} />
        <CompositionCase key={`composition:${selected.promptId}`} outcome={selected} />
      </> : <div className="be-source-empty"><h3>No linked {activeProvider ? PROVIDERS[activeProvider].label : "provider"} prompts in this capture.</h3><p>The parser is prepared. Its first admitted Vapor session will contribute real observations here.</p></div>}
    </div>
  </div>;
}
