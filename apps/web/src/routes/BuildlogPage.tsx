import { useMemo, useState } from "react";
import type {
  BuildlogChapter,
  BuildlogCommit,
  BuildlogDataset,
} from "@vaportown/contracts";
import { filterBuildlogChapters } from "@vaportown/domain";
import { NerdGlyph } from "@vaportown/ui";
import { AnchorHeading } from "../components/AnchorHeading";
import { Guides } from "../components/Guides";
import { VaporPlume } from "../components/VaporMark";
import { VaporWatermark } from "../components/VaporWatermark";
import rawBuildlog from "../data/buildlog.generated.json";
import "../styles/buildlog.css";

const BUILDLOG = rawBuildlog as unknown as BuildlogDataset;

function formatClock(iso: string): string {
  // Preserve author local wall-clock HH:MM directly from ISO-8601 string (e.g. 2026-12-04T12:28:40-04:00)
  return iso.length >= 16 ? iso.slice(11, 16) : iso;
}

function formatDateHeading(iso: string): string {
  return iso.length >= 10 ? iso.slice(0, 10) : iso;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

function formatSigned(n: number): string {
  return n.toLocaleString("en-US");
}

function dotRadius(commit: BuildlogCommit): number {
  const churn = commit.insertions + commit.deletions;
  if (churn <= 0) return 4;
  return Math.min(7.2, Math.max(3.8, 3.2 + Math.log10(churn + 1) * 1.1));
}

interface SwimlaneProps {
  readonly dataset: BuildlogDataset;
  readonly activeRepo: string | null;
  readonly onSelectRepo: (repoId: string | null) => void;
  readonly hoveredCommit: BuildlogCommit | null;
  readonly onHoverCommit: (commit: BuildlogCommit | null) => void;
}

function MultiRepoSwimlane({
  dataset,
  activeRepo,
  onSelectRepo,
  hoveredCommit,
  onHoverCommit,
}: SwimlaneProps) {
  const width = 960;
  const labelWidth = 205;
  const rightPad = 24;
  const plotWidth = width - labelWidth - rightPad;

  const topHeaderHeight = 28;
  const laneHeight = 32;
  const lanesHeight = dataset.repos.length * laneHeight;
  const sparkTop = topHeaderHeight + lanesHeight + 18;
  const sparkHeight = 46;
  const bottomAxisHeight = 22;
  const height = sparkTop + sparkHeight + bottomAxisHeight;

  const spanStart = dataset.stats.spanStartMs;
  const spanEnd = Math.max(spanStart + 60_000, dataset.stats.spanEndMs);
  const span = spanEnd - spanStart;

  const xOf = (ms: number) => labelWidth + ((ms - spanStart) / span) * plotWidth;

  const repoColorById = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of dataset.repos) {
      map.set(r.repo.id, r.repo.color);
    }
    return map;
  }, [dataset.repos]);

  const allCommits = useMemo(
    () => dataset.chapters.flatMap((c) => c.commits),
    [dataset.chapters],
  );

  const maxBucket = useMemo(
    () => Math.max(1, ...dataset.velocityBuckets.map((b) => b.total)),
    [dataset.velocityBuckets],
  );

  // Compute hourly ticks
  const hourTicks = useMemo(() => {
    const ticks: { ms: number; label: string }[] = [];
    const hourMs = 3_600_000;
    const firstHour = Math.ceil(spanStart / hourMs) * hourMs;
    // Derive timezone offset from spanStart ISO string so ticks match author wall clock
    const offsetMatch = dataset.stats.spanStart.match(/([+-])(\d{2}):(\d{2})$/);
    let offsetMinutes = 0;
    if (offsetMatch?.[1] && offsetMatch[2] && offsetMatch[3]) {
      const sign = offsetMatch[1] === "-" ? -1 : 1;
      offsetMinutes =
        sign * (Number.parseInt(offsetMatch[2], 10) * 60 + Number.parseInt(offsetMatch[3], 10));
    }
    for (let t = firstHour; t <= spanEnd; t += hourMs) {
      const shifted = new Date(t + offsetMinutes * 60_000);
      const hh = String(shifted.getUTCHours()).padStart(2, "0");
      ticks.push({ ms: t, label: `${hh}:00` });
    }
    return ticks;
  }, [dataset.stats.spanStart, spanStart, spanEnd]);

  function scrollToChapter(chapterId: string) {
    const el = document.getElementById(chapterId);
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  return (
    <div className="bl-svg-scroll">
      <svg
        className="bl-svg"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Chronological multi-repository commit swimlane and 30-minute velocity sparkbar"
      >
        {/* Chapter bands */}
        {dataset.chapters.map((ch, idx) => {
          const x1 = xOf(ch.windowStartMs);
          const nextCh = dataset.chapters[idx + 1];
          const x2 = nextCh
            ? (xOf(ch.windowEndMs) + xOf(nextCh.windowStartMs)) / 2
            : labelWidth + plotWidth;
          const bandStart =
            idx === 0
              ? labelWidth
              : (xOf(dataset.chapters[idx - 1]!.windowEndMs) + x1) / 2;
          const bandWidth = Math.max(8, x2 - bandStart);
          const centerX = bandStart + bandWidth / 2;

          return (
            <g
              key={ch.id}
              className="bl-chapter-band-btn"
              onClick={() => scrollToChapter(ch.id)}
            >
              <rect
                x={bandStart}
                y={topHeaderHeight}
                width={bandWidth}
                height={lanesHeight}
                fill={idx % 2 === 0 ? "transparent" : "rgba(20, 20, 20, 0.035)"}
              />
              {idx > 0 && (
                <line
                  x1={bandStart}
                  y1={topHeaderHeight}
                  x2={bandStart}
                  y2={sparkTop + sparkHeight}
                  stroke="rgba(20, 20, 20, 0.14)"
                  strokeDasharray="3 3"
                  strokeWidth={1}
                />
              )}
              <text
                x={centerX}
                y={18}
                textAnchor="middle"
                fontSize={10.5}
                fontWeight={700}
                fill="rgba(20, 20, 20, 0.65)"
              >
                W{ch.index}
              </text>
              <title>{`Jump to Wave ${ch.index}: ${ch.title}`}</title>
            </g>
          );
        })}

        {/* Repo swimlanes */}
        {dataset.repos.map((summary, laneIdx) => {
          const cy = topHeaderHeight + laneIdx * laneHeight + laneHeight / 2;
          const isDimmed = activeRepo !== null && activeRepo !== summary.repo.id;
          const isSelected = activeRepo === summary.repo.id;
          const laneCommits = allCommits.filter((c) => c.repo === summary.repo.id);

          return (
            <g key={summary.repo.id} opacity={isDimmed ? 0.25 : 1}>
              {/* Horizontal guide line */}
              <line
                x1={labelWidth}
                y1={cy}
                x2={labelWidth + plotWidth}
                y2={cy}
                stroke="rgba(20, 20, 20, 0.11)"
                strokeWidth={1}
              />

              {/* Repo span bar */}
              {summary.commitCount > 1 && (
                <line
                  x1={xOf(summary.firstCommitMs)}
                  y1={cy}
                  x2={xOf(summary.lastCommitMs)}
                  y2={cy}
                  stroke={summary.repo.color}
                  strokeOpacity={0.28}
                  strokeWidth={3}
                  strokeLinecap="round"
                />
              )}

              {/* Clickable lane label */}
              <g
                className="bl-lane-label"
                onClick={() =>
                  onSelectRepo(isSelected ? null : summary.repo.id)
                }
              >
                <rect
                  x={6}
                  y={cy - 11}
                  width={labelWidth - 14}
                  height={22}
                  rx={4}
                  fill={isSelected ? "rgba(20, 20, 20, 0.08)" : "transparent"}
                />
                <rect
                  x={12}
                  y={cy - 4}
                  width={8}
                  height={8}
                  rx={2}
                  fill={summary.repo.color}
                />
                <text
                  x={26}
                  y={cy + 4}
                  fontSize={11}
                  fontWeight={isSelected ? 700 : 600}
                  fill="#141414"
                >
                  {summary.repo.id}
                </text>
                <text
                  x={labelWidth - 12}
                  y={cy + 4}
                  textAnchor="end"
                  fontSize={10.5}
                  fill="rgba(20, 20, 20, 0.55)"
                >
                  {summary.commitCount}
                </text>
              </g>

              {/* Commit dots */}
              {laneCommits.map((commit) => {
                const cx = xOf(commit.timestampMs);
                const r = dotRadius(commit);
                const isHovered =
                  hoveredCommit?.repo === commit.repo &&
                  hoveredCommit?.sha === commit.sha;
                return (
                  <a
                    key={`${commit.repo}:${commit.sha}`}
                    href={commit.prUrl ?? commit.commitUrl}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`${formatClock(commit.timestamp)} ${commit.repo} ${commit.shortSha}: ${commit.subject}`}
                    onMouseEnter={() => onHoverCommit(commit)}
                    onFocus={() => onHoverCommit(commit)}
                  >
                    <circle
                      className="bl-commit-dot"
                      cx={cx}
                      cy={cy}
                      r={isHovered ? r + 1.5 : r}
                      fill={summary.repo.color}
                      stroke={isHovered ? "#121212" : "#ededeb"}
                      strokeWidth={isHovered ? 2 : 1.25}
                    />
                  </a>
                );
              })}
            </g>
          );
        })}

        {/* Velocity sparkbar separator */}
        <line
          x1={labelWidth}
          y1={sparkTop - 6}
          x2={labelWidth + plotWidth}
          y2={sparkTop - 6}
          stroke="rgba(20, 20, 20, 0.14)"
          strokeWidth={1}
        />
        <text
          x={12}
          y={sparkTop + sparkHeight / 2 + 4}
          fontSize={10.5}
          fontWeight={700}
          fill="rgba(20, 20, 20, 0.62)"
        >
          VELOCITY (30m)
        </text>

        {/* Stacked 30-min velocity bars */}
        {dataset.velocityBuckets.map((bucket) => {
          const bx1 = Math.max(labelWidth, xOf(bucket.startMs));
          const bx2 = Math.min(labelWidth + plotWidth, xOf(bucket.endMs));
          const bw = Math.max(4, bx2 - bx1 - 3);
          const entries = Object.entries(bucket.byRepo).filter(([repoId]) =>
            activeRepo ? repoId === activeRepo : true,
          );
          let accY = sparkTop + sparkHeight;

          return (
            <g key={bucket.startMs}>
              {entries.map(([repoId, count]) => {
                const segH = (count / maxBucket) * (sparkHeight - 6);
                accY -= segH;
                return (
                  <rect
                    key={repoId}
                    x={bx1 + 1.5}
                    y={accY}
                    width={bw}
                    height={Math.max(1, segH)}
                    fill={repoColorById.get(repoId) ?? "#141414"}
                    fillOpacity={0.82}
                  />
                );
              })}
            </g>
          );
        })}

        {/* Bottom time axis */}
        <line
          x1={labelWidth}
          y1={sparkTop + sparkHeight}
          x2={labelWidth + plotWidth}
          y2={sparkTop + sparkHeight}
          stroke="rgba(20, 20, 20, 0.22)"
          strokeWidth={1}
        />
        {hourTicks.map((tick) => {
          const x = xOf(tick.ms);
          return (
            <g key={tick.ms}>
              <line
                x1={x}
                y1={sparkTop + sparkHeight}
                x2={x}
                y2={sparkTop + sparkHeight + 5}
                stroke="rgba(20, 20, 20, 0.35)"
                strokeWidth={1}
              />
              <text
                x={x}
                y={sparkTop + sparkHeight + 17}
                textAnchor="middle"
                fontSize={10.5}
                fill="rgba(20, 20, 20, 0.65)"
              >
                {tick.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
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
  const [hoveredCommit, setHoveredCommit] = useState<BuildlogCommit | null>(null);
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set());

  const repoColorMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of BUILDLOG.repos) {
      map.set(r.repo.id, r.repo.color);
    }
    return map;
  }, []);

  const filtered = useMemo(
    () => filterBuildlogChapters(BUILDLOG.chapters, { repo: activeRepo, query }),
    [activeRepo, query],
  );

  const allExpanded =
    filtered.length > 0 && filtered.every((f) => expandedIds.has(f.chapter.id));

  function toggleChapter(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleAllChapters() {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(filtered.map((f) => f.chapter.id)));
    }
  }

  const isSearching = query.trim().length > 0;

  return (
    <>
      {/* Panel 1: Hero & Telemetry */}
      <section className="panel t-dark">
        <VaporWatermark variant="hero" />
        <Guides />
        <div className="panel-inner">
          <div className="bl-hero-head">
            <div className="eyebrow-quiet">
              <VaporPlume /> BUILDLOG // HRANESS/VAPOR SUITE · MULTI-REPO CHRONICLE
            </div>
            <h1 className="bl-title">{BUILDLOG.meta.title}</h1>
            <p className="bl-subtitle">{BUILDLOG.meta.subtitle}</p>
            <p className="bl-thesis">{BUILDLOG.meta.thesis}</p>
          </div>

          <div className="bl-stats-grid">
            <div className="bl-stat-card">
              <span className="bl-stat-label">Commits Indexed</span>
              <span className="bl-stat-value">{BUILDLOG.stats.totalCommits}</span>
              <span className="bl-stat-sub">
                across {BUILDLOG.stats.totalRepos} public repos
              </span>
            </div>
            <div className="bl-stat-card">
              <span className="bl-stat-label">Cadence</span>
              <span className="bl-stat-value">
                {BUILDLOG.stats.commitsPerHour}/hr
              </span>
              <span className="bl-stat-sub">
                {formatDuration(BUILDLOG.stats.spanMinutes)} active span
              </span>
            </div>
            <div className="bl-stat-card">
              <span className="bl-stat-label">Strategic Waves</span>
              <span className="bl-stat-value">{BUILDLOG.stats.totalChapters}</span>
              <span className="bl-stat-sub">
                {BUILDLOG.stats.coveredCommits}/{BUILDLOG.stats.totalCommits} commits rolled up
              </span>
            </div>
            <div className="bl-stat-card">
              <span className="bl-stat-label">Diff Volume</span>
              <span className="bl-stat-value">
                +{formatSigned(BUILDLOG.stats.totalInsertions)}
              </span>
              <span className="bl-stat-sub">
                -{formatSigned(BUILDLOG.stats.totalDeletions)} ·{" "}
                {formatSigned(BUILDLOG.stats.totalFilesChanged)} files
              </span>
            </div>
          </div>

          <div className="bl-hero-actions">
            <a href="#timeline" className="btn btn-primary">
              <span>Explore Swimlane</span>
              <NerdGlyph name="arrowRight" size="sm" />
            </a>
            <a href="#waves" className="btn">
              <span>Read Strategic Waves</span>
            </a>
            <a href="/buildlog.md" className="btn">
              <NerdGlyph name="code" size="sm" />
              <span>/buildlog.md</span>
            </a>
            <a href="/buildlog.json" className="btn">
              <NerdGlyph name="code" size="sm" />
              <span>/buildlog.json</span>
            </a>
          </div>
        </div>
      </section>

      {/* Panel 2: Interactive Multi-Repo Swimlane & Filter Matrix */}
      <section className="panel t-paper" id="timeline">
        <Guides />
        <div className="panel-inner">
          <div className="bl-viz-header">
            <div>
              <div className="eyebrow-quiet">01 // MULTI-REPO SWIMLANE &amp; VELOCITY</div>
              <h2 className="bl-viz-title">Parallel agentic topology at a glance</h2>
              <p className="bl-viz-caption">
                Each lane is a repository sorted by birth time; each mark is a commit
                sized by diff volume. Vertical alignments reveal synchronized fleet
                sweeps (diagrams, Euler Spiral brand, CI caches, and budget ratchets).
                Hover a mark to inspect or click to open on GitHub.
              </p>
            </div>
          </div>

          <MultiRepoSwimlane
            dataset={BUILDLOG}
            activeRepo={activeRepo}
            onSelectRepo={setActiveRepo}
            hoveredCommit={hoveredCommit}
            onHoverCommit={setHoveredCommit}
          />

          <div className="bl-inspector" aria-live="polite">
            {hoveredCommit ? (
              <>
                <div className="bl-inspector-main">
                  <span className="bl-commit-time">
                    {formatClock(hoveredCommit.timestamp)}
                  </span>
                  <span className="bl-repo-tag">
                    <span
                      className="bl-swatch"
                      style={{
                        background: repoColorMap.get(hoveredCommit.repo) ?? "#141414",
                      }}
                    />
                    {hoveredCommit.repo}
                  </span>
                  <span className="bl-commit-sha">{hoveredCommit.shortSha}</span>
                  <span className="bl-inspector-subject">{hoveredCommit.subject}</span>
                </div>
                <a
                  href={hoveredCommit.prUrl ?? hoveredCommit.commitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="bl-highlight-link"
                >
                  <span>
                    +{hoveredCommit.insertions}/-{hoveredCommit.deletions} · Open diff
                  </span>
                  <NerdGlyph name="external" size="sm" />
                </a>
              </>
            ) : (
              <span className="bl-inspector-empty">
                Hover or focus any commit dot on the swimlane to inspect its timestamp, diff volume, and GitHub link.
              </span>
            )}
          </div>

          <div className="bl-toolbar">
            <div className="bl-filter-pills" role="group" aria-label="Filter by repository">
              <button
                type="button"
                className="bl-repo-pill"
                data-active={activeRepo === null}
                onClick={() => setActiveRepo(null)}
              >
                <span>All Repos</span>
                <span className="bl-pill-count">{BUILDLOG.stats.totalCommits}</span>
              </button>
              {BUILDLOG.repos.map((summary) => (
                <button
                  key={summary.repo.id}
                  type="button"
                  className="bl-repo-pill"
                  data-active={activeRepo === summary.repo.id}
                  onClick={() =>
                    setActiveRepo(
                      activeRepo === summary.repo.id ? null : summary.repo.id,
                    )
                  }
                >
                  <span
                    className="bl-swatch"
                    style={{ background: summary.repo.color }}
                  />
                  <span>{summary.repo.id}</span>
                  <span className="bl-pill-count">{summary.commitCount}</span>
                </button>
              ))}
            </div>

            <div className="bl-controls-row">
              <div className="bl-search-wrap">
                <span className="bl-search-icon" aria-hidden="true">
                  <NerdGlyph name="search" size="sm" />
                </span>
                <input
                  type="search"
                  className="bl-search-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter waves, commits, SHAs, or #PRs..."
                  aria-label="Filter buildlog"
                />
                {query && (
                  <button
                    type="button"
                    className="bl-search-clear"
                    aria-label="Clear search"
                    onClick={() => setQuery("")}
                  >
                    <NerdGlyph name="close" size="sm" />
                  </button>
                )}
              </div>

              <div className="bl-wave-jumps">
                {BUILDLOG.chapters.map((ch) => (
                  <a
                    key={ch.id}
                    href={`#${ch.id}`}
                    className="bl-jump-chip"
                    title={ch.title}
                  >
                    W{ch.index}
                  </a>
                ))}
                <button
                  type="button"
                  className="bl-ledger-toggle"
                  onClick={toggleAllChapters}
                >
                  {allExpanded ? "Collapse all commits" : "Expand all commits"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Panel 3: Chronological Strategic Waves */}
      <section className="panel t-light" id="waves">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule" style={{ marginBottom: 26 }}>
            <span>
              <strong>02 // STRATEGIC CHRONICLE</strong>
            </span>
            <span>
              {filtered.length} OF {BUILDLOG.chapters.length} WAVES
              {activeRepo ? ` · FILTERED TO ${activeRepo.toUpperCase()}` : ""}
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="bl-empty-state">
              No waves or commits match your current filter.{" "}
              <button
                type="button"
                className="bl-ledger-toggle"
                style={{ marginLeft: 8 }}
                onClick={() => {
                  setActiveRepo(null);
                  setQuery("");
                }}
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="bl-chapters">
              {filtered.map(({ chapter, matchingCommits }) => (
                <ChapterSection
                  key={chapter.id}
                  chapter={chapter}
                  matchingCommits={matchingCommits}
                  repoColorMap={repoColorMap}
                  isExpanded={isSearching || expandedIds.has(chapter.id)}
                  onToggleExpand={() => toggleChapter(chapter.id)}
                  activeRepo={activeRepo}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Panel 4: Living Editorial Protocol */}
      <section className="panel t-dark" id="editorial-protocol">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <strong>03 // HOW THIS BUILDLOG WORKS</strong>
            </span>
            <span>INCREMENTAL CACHE · ZERO REQUERY</span>
          </div>

          <div className="bl-protocol-grid">
            <div className="bl-protocol-card">
              <h3>1. Incremental Commit Cache</h3>
              <p>
                Running <code>npm run buildlog:sync</code> checks per-repo{" "}
                <code>lastSeenSha</code> watermarks in{" "}
                <code>buildlog/commits.cache.json</code> and queries only{" "}
                <code>&lt;watermark&gt;..origin/main</code>. Historical commits
                are never re-fetched.
              </p>
            </div>
            <div className="bl-protocol-card">
              <h3>2. Editorial Wave Rollups</h3>
              <p>
                Unsummarized commits are grouped into sizable strategic waves in{" "}
                <code>buildlog/chapters.json</code> following{" "}
                <code>buildlog/EDITORIAL.md</code>—capturing the builder&apos;s
                strategy while keeping 100% commit coverage verified by{" "}
                <code>npm run buildlog:check</code>.
              </p>
            </div>
            <div className="bl-protocol-card">
              <h3>3. Static Edge Feeds</h3>
              <p>
                <code>npm run buildlog:build</code> pre-computes the swimlane
                rollups, velocity buckets, and static{" "}
                <a href="/buildlog.md" style={{ textDecoration: "underline" }}>
                  /buildlog.md
                </a>{" "}
                +{" "}
                <a href="/buildlog.json" style={{ textDecoration: "underline" }}>
                  /buildlog.json
                </a>{" "}
                feeds—zero database queries and zero Worker bundle bloat.
              </p>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
