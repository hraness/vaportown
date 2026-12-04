/**
 * Procedural pure-SVG generator for Vapor's monochrome 3-wisp Calligraphy Cradle mark (篆烟).
 *
 * Every wisp is instantiated from the SAME canonical C∞-smooth calligraphic S-curve
 * (single cubic Bezier spine + analytical tangent/normal + Beta-distribution brush-pressure
 * envelope + open-edge cubic fitting for razor-clean brush tips), varied only in scale,
 * position, angle, and subtle organic calligraphy drift.
 *
 * Strictly 1-color (`currentColor`, opacity = 1) with procedural negative-space knockout
 * masks (`<mask>`) so all 3 wisps remain unmistakably distinct even at 16px.
 */

export type CradleStyle =
  | "cradle-mirror"
  | "cradle-unison"
  | "cradle-chalice"
  | "cradle-nested"
  | "cradle-soar"
  | "cradle-emblem";

export interface VaporIconParams {
  readonly style: CradleStyle;
  readonly seed: number;
  /** Relative size of the two flanking wisps vs center wisp (0.55..0.95). */
  readonly flankScale: number;
  /** Base calligraphic brush half-width in 100x100 viewBox units (3.0..7.5). */
  readonly thickness: number;
  /** Negative-space knockout gap carved at wisp crossings (0..6.5). */
  readonly cutout: number;
  /** S-curve calligraphic sweep amplitude (0.55..1.50). */
  readonly sweep: number;
  /** Horizontal cradle spread between the 3 wisps (0.65..1.45). */
  readonly spread: number;
  /** Symmetry <-> Organic calligraphic drift (0 = exact symmetry, 0.45 = fluid ink). */
  readonly organic: number;
  /** Brush tip taper sharpness (0.75..1.75). */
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

interface CubicBezier {
  readonly p0: Vec2;
  readonly p1: Vec2;
  readonly p2: Vec2;
  readonly p3: Vec2;
}

interface WispInstance {
  readonly id: "center" | "left" | "right";
  readonly curve: CubicBezier;
  readonly widthScale: number;
  readonly bellyPos: number;
  readonly nibTilt: number;
}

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

function evalCubic(c: CubicBezier, t: number): Vec2 {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x:
      mt2 * mt * c.p0.x +
      3 * mt2 * t * c.p1.x +
      3 * mt * t2 * c.p2.x +
      t2 * t * c.p3.x,
    y:
      mt2 * mt * c.p0.y +
      3 * mt2 * t * c.p1.y +
      3 * mt * t2 * c.p2.y +
      t2 * t * c.p3.y,
  };
}

function evalCubicTangent(c: CubicBezier, t: number): Vec2 {
  const mt = 1 - t;
  return {
    x:
      3 * mt * mt * (c.p1.x - c.p0.x) +
      6 * mt * t * (c.p2.x - c.p1.x) +
      3 * t * t * (c.p3.x - c.p2.x),
    y:
      3 * mt * mt * (c.p1.y - c.p0.y) +
      6 * mt * t * (c.p2.y - c.p1.y) +
      3 * t * t * (c.p3.y - c.p2.y),
  };
}

/**
 * C-infinity smooth asymmetric Beta-distribution brush-pressure envelope.
 * Peaks at `bellyPos` (e.g. 0.36 for lush lower-mid ink swell tapering to a fine rising tip)
 * and reaches exact 0 at both t=0 and t=1 with zero inflection kinks.
 */
function brushEnvelope(t: number, bellyPos: number, taper: number): number {
  if (t <= 0 || t >= 1) return 0;
  const power = Math.max(1.2, taper * 2.25);
  const a = Math.max(0.55, power * bellyPos);
  const b = Math.max(0.75, power * (1 - bellyPos));
  const tPeak = a / (a + b);
  const peakVal = Math.pow(tPeak, a) * Math.pow(1 - tPeak, b);
  if (peakVal <= 0) return 0;
  return (Math.pow(t, a) * Math.pow(1 - t, b)) / peakVal;
}

/**
 * Emit open-curve Catmull-Rom -> cubic Bezier segments from pts[0] to pts[n-1].
 * Keeping left and right edges as separate open curves guarantees razor-clean
 * calligraphic tips (露锋) with zero closed-loop overshoot or pinching.
 */
function openCurveSegments(pts: readonly Vec2[]): string[] {
  const n = pts.length;
  if (n < 2) return [];
  const tension = 1 / 6;
  const segs: string[] = [];

  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(n - 1, i + 2)]!;

    const c1x = p1.x + (p2.x - p0.x) * tension;
    const c1y = p1.y + (p2.y - p0.y) * tension;
    const c2x = p2.x - (p3.x - p1.x) * tension;
    const c2y = p2.y - (p3.y - p1.y) * tension;

    segs.push(
      `C ${round2(c1x)} ${round2(c1y)}, ${round2(c2x)} ${round2(c2y)}, ${round2(p2.x)} ${round2(p2.y)}`,
    );
  }
  return segs;
}

/**
 * Convert a single-cubic calligraphic spine into a glass-smooth tapered brush outline.
 */
function calligraphyRibbonPath(
  wisp: WispInstance,
  baseThickness: number,
  taper: number,
): string {
  const samples = 24;
  const maxHalfW = Math.max(0.9, baseThickness * wisp.widthScale);

  const startTip = evalCubic(wisp.curve, 0);
  const endTip = evalCubic(wisp.curve, 1);

  const leftEdge: Vec2[] = [startTip];
  const rightEdge: Vec2[] = [startTip];

  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const pt = evalCubic(wisp.curve, t);
    const tan = evalCubicTangent(wisp.curve, t);
    const len = Math.hypot(tan.x, tan.y) || 1;
    const nx = -tan.y / len;
    const ny = tan.x / len;

    const env = brushEnvelope(t, wisp.bellyPos, taper);
    const halfW = maxHalfW * env;
    // Subtle angled-nib (侧锋) asymmetry that softens naturally at tips
    const nibFactor = wisp.nibTilt * 0.34 * Math.sin(t * Math.PI);
    const leftW = halfW * (1 + nibFactor);
    const rightW = halfW * (1 - nibFactor);

    leftEdge.push({ x: pt.x + nx * leftW, y: pt.y + ny * leftW });
    rightEdge.push({ x: pt.x - nx * rightW, y: pt.y - ny * rightW });
  }

  leftEdge.push(endTip);
  rightEdge.push(endTip);

  const forward = openCurveSegments(leftEdge);
  const backward = openCurveSegments([...rightEdge].reverse());

  return [
    `M ${round2(startTip.x)} ${round2(startTip.y)}`,
    ...forward,
    ...backward,
    "Z",
  ].join(" ");
}

/**
 * Canonical single-breath calligraphic S-wisp centered at (0, 0), height = 1.0 (bottom +0.5 -> top -0.5).
 * Every wisp in the 3-wisp mark is an affine transform of this exact curve!
 */
function canonicalWisp(sweep: number, c1Bias = 0, c2Bias = 0): CubicBezier {
  return {
    p0: { x: 0.1 * sweep, y: 0.5 },
    p1: { x: -0.48 * sweep + c1Bias, y: 0.16 },
    p2: { x: 0.44 * sweep + c2Bias, y: -0.18 },
    p3: { x: -0.05 * sweep, y: -0.5 },
  };
}

function transformPoint(
  p: Vec2,
  opts: {
    readonly cx: number;
    readonly cy: number;
    readonly scaleX: number;
    readonly scaleY: number;
    readonly rotateRad: number;
    readonly mirrorX?: boolean;
  },
): Vec2 {
  const sx = (opts.mirrorX ? -p.x : p.x) * opts.scaleX;
  const sy = p.y * opts.scaleY;
  const cos = Math.cos(opts.rotateRad);
  const sin = Math.sin(opts.rotateRad);
  return {
    x: opts.cx + sx * cos - sy * sin,
    y: opts.cy + sx * sin + sy * cos,
  };
}

function transformCurve(
  c: CubicBezier,
  opts: {
    readonly cx: number;
    readonly cy: number;
    readonly scaleX: number;
    readonly scaleY: number;
    readonly rotateRad: number;
    readonly mirrorX?: boolean;
  },
): CubicBezier {
  return {
    p0: transformPoint(c.p0, opts),
    p1: transformPoint(c.p1, opts),
    p2: transformPoint(c.p2, opts),
    p3: transformPoint(c.p3, opts),
  };
}

function generateCradleTrio(params: VaporIconParams): {
  readonly wisps: readonly WispInstance[];
  readonly cutsByWisp: readonly (readonly KnockoutCut[])[];
} {
  const rng = mulberry32(params.seed * 7919 + 104729);
  const rand = (amp: number) => (rng() - 0.5) * 2 * amp;

  const sweep = Math.max(0.55, Math.min(1.5, params.sweep));
  const spread = Math.max(0.65, Math.min(1.45, params.spread));
  const flankScale = Math.max(0.55, Math.min(0.95, params.flankScale));
  const org = Math.max(0, Math.min(0.5, params.organic));

  // Subtle organic calligraphic variance (preserves the unified S-shape!)
  const c1Drift = rand(0.14) * org;
  const c2Drift = rand(0.14) * org;
  const leftYDrift = rand(4.5) * org;
  const rightYDrift = -leftYDrift * 0.72 + rand(2.2) * org;
  const leftRotDrift = rand(0.1) * org;
  const rightRotDrift = rand(0.1) * org;
  const centerRotDrift = rand(0.08) * org;
  const nibBase = 0.22 + rand(0.18) * org;

  const baseShape = canonicalWisp(sweep, c1Drift * 0.4, c2Drift * 0.4);
  const flankShapeL = canonicalWisp(sweep, c1Drift, c2Drift);
  const flankShapeR = canonicalWisp(sweep, -c1Drift * 0.6, -c2Drift * 0.6);

  switch (params.style) {
    case "cradle-mirror": {
      // 双抱 — Classic Twin Cradle: center S-wisp cradled by two mirrored smaller copies
      const hCenter = 77;
      const hFlank = hCenter * flankScale;
      const dx = 18.5 * spread;

      const wisps: WispInstance[] = [
        {
          id: "center",
          curve: transformCurve(baseShape, {
            cx: 50,
            cy: 49,
            scaleX: hCenter * 0.42,
            scaleY: hCenter,
            rotateRad: centerRotDrift,
          }),
          widthScale: 1.04,
          bellyPos: 0.37,
          nibTilt: nibBase,
        },
        {
          id: "left",
          curve: transformCurve(flankShapeL, {
            cx: 50 - dx,
            cy: 56 + leftYDrift,
            scaleX: hFlank * 0.56,
            scaleY: hFlank,
            rotateRad: -0.22 + leftRotDrift,
            mirrorX: false,
          }),
          widthScale: 0.88 * Math.pow(flankScale, 0.35),
          bellyPos: 0.4,
          nibTilt: -nibBase * 0.85,
        },
        {
          id: "right",
          curve: transformCurve(flankShapeR, {
            cx: 50 + dx,
            cy: 56 + rightYDrift,
            scaleX: hFlank * 0.56,
            scaleY: hFlank,
            rotateRad: 0.22 + rightRotDrift,
            mirrorX: true,
          }),
          widthScale: 0.88 * Math.pow(flankScale, 0.35),
          bellyPos: 0.4,
          nibTilt: nibBase * 0.85,
        },
      ];

      // Center stands proud through the heart; left & right cross cleanly with knockout bridges
      const cutsByWisp: KnockoutCut[][] = [
        [],
        [{ cutterIndex: 0 }, { cutterIndex: 2, yMin: 56, yMax: 100 }],
        [{ cutterIndex: 0 }],
      ];
      return { wisps, cutsByWisp };
    }

    case "cradle-unison": {
      // 三韵 — Unison Flow: all 3 wisps flow in the exact same calligraphic hand/breeze
      const hCenter = 78;
      const hLeft = hCenter * flankScale;
      const hRight = hCenter * (flankScale * (0.94 + rand(0.06) * org));
      const dx = 18 * spread;

      const wisps: WispInstance[] = [
        {
          id: "center",
          curve: transformCurve(baseShape, {
            cx: 50,
            cy: 49,
            scaleX: hCenter * 0.46,
            scaleY: hCenter,
            rotateRad: centerRotDrift,
          }),
          widthScale: 1.05,
          bellyPos: 0.36,
          nibTilt: nibBase,
        },
        {
          id: "left",
          curve: transformCurve(flankShapeL, {
            cx: 50 - dx,
            cy: 55 + leftYDrift,
            scaleX: hLeft * 0.48,
            scaleY: hLeft,
            rotateRad: -0.14 + leftRotDrift,
            mirrorX: false,
          }),
          widthScale: 0.88 * Math.pow(flankScale, 0.35),
          bellyPos: 0.38,
          nibTilt: nibBase * 0.9,
        },
        {
          id: "right",
          curve: transformCurve(flankShapeR, {
            cx: 50 + dx,
            cy: 53 + rightYDrift,
            scaleX: hRight * 0.48,
            scaleY: hRight,
            rotateRad: 0.14 + rightRotDrift,
            mirrorX: false,
          }),
          widthScale: 0.86 * Math.pow(flankScale, 0.35),
          bellyPos: 0.38,
          nibTilt: nibBase * 0.9,
        },
      ];

      const cutsByWisp: KnockoutCut[][] = [
        [],
        [{ cutterIndex: 0 }],
        [{ cutterIndex: 0 }],
      ];
      return { wisps, cutsByWisp };
    }

    case "cradle-chalice": {
      // 玉壶 — Chalice Cradle: generous, open mirrored cradle curves with lush lower bellies
      const hCenter = 76;
      const hFlank = hCenter * flankScale;
      const dx = 21.5 * spread;

      const wisps: WispInstance[] = [
        {
          id: "center",
          curve: transformCurve(baseShape, {
            cx: 50,
            cy: 48,
            scaleX: hCenter * 0.38,
            scaleY: hCenter,
            rotateRad: centerRotDrift,
          }),
          widthScale: 1.06,
          bellyPos: 0.35,
          nibTilt: nibBase,
        },
        {
          id: "left",
          curve: transformCurve(flankShapeL, {
            cx: 50 - dx,
            cy: 56 + leftYDrift,
            scaleX: hFlank * 0.64,
            scaleY: hFlank,
            rotateRad: -0.28 + leftRotDrift,
            mirrorX: false,
          }),
          widthScale: 0.92 * Math.pow(flankScale, 0.3),
          bellyPos: 0.42,
          nibTilt: -nibBase,
        },
        {
          id: "right",
          curve: transformCurve(flankShapeR, {
            cx: 50 + dx,
            cy: 56 + rightYDrift,
            scaleX: hFlank * 0.64,
            scaleY: hFlank,
            rotateRad: 0.28 + rightRotDrift,
            mirrorX: true,
          }),
          widthScale: 0.92 * Math.pow(flankScale, 0.3),
          bellyPos: 0.42,
          nibTilt: nibBase,
        },
      ];

      const cutsByWisp: KnockoutCut[][] = [
        [],
        [{ cutterIndex: 0 }],
        [{ cutterIndex: 0 }],
      ];
      return { wisps, cutsByWisp };
    }

    case "cradle-nested": {
      // 叠烟 — Nested Trio: closer interlocking embrace with over-under knockout weaving
      const hCenter = 78;
      const hFlank = hCenter * flankScale;
      const dx = 13.5 * spread;

      const wisps: WispInstance[] = [
        {
          id: "center",
          curve: transformCurve(baseShape, {
            cx: 50,
            cy: 49,
            scaleX: hCenter * 0.46,
            scaleY: hCenter,
            rotateRad: centerRotDrift,
          }),
          widthScale: 1.02,
          bellyPos: 0.38,
          nibTilt: nibBase,
        },
        {
          id: "left",
          curve: transformCurve(flankShapeL, {
            cx: 50 - dx,
            cy: 55 + leftYDrift,
            scaleX: hFlank * 0.62,
            scaleY: hFlank,
            rotateRad: -0.18 + leftRotDrift,
            mirrorX: false,
          }),
          widthScale: 0.88 * Math.pow(flankScale, 0.35),
          bellyPos: 0.42,
          nibTilt: -nibBase * 0.85,
        },
        {
          id: "right",
          curve: transformCurve(flankShapeR, {
            cx: 50 + dx,
            cy: 55 + rightYDrift,
            scaleX: hFlank * 0.62,
            scaleY: hFlank,
            rotateRad: 0.18 + rightRotDrift,
            mirrorX: true,
          }),
          widthScale: 0.88 * Math.pow(flankScale, 0.35),
          bellyPos: 0.42,
          nibTilt: nibBase * 0.85,
        },
      ];

      // Over-under woven embrace:
      // Lower zone (y > 54): flanks cradle IN FRONT of center; left over right
      // Upper zone (y <= 54): center rises IN FRONT of both flanks
      const cutsByWisp: KnockoutCut[][] = [
        [
          { cutterIndex: 1, yMin: 54, yMax: 100 },
          { cutterIndex: 2, yMin: 54, yMax: 100 },
        ],
        [{ cutterIndex: 0, yMin: 0, yMax: 54 }],
        [
          { cutterIndex: 0, yMin: 0, yMax: 54 },
          { cutterIndex: 1, yMin: 54, yMax: 100 },
        ],
      ];
      return { wisps, cutsByWisp };
    }

    case "cradle-soar": {
      // 扶摇 — Ascending Trio: tall, sleek, high-elegance rising calligraphic S-ribbons
      const hCenter = 82;
      const hFlank = hCenter * flankScale;
      const dx = 19.5 * spread;

      const wisps: WispInstance[] = [
        {
          id: "center",
          curve: transformCurve(baseShape, {
            cx: 50,
            cy: 50,
            scaleX: hCenter * 0.36,
            scaleY: hCenter,
            rotateRad: centerRotDrift,
          }),
          widthScale: 0.96,
          bellyPos: 0.34,
          nibTilt: nibBase * 1.1,
        },
        {
          id: "left",
          curve: transformCurve(flankShapeL, {
            cx: 50 - dx,
            cy: 54 + leftYDrift,
            scaleX: hFlank * 0.44,
            scaleY: hFlank,
            rotateRad: -0.12 + leftRotDrift,
            mirrorX: false,
          }),
          widthScale: 0.82 * Math.pow(flankScale, 0.35),
          bellyPos: 0.36,
          nibTilt: -nibBase,
        },
        {
          id: "right",
          curve: transformCurve(flankShapeR, {
            cx: 50 + dx,
            cy: 54 + rightYDrift,
            scaleX: hFlank * 0.44,
            scaleY: hFlank,
            rotateRad: 0.12 + rightRotDrift,
            mirrorX: true,
          }),
          widthScale: 0.82 * Math.pow(flankScale, 0.35),
          bellyPos: 0.36,
          nibTilt: nibBase,
        },
      ];

      const cutsByWisp: KnockoutCut[][] = [
        [],
        [{ cutterIndex: 0 }],
        [{ cutterIndex: 0 }],
      ];
      return { wisps, cutsByWisp };
    }

    case "cradle-emblem": {
      // 印烟 — Seal Cradle: bolder, compact 3-wisp emblem tuned for 16px favicon punch
      const hCenter = 74;
      const hFlank = hCenter * flankScale;
      const dx = 19 * spread;

      const wisps: WispInstance[] = [
        {
          id: "center",
          curve: transformCurve(baseShape, {
            cx: 50,
            cy: 49,
            scaleX: hCenter * 0.38,
            scaleY: hCenter,
            rotateRad: centerRotDrift * 0.6,
          }),
          widthScale: 1.14,
          bellyPos: 0.4,
          nibTilt: nibBase * 0.6,
        },
        {
          id: "left",
          curve: transformCurve(flankShapeL, {
            cx: 50 - dx,
            cy: 55 + leftYDrift * 0.7,
            scaleX: hFlank * 0.48,
            scaleY: hFlank,
            rotateRad: -0.18 + leftRotDrift * 0.6,
            mirrorX: false,
          }),
          widthScale: 0.96 * Math.pow(flankScale, 0.3),
          bellyPos: 0.42,
          nibTilt: -nibBase * 0.6,
        },
        {
          id: "right",
          curve: transformCurve(flankShapeR, {
            cx: 50 + dx,
            cy: 55 + rightYDrift * 0.7,
            scaleX: hFlank * 0.48,
            scaleY: hFlank,
            rotateRad: 0.18 + rightRotDrift * 0.6,
            mirrorX: true,
          }),
          widthScale: 0.96 * Math.pow(flankScale, 0.3),
          bellyPos: 0.42,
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
  const { wisps: specs, cutsByWisp } = generateCradleTrio(params);
  const cutoutWidth = Math.max(0, Math.min(8, params.cutout));

  const wisps: RenderedWisp[] = specs.map((spec, idx) => ({
    id: spec.id,
    d: calligraphyRibbonPath(spec, params.thickness, params.taper),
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
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" role="img" aria-label="Vapor calligraphy cradle mark (${params.style} #${params.seed})">`,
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
    id: "cradle-mirror",
    label: "Classic Cradle",
    chinese: "双抱",
    note: "Center calligraphic S-wisp cradled by two mirrored smaller copies of the exact same stroke.",
    params: {
      style: "cradle-mirror",
      seed: 12,
      flankScale: 0.78,
      thickness: 5.2,
      cutout: 3.1,
      sweep: 1.0,
      spread: 1.0,
      organic: 0.12,
      taper: 1.2,
    },
  },
  {
    id: "cradle-unison",
    label: "Unison Flow",
    chinese: "三韵",
    note: "All three wisps curve in the same calligraphic hand—staggered in scale and height.",
    params: {
      style: "cradle-unison",
      seed: 19,
      flankScale: 0.76,
      thickness: 5.1,
      cutout: 3.0,
      sweep: 1.02,
      spread: 1.02,
      organic: 0.14,
      taper: 1.22,
    },
  },
  {
    id: "cradle-chalice",
    label: "Chalice Cradle",
    chinese: "玉壶",
    note: "Wider, graceful cradle sweep with lush lower ink bellies and whisper-thin rising tips.",
    params: {
      style: "cradle-chalice",
      seed: 7,
      flankScale: 0.8,
      thickness: 5.3,
      cutout: 3.2,
      sweep: 1.08,
      spread: 1.04,
      organic: 0.1,
      taper: 1.28,
    },
  },
  {
    id: "cradle-nested",
    label: "Nested Trio",
    chinese: "叠烟",
    note: "Closer interlocking embrace where flanks weave in front at the base and behind above.",
    params: {
      style: "cradle-nested",
      seed: 23,
      flankScale: 0.78,
      thickness: 5.0,
      cutout: 3.4,
      sweep: 1.02,
      spread: 1.0,
      organic: 0.12,
      taper: 1.18,
    },
  },
  {
    id: "cradle-soar",
    label: "Ascending Trio",
    chinese: "扶摇",
    note: "Sleeker, taller calligraphic S-ribbons with high-contrast taper and airy spacing.",
    params: {
      style: "cradle-soar",
      seed: 31,
      flankScale: 0.74,
      thickness: 4.7,
      cutout: 3.0,
      sweep: 0.96,
      spread: 1.02,
      organic: 0.15,
      taper: 1.34,
    },
  },
  {
    id: "cradle-emblem",
    label: "Seal Cradle",
    chinese: "印烟",
    note: "Bolder unified 3-wisp cradle engineered for crisp silhouette legibility at 16px.",
    params: {
      style: "cradle-emblem",
      seed: 5,
      flankScale: 0.8,
      thickness: 5.8,
      cutout: 3.1,
      sweep: 0.94,
      spread: 1.02,
      organic: 0.08,
      taper: 1.12,
    },
  },
];
