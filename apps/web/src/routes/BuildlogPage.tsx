import { useMemo, useState } from "react";
import type {
  BuildlogChapter,
  BuildlogCommit,
  BuildlogDataset,
  BuildlogSeriesPoint,
} from "@vaportown/contracts";
import {
  computeMultiMetricSeries,
  filterBuildlogChapters,
  parseIsoTzOffsetMinutes,
} from "@vaportown/domain";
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

const GRANULARITIES = [5, 15, 30, 60] as const;
type GranularityMinutes = (typeof GRANULARITIES)[number];
type ChartMode = "lines" | "activity";

function formatCompact(n: number): string {
  if (n >= 100_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

interface VelocityLineChartProps {
  readonly dataset: BuildlogDataset;
  readonly activeRepo: string | null;
}

function VelocityLineChart({ dataset, activeRepo }: VelocityLineChartProps) {
  const [bucketMinutes, setBucketMinutes] = useState<GranularityMinutes>(15);
  const [mode, setMode] = useState<ChartMode>("lines");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const tzOffsetMinutes = useMemo(
    () => parseIsoTzOffsetMinutes(dataset.stats.spanStart),
    [dataset.stats.spanStart],
  );

  const commits = useMemo(() => {
    const all = dataset.chapters.flatMap((c) => c.commits);
    return activeRepo ? all.filter((c) => c.repo === activeRepo) : all;
  }, [dataset.chapters, activeRepo]);

  const series: readonly BuildlogSeriesPoint[] = useMemo(
    () =>
      computeMultiMetricSeries(
        commits,
        dataset.operator?.events ?? [],
        bucketMinutes,
        tzOffsetMinutes,
      ),
    [commits, dataset.operator?.events, bucketMinutes, tzOffsetMinutes],
  );

  const width = 960;
  const height = 250;
  const padLeft = 56;
  const padRight = 56;
  const padTop = 20;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const count = series.length;
  const xAt = (i: number) =>
    count <= 1 ? padLeft + plotW / 2 : padLeft + (i / (count - 1)) * plotW;

  const maxLines = Math.max(1, ...series.map((p) => p.insertions));
  const maxCumLines = Math.max(1, ...series.map((p) => p.cumulativeInsertions));
  const maxActivity = Math.max(
    1,
    ...series.map((p) => Math.max(p.commits, p.prompts, p.activeSessions)),
  );
  const maxPrompts = Math.max(1, ...series.map((p) => p.prompts));

  const yLeft = (val: number, max: number) =>
    padTop + plotH - (val / Math.max(1, max)) * plotH;

  const buildPolyline = (values: readonly number[], max: number) =>
    values.map((v, i) => `${xAt(i).toFixed(1)},${yLeft(v, max).toFixed(1)}`).join(" ");

  const buildArea = (values: readonly number[], max: number) => {
    if (values.length === 0) return "";
    const topPoints = buildPolyline(values, max);
    const lastX = xAt(values.length - 1).toFixed(1);
    const firstX = xAt(0).toFixed(1);
    const baseY = (padTop + plotH).toFixed(1);
    return `${firstX},${baseY} ${topPoints} ${lastX},${baseY}`;
  };

  const linesPts = buildPolyline(
    series.map((p) => p.insertions),
    maxLines,
  );
  const linesArea = buildArea(
    series.map((p) => p.insertions),
    maxLines,
  );
  const cumPts = buildPolyline(
    series.map((p) => p.cumulativeInsertions),
    maxCumLines,
  );
  const promptOverlayPts = buildPolyline(
    series.map((p) => p.prompts),
    maxPrompts,
  );

  const commitsPts = buildPolyline(
    series.map((p) => p.commits),
    maxActivity,
  );
  const promptsActPts = buildPolyline(
    series.map((p) => p.prompts),
    maxActivity,
  );
  const sessionsPts = buildPolyline(
    series.map((p) => p.activeSessions),
    maxActivity,
  );

  const hovered = hoverIdx !== null ? series[hoverIdx] ?? null : null;
  const labelStride = Math.max(1, Math.ceil(count / 10));
  const yTicks = [0, 0.25, 0.5, 0.75, 1];

  return (
    <div>
      <div className="bl-chart-controls">
        <div className="bl-segmented" role="group" aria-label="Chart granularity">
          {GRANULARITIES.map((g) => (
            <button
              key={g}
              type="button"
              className="bl-seg-btn"
              data-active={bucketMinutes === g}
              onClick={() => {
                setBucketMinutes(g);
                setHoverIdx(null);
              }}
            >
              {g === 60 ? "1h" : `${g}m`}
            </button>
          ))}
        </div>

        <div className="bl-segmented" role="group" aria-label="Chart metric mode">
          <button
            type="button"
            className="bl-seg-btn"
            data-active={mode === "lines"}
            onClick={() => setMode("lines")}
          >
            Lines Flying
          </button>
          <button
            type="button"
            className="bl-seg-btn"
            data-active={mode === "activity"}
            onClick={() => setMode("activity")}
          >
            Commits &amp; Bursts
          </button>
        </div>

        <div className="bl-legend">
          {mode === "lines" ? (
            <>
              <span className="bl-legend-item">
                <span className="bl-legend-line" style={{ background: "#e85d2a" }} />
                Lines added / {bucketMinutes === 60 ? "1h" : `${bucketMinutes}m`}
              </span>
              <span className="bl-legend-item">
                <span className="bl-legend-line" style={{ background: "#2fa36b" }} />
                Prompt bursts
              </span>
              <span className="bl-legend-item">
                <span className="bl-legend-dashed" style={{ color: "#141414" }} />
                Cumulative LOC (right axis)
              </span>
            </>
          ) : (
            <>
              <span className="bl-legend-item">
                <span className="bl-legend-line" style={{ background: "#e85d2a" }} />
                Commits
              </span>
              <span className="bl-legend-item">
                <span className="bl-legend-line" style={{ background: "#2fa36b" }} />
                Human prompts
              </span>
              <span className="bl-legend-item">
                <span className="bl-legend-dashed" style={{ color: "#2d6a9f" }} />
                Parallel agy sessions
              </span>
            </>
          )}
        </div>
      </div>

      <div className="bl-svg-scroll">
        <svg
          className="bl-svg"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label={`Code velocity and prompting burst line chart at ${bucketMinutes}-minute granularity`}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal grid & left/right Y axis ticks */}
          {yTicks.map((ratio) => {
            const y = padTop + plotH - ratio * plotH;
            const leftVal =
              mode === "lines"
                ? Math.round(maxLines * ratio)
                : Math.round(maxActivity * ratio);
            const rightVal = Math.round(maxCumLines * ratio);
            return (
              <g key={ratio}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={padLeft + plotW}
                  y2={y}
                  stroke="rgba(20, 20, 20, 0.1)"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  fontSize={10}
                  fill="rgba(20, 20, 20, 0.6)"
                >
                  {formatCompact(leftVal)}
                </text>
                {mode === "lines" && (
                  <text
                    x={padLeft + plotW + 8}
                    y={y + 3.5}
                    textAnchor="start"
                    fontSize={10}
                    fill="rgba(20, 20, 20, 0.45)"
                  >
                    {formatCompact(rightVal)}
                  </text>
                )}
              </g>
            );
          })}

          {/* Primary curves */}
          {mode === "lines" ? (
            <>
              <polygon points={linesArea} fill="#e85d2a" fillOpacity={0.14} />
              <polyline
                points={cumPts}
                fill="none"
                stroke="#141414"
                strokeOpacity={0.45}
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
              <polyline
                points={promptOverlayPts}
                fill="none"
                stroke="#2fa36b"
                strokeOpacity={0.85}
                strokeWidth={1.75}
              />
              <polyline
                points={linesPts}
                fill="none"
                stroke="#e85d2a"
                strokeWidth={2.25}
              />
            </>
          ) : (
            <>
              <polyline
                points={sessionsPts}
                fill="none"
                stroke="#2d6a9f"
                strokeWidth={1.75}
                strokeDasharray="4 3"
              />
              <polyline
                points={promptsActPts}
                fill="none"
                stroke="#2fa36b"
                strokeWidth={2}
              />
              <polyline
                points={commitsPts}
                fill="none"
                stroke="#e85d2a"
                strokeWidth={2.25}
              />
            </>
          )}

          {/* Crosshair & interactive hit bands */}
          {hovered && hoverIdx !== null && (
            <g pointerEvents="none">
              <line
                x1={xAt(hoverIdx)}
                y1={padTop}
                x2={xAt(hoverIdx)}
                y2={padTop + plotH}
                stroke="#141414"
                strokeOpacity={0.35}
                strokeDasharray="2 2"
              />
              {mode === "lines" ? (
                <>
                  <circle
                    cx={xAt(hoverIdx)}
                    cy={yLeft(hovered.insertions, maxLines)}
                    r={4.5}
                    fill="#e85d2a"
                    stroke="#ededeb"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={xAt(hoverIdx)}
                    cy={yLeft(hovered.prompts, maxPrompts)}
                    r={3.5}
                    fill="#2fa36b"
                    stroke="#ededeb"
                    strokeWidth={1.5}
                  />
                </>
              ) : (
                <>
                  <circle
                    cx={xAt(hoverIdx)}
                    cy={yLeft(hovered.commits, maxActivity)}
                    r={4.5}
                    fill="#e85d2a"
                    stroke="#ededeb"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={xAt(hoverIdx)}
                    cy={yLeft(hovered.prompts, maxActivity)}
                    r={4}
                    fill="#2fa36b"
                    stroke="#ededeb"
                    strokeWidth={1.5}
                  />
                  <circle
                    cx={xAt(hoverIdx)}
                    cy={yLeft(hovered.activeSessions, maxActivity)}
                    r={3.5}
                    fill="#2d6a9f"
                    stroke="#ededeb"
                    strokeWidth={1.5}
                  />
                </>
              )}
            </g>
          )}

          {series.map((pt, i) => {
            const bandW = count > 1 ? plotW / (count - 1) : plotW;
            return (
              <rect
                key={pt.startMs}
                x={Math.max(padLeft, xAt(i) - bandW / 2)}
                y={padTop}
                width={bandW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            );
          })}

          {/* X-axis labels */}
          {series.map((pt, i) => {
            if (i % labelStride !== 0 && i !== count - 1) return null;
            return (
              <text
                key={`lbl-${pt.startMs}`}
                x={xAt(i)}
                y={padTop + plotH + 18}
                textAnchor="middle"
                fontSize={10}
                fill="rgba(20, 20, 20, 0.62)"
              >
                {pt.label}
              </text>
            );
          })}
        </svg>
      </div>

      <div className="bl-inspector" aria-live="polite">
        {hovered ? (
          <div className="bl-inspector-main">
            <span className="bl-wave-badge">
              {hovered.label} (+{bucketMinutes === 60 ? "1h" : `${bucketMinutes}m`})
            </span>
            <span className="bl-diff-ins">
              +{formatSigned(hovered.insertions)} lines
            </span>
            <span className="bl-diff-del">
              -{formatSigned(hovered.deletions)}
            </span>
            <span>
              ({formatSigned(Math.round(hovered.insertions / bucketMinutes))} lines/min)
            </span>
            <span>· {hovered.commits} commits</span>
            <span>
              · {hovered.prompts} prompts ({hovered.promptWords}w)
            </span>
            <span>· {hovered.activeSessions} parallel agy sessions</span>
          </div>
        ) : (
          <span className="bl-inspector-empty">
            Hover across the timeline to inspect lines/min, prompt bursts, and concurrent agy sessions in each{" "}
            {bucketMinutes === 60 ? "1-hour" : `${bucketMinutes}-minute`} window.
          </span>
        )}
      </div>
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
            <a href="#velocity" className="btn">
              <span>Code Velocity Charts</span>
            </a>
            <a href="#operator-signal" className="btn">
              <span>Prompting Habits</span>
            </a>
            <a href="#waves" className="btn">
              <span>Strategic Waves</span>
            </a>
            <a href="/buildlog.md" className="btn">
              <NerdGlyph name="code" size="sm" />
              <span>/buildlog.md</span>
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

      {/* Panel 3: Multi-Granularity Code Velocity & Prompt Bursts */}
      <section className="panel t-light" id="velocity">
        <Guides />
        <div className="panel-inner">
          <div className="bl-viz-header">
            <div>
              <div className="eyebrow-quiet">
                02 // CODE VELOCITY &amp; PROMPT BURSTS
              </div>
              <h2 className="bl-viz-title">
                Watching lines fly across granularities
              </h2>
              <p className="bl-viz-caption">
                Switch between 5m, 15m, 30m, and 1h windows to compare raw code
                output against human prompting bursts and parallel agent
                concurrency. Notice how short, rapid prompt spikes consistently
                precede 10k–20k line waves.
              </p>
            </div>
          </div>

          <VelocityLineChart dataset={BUILDLOG} activeRepo={activeRepo} />
        </div>
      </section>

      {/* Panel 4: The Operator's Signal — Prompting Habits & Leverage */}
      {BUILDLOG.operator && (
        <section className="panel t-dark" id="operator-signal">
          <Guides />
          <div className="panel-inner">
            <div className="bl-hero-head">
              <div className="eyebrow-quiet">
                03 // THE OPERATOR&apos;S SIGNAL · AGY TRANSCRIPT TELEMETRY
              </div>
              <h2 className="bl-viz-title" style={{ fontSize: "clamp(22px, 2.6vw, 30px)" }}>
                How {formatSigned(BUILDLOG.operator.stats.totalWords)} human words steered{" "}
                {formatSigned(BUILDLOG.stats.totalInsertions)} lines of code
              </h2>
              <p className="bl-thesis">
                Extracted from {BUILDLOG.operator.stats.totalPrompts} Vapor prompts across{" "}
                {BUILDLOG.operator.stats.uniqueSessions} parent Antigravity sessions.
                The numbers expose a repeatable operating style: rapid-fire bursts,
                multi-pane conducting, and short high-signal taste nudges instead of
                lengthy upfront specs.
              </p>
            </div>

            <div className="bl-stats-grid">
              <div className="bl-stat-card">
                <span className="bl-stat-label">Prompt Leverage</span>
                <span className="bl-stat-value">
                  {BUILDLOG.operator.stats.linesAddedPerWord} LOC/w
                </span>
                <span className="bl-stat-sub">
                  {formatSigned(BUILDLOG.operator.stats.linesAddedPerPrompt)} lines per prompt (
                  {BUILDLOG.operator.stats.medianWords}w median)
                </span>
              </div>
              <div className="bl-stat-card">
                <span className="bl-stat-label">Peak Code Velocity</span>
                <span className="bl-stat-value">
                  {formatSigned(BUILDLOG.operator.stats.peakLinesPerMin15m)}/min
                </span>
                <span className="bl-stat-sub">
                  15m peak burst at {BUILDLOG.operator.stats.peakLinesPerMinAt}
                </span>
              </div>
              <div className="bl-stat-card">
                <span className="bl-stat-label">Hyperspeed Bursts</span>
                <span className="bl-stat-value">
                  {BUILDLOG.operator.stats.fastestCrossSessionSwitchSec}s switch
                </span>
                <span className="bl-stat-sub">
                  {BUILDLOG.operator.stats.rapidBurstsUnder2m} rapid bursts (&lt;2m apart)
                </span>
              </div>
              <div className="bl-stat-card">
                <span className="bl-stat-label">Peak Concurrency</span>
                <span className="bl-stat-value">
                  {BUILDLOG.operator.stats.peakConcurrentSessions} sessions
                </span>
                <span className="bl-stat-sub">
                  steered simultaneously at {BUILDLOG.operator.stats.peakConcurrentAt}
                </span>
              </div>
            </div>

            {BUILDLOG.operator.habits.length > 0 && (
              <div className="bl-habits-grid">
                {BUILDLOG.operator.habits.map((habit) => (
                  <div key={habit.id} className="bl-habit-card">
                    <div className="bl-habit-head">
                      <h3 className="bl-habit-title">{habit.title}</h3>
                      <span className="bl-habit-metric">{habit.metric}</span>
                    </div>
                    <p className="bl-habit-summary">{habit.summary}</p>
                    <div className="bl-micro-quotes">
                      {habit.quotes.map((q) => (
                        <span key={q} className="bl-micro-quote">
                          &ldquo;{q}&rdquo;
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Panel 5: Chronological Strategic Waves */}
      <section className="panel t-paper" id="waves">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule" style={{ marginBottom: 26 }}>
            <span>
              <strong>04 // STRATEGIC CHRONICLE</strong>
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

      {/* Panel 6: Living Editorial Protocol */}
      <section className="panel t-black" id="editorial-protocol">
        <Guides />
        <div className="panel-inner">
          <div className="meta bottom-rule">
            <span>
              <strong>05 // HOW THIS BUILDLOG WORKS</strong>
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
