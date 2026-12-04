/**
 * Procedural pure-SVG generator for Vapor's monochrome 3-wisp Rising Incense mark (篆烟).
 *
 * Design principles:
 * - Strictly 1-color (`currentColor`, opacity = 1): zero duotone, zero translucency.
 * - 3 distinct wisps remain unmistakably legible via procedural negative-space knockout
 *   masks (`<mask>`) that carve crisp calligraphic bridges wherever wisps cross or graze.
 * - Symmetrical yet organic: bilateral harmonic skeletons with controlled calligraphic
 *   asymmetry (`organic`: phase shift, staggered tip heights 参差, angled nib 侧锋).
 * - Zero external dependencies, deterministic by seed, crisp from 16px favicon to 512px display.
 */

export type IncenseStyle =
  | "braid-plume"
  | "trident-flame"
  | "censer-bloom"
  | "ribbon-weave"
  | "cradle-wisp"
  | "seal-incense";

export interface VaporIconParams {
  readonly style: IncenseStyle;
  readonly seed: number;
  /** Base calligraphic ribbon half-width in 100x100 viewBox units (2.8..7.6). */
  readonly thickness: number;
  /** Negative-space knockout gap carved at wisp crossings (0..6.5). */
  readonly cutout: number;
  /** Organic calligraphic variance (0 = exact mirror symmetry, 0.55 = fluid ink drift). */
  readonly organic: number;
  /** Horizontal breathing room between the 3 wisps (0.65..1.45). */
  readonly spread: number;
  /** Curl/wave amplitude multiplier (0.55..1.55). */
  readonly curl: number;
  /** Tip sharpness exponent (0.7..1.8). */
  readonly taper: number;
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

interface WispSpec {
  readonly id: "center" | "left" | "right";
  readonly points: readonly Vec2[];
  readonly widthScale: number;
  readonly entryTaper: number;
  readonly exitTaper: number;
  readonly bellyPos: number;
  /** Slight nib asymmetry for calligraphic 侧锋 feel. */
  readonly nibTilt: number;
}

/**
 * A single knockout instruction: mask out `cutterIndex`'s dilated ribbon from `targetIndex`,
 * optionally restricted to a vertical band `[yMin, yMax]` to create true over-under weaving.
 */
export interface KnockoutCut {
  readonly cutterIndex: number;
  readonly yMin?: number;
  readonly yMax?: number;
}

export interface RenderedWisp {
  readonly id: "center" | "left" | "right";
  readonly d: string;
  readonly cuts: readonly KnockoutCut[];
}

export interface RenderedVaporIcon {
  readonly wisps: readonly RenderedWisp[];
  readonly cutoutWidth: number;
  readonly svg: string;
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

function ribbonPath(
  wisp: WispSpec,
  baseThickness: number,
  taperPower: number,
): string {
  const pts = wisp.points;
  const n = pts.length;
  if (n < 3) return "";

  const left: Vec2[] = [];
  const right: Vec2[] = [];
  const maxHalfW = Math.max(0.9, baseThickness * wisp.widthScale);

  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const prev = pts[Math.max(0, i - 1)]!;
    const next = pts[Math.min(n - 1, i + 1)]!;
    const curr = pts[i]!;

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    let env: number;
    if (t < wisp.entryTaper) {
      const u = t / Math.max(0.001, wisp.entryTaper);
      env = Math.pow(Math.sin((u * Math.PI) / 2), taperPower);
    } else if (t > 1 - wisp.exitTaper) {
      const u = (1 - t) / Math.max(0.001, wisp.exitTaper);
      env = Math.pow(Math.sin((u * Math.PI) / 2), taperPower * 1.15);
    } else {
      const dist = Math.abs(t - wisp.bellyPos);
      env = 0.72 + 0.28 * Math.cos(Math.min(1, dist * 1.55) * (Math.PI / 2));
    }

    // Subtle calligraphic breathing swell along the stroke
    const breath = 1 + 0.08 * Math.sin(t * Math.PI * 3);
    const halfW = maxHalfW * env * breath;
    const leftScale = 1 + wisp.nibTilt * 0.36;
    const rightScale = 1 - wisp.nibTilt * 0.36;

    left.push({
      x: curr.x + nx * halfW * leftScale,
      y: curr.y + ny * halfW * leftScale,
    });
    right.push({
      x: curr.x - nx * halfW * rightScale,
      y: curr.y - ny * halfW * rightScale,
    });
  }

  const outline: Vec2[] = [
    pts[0]!,
    ...left.slice(1, -1),
    pts[n - 1]!,
    ...right.slice(1, -1).reverse(),
  ];

  return smoothClosedPath(outline);
}

function mirrorX(pts: readonly Vec2[], axis = 50): Vec2[] {
  return pts.map((p) => ({ x: axis * 2 - p.x, y: p.y }));
}

function applyOrganicDrift(
  pts: readonly Vec2[],
  organic: number,
  phase: number,
  xBias: number,
  tipLift: number,
): Vec2[] {
  if (organic <= 0.001) return [...pts];
  const n = pts.length;
  return pts.map((p, i) => {
    const t = i / (n - 1);
    const envelope = Math.sin(t * Math.PI);
    const dx =
      (Math.sin(t * Math.PI * 2.2 + phase) * 4.5 + xBias * t) *
      organic *
      (0.35 + 0.65 * envelope);
    const dy =
      (Math.cos(t * Math.PI * 1.8 + phase) * 2.2 - tipLift * t) * organic;
    return { x: p.x + dx, y: p.y + dy };
  });
}

function generateIncenseGeometry(params: VaporIconParams): {
  readonly wisps: readonly WispSpec[];
  readonly cutsByWisp: readonly (readonly KnockoutCut[])[];
} {
  const rng = mulberry32(params.seed * 7919 + 104729);
  const rand = (amp: number) => (rng() - 0.5) * 2 * amp;

  const spread = Math.max(0.65, Math.min(1.45, params.spread));
  const curl = Math.max(0.55, Math.min(1.55, params.curl));
  const org = Math.max(0, Math.min(0.6, params.organic));

  const pCenter = rand(Math.PI);
  const pLeft = rand(Math.PI);
  const pRight = rand(Math.PI);
  const centerBias = rand(3.2);
  const leftTipLift = rand(4.5);
  const rightTipLift = -leftTipLift * 0.7 + rand(2.5);
  const nibBase = 0.16 + org * rand(0.35);

  const steps = 34;

  switch (params.style) {
    case "braid-plume": {
      // 绞烟 — Three wisps rising and braiding symmetrically up the central axis
      // True over-under weave via horizontal band knockout cuts!
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = 89 - t * 77;
        const cx =
          50 + Math.sin(t * Math.PI * 2.15) * (6.2 * curl) * (0.25 + 0.75 * t);
        centerPts.push({ x: cx, y });

        // Left flank weaves across center around t=0.28 and t=0.68, flaring out at crown
        const braidWave =
          -Math.cos(t * Math.PI * 2.35) * (15.5 * spread) * (0.3 + 0.7 * Math.sin(t * Math.PI * 0.92)) -
          t * t * (10.5 * spread);
        const curlKick = Math.sin(t * Math.PI * 3.1) * (3.8 * curl) * t;
        leftPts.push({
          x: 50 + braidWave + curlKick,
          y: 88 - t * 69,
        });
      }

      const rightBase = mirrorX(leftPts);
      const wisps: WispSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, pCenter, centerBias, 1.5),
          widthScale: 1.06,
          entryTaper: 0.24,
          exitTaper: 0.42,
          bellyPos: 0.36,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, pLeft, -1.2, leftTipLift),
          widthScale: 0.88,
          entryTaper: 0.28,
          exitTaper: 0.46,
          bellyPos: 0.44,
          nibTilt: -nibBase * 0.8,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, pRight, 1.2, rightTipLift),
          widthScale: 0.88,
          entryTaper: 0.28,
          exitTaper: 0.46,
          bellyPos: 0.44,
          nibTilt: nibBase * 0.8,
        },
      ];

      // Over-under braid:
      // Lower zone (y > 54): center goes OVER left, right goes OVER center
      // Upper zone (y <= 54): left goes OVER center, center goes OVER right
      const cutsByWisp: KnockoutCut[][] = [
        [
          { cutterIndex: 2, yMin: 54, yMax: 100 },
          { cutterIndex: 1, yMin: 0, yMax: 54 },
        ],
        [
          { cutterIndex: 0, yMin: 54, yMax: 100 },
          { cutterIndex: 2, yMin: 0, yMax: 100 },
        ],
        [
          { cutterIndex: 0, yMin: 0, yMax: 54 },
          { cutterIndex: 1, yMin: 54, yMax: 100 },
        ],
      ];

      return { wisps, cutsByWisp };
    }

    case "trident-flame": {
      // 三柱 — Tall central S-plume flanked by mirrored lotus-chalice outer wisps
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = 90 - t * 79;
        const cx =
          50 +
          Math.sin(t * Math.PI * 1.95) * (5.2 * curl) * Math.sin(t * Math.PI);
        centerPts.push({ x: cx, y });

        // Outer wisp starts near center stem, bows outward symmetrically, curls inward at top
        const bow =
          Math.sin(t * Math.PI * 0.92) * (24 * spread) +
          Math.sin(t * Math.PI * 2.15) * (5.5 * curl) * t;
        leftPts.push({
          x: 50 - 3.5 * spread - bow,
          y: 86 - t * 65,
        });
      }

      const rightBase = mirrorX(leftPts);
      const wisps: WispSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, pCenter, centerBias, 1.0),
          widthScale: 1.12,
          entryTaper: 0.22,
          exitTaper: 0.44,
          bellyPos: 0.34,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, pLeft, -0.8, leftTipLift),
          widthScale: 0.86,
          entryTaper: 0.3,
          exitTaper: 0.48,
          bellyPos: 0.42,
          nibTilt: -nibBase,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, pRight, 0.8, rightTipLift),
          widthScale: 0.86,
          entryTaper: 0.3,
          exitTaper: 0.48,
          bellyPos: 0.42,
          nibTilt: nibBase,
        },
      ];

      // Center stands proud at base & crown, carving crisp channels from both flanks
      const cutsByWisp: KnockoutCut[][] = [
        [],
        [{ cutterIndex: 0 }],
        [{ cutterIndex: 0 }],
      ];

      return { wisps, cutsByWisp };
    }

    case "censer-bloom": {
      // 炉烟 — All 3 wisps emerge from a single censer point, bloom outward, and gather at the crown
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = 90 - t * 78;
        const cx =
          50 +
          Math.sin(t * Math.PI * 2.2) * (4.4 * curl) * Math.pow(t, 0.8) * (1 - 0.3 * t);
        centerPts.push({ x: cx, y });

        // Starts right at x=50, blooms wide around mid-belly, curls back toward center crown
        const bloom = Math.sin(Math.pow(t, 0.78) * Math.PI * 1.04) * (26 * spread);
        const scrollHook = Math.sin(t * Math.PI * 2.4) * (4.2 * curl) * t;
        leftPts.push({
          x: 50 - bloom + scrollHook,
          y: 89 - t * 68,
        });
      }

      const rightBase = mirrorX(leftPts);
      const wisps: WispSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, pCenter, centerBias, 1.2),
          widthScale: 1.05,
          entryTaper: 0.25,
          exitTaper: 0.44,
          bellyPos: 0.38,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, pLeft, -1.0, leftTipLift),
          widthScale: 0.9,
          entryTaper: 0.32,
          exitTaper: 0.45,
          bellyPos: 0.46,
          nibTilt: -nibBase * 0.9,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, pRight, 1.0, rightTipLift),
          widthScale: 0.9,
          entryTaper: 0.32,
          exitTaper: 0.45,
          bellyPos: 0.46,
          nibTilt: nibBase * 0.9,
        },
      ];

      // Center cuts flanks cleanly at the tight base & upper crown convergence
      const cutsByWisp: KnockoutCut[][] = [
        [],
        [{ cutterIndex: 0 }],
        [{ cutterIndex: 0 }],
      ];

      return { wisps, cutsByWisp };
    }

    case "ribbon-weave": {
      // 云冠 — Symmetrical figure-eight outer wisps interlacing a vertical flame core
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = 90 - t * 79;
        const cx = 50 + Math.sin(t * Math.PI * 1.5) * (2.6 * curl) * org;
        centerPts.push({ x: cx, y });

        // Figure-8 ribbon: starts bottom-left, crosses through center waist, arcs upper-right!
        const xOff =
          -Math.cos(t * Math.PI * 1.55) * (22 * spread) * Math.sin(t * Math.PI * 0.85 + 0.25) -
          Math.sin(t * Math.PI * 2.4) * (6.5 * curl);
        leftPts.push({
          x: 50 + xOff,
          y: 86 - t * 66,
        });
      }

      const rightBase = mirrorX(leftPts);
      const wisps: WispSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, pCenter, centerBias * 0.7, 0.8),
          widthScale: 1.04,
          entryTaper: 0.22,
          exitTaper: 0.42,
          bellyPos: 0.35,
          nibTilt: nibBase * 0.7,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, pLeft, -0.8, leftTipLift),
          widthScale: 0.86,
          entryTaper: 0.28,
          exitTaper: 0.46,
          bellyPos: 0.48,
          nibTilt: -nibBase,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, pRight, 0.8, rightTipLift),
          widthScale: 0.86,
          entryTaper: 0.28,
          exitTaper: 0.46,
          bellyPos: 0.48,
          nibTilt: nibBase,
        },
      ];

      // Woven waist & shoulders:
      // Lower waist (y > 52): left & right cross OVER center; left goes OVER right
      // Upper crown (y <= 52): center goes OVER both flanks; right goes OVER left
      const cutsByWisp: KnockoutCut[][] = [
        [
          { cutterIndex: 1, yMin: 52, yMax: 100 },
          { cutterIndex: 2, yMin: 52, yMax: 100 },
        ],
        [
          { cutterIndex: 0, yMin: 0, yMax: 52 },
          { cutterIndex: 2, yMin: 0, yMax: 52 },
        ],
        [
          { cutterIndex: 0, yMin: 0, yMax: 52 },
          { cutterIndex: 1, yMin: 52, yMax: 100 },
        ],
      ];

      return { wisps, cutsByWisp };
    }

    case "cradle-wisp": {
      // 抱烟 — Two sweeping mirrored calligraphic arcs cradling a sinuous central smoke thread
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = 89 - t * 77;
        const cx =
          50 + Math.sin(t * Math.PI * 2.5) * (7.2 * curl) * (0.25 + 0.75 * Math.sin(t * Math.PI));
        centerPts.push({ x: cx, y });

        // Sweeping cradle arc: enters from lower-right-of-center, swings wide left, rises to crisp upper tip
        const arc =
          -20.5 * spread * Math.sin(t * Math.PI * 0.88 + 0.12) +
          7.5 * spread * (1 - t) * (1 - t) -
          3.2 * curl * Math.sin(t * Math.PI * 2);
        leftPts.push({
          x: 50 + arc,
          y: 85 - t * 63,
        });
      }

      const rightBase = mirrorX(leftPts);
      const wisps: WispSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, pCenter, centerBias, 1.5),
          widthScale: 1.0,
          entryTaper: 0.26,
          exitTaper: 0.46,
          bellyPos: 0.42,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, pLeft, -0.6, leftTipLift),
          widthScale: 0.94,
          entryTaper: 0.3,
          exitTaper: 0.44,
          bellyPos: 0.46,
          nibTilt: -nibBase,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, pRight, 0.6, rightTipLift),
          widthScale: 0.94,
          entryTaper: 0.3,
          exitTaper: 0.44,
          bellyPos: 0.46,
          nibTilt: nibBase,
        },
      ];

      // At the base crossing, left & right cross cleanly; center floats over the base junction
      const cutsByWisp: KnockoutCut[][] = [
        [],
        [{ cutterIndex: 0 }, { cutterIndex: 2, yMin: 60, yMax: 100 }],
        [{ cutterIndex: 0 }],
      ];

      return { wisps, cutsByWisp };
    }

    case "seal-incense": {
      // 篆柱 — Architectural seal-script 3-column rising vapor tuned for 16px favicons
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = 89 - t * 78;
        const cx =
          50 + Math.sin(t * Math.PI * 2.0) * (3.2 * curl) * Math.sin(t * Math.PI);
        centerPts.push({ x: cx, y });

        // Disciplined parallel-harmonic smoke column that tucks subtly at base & crown
        const xCol =
          -18.5 * spread * (0.68 + 0.32 * Math.sin(t * Math.PI)) -
          Math.sin(t * Math.PI * 2.0) * (4.4 * curl) * Math.sin(t * Math.PI);
        leftPts.push({
          x: 50 + xCol,
          y: 84 - t * 62,
        });
      }

      const rightBase = mirrorX(leftPts);
      const wisps: WispSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, pCenter, centerBias * 0.6, 1.0),
          widthScale: 1.1,
          entryTaper: 0.22,
          exitTaper: 0.38,
          bellyPos: 0.42,
          nibTilt: nibBase * 0.6,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, pLeft, -0.5, leftTipLift * 0.8),
          widthScale: 0.92,
          entryTaper: 0.25,
          exitTaper: 0.4,
          bellyPos: 0.46,
          nibTilt: -nibBase * 0.6,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, pRight, 0.5, rightTipLift * 0.8),
          widthScale: 0.92,
          entryTaper: 0.25,
          exitTaper: 0.4,
          bellyPos: 0.46,
          nibTilt: nibBase * 0.6,
        },
      ];

      const cutsByWisp: KnockoutCut[][] = [
        [],
        [{ cutterIndex: 0 }],
        [{ cutterIndex: 0 }],
      ];

      return { wisps, cutsByWisp };
    }
  }
}

export function renderVaporIcon(
  params: VaporIconParams,
  idPrefix?: string,
): RenderedVaporIcon {
  const { wisps: specs, cutsByWisp } = generateIncenseGeometry(params);
  const cutoutWidth = Math.max(0, Math.min(8, params.cutout));

  const wisps: RenderedWisp[] = specs.map((spec, idx) => ({
    id: spec.id,
    d: ribbonPath(spec, params.thickness, params.taper),
    cuts: cutsByWisp[idx] ?? [],
  }));

  const prefix = idPrefix ?? `vt-${params.style}-s${params.seed}`;
  const defsLines: string[] = [];
  const pathLines: string[] = [];

  wisps.forEach((wisp, idx) => {
    if (!wisp.d) return;
    const hasCuts = cutoutWidth > 0.05 && wisp.cuts.length > 0;
    if (!hasCuts) {
      pathLines.push(`  <path d="${wisp.d}" fill="currentColor" />`);
      return;
    }

    const maskId = `${prefix}-m${idx}`;
    const maskInner: string[] = [
      `      <rect x="-10" y="-10" width="120" height="120" fill="white" />`,
    ];

    wisp.cuts.forEach((cut, cutIdx) => {
      const cutter = wisps[cut.cutterIndex];
      if (!cutter?.d) return;
      const strokeW = round2(cutoutWidth * 2);

      if (cut.yMin !== undefined && cut.yMax !== undefined) {
        const clipId = `${prefix}-c${idx}-${cutIdx}`;
        defsLines.push(
          `    <clipPath id="${clipId}"><rect x="-10" y="${round2(cut.yMin)}" width="120" height="${round2(cut.yMax - cut.yMin)}" /></clipPath>`,
        );
        maskInner.push(
          `      <g clip-path="url(#${clipId})"><path d="${cutter.d}" fill="black" stroke="black" stroke-width="${strokeW}" stroke-linejoin="round" stroke-linecap="round" /></g>`,
        );
      } else {
        maskInner.push(
          `      <path d="${cutter.d}" fill="black" stroke="black" stroke-width="${strokeW}" stroke-linejoin="round" stroke-linecap="round" />`,
        );
      }
    });

    defsLines.push(
      `    <mask id="${maskId}" maskUnits="userSpaceOnUse">\n${maskInner.join("\n")}\n    </mask>`,
    );
    pathLines.push(
      `  <path d="${wisp.d}" fill="currentColor" mask="url(#${maskId})" />`,
    );
  });

  const svgParts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" role="img" aria-label="Vapor rising incense mark (${params.style} #${params.seed})">`,
  ];
  if (defsLines.length > 0) {
    svgParts.push(`  <defs>\n${defsLines.join("\n")}\n  </defs>`);
  }
  svgParts.push(...pathLines);
  svgParts.push(`</svg>`);

  return {
    wisps,
    cutoutWidth,
    svg: svgParts.join("\n"),
  };
}

export const CURATED_VAPOR_PRESETS: readonly VaporIconPreset[] = [
  {
    id: "braid-1",
    label: "Braided Incense",
    chinese: "绞烟",
    note: "Over-under woven 3-wisp plume with crisp knockout bridges at each crossing.",
    params: {
      style: "braid-plume",
      seed: 11,
      thickness: 4.8,
      cutout: 3.1,
      organic: 0.16,
      spread: 1.0,
      curl: 1.0,
      taper: 1.25,
    },
  },
  {
    id: "trident-1",
    label: "Trident Plume",
    chinese: "三柱",
    note: "Poised central S-wisp framed by mirrored chalice curls and clean air channels.",
    params: {
      style: "trident-flame",
      seed: 19,
      thickness: 5.1,
      cutout: 3.2,
      organic: 0.18,
      spread: 1.02,
      curl: 1.0,
      taper: 1.28,
    },
  },
  {
    id: "censer-1",
    label: "Censer Bloom",
    chinese: "炉烟",
    note: "Three wisps emerging from a single incense point, blooming out and gathering above.",
    params: {
      style: "censer-bloom",
      seed: 7,
      thickness: 4.9,
      cutout: 3.4,
      organic: 0.2,
      spread: 1.05,
      curl: 1.02,
      taper: 1.3,
    },
  },
  {
    id: "weave-1",
    label: "Crown Weave",
    chinese: "云冠",
    note: "Symmetrical figure-eight ribbons weaving in front at the waist and behind at the crown.",
    params: {
      style: "ribbon-weave",
      seed: 23,
      thickness: 4.7,
      cutout: 3.3,
      organic: 0.15,
      spread: 1.0,
      curl: 1.0,
      taper: 1.24,
    },
  },
  {
    id: "cradle-1",
    label: "Twin Cradle",
    chinese: "抱烟",
    note: "Sweeping mirrored calligraphic arcs cradling a sinuous central vapor thread.",
    params: {
      style: "cradle-wisp",
      seed: 31,
      thickness: 5.0,
      cutout: 3.2,
      organic: 0.22,
      spread: 1.05,
      curl: 1.05,
      taper: 1.32,
    },
  },
  {
    id: "seal-1",
    label: "Seal Incense",
    chinese: "篆柱",
    note: "Architectural 3-column seal-script vapor engineered for 16px favicon punch.",
    params: {
      style: "seal-incense",
      seed: 5,
      thickness: 5.6,
      cutout: 3.0,
      organic: 0.14,
      spread: 1.02,
      curl: 0.96,
      taper: 1.15,
    },
  },
];
