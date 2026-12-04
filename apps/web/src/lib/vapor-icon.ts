/**
 * Procedural pure-SVG generator for stylized Chinese calligraphy smoke/cloud marks (云气 / 祥云).
 *
 * Every stroke is synthesized from a parametric centerline P(t), analytical tangent/normal,
 * and asymmetric calligraphic brush-pressure envelope w(t), then fitted into smooth
 * Catmull-Rom -> cubic Bezier closed vector outlines (`<path fill="currentColor" />`).
 *
 * Zero external dependencies, deterministic by seed, crisp from 16px favicon to 512px display.
 */

export type CloudArchetype =
  | "ruyi-plume"
  | "rising-incense"
  | "twin-eddy"
  | "horizon-mist"
  | "spiral-seal"
  | "triple-wisp";

export interface VaporIconParams {
  readonly archetype: CloudArchetype;
  readonly seed: number;
  /** Base stroke half-width in 100x100 viewBox units (default ~4.8). */
  readonly thickness: number;
  /** How sharply entry/exit tips taper (0.6 = soft cloud, 1.8 = razor brush). */
  readonly taper: number;
  /** Curl/spiral tightness multiplier (0.5..1.6). */
  readonly curl: number;
  /** Number of strokes/echoes (1..4). */
  readonly wisps: number;
  /** Brush nib asymmetry (-0.5..0.5) for authentic angled-brush (侧锋) feel. */
  readonly tilt: number;
}

export interface VaporIconPreset {
  readonly id: string;
  readonly label: string;
  readonly chinese: string;
  readonly note: string;
  readonly params: VaporIconParams;
}

interface Vec2 {
  readonly x: number;
  readonly y: number;
}

interface StrokeSpec {
  readonly points: readonly Vec2[];
  readonly widthScale: number;
  readonly entryTaper: number;
  readonly exitTaper: number;
  readonly bellyPos: number;
  readonly opacity?: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(n: number): string {
  const v = Math.round(n * 100) / 100;
  return Object.is(v, -0) ? "0" : String(v);
}

/**
 * Convert an ordered closed polygon of points into a smooth cubic Bezier SVG path
 * using centripetal-like Catmull-Rom tangents.
 */
function smoothClosedPath(pts: readonly Vec2[]): string {
  const n = pts.length;
  if (n < 3) return "";

  const tension = 1 / 6;
  const parts: string[] = [];
  const p0 = pts[0]!;
  parts.push(`M ${round2(p0.x)} ${round2(p0.y)}`);

  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n]!;
    const curr = pts[i]!;
    const next = pts[(i + 1) % n]!;
    const next2 = pts[(i + 2) % n]!;

    const c1x = curr.x + (next.x - prev.x) * tension;
    const c1y = curr.y + (next.y - prev.y) * tension;
    const c2x = next.x - (next2.x - curr.x) * tension;
    const c2y = next.y - (next2.y - curr.y) * tension;

    parts.push(
      `C ${round2(c1x)} ${round2(c1y)}, ${round2(c2x)} ${round2(c2y)}, ${round2(next.x)} ${round2(next.y)}`,
    );
  }

  parts.push("Z");
  return parts.join(" ");
}

/**
 * Convert a centerline stroke into a tapered calligraphic ribbon outline.
 */
function ribbonPath(
  stroke: StrokeSpec,
  baseThickness: number,
  taperPower: number,
  tilt: number,
): string {
  const pts = stroke.points;
  const n = pts.length;
  if (n < 3) return "";

  const left: Vec2[] = [];
  const right: Vec2[] = [];
  const maxHalfW = Math.max(0.8, baseThickness * stroke.widthScale);

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const prev = pts[Math.max(0, i - 1)]!;
    const next = pts[Math.min(n - 1, i + 1)]!;
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    // Asymmetric calligraphic pressure envelope:
    // entry taper -> organic belly swell -> graceful wispy exit tail.
    const entry = Math.pow(Math.min(1, t / Math.max(0.08, stroke.entryTaper)), 0.75 * taperPower);
    const exit = Math.pow(
      Math.min(1, (1 - t) / Math.max(0.08, stroke.exitTaper)),
      1.15 * taperPower,
    );
    const belly = 0.68 + 0.32 * Math.exp(-Math.pow((t - stroke.bellyPos) / 0.28, 2));
    const harmonic = 1 + 0.08 * Math.sin(t * Math.PI * 3);
    const halfW = maxHalfW * Math.min(entry, exit) * belly * harmonic;

    // Slight angled-brush asymmetry (侧锋) along left/right edges
    const leftBias = 1 + tilt * 0.45 * Math.sin(t * Math.PI);
    const rightBias = 1 - tilt * 0.45 * Math.sin(t * Math.PI);

    const p = pts[i]!;
    if (i === 0 || i === n - 1) {
      // Crisp pointed tip at exact endpoints
      left.push(p);
    } else {
      left.push({ x: p.x + nx * halfW * leftBias, y: p.y + ny * halfW * leftBias });
      right.push({ x: p.x - nx * halfW * rightBias, y: p.y - ny * halfW * rightBias });
    }
  }

  right.reverse();
  return smoothClosedPath([...left, ...right]);
}

function sampleCubic(p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, steps: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0.x +
      3 * mt * mt * t * p1.x +
      3 * mt * t * t * p2.x +
      t * t * t * p3.x;
    const y =
      mt * mt * mt * p0.y +
      3 * mt * mt * t * p1.y +
      3 * mt * t * t * p2.y +
      t * t * t * p3.y;
    out.push({ x, y });
  }
  return out;
}

function generateStrokes(params: VaporIconParams): StrokeSpec[] {
  const rng = mulberry32(params.seed * 7919 + 17);
  const jitter = (amp: number) => (rng() - 0.5) * 2 * amp;
  const curl = params.curl;
  const count = Math.max(1, Math.min(4, Math.round(params.wisps)));

  switch (params.archetype) {
    case "ruyi-plume": {
      // Auspicious cloud curl (如意云): tight spiral head sweeping into a rising wisp tail
      const mainPts: Vec2[] = [];
      const spiralSteps = 22;
      const cx = 34 + jitter(3);
      const cy = 54 + jitter(3);
      const startAngle = Math.PI * (0.35 + jitter(0.12));
      const sweep = Math.PI * (1.85 + 0.55 * curl);
      for (let i = 0; i <= spiralSteps; i++) {
        const u = i / spiralSteps;
        const angle = startAngle + u * sweep;
        const r = (5.5 + u * 16.5) * (0.85 + 0.15 * curl);
        mainPts.push({
          x: cx + Math.cos(angle) * r * 1.08,
          y: cy + Math.sin(angle) * r * 0.92,
        });
      }
      const last = mainPts[mainPts.length - 1]!;
      const tail = sampleCubic(
        last,
        { x: last.x + 18, y: last.y - 6 - 5 * curl },
        { x: 66 + jitter(4), y: 24 + jitter(4) },
        { x: 88 + jitter(3), y: 34 + jitter(5) },
        16,
      );
      const strokes: StrokeSpec[] = [
        {
          points: [...mainPts, ...tail.slice(1)],
          widthScale: 1.05,
          entryTaper: 0.22,
          exitTaper: 0.42,
          bellyPos: 0.46,
        },
      ];
      if (count >= 2) {
        const echo = sampleCubic(
          { x: 22 + jitter(3), y: 74 + jitter(2) },
          { x: 42 + jitter(3), y: 80 + jitter(3) },
          { x: 62 + jitter(3), y: 66 - 4 * curl },
          { x: 84 + jitter(3), y: 54 + jitter(4) },
          20,
        );
        strokes.push({
          points: echo,
          widthScale: 0.62,
          entryTaper: 0.3,
          exitTaper: 0.45,
          bellyPos: 0.42,
          opacity: 0.88,
        });
      }
      if (count >= 3) {
        const crown = sampleCubic(
          { x: 34 + jitter(3), y: 28 + jitter(3) },
          { x: 48 + jitter(3), y: 14 + jitter(2) },
          { x: 66 + jitter(3), y: 16 + jitter(2) },
          { x: 78 + jitter(3), y: 24 + jitter(3) },
          16,
        );
        strokes.push({
          points: crown,
          widthScale: 0.44,
          entryTaper: 0.35,
          exitTaper: 0.45,
          bellyPos: 0.45,
          opacity: 0.72,
        });
      }
      if (count >= 4) {
        const drift = sampleCubic(
          { x: 14 + jitter(2), y: 62 + jitter(3) },
          { x: 12 + jitter(2), y: 42 + jitter(3) },
          { x: 20 + jitter(2), y: 28 + jitter(3) },
          { x: 30 + jitter(2), y: 22 + jitter(2) },
          14,
        );
        strokes.push({
          points: drift,
          widthScale: 0.36,
          entryTaper: 0.4,
          exitTaper: 0.4,
          bellyPos: 0.5,
          opacity: 0.6,
        });
      }
      return strokes;
    }

    case "rising-incense": {
      // Vertical ascending smoke ribbons (篆烟) — instantly reads as "vapor"
      const strokes: StrokeSpec[] = [];
      const baseConfigs = [
        { xOff: 0, amp: 14 * curl, freq: 1.35, phase: 0.2, y0: 88, y1: 12, w: 1.05, op: 1 },
        { xOff: -12, amp: 11 * curl, freq: 1.15, phase: 1.5, y0: 84, y1: 22, w: 0.64, op: 0.85 },
        { xOff: 13, amp: 10 * curl, freq: 1.5, phase: -1.1, y0: 80, y1: 18, w: 0.54, op: 0.76 },
        { xOff: -4, amp: 16 * curl, freq: 0.95, phase: 2.6, y0: 76, y1: 10, w: 0.38, op: 0.58 },
      ];
      for (let s = 0; s < count; s++) {
        const cfg = baseConfigs[s]!;
        const pts: Vec2[] = [];
        const steps = 28;
        const phase = cfg.phase + jitter(0.35);
        const xShift = cfg.xOff + jitter(2.5);
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const y = cfg.y0 + (cfg.y1 - cfg.y0) * t;
          const envelope = Math.sin(t * Math.PI * 0.92 + 0.08);
          const x =
            50 +
            xShift * (1 - 0.35 * t) +
            Math.sin(t * Math.PI * 2 * cfg.freq + phase) * cfg.amp * envelope;
          pts.push({ x, y });
        }
        strokes.push({
          points: pts,
          widthScale: cfg.w,
          entryTaper: 0.25,
          exitTaper: 0.48,
          bellyPos: 0.36,
          opacity: cfg.op,
        });
      }
      return strokes;
    }

    case "twin-eddy": {
      // Two interlocking calligraphic cloud curls (双涡) — evokes seamless rotation
      const strokes: StrokeSpec[] = [];
      const arms = Math.min(count, 2);
      for (let a = 0; a < arms; a++) {
        const rot = a * Math.PI + jitter(0.12);
        const pts: Vec2[] = [];
        const steps = 30;
        const totalAngle = Math.PI * (1.45 + 0.45 * curl);
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const theta = rot + t * totalAngle;
          const r = 10 + 27 * Math.sin(t * Math.PI * 0.82) + 6 * t;
          pts.push({
            x: 50 + Math.cos(theta) * r,
            y: 50 + Math.sin(theta) * r,
          });
        }
        strokes.push({
          points: pts,
          widthScale: a === 0 ? 1.05 : 0.88,
          entryTaper: 0.28,
          exitTaper: 0.45,
          bellyPos: 0.45,
          opacity: a === 0 ? 1 : 0.9,
        });
      }
      if (count >= 3) {
        const wisp = sampleCubic(
          { x: 18 + jitter(3), y: 24 + jitter(3) },
          { x: 36 + jitter(3), y: 10 + jitter(2) },
          { x: 64 + jitter(3), y: 12 + jitter(2) },
          { x: 82 + jitter(3), y: 26 + jitter(3) },
          18,
        );
        strokes.push({
          points: wisp,
          widthScale: 0.46,
          entryTaper: 0.38,
          exitTaper: 0.42,
          bellyPos: 0.5,
          opacity: 0.72,
        });
      }
      if (count >= 4) {
        const wisp2 = sampleCubic(
          { x: 82 + jitter(3), y: 76 + jitter(3) },
          { x: 64 + jitter(3), y: 90 + jitter(2) },
          { x: 36 + jitter(3), y: 88 + jitter(2) },
          { x: 18 + jitter(3), y: 74 + jitter(3) },
          18,
        );
        strokes.push({
          points: wisp2,
          widthScale: 0.42,
          entryTaper: 0.38,
          exitTaper: 0.42,
          bellyPos: 0.5,
          opacity: 0.65,
        });
      }
      return strokes;
    }

    case "horizon-mist": {
      // Song-dynasty ink-wash mountain mist bands (岚带)
      const strokes: StrokeSpec[] = [];
      const rows = [
        { y: 34, x0: 14, x1: 86, amp: 9 * curl, w: 0.96, op: 1 },
        { y: 53, x0: 10, x1: 90, amp: 11 * curl, w: 1.08, op: 0.92 },
        { y: 71, x0: 18, x1: 82, amp: 8 * curl, w: 0.72, op: 0.8 },
        { y: 20, x0: 26, x1: 76, amp: 6 * curl, w: 0.48, op: 0.66 },
      ];
      for (let r = 0; r < count; r++) {
        const row = rows[r]!;
        const pts: Vec2[] = [];
        const steps = 28;
        const phase = r * 1.45 + jitter(0.35);
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const x = row.x0 + (row.x1 - row.x0) * t;
          const y =
            row.y +
            Math.sin(t * Math.PI * 2 + phase) * row.amp * Math.sin(t * Math.PI) +
            Math.cos(t * Math.PI * 3.5 + phase) * (row.amp * 0.22);
          pts.push({ x, y });
        }
        strokes.push({
          points: pts,
          widthScale: row.w,
          entryTaper: 0.32,
          exitTaper: 0.42,
          bellyPos: 0.38 + (r % 2) * 0.22,
          opacity: row.op,
        });
      }
      return strokes;
    }

    case "spiral-seal": {
      // Single continuous geometricized cloud-scroll seal (云篆) — ultra-legible at 16px
      const pts: Vec2[] = [];
      const steps = 42;
      const turns = 1.65 + 0.55 * curl;
      const startAngle = -Math.PI * 0.8 + jitter(0.15);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const theta = startAngle + t * Math.PI * 2 * turns;
        const r = 36 * (1 - 0.82 * t) + 3 * Math.sin(t * Math.PI * 3);
        pts.push({
          x: 50 + Math.cos(theta) * r * 1.04,
          y: 50 + Math.sin(theta) * r * 0.94,
        });
      }
      const strokes: StrokeSpec[] = [
        {
          points: pts,
          widthScale: 1.08,
          entryTaper: 0.3,
          exitTaper: 0.25,
          bellyPos: 0.28,
        },
      ];
      if (count >= 2) {
        const tail = sampleCubic(
          { x: 16 + jitter(2), y: 68 + jitter(2) },
          { x: 34 + jitter(2), y: 86 + jitter(2) },
          { x: 64 + jitter(2), y: 88 + jitter(2) },
          { x: 86 + jitter(2), y: 74 + jitter(2) },
          18,
        );
        strokes.push({
          points: tail,
          widthScale: 0.58,
          entryTaper: 0.35,
          exitTaper: 0.45,
          bellyPos: 0.45,
          opacity: 0.85,
        });
      }
      if (count >= 3) {
        const crest = sampleCubic(
          { x: 24 + jitter(2), y: 18 + jitter(2) },
          { x: 46 + jitter(2), y: 8 + jitter(2) },
          { x: 70 + jitter(2), y: 12 + jitter(2) },
          { x: 86 + jitter(2), y: 26 + jitter(2) },
          16,
        );
        strokes.push({
          points: crest,
          widthScale: 0.46,
          entryTaper: 0.35,
          exitTaper: 0.45,
          bellyPos: 0.5,
          opacity: 0.74,
        });
      }
      return strokes;
    }

    case "triple-wisp": {
      // Minimalist 3-stroke calligraphy cloud emblem (三气)
      const strokes: StrokeSpec[] = [];
      const primary = sampleCubic(
        { x: 12 + jitter(2), y: 62 + jitter(3) },
        { x: 28 + jitter(3), y: 24 - 8 * curl },
        { x: 62 + jitter(3), y: 74 + 6 * curl },
        { x: 88 + jitter(2), y: 34 + jitter(3) },
        28,
      );
      strokes.push({
        points: primary,
        widthScale: 1.12,
        entryTaper: 0.28,
        exitTaper: 0.44,
        bellyPos: 0.42,
      });
      if (count >= 2) {
        const upper = sampleCubic(
          { x: 24 + jitter(3), y: 32 + jitter(2) },
          { x: 44 + jitter(3), y: 12 - 4 * curl },
          { x: 66 + jitter(3), y: 22 + jitter(3) },
          { x: 82 + jitter(2), y: 18 + jitter(2) },
          20,
        );
        strokes.push({
          points: upper,
          widthScale: 0.62,
          entryTaper: 0.34,
          exitTaper: 0.46,
          bellyPos: 0.46,
          opacity: 0.86,
        });
      }
      if (count >= 3) {
        const lower = sampleCubic(
          { x: 18 + jitter(3), y: 78 + jitter(2) },
          { x: 42 + jitter(3), y: 88 + 4 * curl },
          { x: 66 + jitter(3), y: 72 + jitter(2) },
          { x: 84 + jitter(2), y: 66 + jitter(2) },
          20,
        );
        strokes.push({
          points: lower,
          widthScale: 0.56,
          entryTaper: 0.34,
          exitTaper: 0.46,
          bellyPos: 0.48,
          opacity: 0.78,
        });
      }
      if (count >= 4) {
        const accent = sampleCubic(
          { x: 34 + jitter(2), y: 50 + jitter(2) },
          { x: 48 + jitter(2), y: 38 - 4 * curl },
          { x: 58 + jitter(2), y: 58 + 4 * curl },
          { x: 70 + jitter(2), y: 46 + jitter(2) },
          16,
        );
        strokes.push({
          points: accent,
          widthScale: 0.38,
          entryTaper: 0.4,
          exitTaper: 0.4,
          bellyPos: 0.5,
          opacity: 0.62,
        });
      }
      return strokes;
    }
  }
}

export interface RenderedVaporIcon {
  readonly paths: readonly { readonly d: string; readonly opacity: number }[];
  readonly svg: string;
}

export function renderVaporIcon(params: VaporIconParams): RenderedVaporIcon {
  const strokes = generateStrokes(params);
  const paths = strokes
    .map((s) => ({
      d: ribbonPath(s, params.thickness, params.taper, params.tilt),
      opacity: s.opacity ?? 1,
    }))
    .filter((p) => p.d.length > 0);

  const pathTags = paths
    .map((p) =>
      p.opacity < 0.99
        ? `  <path d="${p.d}" fill="currentColor" opacity="${round2(p.opacity)}" />`
        : `  <path d="${p.d}" fill="currentColor" />`,
    )
    .join("\n");

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" role="img" aria-label="Vapor cloud mark (${params.archetype} #${params.seed})">`,
    pathTags,
    `</svg>`,
  ].join("\n");

  return { paths, svg };
}

export const CURATED_VAPOR_PRESETS: readonly VaporIconPreset[] = [
  {
    id: "ruyi-1",
    label: "Ruyi Plume",
    chinese: "如意云",
    note: "Classic Tang/Song auspicious curl sweeping into a fine rising tail.",
    params: { archetype: "ruyi-plume", seed: 7, thickness: 5.2, taper: 1.25, curl: 1.05, wisps: 3, tilt: 0.25 },
  },
  {
    id: "ruyi-2",
    label: "Ruyi Minimal",
    chinese: "单云",
    note: "Single bold calligraphic swirl with one counter-wisp for 16px clarity.",
    params: { archetype: "ruyi-plume", seed: 23, thickness: 6.2, taper: 1.15, curl: 0.92, wisps: 2, tilt: 0.18 },
  },
  {
    id: "incense-1",
    label: "Rising Incense",
    chinese: "篆烟",
    note: "Ascending sandalwood smoke ribbons — immediately reads as vapor.",
    params: { archetype: "rising-incense", seed: 11, thickness: 4.8, taper: 1.35, curl: 1.05, wisps: 3, tilt: 0.2 },
  },
  {
    id: "incense-2",
    label: "Twin Smoke",
    chinese: "双烟",
    note: "Two intertwined upward wisps with crisp razor tips.",
    params: { archetype: "rising-incense", seed: 42, thickness: 5.6, taper: 1.45, curl: 1.18, wisps: 2, tilt: -0.22 },
  },
  {
    id: "eddy-1",
    label: "Twin Eddy",
    chinese: "双涡",
    note: "Counter-rotating brush curls evoking seamless account rotation.",
    params: { archetype: "twin-eddy", seed: 19, thickness: 5.4, taper: 1.2, curl: 1.0, wisps: 2, tilt: 0.22 },
  },
  {
    id: "eddy-2",
    label: "Orbital Mist",
    chinese: "回云",
    note: "Twin rotation emblem framed by two delicate outer wisps.",
    params: { archetype: "twin-eddy", seed: 53, thickness: 4.9, taper: 1.35, curl: 1.15, wisps: 4, tilt: 0.15 },
  },
  {
    id: "mist-1",
    label: "Horizon Mist",
    chinese: "岚带",
    note: "Three Song-dynasty ink-wash cloud bands drifting across a valley.",
    params: { archetype: "horizon-mist", seed: 8, thickness: 5.0, taper: 1.2, curl: 1.0, wisps: 3, tilt: 0.15 },
  },
  {
    id: "mist-2",
    label: "High Vapor",
    chinese: "轻岚",
    note: "Four airy horizontal ribbons with delicate tapering tips.",
    params: { archetype: "horizon-mist", seed: 31, thickness: 4.2, taper: 1.45, curl: 1.2, wisps: 4, tilt: -0.18 },
  },
  {
    id: "seal-1",
    label: "Cloud Seal",
    chinese: "云篆",
    note: "Geometricized continuous cloud-scroll — built for 16px favicons.",
    params: { archetype: "spiral-seal", seed: 5, thickness: 6.0, taper: 1.05, curl: 1.0, wisps: 2, tilt: 0.12 },
  },
  {
    id: "seal-2",
    label: "Tight Scroll",
    chinese: "卷云",
    note: "Single continuous brush coil with strong figure-ground contrast.",
    params: { archetype: "spiral-seal", seed: 29, thickness: 6.4, taper: 1.15, curl: 1.2, wisps: 1, tilt: 0.25 },
  },
  {
    id: "wisp-1",
    label: "Triple Wisp",
    chinese: "三气",
    note: "One bold S-crest flanked by two drifting calligraphic accents.",
    params: { archetype: "triple-wisp", seed: 14, thickness: 5.5, taper: 1.3, curl: 1.05, wisps: 3, tilt: 0.22 },
  },
  {
    id: "wisp-2",
    label: "Brush Crest",
    chinese: "气韵",
    note: "High-contrast sweeping gesture with sharp calligraphic tails.",
    params: { archetype: "triple-wisp", seed: 67, thickness: 6.2, taper: 1.5, curl: 1.25, wisps: 3, tilt: -0.25 },
  },
];
