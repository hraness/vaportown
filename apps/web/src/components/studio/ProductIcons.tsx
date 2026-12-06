import { useId, useMemo } from "react";
import {
  CANONICAL_VAPOR_ICON_PARAMS,
  renderVaporIcon,
} from "../../lib/vapor-icon";
import { MUSIC_FAMILY_HUES, rgbTupleToCss } from "../../lib/music-palette";

interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/** Exact Fresnel integral C(s), S(s) for horizontal Euler wisps (shared mathematical basis). */
function fresnel(s: number): Vec2 {
  if (Math.abs(s) < 1e-6) return { x: 0, y: 0 };
  const n = 24;
  const h = s / n;
  let sumC = 0;
  let sumS = 0;
  for (let i = 0; i <= n; i++) {
    const u = i * h;
    const angle = (Math.PI * 0.5) * u * u;
    const w = i === 0 || i === n ? 1 : i % 2 === 1 ? 4 : 2;
    sumC += w * Math.cos(angle);
    sumS += w * Math.sin(angle);
  }
  return { x: (h / 3) * sumC, y: (h / 3) * sumS };
}

function round2(n: number): string {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? "0" : String(v);
}

/**
 * Generates a single horizontal calligraphic Euler-spiral wisp path centered at (cx, cy).
 * Used by both Vapor Forum (3 receding 3D well wisps) and Vapor Note (ruled notepad wisps).
 */
export function buildHorizontalEulerWispPath({
  cx,
  cy,
  spanX,
  ampY,
  halfWidth,
  taper = 1.18,
  sMax = 1.28,
}: {
  readonly cx: number;
  readonly cy: number;
  readonly spanX: number;
  readonly ampY: number;
  readonly halfWidth: number;
  readonly taper?: number;
  readonly sMax?: number;
}): string {
  const samples = 30;
  const raw: Vec2[] = [];
  for (let i = 0; i <= samples; i++) {
    const s = -sMax + (2 * sMax * i) / samples;
    const f = fresnel(s);
    // Rotate Cornu spiral so it flows horizontally left-to-right with gentle S-inflection
    const angle = -Math.PI * 0.24;
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    raw.push({
      x: f.x * c - f.y * sn,
      y: f.x * sn + f.y * c,
    });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of raw) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }
  const w = maxX - minX || 1;
  const h = maxY - minY || 1;
  const midX = (minX + maxX) * 0.5;
  const midY = (minY + maxY) * 0.5;

  const spine: Vec2[] = raw.map((p) => ({
    x: cx + ((p.x - midX) / w) * spanX,
    y: cy + ((p.y - midY) / h) * ampY,
  }));

  const upper: Vec2[] = [spine[0]!];
  const lower: Vec2[] = [spine[0]!];
  const power = Math.max(1.2, taper * 2.0);
  const a = power * 0.5;
  const b = power * 0.5;
  const peak = Math.pow(0.5, a) * Math.pow(0.5, b);

  for (let i = 1; i < spine.length - 1; i++) {
    const t = i / (spine.length - 1);
    const prev = spine[i - 1]!;
    const curr = spine[i]!;
    const next = spine[i + 1]!;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const env = (Math.pow(t, a) * Math.pow(1 - t, b)) / peak;
    const hw = halfWidth * env;
    upper.push({ x: curr.x + nx * hw, y: curr.y + ny * hw });
    lower.push({ x: curr.x - nx * hw, y: curr.y - ny * hw });
  }
  const end = spine[spine.length - 1]!;
  upper.push(end);
  lower.push(end);

  const curve = (pts: readonly Vec2[]): string[] => {
    const segs: string[] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)]!;
      const p1 = pts[i]!;
      const p2 = pts[i + 1]!;
      const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      segs.push(
        `C ${round2(c1x)} ${round2(c1y)}, ${round2(c2x)} ${round2(c2y)}, ${round2(p2.x)} ${round2(p2.y)}`,
      );
    }
    return segs;
  };

  return [
    `M ${round2(spine[0]!.x)} ${round2(spine[0]!.y)}`,
    ...curve(upper),
    ...curve([...lower].reverse()),
    "Z",
  ].join(" ");
}

/**
 * 1. Canonical Vapor Icon (Obsidian Wisp) — pure Euler Spiral on matte obsidian black.
 */
export function VaporCanonicalTile({ size = 160 }: { readonly size?: number }) {
  const uid = useId().replace(/:/g, "");
  const rendered = useMemo(
    () => renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, `canon-${uid}`),
    [uid],
  );
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Vapor canonical icon: Obsidian Wisp"
      className="studio-icon-svg"
    >
      <defs>
        <linearGradient id={`obs-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1c1d20" />
          <stop offset="100%" stopColor="#0f1012" />
        </linearGradient>
        {rendered.wisps.map((w, idx) =>
          rendered.cutoutWidth > 0.05 && w.cuts.length > 0 ? (
            <mask key={w.id} id={`obs-m-${uid}-${idx}`} maskUnits="userSpaceOnUse">
              <rect x="-10" y="-10" width="120" height="120" fill="white" />
              {w.cuts.map((cut, cIdx) => {
                const cutter = rendered.wisps[cut.cutterIndex];
                if (!cutter?.d) return null;
                return (
                  <path
                    key={cIdx}
                    d={cutter.d}
                    fill="black"
                    stroke="black"
                    strokeWidth={rendered.cutoutWidth * 2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                );
              })}
            </mask>
          ) : null,
        )}
      </defs>
      <rect width="100" height="100" fill={`url(#obs-bg-${uid})`} />
      <g transform="translate(11 11) scale(0.78)">
        {rendered.wisps.map((w, idx) => (
          <path
            key={w.id}
            d={w.d}
            fill="#f2f2f0"
            mask={
              rendered.cutoutWidth > 0.05 && w.cuts.length > 0
                ? `url(#obs-m-${uid}-${idx})`
                : undefined
            }
          />
        ))}
      </g>
    </svg>
  );
}

/**
 * 2. Vapor Browser Icon — Pixel-faithful Netscape Navigator homage:
 *    classic deep-space-to-sea-teal gradient sky with starlight & comet streak,
 *    curved pitch-black horizon globe with crisp white rim, and the canonical white
 *    Vapor Euler spiral rising seamlessly out of the white horizon border.
 */
export function VaporBrowserIcon({ size = 160 }: { readonly size?: number }) {
  const uid = useId().replace(/:/g, "");
  const rendered = useMemo(
    () => renderVaporIcon(CANONICAL_VAPOR_ICON_PARAMS, `vb-${uid}`),
    [uid],
  );

  const stars: readonly [number, number, number, number][] = [
    [13, 14, 0.85, 0.9],
    [25, 9, 0.55, 0.7],
    [39, 16, 0.65, 0.75],
    [76, 12, 0.95, 0.95],
    [87, 21, 0.65, 0.8],
    [16, 33, 0.6, 0.7],
    [84, 38, 0.7, 0.75],
    [22, 51, 0.55, 0.6],
    [79, 53, 0.5, 0.55],
    [66, 22, 0.5, 0.65],
    [31, 25, 0.45, 0.55],
  ];

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Vapor Browser icon: teal horizon sky over black globe with white Vapor mark merging into the horizon border"
      className="studio-icon-svg"
    >
      <defs>
        {/* Classic Netscape Navigator teal-space sky gradient */}
        <linearGradient id={`ns-sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#02141a" />
          <stop offset="28%" stopColor="#042f3b" />
          <stop offset="56%" stopColor="#0b6270" />
          <stop offset="72%" stopColor="#209ea8" />
          <stop offset="81%" stopColor="#6ed8d9" />
          <stop offset="88%" stopColor="#c5f4f3" />
        </linearGradient>

        {/* Subtle horizon atmospheric glow */}
        <radialGradient id={`ns-glow-${uid}`} cx="50%" cy="77%" r="48%">
          <stop offset="0%" stopColor="#b8f6f4" stopOpacity="0.68" />
          <stop offset="52%" stopColor="#26a9b2" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#032630" stopOpacity="0" />
        </radialGradient>

        {/* Deep black planet body with subtle upper-limb specular */}
        <radialGradient id={`ns-globe-${uid}`} cx="50%" cy="32%" r="60%">
          <stop offset="0%" stopColor="#14181b" />
          <stop offset="35%" stopColor="#080a0c" />
          <stop offset="100%" stopColor="#020304" />
        </radialGradient>

        {/* Comet streak gradient */}
        <linearGradient id={`ns-comet-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#d9ffff" stopOpacity="0" />
          <stop offset="75%" stopColor="#a7f3f5" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.95" />
        </linearGradient>

        {/* Clip above the black planet interior so the white wisps merge flush into the white rim */}
        <mask id={`ns-above-globe-${uid}`} maskUnits="userSpaceOnUse">
          <rect x="0" y="0" width="100" height="100" fill="white" />
          <circle cx="50" cy="144" r="69.2" fill="black" />
        </mask>

        {/* Canonical Vapor Euler knockout masks */}
        {rendered.wisps.map((w, idx) =>
          rendered.cutoutWidth > 0.05 && w.cuts.length > 0 ? (
            <mask key={w.id} id={`ns-m-${uid}-${idx}`} maskUnits="userSpaceOnUse">
              <rect x="-10" y="-10" width="120" height="120" fill="white" />
              {w.cuts.map((cut, cIdx) => {
                const cutter = rendered.wisps[cut.cutterIndex];
                if (!cutter?.d) return null;
                return (
                  <path
                    key={cIdx}
                    d={cutter.d}
                    fill="black"
                    stroke="black"
                    strokeWidth={rendered.cutoutWidth * 2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                );
              })}
            </mask>
          ) : null,
        )}

        <filter id={`ns-shadow-${uid}`} x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="1.4" stdDeviation="1.6" floodColor="#021920" floodOpacity="0.58" />
        </filter>
      </defs>

      {/* Sky */}
      <rect width="100" height="100" fill={`url(#ns-sky-${uid})`} />
      <rect width="100" height="100" fill={`url(#ns-glow-${uid})`} />

      {/* Subtle Netscape-era starfield and diagonal comet */}
      {stars.map(([x, y, r, o], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill="#e6ffff" opacity={o} />
      ))}
      <line
        x1="67"
        y1="11"
        x2="86"
        y2="27"
        stroke={`url(#ns-comet-${uid})`}
        strokeWidth="0.95"
        strokeLinecap="round"
      />
      <circle cx="86" cy="27" r="1.2" fill="#ffffff" />

      {/* Black curved planet globe */}
      <circle cx="50" cy="144" r="70.2" fill={`url(#ns-globe-${uid})`} />

      {/* White Vapor Euler Spiral rising from and merging cleanly into the white horizon rim */}
      <g mask={`url(#ns-above-globe-${uid})`} filter={`url(#ns-shadow-${uid})`}>
        <g transform="translate(8 10) scale(0.84)">
          {rendered.wisps.map((w, idx) => (
            <path
              key={w.id}
              d={w.d}
              fill="#ffffff"
              mask={
                rendered.cutoutWidth > 0.05 && w.cuts.length > 0
                  ? `url(#ns-m-${uid}-${idx})`
                  : undefined
              }
            />
          ))}
        </g>
        {/* Crisp white curved horizon border seamlessly joined to the white Vapor base */}
        <circle
          cx="50"
          cy="144"
          r="70.2"
          fill="none"
          stroke="#ffffff"
          strokeWidth="2.6"
        />
      </g>

      {/* Subtle inner glass highlight on the globe rim */}
      <circle
        cx="50"
        cy="144"
        r="68.7"
        fill="none"
        stroke="#5cd2d8"
        strokeOpacity="0.34"
        strokeWidth="0.8"
      />
    </svg>
  );
}

/**
 * 3. Vapor Forum Icon — Three stacked horizontal Euler-spiral wisps receding
 *    down a 3D well: crisp white on top fading to muted slate-gray below,
 *    progressively narrowing into a subtle scrolling V-well silhouette.
 */
export function VaporForumIcon({ size = 160 }: { readonly size?: number }) {
  const uid = useId().replace(/:/g, "");
  const layers = useMemo(
    () => [
      {
        id: "top",
        d: buildHorizontalEulerWispPath({
          cx: 50,
          cy: 27,
          spanX: 74,
          ampY: 11.5,
          halfWidth: 5.4,
          taper: 1.12,
        }),
        fill: "#f5f5f3",
        opacity: 1,
        glow: true,
      },
      {
        id: "mid",
        d: buildHorizontalEulerWispPath({
          cx: 50,
          cy: 51,
          spanX: 56,
          ampY: 9.2,
          halfWidth: 4.3,
          taper: 1.16,
        }),
        fill: "#989ba1",
        opacity: 0.92,
        glow: false,
      },
      {
        id: "bot",
        d: buildHorizontalEulerWispPath({
          cx: 50,
          cy: 72,
          spanX: 38,
          ampY: 7.0,
          halfWidth: 3.3,
          taper: 1.22,
        }),
        fill: "#505359",
        opacity: 0.88,
        glow: false,
      },
    ],
    [],
  );

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Vapor Forum icon: three stacked horizontal Euler wisps receding into a 3D scrolling V well"
      className="studio-icon-svg"
    >
      <defs>
        <radialGradient id={`vf-well-${uid}`} cx="50%" cy="22%" r="78%">
          <stop offset="0%" stopColor="#222327" />
          <stop offset="55%" stopColor="#131417" />
          <stop offset="100%" stopColor="#08080a" />
        </radialGradient>
        <linearGradient id={`vf-depth-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#000000" stopOpacity="0.45" />
        </linearGradient>
        <filter id={`vf-top-shadow-${uid}`} x="-20%" y="-20%" width="140%" height="150%">
          <feDropShadow dx="0" dy="3.2" stdDeviation="2.4" floodColor="#000000" floodOpacity="0.65" />
        </filter>
      </defs>

      <rect width="100" height="100" fill={`url(#vf-well-${uid})`} />
      {/* Subtle architectural V-well perspective walls */}
      <polygon points="8,10 92,10 66,86 34,86" fill={`url(#vf-depth-${uid})`} />
      <line x1="12" y1="12" x2="36" y2="85" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="0.7" />
      <line x1="88" y1="12" x2="64" y2="85" stroke="#ffffff" strokeOpacity="0.05" strokeWidth="0.7" />

      {/* Bottom -> Mid -> Top so nearest white wisp casts real depth onto deeper scrolling wisps */}
      {[...layers].reverse().map((layer) => (
        <path
          key={layer.id}
          d={layer.d}
          fill={layer.fill}
          opacity={layer.opacity}
          filter={layer.glow ? `url(#vf-top-shadow-${uid})` : undefined}
        />
      ))}
    </svg>
  );
}

/**
 * 4. Vapor Note Icon — Pixel-faithful Apple Notes clone where the gray notebook
 *    ruled lines are sculpted horizontal Vapor Euler wisps.
 */
export function VaporNoteIcon({ size = 160 }: { readonly size?: number }) {
  const uid = useId().replace(/:/g, "");
  const wispLines = useMemo(
    () =>
      [41, 56, 71, 86].map((cy, idx) => ({
        id: idx,
        d: buildHorizontalEulerWispPath({
          cx: 50,
          cy,
          spanX: 78,
          ampY: 5.2,
          halfWidth: 1.55,
          taper: 1.08,
          sMax: 1.18,
        }),
      })),
    [],
  );

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Vapor Note icon: Apple Notes yellow header and paper pad with horizontal gray Vapor wisps as ruled lines"
      className="studio-icon-svg"
    >
      <defs>
        <linearGradient id={`vn-header-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fadb4c" />
          <stop offset="65%" stopColor="#f3c42a" />
          <stop offset="100%" stopColor="#e8b31a" />
        </linearGradient>
        <linearGradient id={`vn-paper-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fcfcfa" />
          <stop offset="85%" stopColor="#f5f4f0" />
          <stop offset="100%" stopColor="#ecebe6" />
        </linearGradient>
      </defs>

      {/* Notepad paper body */}
      <rect width="100" height="100" fill={`url(#vn-paper-${uid})`} />

      {/* Classic Apple Notes golden-yellow top header */}
      <rect x="0" y="0" width="100" height="26.5" fill={`url(#vn-header-${uid})`} />
      <rect x="0" y="0" width="100" height="1.2" fill="#fff3ad" opacity="0.65" />
      <rect x="0" y="25.6" width="100" height="1.1" fill="#d3a014" opacity="0.6" />

      {/* Perforated / dotted tear line beneath the yellow header */}
      <line
        x1="4"
        y1="29.4"
        x2="96"
        y2="29.4"
        stroke="#b4b5ba"
        strokeWidth="1.05"
        strokeDasharray="1.8 2.6"
        strokeLinecap="round"
        opacity="0.82"
      />

      {/* Horizontal gray Vapor Euler wisps replacing standard notebook lines */}
      {wispLines.map((line) => (
        <path key={line.id} d={line.d} fill="#b5b6bc" opacity="0.88" />
      ))}
    </svg>
  );
}

/**
 * Fallback static SVG for Vapor Music icon (used while Three.js loads or if WebGL is unavailable).
 */
export function VaporMusicIconFallback({ size = 160 }: { readonly size?: number }) {
  const uid = useId().replace(/:/g, "");
  const lanes = [
    { x: 20, y: 18, h: 52, col: rgbTupleToCss(MUSIC_FAMILY_HUES.bass), shape: "bar" },
    { x: 35, y: 12, h: 60, col: rgbTupleToCss(MUSIC_FAMILY_HUES.keys), shape: "glow" },
    { x: 50, y: 16, h: 56, col: rgbTupleToCss(MUSIC_FAMILY_HUES.pluck), shape: "ring" },
    { x: 65, y: 20, h: 48, col: rgbTupleToCss(MUSIC_FAMILY_HUES.pad), shape: "hollow" },
    { x: 80, y: 14, h: 58, col: rgbTupleToCss(MUSIC_FAMILY_HUES.lead), shape: "diamond" },
  ] as const;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="Vapor Music 3D piano roll Euler wisp icon"
      className="studio-icon-svg"
    >
      <defs>
        <linearGradient id={`vm-bg-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#12141a" />
          <stop offset="100%" stopColor="#090a0e" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill={`url(#vm-bg-${uid})`} />
      <line x1="8" y1="78" x2="92" y2="78" stroke="#f2f2f0" strokeOpacity="0.82" strokeWidth="1.5" />
      {lanes.map((lane) => (
        <g key={lane.x}>
          <path
            d={`M ${lane.x} ${lane.y} C ${lane.x + 6} ${lane.y + lane.h * 0.35}, ${lane.x - 6} ${lane.y + lane.h * 0.65}, ${lane.x} ${lane.y + lane.h}`}
            fill="none"
            stroke={lane.col}
            strokeWidth="5.2"
            strokeLinecap="round"
          />
          <circle cx={lane.x} cy={lane.y + lane.h} r="3.6" fill={lane.col} />
        </g>
      ))}
    </svg>
  );
}
