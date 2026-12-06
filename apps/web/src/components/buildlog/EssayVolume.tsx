import { SearchSelect } from "@vaportown/ui/SearchSelect";
import { Fragment, useMemo, useState } from "react";
import type { CSSProperties } from "react";
import type { BuildlogCommit, BuildlogDataset, BuildlogSeriesPoint } from "@vaportown/contracts";
import { computeMultiMetricSeries } from "@vaportown/domain";
import { clock, localDate, number } from "./essay";
import "../../styles/buildlog-volume.css";

type VolumeProps = {
  dataset: BuildlogDataset;
  offset: number;
};

const quarterMs = 15 * 60_000;
const changed = (point: Pick<BuildlogCommit, "insertions" | "deletions">) => point.insertions + point.deletions;
const commitCount = (count: number) => `${number(count)} ${count === 1 ? "commit" : "commits"}`;
const peakHour = (hours: readonly BuildlogSeriesPoint[]) => hours.reduce((peak, hour) => changed(hour) > changed(peak) ? hour : peak);
const hourSpan = (hour: BuildlogSeriesPoint, offset: number) => `${hour.label}–${clock(hour.endMs, offset)}`;

function CommitReceipt({ commit, offset }: { commit: BuildlogCommit; offset: number }) {
  return <li><a href={commit.commitUrl} target="_blank" rel="noreferrer">
    <span>{commit.subject}</span>
    <small>{clock(commit.timestampMs, offset)} · {commit.repo} · {number(changed(commit))} changed lines ↗</small>
  </a></li>;
}

function HourDetail({ hour, commits, offset }: { hour: BuildlogSeriesPoint; commits: readonly BuildlogCommit[]; offset: number }) {
  const ranked = commits.filter(c => c.timestampMs >= hour.startMs && c.timestampMs < hour.endMs)
    .sort((a, b) => changed(b) - changed(a) || a.timestampMs - b.timestampMs || a.sha.localeCompare(b.sha));
  const quarters = [0, 0, 0, 0];
  for (const commit of ranked) {
    const index = Math.floor((commit.timestampMs - hour.startMs) / quarterMs);
    quarters[index] = quarters[index]! + changed(commit);
  }
  const largest = Math.max(1, ...quarters);
  const [first, ...others] = ranked;

  return <section id="volume-hour-detail" className="be-volume-detail" aria-label="Selected hour">
    <div className="be-volume-detail-heading"><h4>{hourSpan(hour, offset)}</h4><span>{commitCount(hour.commits)}</span></div>
    <p className="be-volume-diff"><strong>+{number(hour.insertions)} added</strong><span>−{number(hour.deletions)} removed</span></p>
    <h5>Changed lines per 15 minutes</h5>
    <ol className="be-volume-quarters">{quarters.map((lines, i) => {
      const start = hour.startMs + i * quarterMs;
      return <li key={start} data-start-ms={start} data-changed-lines={lines}>
        <span>{clock(start, offset)}</span><i aria-hidden="true" style={{ width: `${100 * lines / largest}%` }} /><strong>{number(lines)}</strong>
      </li>;
    })}</ol>
    {first ? <>
      <h5>Largest commit</h5>
      <ul className="be-volume-receipts"><CommitReceipt commit={first} offset={offset} /></ul>
      {others.length > 0 && <details className="be-volume-more">
        <summary>{number(others.length)} more {others.length === 1 ? "commit" : "commits"}</summary>
        <ul className="be-volume-receipts">{others.map(c => <CommitReceipt key={`${c.repo}:${c.sha}`} commit={c} offset={offset} />)}</ul>
      </details>}
    </> : <p className="be-volume-empty">No indexed commits this hour.</p>}
  </section>;
}

export function EssayVolume({ dataset, offset }: VolumeProps) {
  const [activeRepo, setActiveRepo] = useState<string | null>(null);
  const [selection, setSelection] = useState<{ date: string; hour: number | null } | null>(null);
  const commits = useMemo(() => dataset.chapters.flatMap(chapter => chapter.commits)
    .filter(commit => !activeRepo || commit.repo === activeRepo), [dataset, activeRepo]);
  const hours = useMemo(() => computeMultiMetricSeries(commits, [], 60, offset), [commits, offset]);
  const dates = [...new Set(hours.map(hour => localDate(hour.startMs, offset)))];
  const peakDate = hours.length ? localDate(peakHour(hours).startMs, offset) : "";
  const date = selection && dates.includes(selection.date) ? selection.date : peakDate;
  const day = hours.filter(hour => localDate(hour.startMs, offset) === date);
  const peak = day.length ? peakHour(day) : null;
  const totalLines = day.reduce((total, hour) => total + changed(hour), 0);
  const selected = day.find(hour => hour.startMs === selection?.hour) ?? peak;

  return <figure className="be-volume" aria-labelledby="volume-title">
    <div className="be-volume-head">
      <div><h3 id="volume-title">{peak && totalLines > 0
        ? `${hourSpan(peak, offset)} accounted for ${Math.round(100 * changed(peak) / totalLines)}% of ${activeRepo ? activeRepo + "’s diff" : "the day’s diff"}`
        : "Hourly changes"}</h3>
        {peak && <p>{date} · {number(totalLines)} changed lines · {commitCount(day.reduce((sum, hour) => sum + hour.commits, 0))}</p>}
      </div>
      <div className="be-volume-filters">
        <label>Repository<SearchSelect aria-label="Code volume repository" value={activeRepo ?? ""} onChange={e => { setSelection(null); setActiveRepo(e.target.value || null); }}>
          <option value="">All repositories</option>{dataset.repos.map(({ repo }) => <option key={repo.id} value={repo.id}>{repo.id}</option>)}
        </SearchSelect></label>
        {dates.length > 1 && <label>Date<SearchSelect aria-label="Code volume date" value={date} onChange={e => setSelection({ date: e.target.value, hour: null })}>
          {dates.map(d => <option key={d} value={d}>{d}</option>)}
        </SearchSelect></label>}
      </div>
    </div>
    {selected && peak ? <>
      <div className="be-volume-hours" style={{ "--volume-hours": day.length } as CSSProperties}>
        <div className="be-volume-columns" aria-hidden="true">
          <span>Hour</span><span className="be-volume-legend"><i />Added <i />Removed</span><span>Lines</span><span>Commits</span>
        </div>
        {day.map(hour => {
          const isSelected = hour.startMs === selected.startMs;
          const maxLines = Math.max(1, changed(peak));
          return <Fragment key={hour.startMs}>
            <button type="button" className="be-volume-hour" aria-pressed={isSelected} aria-controls="volume-hour-detail"
              data-start-ms={hour.startMs} data-changed-lines={changed(hour)}
              aria-label={`Inspect ${hour.label}, ${number(changed(hour))} changed lines, ${commitCount(hour.commits)}`}
              onClick={() => setSelection({ date, hour: hour.startMs })}>
              <span className="be-volume-time">{hour.label}</span><span className="be-volume-bar" aria-hidden="true">
                <i style={{ width: `${100 * hour.insertions / maxLines}%` }} /><i style={{ width: `${100 * hour.deletions / maxLines}%` }} />
              </span><strong>{number(changed(hour))}</strong><span>{number(hour.commits)}</span>
            </button>
            {isSelected && <HourDetail hour={hour} commits={commits} offset={offset} />}
          </Fragment>;
        })}
      </div>
      <figcaption>Select an hour to inspect its commits. Bars sum lines added and removed at Git author time, including generated and vendored text.</figcaption>
    </> : <p className="be-volume-empty">No indexed commits for this repository.</p>}
  </figure>;
}
