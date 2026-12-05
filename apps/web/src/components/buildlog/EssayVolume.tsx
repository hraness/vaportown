import { useMemo, useRef, useState } from "react";
import type { BuildlogCommit, BuildlogDataset, BuildlogSeriesPoint } from "@vaportown/contracts";
import { busiestBuildlogWindow, clampBuildlogWindow, computeMultiMetricSeries } from "@vaportown/domain";
import type { BuildlogTimeWindow } from "@vaportown/domain";
import { clock, compact, number, usePlotWidth } from "./essay";

type Measure = "insertions" | "deletions" | "changed";
const valueOf = (p: BuildlogSeriesPoint, measure: Measure) => measure === "changed" ? p.insertions + p.deletions : p[measure];

export function EssayVolume({ dataset, activeRepo, setActiveRepo, offset }: {
  dataset: BuildlogDataset; activeRepo: string | null; setActiveRepo: (repo: string | null) => void; offset: number;
}) {
  const [minutes, setMinutes] = useState(15);
  const [measure, setMeasure] = useState<Measure>("insertions");
  const [selection, setSelection] = useState<BuildlogTimeWindow | null>(null);
  const [hoverMs, setHoverMs] = useState<number | null>(null);
  const drag = useRef<number | null>(null);
  const { ref, width } = usePlotWidth();
  const commits = useMemo(() => dataset.chapters.flatMap(c => c.commits).filter(c => !activeRepo || c.repo === activeRepo), [dataset, activeRepo]);
  const full = useMemo(() => computeMultiMetricSeries(commits, [], minutes, offset), [commits, minutes, offset]);
  if (!full.length) return <p>No indexed commits in this selection.</p>;
  const bounds = { startMs: full[0]!.startMs, endMs: full.at(-1)!.endMs };
  const window = selection ? clampBuildlogWindow(bounds, selection, minutes * 60_000)! : bounds;
  const focused = full.filter(p => p.endMs > window.startMs && p.startMs < window.endMs);
  const values = focused.map(p => valueOf(p, measure));
  const max = Math.max(1, ...values);
  const peakIndex = values.indexOf(Math.max(...values));
  const currentIndex = hoverMs === null ? Math.max(0, peakIndex) : Math.max(0, Math.min(focused.length - 1,
    focused.findIndex(p => hoverMs >= p.startMs && hoverMs < p.endMs) < 0 ? peakIndex : focused.findIndex(p => hoverMs >= p.startMs && hoverMs < p.endMs)));
  const point = focused[currentIndex] ?? focused[0]!;
  const left = 46, right = width - 12, top = 25, bottom = 238;
  const x = (index: number) => focused.length < 2 ? (left + right) / 2 : left + index / (focused.length - 1) * (right - left);
  const y = (value: number) => bottom - value / max * (bottom - top);
  const line = focused.map((p, i) => `${x(i)},${y(valueOf(p, measure))}`).join(" ");
  const contextMax = Math.max(1, ...full.map(p => valueOf(p, measure)));
  const contextX = (ms: number) => left + (ms - bounds.startMs) / (bounds.endMs - bounds.startMs) * (right - left);
  const tickCount = width < 500 ? 3 : 6;
  const ticks = [...new Set(Array.from({ length: tickCount }, (_, i) => Math.round(i / (tickCount - 1) * (focused.length - 1))))];
  const startIndex = Math.max(0, full.findIndex(p => p.endMs > window.startMs));
  const endIndex = Math.max(startIndex, full.findLastIndex(p => p.startMs < window.endMs));
  const bucketCommits = commits.filter(c => c.timestampMs >= point.startMs && c.timestampMs < point.endMs);
  const totals = focused.reduce((sum, p) => ({ lines: sum.lines + valueOf(p, measure), commits: sum.commits + p.commits }), { lines: 0, commits: 0 });
  const unit = measure === "insertions" ? "added" : measure === "deletions" ? "deleted" : "changed";
  const selectIndexes = (start: number, end: number) => {
    const low = Math.max(0, Math.min(full.length - 1, Math.min(start, end)));
    const high = Math.max(low, Math.min(full.length - 1, Math.max(start, end)));
    setSelection({ startMs: full[low]!.startMs, endMs: full[high]!.endMs });
    setHoverMs(null);
  };
  const atPointer = (clientX: number, target: SVGSVGElement) => {
    const box = target.getBoundingClientRect();
    return Math.max(0, Math.min(full.length - 1, Math.floor(((clientX - box.left) / box.width * width - left) / (right - left) * full.length)));
  };
  const showBusy = () => {
    const source = computeMultiMetricSeries(commits, [], 15, offset);
    const busy = busiestBuildlogWindow(source, 60, measure);
    if (busy) { setMinutes(15); setSelection(busy); setHoverMs(null); }
  };
  return <figure className="be-figure be-volume" aria-labelledby="volume-title">
    <div className="be-figure-heading"><div><span className="be-kicker">TEXT DIFFS / AUTHOR TIME</span><h3 id="volume-title">The day, at your scale.</h3></div>
      <p><strong>{compact(Math.max(...values))}</strong> lines {unit} in the largest visible bucket</p></div>
    <div className="be-controls">
      <label>Repository<select aria-label="Code volume repository" value={activeRepo ?? ""} onChange={e => { setActiveRepo(e.target.value || null); setSelection(null); setHoverMs(null); }}>
        <option value="">All repositories</option>{dataset.repos.map(r => <option key={r.repo.id} value={r.repo.id}>{r.repo.id}</option>)}
      </select></label>
      <label>Measure<select aria-label="Code volume measure" value={measure} onChange={e => setMeasure(e.target.value as Measure)}>
        <option value="insertions">Lines added</option><option value="deletions">Lines deleted</option><option value="changed">Lines changed</option>
      </select></label>
      <div className="be-segments" role="group" aria-label="Code volume granularity">{[5, 15, 30, 60, 1440].map(m =>
        <button type="button" key={m} aria-pressed={minutes === m} onClick={() => { setMinutes(m); setSelection(null); setHoverMs(null); }}>{m === 1440 ? "1d" : m === 60 ? "1h" : `${m}m`}</button>)}</div>
    </div>
    <div ref={ref} className="be-plot">
      <svg viewBox={`0 0 ${width} 270`} role="img" aria-label={`Lines ${unit} per ${minutes} minutes`}
        onPointerMove={e => {
          const box = e.currentTarget.getBoundingClientRect();
          const i = Math.max(0, Math.min(focused.length - 1, Math.round(((e.clientX - box.left) / box.width * width - left) / (right - left) * (focused.length - 1))));
          setHoverMs(focused[i]?.startMs ?? null);
        }}>
        {[0, .5, 1].map(f => <g key={f}><line className="be-grid" x1={left} x2={right} y1={y(max * f)} y2={y(max * f)} />
          <text className="be-axis" x={left - 9} y={y(max * f) + 4} textAnchor="end">{compact(max * f)}</text></g>)}
        {focused.length > 1 && <polygon className="be-area" points={`${x(0)},${bottom} ${line} ${x(focused.length - 1)},${bottom}`} />}
        <polyline className="be-line" points={line} />
        <line className="be-cursor" x1={x(currentIndex)} x2={x(currentIndex)} y1={top} y2={bottom} />
        <circle cx={x(currentIndex)} cy={y(valueOf(point, measure))} r="4.5" fill="currentColor" />
        {ticks.map((i, index) => <text key={i} className="be-axis" x={x(i)} y="260"
          textAnchor={ticks.length === 1 ? "middle" : index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"}>
          {minutes === 1440 ? focused[i]!.label.slice(5) : focused[i]!.label}</text>)}
      </svg>
    </div>
    <input type="range" aria-label="Inspect code volume bucket" min="0" max={Math.max(0, focused.length - 1)} value={currentIndex}
      aria-valuetext={`${point.label}, ${number(valueOf(point, measure))} lines ${unit}`} onChange={e => setHoverMs(focused[Number(e.target.value)]!.startMs)} />
    <div className="be-bucket-detail" aria-live="polite"><p><strong>{point.label}</strong> · {minutes === 1440 ? "1 day" : `${minutes} minutes`}
      <span>+{number(point.insertions)} added</span><span>−{number(point.deletions)} deleted</span><span>{point.commits} commits</span></p>
      {bucketCommits.length > 0 && <div className="be-bucket-links">{bucketCommits.slice(0, 3).map(c => <a href={c.prUrl ?? c.commitUrl} key={`${c.repo}:${c.sha}`} target="_blank" rel="noreferrer">{c.repo} · {c.subject}</a>)}
        {bucketCommits.length > 3 && <span>+{bucketCommits.length - 3} more in this bucket</span>}</div>}
    </div>
    <div className="be-context-head"><span>THE WHOLE CAPTURE · DRAG TO FOCUS</span><div><button type="button" onClick={showBusy}>Busiest hour</button>
      <button type="button" onClick={() => { setSelection(null); setHoverMs(null); }}>Reset zoom</button></div></div>
    <svg className="be-context" viewBox={`0 0 ${width} 66`} role="img" aria-label="Whole-capture overview; drag horizontally to choose a time window"
      onPointerDown={e => { drag.current = atPointer(e.clientX, e.currentTarget); e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={e => { if (drag.current !== null) selectIndexes(drag.current, atPointer(e.clientX, e.currentTarget)); }}
      onPointerUp={e => { if (drag.current !== null) selectIndexes(drag.current, atPointer(e.clientX, e.currentTarget)); drag.current = null; e.currentTarget.releasePointerCapture(e.pointerId); }}
      onPointerCancel={() => { drag.current = null; }}>
      <polyline className="be-context-line" points={full.map(p => `${contextX((p.startMs + p.endMs) / 2)},${56 - valueOf(p, measure) / contextMax * 45}`).join(" ")} />
      <rect className="be-brush" x={contextX(window.startMs)} y="4" width={Math.max(1, contextX(window.endMs) - contextX(window.startMs))} height="57" />
      {[window.startMs, window.endMs].map((ms, i) => <line key={i} className="be-brush-handle" x1={contextX(ms)} x2={contextX(ms)} y1="4" y2="61" />)}
    </svg>
    <div className="be-window-controls"><label>Window start <strong>{clock(full[startIndex]!.startMs, offset)}</strong>
      <input type="range" aria-label="Window start" min="0" max={full.length - 1} value={startIndex} onChange={e => selectIndexes(Math.min(Number(e.target.value), endIndex), endIndex)} /></label>
      <label>Window end <strong>{clock(full[endIndex]!.endMs, offset)}</strong>
        <input type="range" aria-label="Window end" min="0" max={full.length - 1} value={endIndex} onChange={e => selectIndexes(startIndex, Math.max(startIndex, Number(e.target.value)))} /></label></div>
    <figcaption><strong>{number(totals.lines)} lines {unit}</strong> across <strong>{totals.commits} commits</strong> in the visible window. Empty buckets stay on the clock. This is repository text churn, including generated and vendored files; provider attribution is examined below.</figcaption>
  </figure>;
}
