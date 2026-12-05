import { useEffect, useMemo, useRef, useState } from "react";
import type { BuildlogChapter, BuildlogCommit, BuildlogDataset, BuildlogSeriesPoint } from "@vaportown/contracts";
import { computeMultiMetricSeries, filterBuildlogChapters, parseIsoTzOffsetMinutes } from "@vaportown/domain";
import { NerdGlyph } from "@vaportown/ui";
import { AnchorHeading } from "../components/AnchorHeading";
import { Guides } from "../components/Guides";
import { VaporPlume } from "../components/VaporMark";
import rawBuildlog from "../data/buildlog.generated.json";
import "../styles/buildlog.css";

const BUILDLOG = rawBuildlog as unknown as BuildlogDataset;
const number = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 0 });
const formatSigned = number;
const formatClock = (iso: string) => iso.slice(11, 16);
const formatDateHeading = (iso: string) => iso.slice(0, 10);
function formatDuration(minutes: number | null): string {
  if (minutes === null) return "—";
  if (minutes < 1) return `${Math.round(minutes * 60)}s`;
  if (minutes < 60) return `${Number(minutes.toFixed(1))}m`;
  const h = Math.floor(minutes / 60), m = Math.round(minutes % 60);
  return m === 60 ? `${h + 1}h` : m ? `${h}h ${m}m` : `${h}h`;
}
const measured = (n: number | null) => n === null ? "—" : number(n);
const compact = (n: number) => n >= 1000 ? `${Number((n / 1000).toFixed(1))}k` : number(n);

function Metric({ label, value, detail }: { label: string; value: string; detail: string }) {
  return <div className="bl-metric"><dt>{label}</dt><dd>{value}</dd><p>{detail}</p></div>;
}

type Volume = "insertions" | "deletions" | "changed";
const volumeOf = (p: BuildlogSeriesPoint, volume: Volume) =>
  volume === "changed" ? p.insertions + p.deletions : p[volume];

function CodeVolume({ activeRepo, onSelectRepo }: {
  activeRepo: string | null; onSelectRepo: (repo: string | null) => void;
}) {
  const [bucketMinutes, setBucketMinutes] = useState(15);
  const [volume, setVolume] = useState<Volume>("insertions");
  const [selected, setSelected] = useState<number | null>(null);
  const [width, setWidth] = useState(760);
  const plot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, Math.round(entry.contentRect.width)));
    });
    if (plot.current) observer.observe(plot.current);
    return () => observer.disconnect();
  }, []);
  const series = useMemo(() => computeMultiMetricSeries(
    BUILDLOG.chapters.flatMap(c => c.commits).filter(c => !activeRepo || c.repo === activeRepo),
    [], bucketMinutes, parseIsoTzOffsetMinutes(BUILDLOG.stats.spanStart),
  ), [activeRepo, bucketMinutes]);
  const values = series.map(p => volumeOf(p, volume));
  const max = Math.max(1, ...values);
  const peak = values.indexOf(Math.max(0, ...values));
  const index = Math.min(Math.max(0, selected ?? peak), Math.max(0, series.length - 1));
  const point = series[index];
  const left = 48, right = width - 12, top = 18, bottom = 210;
  const x = (i: number) => series.length < 2 ? (left + right) / 2 : left + i / (series.length - 1) * (right - left);
  const y = (n: number) => bottom - n / max * (bottom - top);
  const points = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const tickCount = width < 500 ? 4 : 7;
  const tickIndexes = [...new Set(Array.from({ length: tickCount }, (_, i) =>
    Math.round(i * Math.max(0, series.length - 1) / (tickCount - 1))))];
  const reset = () => setSelected(null);
  const unit = volume === "insertions" ? "added" : volume === "deletions" ? "deleted" : "changed";
  return <>
    <div className="bl-section-head"><div>
      <div className="eyebrow-quiet">01 / CODE VOLUME</div>
      <h2>Find the spikes.</h2>
      <p>One line, one scale. Text diff volume, bucketed by commit author time (UTC−04:00).</p>
    </div><div className="bl-chart-peak"><span>PEAK {bucketMinutes === 1440 ? "DAY" : `${bucketMinutes}m`} BUCKET</span>
      <strong>{compact(Math.max(0, ...values))} <small>lines {unit}</small></strong>
      <span>{series[peak]?.label ?? "No recorded commits"} · {activeRepo ?? "all repositories"}</span>
    </div></div>
    <div className="bl-chart-controls">
      <label>Repository<select aria-label="Code volume repository" value={activeRepo ?? ""}
        onChange={e => { onSelectRepo(e.target.value || null); reset(); }}>
        <option value="">All repositories</option>
        {BUILDLOG.repos.map(r => <option key={r.repo.id} value={r.repo.id}>{r.repo.id}</option>)}
      </select></label>
      <label>Measure<select aria-label="Code volume measure" value={volume}
        onChange={e => { setVolume(e.target.value as Volume); reset(); }}>
        <option value="insertions">Lines added</option><option value="deletions">Lines deleted</option>
        <option value="changed">Lines changed (+ / −)</option>
      </select></label>
      <div className="bl-buckets" role="group" aria-label="Code volume granularity">
        {[5, 15, 30, 60, 1440].map(m => <button type="button" key={m} aria-pressed={bucketMinutes === m}
          onClick={() => { setBucketMinutes(m); reset(); }}>{m === 1440 ? "1d" : m === 60 ? "1h" : `${m}m`}</button>)}
      </div>
    </div>
    <div ref={plot} className="bl-chart-plot">
      <svg viewBox={`0 0 ${width} 242`} role="img" aria-label={`Lines ${unit} per ${bucketMinutes} minutes`}
        onPointerMove={e => {
          const box = e.currentTarget.getBoundingClientRect();
          const position = (e.clientX - box.left) / box.width * width;
          setSelected(Math.max(0, Math.min(series.length - 1, Math.round((position - left) / (right - left) * (series.length - 1)))));
        }}>
        {[0, .25, .5, .75, 1].map(f => <g key={f}>
          <line x1={left} x2={right} y1={y(max * f)} y2={y(max * f)} className="bl-chart-grid" />
          <text x={left - 10} y={y(max * f) + 4} textAnchor="end" className="bl-chart-axis">{compact(max * f)}</text>
        </g>)}
        {series.length > 0 && <>
          <polygon points={`${x(0)},${bottom} ${points} ${x(series.length - 1)},${bottom}`} className="bl-chart-area" />
          <polyline points={points} className="bl-chart-line" />
          <line x1={x(index)} x2={x(index)} y1={top} y2={bottom} className="bl-chart-cursor" />
          <circle cx={x(index)} cy={y(values[index] ?? 0)} r="4" className="bl-chart-dot" />
        </>}
        {tickIndexes.map(i => <text key={i} x={x(i)} y="234"
          textAnchor={tickIndexes.length === 1 ? "middle" : i === tickIndexes[0] ? "start" : i === tickIndexes[tickIndexes.length - 1] ? "end" : "middle"}
          className="bl-chart-axis">
          {bucketMinutes === 1440 ? series[i]?.label.slice(5) : series[i]?.label}
        </text>)}
      </svg>
    </div>
    {point ? <>
      <input type="range" className="bl-bucket-range" aria-label="Inspect code volume bucket" min="0"
        max={Math.max(0, series.length - 1)} value={index} onChange={e => setSelected(Number(e.target.value))} />
      <output className="bl-bucket-detail" aria-live="polite" aria-atomic="true">
        <strong>{point.label} · {bucketMinutes === 1440 ? "1 day" : `${bucketMinutes} minutes`}</strong>
        <span><b>+{number(point.insertions)}</b> added</span><span><b>−{number(point.deletions)}</b> deleted</span>
        <span><b>{number(point.commits)}</b> commits</span>
      </output>
    </> : <p className="bl-empty-state">No commits recorded for this selection.</p>}
    <p className="bl-chart-note">Diffs include generated files, lockfiles, and vendored text. Empty buckets stay visible. Repository selection also filters the chronicle; headline prompt metrics cover all captured sessions.</p>
  </>;
}

function DeliveryEvidence() {
  const [order, setOrder] = useState<"fastest" | "largest">("fastest");
  const attribution = BUILDLOG.operator?.attribution;
  if (!attribution) return null;
  const deliveries = [...attribution.deliveries].sort((a, b) => order === "fastest"
    ? a.minutesToMerge - b.minutesToMerge
    : (b.pullRequest.insertions + b.pullRequest.deletions) - (a.pullRequest.insertions + a.pullRequest.deletions));
  return <>
    <div className="bl-section-head"><div><div className="eyebrow-quiet">02 / DELIVERY EVIDENCE</div>
      <h2>Follow a prompt to a merge.</h2>
      <p>{attribution.deliveries.length} of {attribution.verifiedPullRequests} verified merged PRs link to exactly one observed human turn.</p>
    </div><div className="bl-buckets" role="group" aria-label="Delivery order">
      <button type="button" aria-pressed={order === "fastest"} onClick={() => setOrder("fastest")}>Fastest merges</button>
      <button type="button" aria-pressed={order === "largest"} onClick={() => setOrder("largest")}>Largest linked PRs</button>
    </div></div>
    {deliveries.length ? <ol className="bl-deliveries">
      {deliveries.slice(0, 6).map(d => <li key={`${d.pullRequest.repo}#${d.pullRequest.number}`}>
        <span className="bl-delivery-prompt"><strong>{formatClock(d.promptTimestamp)}</strong><small>{d.promptWords} word prompt</small></span>
        <a href={d.pullRequest.url} target="_blank" rel="noreferrer">{d.pullRequest.repo}#{d.pullRequest.number}<NerdGlyph name="external" size="sm" /></a>
        <span className="bl-delivery-latency"><strong>{formatDuration(d.minutesToMerge)}</strong><small>to merge</small></span>
        <span className="bl-delivery-diff"><strong>+{number(d.pullRequest.insertions)} / −{number(d.pullRequest.deletions)}</strong><small>{number(d.pullRequest.filesChanged)} files</small></span>
      </li>)}
    </ol> : <p className="bl-empty-state">No unambiguous prompt-to-merge pairs in this snapshot. Timing stays unavailable until delivery evidence is recorded.</p>}
    <p className="bl-chart-note">A prompt can ship several PRs. The headline change-size metric sums their additions and deletions once per linked prompt. These rows show each PR separately.</p>
  </>;
}

interface ChapterSectionProps {
  readonly chapter: BuildlogChapter;
  readonly matchingCommits: readonly BuildlogCommit[];
  readonly repoColorMap: ReadonlyMap<string, string>;
  readonly isExpanded: boolean;
  readonly onToggleExpand: () => void;
  readonly activeRepo: string | null;
}

function ChapterSection({
  chapter,
  matchingCommits,
  repoColorMap,
  isExpanded,
  onToggleExpand,
  activeRepo,
}: ChapterSectionProps) {
  const commitByKey = useMemo(() => {
    const map = new Map<string, BuildlogCommit>();
    for (const c of chapter.commits) {
      map.set(`${c.repo}:${c.sha}`, c);
    }
    return map;
  }, [chapter.commits]);

  const countLabel =
    matchingCommits.length === chapter.commitCount
      ? `${chapter.commitCount} commits`
      : `${matchingCommits.length} of ${chapter.commitCount} commits`;

  return (
    <article className="bl-chapter">
      <div className="bl-chapter-meta">
        <div className="bl-chapter-meta-left">
          <span className="bl-wave-badge">WAVE {chapter.index}</span>
          <span>
            {formatDateHeading(chapter.windowStart)} ·{" "}
            {formatClock(chapter.windowStart)} – {formatClock(chapter.windowEnd)}
          </span>
          <span>({formatDuration(chapter.durationMinutes)})</span>
          <span>{countLabel}</span>
          <span>
            <span className="bl-diff-ins">+{formatSigned(chapter.insertions)}</span>
            {" / "}
            <span className="bl-diff-del">-{formatSigned(chapter.deletions)}</span>
          </span>
        </div>

        <div className="bl-repo-tags">
          {chapter.reposTouched.map((repoId) => (
            <span
              key={repoId}
              className="bl-repo-tag"
              style={{
                opacity: activeRepo && activeRepo !== repoId ? 0.35 : 1,
              }}
            >
              <span
                className="bl-swatch"
                style={{ background: repoColorMap.get(repoId) ?? "#141414" }}
              />
              {repoId}
            </span>
          ))}
        </div>
      </div>

      <AnchorHeading as="h2" id={chapter.id} className="bl-chapter-title">
        {chapter.title}
      </AnchorHeading>

      <div className="bl-strategy-bar">
        <span className="bl-strategy-label">Strategy</span>
        {chapter.strategy}
      </div>

      {chapter.prompts && chapter.prompts.length > 0 && (
        <div className="bl-wave-prompts">
          {chapter.prompts.map((pq) => (
            <blockquote key={pq.id} className="bl-prompt-quote">
              <div className="bl-prompt-meta">
                <span>
                  OPERATOR PROMPT · {formatClock(pq.timestamp)} · {pq.words}w
                </span>
                <span className="bl-prompt-habit">{pq.habit}</span>
              </div>
              <p className="bl-prompt-text">&ldquo;{pq.quote}&rdquo;</p>
              <p className="bl-prompt-outcome">{pq.outcome}</p>
            </blockquote>
          ))}
        </div>
      )}

      <div className="bl-narrative">
        {chapter.narrative.map((para, i) => (
          <p key={i}>{para}</p>
        ))}
      </div>

      {chapter.highlights.length > 0 && (
        <div className="bl-highlights-grid">
          {chapter.highlights.map((hl) => {
            const commit = commitByKey.get(`${hl.repo}:${hl.sha}`);
            const href = commit?.prUrl ?? commit?.commitUrl;
            const badge = hl.prNumber
              ? `${hl.repo}#${hl.prNumber}`
              : `${hl.repo}@${hl.sha.slice(0, 7)}`;

            return (
              <div key={`${hl.repo}:${hl.sha}:${hl.label}`} className="bl-highlight-card">
                <div className="bl-highlight-head">
                  <span className="bl-highlight-label">{hl.label}</span>
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="bl-highlight-link"
                    >
                      <span>{badge}</span>
                      <NerdGlyph name="external" size="sm" />
                    </a>
                  )}
                </div>
                <p className="bl-highlight-detail">{hl.detail}</p>
              </div>
            );
          })}
        </div>
      )}

      <div>
        <button
          type="button"
          className="bl-ledger-toggle"
          aria-expanded={isExpanded}
          onClick={onToggleExpand}
        >
          <NerdGlyph name={isExpanded ? "chevronDown" : "chevronRight"} size="sm" />
          <span>
            {isExpanded
              ? `Hide ${countLabel} in Wave ${chapter.index}`
              : `Inspect ${countLabel} in Wave ${chapter.index}`}
          </span>
        </button>

        {isExpanded && (
          <div className="bl-commit-table" role="region" aria-label={`Commits in Wave ${chapter.index}`}>
            {matchingCommits.map((commit) => (
              <div key={`${commit.repo}:${commit.sha}`} className="bl-commit-row">
                <span className="bl-commit-time">{formatClock(commit.timestamp)}</span>
                <span className="bl-commit-repo">
                  <span
                    className="bl-swatch"
                    style={{ background: repoColorMap.get(commit.repo) ?? "#141414" }}
                  />
                  <span>{commit.repo}</span>
                </span>
                <a
                  href={commit.commitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="bl-commit-sha"
                >
                  {commit.shortSha}
                </a>
                <span className="bl-commit-subject">
                  {commit.subject}
                  {commit.prNumber !== undefined && commit.prUrl && (
                    <a
                      href={commit.prUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="bl-commit-pr"
                    >
                      #{commit.prNumber}
                    </a>
                  )}
                </span>
                <span className="bl-commit-diff">
                  <span className="bl-diff-ins">+{commit.insertions}</span>
                  <span className="bl-diff-del">-{commit.deletions}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

export function BuildlogPage() {
  const [activeRepo, setActiveRepo] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set());
  const repoColors = useMemo(() => new Map(BUILDLOG.repos.map(r => [r.repo.id, r.repo.color])), []);
  const filtered = useMemo(() => filterBuildlogChapters(BUILDLOG.chapters, { repo: activeRepo, query }), [activeRepo, query]);
  const stats = BUILDLOG.operator?.stats;
  const attribution = BUILDLOG.operator?.attribution;
  function reset() { setActiveRepo(null); setQuery(""); }
  function toggle(id: string) {
    setExpandedIds(previous => { const next = new Set(previous); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  return <>
    <section className="panel t-dark" id="buildlog-overview"><Guides /><div className="panel-inner">
      <div className="eyebrow-quiet"><VaporPlume /> BUILDLOG / THE VAPOR SUITE</div>
      <div className="bl-dashboard-head"><div><h1>How the work moves.</h1>
        <p>From human prompts to merged changes. A snapshot of the pace, scale, and rhythm of building Vapor.</p>
      </div><a href="#velocity" className="btn">Explore the spikes<NerdGlyph name="arrowRight" size="sm" /></a></div>
      <div className="bl-snapshot">{formatDateHeading(BUILDLOG.stats.spanStart)} · {BUILDLOG.stats.totalRepos} repositories · {BUILDLOG.stats.totalCommits} commits
        {stats && ` · ${stats.totalPrompts} human prompts · ${stats.uniqueSessions} sessions`}</div>
      {stats && <dl className="bl-metrics" aria-label="Buildlog headline metrics">
        <Metric label="Prompt → merged PR · median" value={formatDuration(stats.medianPromptToMergeMin)}
          detail={`${stats.matchedMergesCount} linked merges · middle 50%: ${formatDuration(stats.p25PromptToMergeMin)}–${formatDuration(stats.p75PromptToMergeMin)}`} />
        <Metric label="Lines changed / linked prompt · median" value={measured(stats.medianLinesPerShippingPrompt)}
          detail={`${stats.shippingPromptsCount} linked prompts · largest ${measured(stats.maxSinglePromptLines)} lines`} />
        <Metric label="Prompt length · average" value={`${number(stats.avgPromptWords)} words`}
          detail={`${number(stats.medianWords)} word median · ${number(stats.totalWords)} words captured`} />
        <Metric label="Session span · average" value={formatDuration(stats.avgSessionMinutes)}
          detail={`${stats.uniqueSessions} sessions · ${formatDuration(stats.medianSessionMinutes)} median · includes waits`} />
        <Metric label="Observed turn span · median" value={formatDuration(stats.medianTurnCookSec === null ? null : stats.medianTurnCookSec / 60)}
          detail={`${stats.observedTurns} turns · p90 ${formatDuration(stats.p90TurnCookSec === null ? null : stats.p90TurnCookSec / 60)}`} />
        <Metric label="Code volume · additions / deletions" value={`+${compact(BUILDLOG.stats.totalInsertions)} / −${compact(BUILDLOG.stats.totalDeletions)}`}
          detail={`${number(BUILDLOG.stats.totalFilesChanged)} file touches across indexed commits`} />
      </dl>}
      <div className="bl-overview-foot"><span>Refreshed {formatClock(BUILDLOG.meta.updatedAt)} · UTC−04:00</span>
        <a href="#methodology">Definitions &amp; coverage</a><a href="/buildlog.json">Data JSON</a><a href="/buildlog.md">Read as Markdown</a></div>
    </div></section>
    <section className="panel t-paper" id="velocity"><Guides /><div className="panel-inner">
      <CodeVolume activeRepo={activeRepo} onSelectRepo={setActiveRepo} />
    </div></section>
    <section className="panel t-dark" id="delivery"><Guides /><div className="panel-inner">
      <DeliveryEvidence />
      {stats && <div className="bl-rhythm"><div><span>Tool calls / prompt</span><strong>{Number(stats.avgToolCallsPerPrompt.toFixed(1))}</strong><small>{number(stats.totalToolCalls)} observed calls</small></div>
        <div><span>Prompts / session</span><strong>{Number(stats.avgPromptsPerSession.toFixed(1))}</strong><small>Average across captured sessions</small></div>
        <div><span>Rapid prompt pairs</span><strong>{stats.rapidBurstsUnder2m}</strong><small>Consecutive submissions within 2 minutes</small></div>
        <div><span>Merge time · p90</span><strong>{formatDuration(stats.p90PromptToMergeMin)}</strong><small>Linked PRs in this snapshot</small></div></div>}
    </div></section>
    <section className="panel t-paper" id="methodology"><Guides /><div className="panel-inner">
      <div className="eyebrow-quiet">03 / READING THE NUMBERS</div><h2 className="bl-section-title">Measured, with a visible denominator.</h2>
      <div className="bl-definitions">
        <div><h3>Prompt → merge</h3><p>Elapsed time from a human prompt to GitHub’s recorded merge time. A delivery report in that same turn must identify the PR, whose merge commit must be in the indexed repository history. Each PR counts once; ambiguous matches remain unlinked.</p>
          {attribution && <p><strong>{attribution.deliveries.length} linked · {attribution.ambiguousPullRequests} ambiguous · {attribution.unlinkedPullRequests} unlinked</strong> of {attribution.verifiedPullRequests} verified merged PRs.</p>}</div>
        <div><h3>Session &amp; turn spans</h3><p>A session spans its first counted prompt to its last observed event, including idle gaps and CI waits. A turn spans a prompt to its last observed event before the next human prompt. An unfinished turn contributes only the time observed so far. These are elapsed-time signals; interruption rates need separate lifecycle evidence.</p></div>
        <div><h3>Prompt size &amp; scope</h3><p>Word counts come from human requests in captured Vapor sessions. System wakeups and delegated agent instructions are excluded. Only anonymous timing, counts, and public PR evidence enter the data feed; prompt quotes in the chronicle are curated separately.</p></div>
        <div><h3>A recorded snapshot</h3><p>Percentiles describe this captured work, with linear interpolation between samples. Code volume uses commit author times and text diff counts; delivery uses actual merge times. Cached records are compiled into static feeds when the buildlog is refreshed.</p></div>
      </div>
      <details className="bl-story" id="waves"><summary>Read the strategic chronicle <span>{BUILDLOG.chapters.length} waves · commits &amp; prompt excerpts</span></summary>
        <p className="bl-thesis">{BUILDLOG.meta.thesis}</p>
        <div className="bl-chronicle-tools"><label>Search the chronicle<input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search work, commits, or SHAs" /></label>
          <button className="btn" type="button" onClick={reset}>Reset filters</button></div>
        {activeRepo && <p className="bl-chart-note">Chronicle filtered to {activeRepo}. Reset filters to see all repositories.</p>}
        {filtered.length === 0 ? <div className="bl-empty-state" role="status">No waves or commits match your current filter. <button className="btn" type="button" onClick={reset}>Show all work</button></div> :
          <div className="bl-chapters">{filtered.map(({ chapter, matchingCommits }) => <ChapterSection key={chapter.id}
            chapter={chapter} matchingCommits={matchingCommits} repoColorMap={repoColors} isExpanded={query.trim().length > 0 || expandedIds.has(chapter.id)}
            onToggleExpand={() => toggle(chapter.id)} activeRepo={activeRepo} />)}</div>}
      </details>
    </div></section>
  </>;
}
