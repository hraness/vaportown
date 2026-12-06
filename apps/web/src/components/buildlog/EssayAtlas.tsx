import { SearchSelect } from "@vaportown/ui/SearchSelect";
import { useMemo, useState } from "react";
import type { BuildlogDataset } from "@vaportown/contracts";
import { clock, number } from "./essay";

const HOUR = 3_600_000;
const shortNames: Readonly<Record<string, string>> = {
  vapor: "Router", vaportown: "Website", "vapor-plugin-claude-reset": "Reset plugin",
  "vapor-browser": "Browser", "vapor-diagrams": "Diagrams", "vapor-mac": "Mac app",
  "vapor-music": "Music", "vapor-forum": "Forum",
};

export function EssayAtlas({ dataset, offset, onInspect }: {
  dataset: BuildlogDataset; offset: number; onInspect: (id: string) => void;
}) {
  const [focused, setFocused] = useState(false);
  const [waveId, setWaveId] = useState("");
  const wave = dataset.chapters.find(chapter => chapter.id === waveId);
  const waveCommits = useMemo(() => new Set(wave?.commits.map(c => c.repo + ":" + c.sha)), [wave]);
  const record = useMemo(() => {
    const commits = dataset.chapters.flatMap(chapter => chapter.commits).sort((a, b) => a.timestampMs - b.timestampMs);
    let best = 0, count = 0, end = 0;
    for (const [i, commit] of commits.entries()) {
      while (end < commits.length && commits[end]!.timestampMs < commit.timestampMs + HOUR) end++;
      if (end - i > count) { best = i; count = end - i; }
    }
    const lanes = dataset.repos.map(({ repo }) => ({ name: repo.id, commits: commits.filter(c => c.repo === repo.id) }))
      .filter(lane => lane.commits.length).sort((a, b) => a.commits[0]!.timestampMs - b.commits[0]!.timestampMs);
    const start = commits[best]?.timestampMs ?? 0;
    return { commits, start, peak: commits.slice(best, best + count), lanes };
  }, [dataset]);
  if (!record.commits.length) return null;
  const { peak, lanes } = record;
  const from = focused ? record.start : record.commits[0]!.timestampMs;
  const to = focused ? from + HOUR : record.commits.at(-1)!.timestampMs;
  const position = (ms: number) => 100 * (ms - from) / Math.max(1, to - from);
  const inView = (time: number) => time >= from && (focused ? time < to : time <= to);
  const lastFirst = lanes.at(-1)!.commits[0]!;
  const shadeFrom = wave ? wave.windowStartMs : record.start;
  const shadeTo = wave ? wave.windowEndMs : record.start + HOUR;
  const interval = focused ? HOUR / 4 : Math.max(HOUR, Math.ceil((to - from) / (4 * HOUR)) * HOUR);
  const ticks: number[] = [];
  for (let t = Math.ceil((from + offset * 60000) / interval) * interval - offset * 60000; t < to; t += interval)
    if (position(t) > 11 && position(t) < 89) ticks.push(t);
  return <figure className="be-atlas" aria-labelledby="atlas-title">
    <div className="be-atlas-header"><div><h2 id="atlas-title">The commit timeline</h2>
      <span>One mark per commit · local time</span></div>
      <button type="button" aria-pressed={focused} onClick={() => { setWaveId(""); setFocused(!focused); }}>{focused ? "Show whole day" : "Busiest hour"}</button></div>
    <div className="be-atlas-scale" aria-hidden="true"><span>Repository</span><div>
      <time style={{ left: 0 }}>{clock(from, offset)}</time>{ticks.map(t => <time className="mid" key={t} style={{ left: position(t) + "%" }}>{clock(t, offset)}</time>)}<time style={{ right: 0 }}>{clock(to, offset)}</time>
    </div><span>Count</span></div>
    {lanes.map(lane => {
      const visible = lane.commits.filter(c => inView(c.timestampMs));
      const count = wave ? visible.filter(c => waveCommits.has(c.repo + ":" + c.sha)).length : visible.length;
      return <div className="be-atlas-row" key={lane.name}>
        <span title={lane.name}>{shortNames[lane.name] ?? lane.name}</span>
        <svg viewBox="0 0 100 20" preserveAspectRatio="none" role="img" aria-label={lane.name + ", " + count + (wave ? " commits in the selected wave" : " commits")}>
          <line x1="0" x2="100" y1="10" y2="10" className="be-atlas-rule" />
          {!focused && <rect x={position(shadeFrom)} width={Math.max(0, Math.min(100, position(shadeTo)) - position(shadeFrom))} height="20" className="be-atlas-burst" />}
          {visible.map(c => <line key={c.sha} data-commit-sha={c.sha} data-in-wave={wave ? waveCommits.has(c.repo + ":" + c.sha) : undefined} x1={position(c.timestampMs)} x2={position(c.timestampMs)} y1="2" y2="18" className="be-atlas-tick"><title>{clock(c.timestampMs, offset)} · {c.subject}</title></line>)}
        </svg><strong>{count}</strong></div>;
    })}
    <figcaption aria-live="polite">{wave
      ? <><strong>{clock(wave.windowStartMs, offset)}–{clock(wave.windowEndMs, offset)}</strong> · {wave.commitCount} commits · {number(wave.insertions + wave.deletions)} changed lines. {wave.strategy}</>
      : focused
      ? <><strong>{clock(from, offset)}–{clock(to, offset)}</strong> · {peak.length} commits across {new Set(peak.map(c => c.repo)).size} repositories in the busiest rolling hour.</>
      : <>By <strong>{clock(lastFirst.timestampMs, offset)}</strong> all {lanes.length} repositories appear in the log. The shaded hour contains <strong>{number(peak.length)} commits</strong>.</>}</figcaption>
    <div className="be-atlas-pick"><label>Strategy<SearchSelect value={waveId} aria-label="Strategic wave on the timeline"
      onChange={e => { setFocused(false); setWaveId(e.target.value); }}><option value="">All waves</option>
      {dataset.chapters.map(c => <option key={c.id} value={c.id}>{clock(c.windowStartMs, offset)} · {c.title}</option>)}</SearchSelect></label>
      {wave && <a href="#chronicle-detail" data-chapter-id={wave.id} onClick={() => onInspect(wave.id)}>Read this wave ↗</a>}</div>
  </figure>;
}
