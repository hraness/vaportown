/**
 * Procedural pure-SVG generator for Vapor's monochrome 3-wisp Calligraphy Mark (篆烟).
 *
 * Built on differential geometry & harmonic symmetry:
 * - Exact C2 (180° rotational) balance and/or symmetrical outer envelopes (Vesica Piscis,
 *   Euler Clothoid / Fresnel spiral, Golden-Ratio Flame, Circular Seal, 3-Phase Helix)
 *   so unison-flowing calligraphic wisps sit together with zero visual lopsidedness.
 * - C-infinity smooth Beta-distribution brush-pressure envelopes + open-edge cubic Bezier
 *   fitting for razor-clean calligraphy brush tips (露锋).
 * - Strictly 1-color (`currentColor`, opacity = 1) with procedural negative-space knockout
 *   masks (`<mask>`) wherever wisps cross or graze.
 */

export type MathIncenseStyle =
  | "vesica-stream"
  | "taiji-trio"
  | "euler-ribbon"
  | "golden-plume"
  | "cardioid-seal"
  | "torus-braid";

export interface VaporIconParams {
  readonly style: MathIncenseStyle;
  readonly seed: number;
  /** Unison S-curve flow amplitude (0.50..1.45). */
  readonly flow: number;
  /** Negative-space knockout gap carved at crossings/grazes (0..6.0). */
  readonly cutout: number;
  /** Base calligraphic brush half-width in 100x100 viewBox units (3.0..7.5). */
  readonly thickness: number;
  /** Overall envelope width multiplier (0.70..1.35). */
  readonly spread: number;
  /** Brush tip taper sharpness (0.80..1.70). */
  readonly taper: number;
  /** Symmetry <-> Organic calligraphic drift (0 = exact math symmetry, 0.35 = living ink). */
  readonly organic: number;
}

export interface VaporIconPreset {
  readonly id: string;
  readonly label: string;
  readonly chinese: string;
  readonly mathBasis: string;
  readonly note: string;
  readonly params: VaporIconParams;
}

interface Vec2 {
  readonly x: number;
  readonly y: number;
}

interface WispRibbonSpec {
  readonly id: "center" | "left" | "right";
  readonly points: readonly Vec2[];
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

const PHI = 1.618033988749895;
const INV_PHI = 1 / PHI; // 0.6180339...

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
 * Exact Fresnel integrals C(s), S(s) via 24-subinterval Simpson's rule.
 * Produces true Clothoid (Euler spiral) geometry where curvature kappa(s) = pi * s
 * varies linearly with arc length—the mathematical ideal of effortless wrist calligraphy.
 */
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
  return {
    x: (h / 3) * sumC,
    y: (h / 3) * sumS,
  };
}

function rotatePoint(p: Vec2, angleRad: number, origin: Vec2 = { x: 0, y: 0 }): Vec2 {
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  const c = Math.cos(angleRad);
  const s = Math.sin(angleRad);
  return {
    x: origin.x + dx * c - dy * s,
    y: origin.y + dx * s + dy * c,
  };
}

/** Exact 180-degree point-symmetry reflection around (50, 50). */
function rotate180(pts: readonly Vec2[]): Vec2[] {
  return pts.map((p) => ({ x: 100 - p.x, y: 100 - p.y }));
}

/**
 * C-infinity smooth Beta-distribution brush-pressure envelope.
 * Zero kinks, zero inflection ripples, pure calligraphy ink swell & tip taper.
 */
function brushEnvelope(t: number, bellyPos: number, taper: number): number {
  if (t <= 0 || t >= 1) return 0;
  const power = Math.max(1.25, taper * 2.15);
  const a = Math.max(0.55, power * bellyPos);
  const b = Math.max(0.65, power * (1 - bellyPos));
  const tPeak = a / (a + b);
  const peakVal = Math.pow(tPeak, a) * Math.pow(1 - tPeak, b);
  if (peakVal <= 0) return 0;
  return (Math.pow(t, a) * Math.pow(1 - t, b)) / peakVal;
}

/**
 * Open-curve Catmull-Rom -> cubic Bezier segments from pts[0] to pts[n-1].
 * Keeps entry and exit tips razor-clean (露锋) without closed-loop bulging.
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

function calligraphyRibbonPath(
  wisp: WispRibbonSpec,
  baseThickness: number,
  taper: number,
): string {
  const pts = wisp.points;
  const n = pts.length;
  if (n < 3) return "";

  const maxHalfW = Math.max(0.9, baseThickness * wisp.widthScale);
  const startTip = pts[0]!;
  const endTip = pts[n - 1]!;

  const leftEdge: Vec2[] = [startTip];
  const rightEdge: Vec2[] = [startTip];

  for (let i = 1; i < n - 1; i++) {
    const t = i / (n - 1);
    const prev = pts[i - 1]!;
    const curr = pts[i]!;
    const next = pts[i + 1]!;

    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    const env = brushEnvelope(t, wisp.bellyPos, taper);
    const halfW = maxHalfW * env;
    const nib = wisp.nibTilt * 0.28 * Math.sin(t * Math.PI);

    leftEdge.push({
      x: curr.x + nx * halfW * (1 + nib),
      y: curr.y + ny * halfW * (1 + nib),
    });
    rightEdge.push({
      x: curr.x - nx * halfW * (1 - nib),
      y: curr.y - ny * halfW * (1 - nib),
    });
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
 * Center the entire 3-wisp composition optically onto (50, 50) so no parameter
 * combination can ever drift off-balance.
 */
function opticalCenterWisps(wisps: readonly WispRibbonSpec[]): WispRibbonSpec[] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const w of wisps) {
    for (const p of w.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }

  if (!Number.isFinite(minX)) return [...wisps];
  const shiftX = 50 - (minX + maxX) * 0.5;
  const shiftY = 50 - (minY + maxY) * 0.5;

  return wisps.map((w) => ({
    ...w,
    points: w.points.map((p) => ({ x: p.x + shiftX, y: p.y + shiftY })),
  }));
}

function applyOrganicDrift(
  pts: readonly Vec2[],
  organic: number,
  phase: number,
  tipLift: number,
): Vec2[] {
  if (organic <= 0.001) return [...pts];
  const n = pts.length;
  return pts.map((p, i) => {
    const t = i / (n - 1);
    const env = Math.sin(t * Math.PI);
    return {
      x: p.x + Math.sin(t * Math.PI * 1.5 + phase) * 3.8 * organic * env,
      y: p.y + (Math.cos(t * Math.PI + phase) * 1.6 - tipLift * t) * organic,
    };
  });
}

function generateMathIncense(params: VaporIconParams): {
  readonly wisps: readonly WispRibbonSpec[];
  readonly cutsByWisp: readonly (readonly KnockoutCut[])[];
} {
  const rng = mulberry32(params.seed * 7919 + 104729);
  const rand = (amp: number) => (rng() - 0.5) * 2 * amp;

  const flow = Math.max(0.5, Math.min(1.45, params.flow));
  const spread = Math.max(0.7, Math.min(1.35, params.spread));
  const org = Math.max(0, Math.min(0.4, params.organic));

  const p0 = rand(Math.PI);
  const p1 = rand(Math.PI);
  const p2 = rand(Math.PI);
  const liftL = rand(3.5);
  const liftR = -liftL * 0.75 + rand(1.8);
  const nibBase = 0.14 + rand(0.18) * org;

  const samples = 28;

  switch (params.style) {
    case "vesica-stream": {
      // 流韵 — 3 parallel unison S-streamlines bounded inside a symmetrical Vesica Piscis
      // Exact C2 (180°) symmetry between left & right wisps guarantees perfect balance!
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      const halfH = 39;
      const amp = 11.5 * flow;
      const laneOffset = 18.5 * spread;

      for (let i = 0; i <= samples; i++) {
        const u = -1 + (2 * i) / samples; // -1 (bottom) -> +1 (top)
        const vesica = Math.pow(Math.max(0, Math.cos((Math.PI * 0.5) * u)), 1.08);
        const y = 50 - u * halfH;
        const xCenter = 50 + amp * Math.sin(Math.PI * u) * Math.pow(vesica, 0.75);
        centerPts.push({ x: xCenter, y });
      }

      // Left streamline spans u in [-0.88, 0.80], hugging the Vesica boundary cleanly
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const u = -0.88 + t * 1.68;
        const vesica = Math.pow(Math.max(0, Math.cos((Math.PI * 0.5) * u)), 0.92);
        const y = 50 - u * halfH;
        const xBase = amp * Math.sin(Math.PI * u) * Math.pow(vesica, 0.75);
        const xLeft = 50 + xBase - laneOffset * (0.28 + 0.72 * vesica);
        leftPts.push({ x: xLeft, y });
      }

      // Right streamline is the exact 180° rotational conjugate of left (reversed so bottom->top)
      const rightBase = rotate180(leftPts).reverse();

      const rawWisps: WispRibbonSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, p0, 0),
          widthScale: 1.04,
          bellyPos: 0.5,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, p1, liftL),
          widthScale: 0.86,
          bellyPos: 0.44,
          nibTilt: nibBase,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, p2, liftR),
          widthScale: 0.86,
          bellyPos: 0.56,
          nibTilt: -nibBase,
        },
      ];

      return {
        wisps: opticalCenterWisps(rawWisps),
        cutsByWisp: [[], [{ cutterIndex: 0 }], [{ cutterIndex: 0 }]],
      };
    }

    case "taiji-trio": {
      // 太极三韵 — Exact C2 (180° point-symmetric) interlocking unison calligraphy
      // Left wisp nests into the lower-left concavity; right wisp is its exact 180° twin!
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      const halfH = 39.5;
      const amp = 14.5 * flow;

      for (let i = 0; i <= samples; i++) {
        const u = -1 + (2 * i) / samples;
        const env = Math.pow(Math.max(0, Math.cos((Math.PI * 0.5) * u)), 0.55);
        const y = 50 - u * halfH;
        const x = 50 + amp * Math.sin(Math.PI * u) * env;
        centerPts.push({ x, y });
      }

      // Left wisp rises from lower-left belly, curves smoothly inside the center's upper-left bay
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const u = -0.92 + t * 1.54; // reaches up to u = +0.62
        const lobe = Math.sin(t * Math.PI);
        const y = 50 - u * halfH;
        const x =
          50 -
          (14.5 * spread) * (0.32 + 0.68 * lobe) +
          amp * 0.65 * Math.sin(Math.PI * u) * (0.4 + 0.6 * lobe);
        leftPts.push({ x, y });
      }

      const rightBase = rotate180(leftPts).reverse();

      const rawWisps: WispRibbonSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, p0, 0),
          widthScale: 1.06,
          bellyPos: 0.5,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, p1, liftL),
          widthScale: 0.9,
          bellyPos: 0.42,
          nibTilt: nibBase,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, p2, liftR),
          widthScale: 0.9,
          bellyPos: 0.58,
          nibTilt: -nibBase,
        },
      ];

      return {
        wisps: opticalCenterWisps(rawWisps),
        cutsByWisp: [[], [{ cutterIndex: 0 }], [{ cutterIndex: 0 }]],
      };
    }

    case "euler-ribbon": {
      // 欧拉烟 — True Fresnel/Clothoid spiral S-curves (linear curvature kappa(s) = pi*s)
      const sMax = 1.05 + 0.35 * flow;
      const tiltAngle = -Math.PI * 0.28; // orient Cornu S-spiral vertically
      const scale = 33.5;

      const centerPts: Vec2[] = [];
      for (let i = 0; i <= samples; i++) {
        const s = -sMax + (2 * sMax * i) / samples;
        const f = fresnel(s);
        const r = rotatePoint({ x: f.x * scale, y: -f.y * scale }, tiltAngle);
        centerPts.push({ x: 50 + r.x, y: 50 + r.y });
      }

      // Flanking Clothoid: scaled by 1/phi^0.45 (~0.80) and shifted cleanly along the perpendicular axis
      const leftPts: Vec2[] = [];
      const sFlank = sMax * 0.84;
      const flankScale = scale * 0.82;
      const offsetX = -17.5 * spread;
      const offsetY = 5.5;

      for (let i = 0; i <= samples; i++) {
        const s = -sFlank + (2 * sFlank * i) / samples;
        const f = fresnel(s);
        const r = rotatePoint(
          { x: f.x * flankScale, y: -f.y * flankScale },
          tiltAngle - 0.1,
        );
        leftPts.push({ x: 50 + offsetX + r.x, y: 50 + offsetY + r.y });
      }

      const rightBase = rotate180(leftPts).reverse();

      const rawWisps: WispRibbonSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, p0, 0),
          widthScale: 1.04,
          bellyPos: 0.5,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, p1, liftL),
          widthScale: 0.84,
          bellyPos: 0.45,
          nibTilt: nibBase,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, p2, liftR),
          widthScale: 0.84,
          bellyPos: 0.55,
          nibTilt: -nibBase,
        },
      ];

      return {
        wisps: opticalCenterWisps(rawWisps),
        cutsByWisp: [[], [{ cutterIndex: 0 }], [{ cutterIndex: 0 }]],
      };
    }

    case "golden-plume": {
      // 黄金焰 — Symmetrical Golden-Ratio Teardrop/Flame envelope filled with 3 unison wisps
      // Peak width at 1/phi height from top; flank weights scaled by golden ratio (0.80 : 1.0 : 0.80)
      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];
      const rightPts: Vec2[] = [];

      const halfH = 39.5;
      const amp = 10.5 * flow;
      const widthBase = 24 * spread;

      const flameEnv = (u: number) => {
        // u in [-1, 1]; peaks around u = -0.24 (golden lower belly), tapers gracefully to a point at u = +1
        const a = Math.max(0, 1 + u);
        const b = Math.max(0, 1 - u);
        const raw = Math.pow(a, 0.72) * Math.pow(b, 1.18);
        return raw / 1.04;
      };

      for (let i = 0; i <= samples; i++) {
        const u = -1 + (2 * i) / samples;
        const env = flameEnv(u);
        const y = 50 - u * halfH;
        const spine = amp * Math.sin(Math.PI * u) * Math.min(1, env * 1.1);
        centerPts.push({ x: 50 + spine, y });
      }

      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const uL = -0.92 + t * 1.64; // u in [-0.92, +0.72]
        const envL = flameEnv(uL);
        const spineL = amp * Math.sin(Math.PI * uL) * Math.min(1, envL * 1.05);
        leftPts.push({
          x: 50 + spineL - widthBase * envL * 0.78,
          y: 50 - uL * halfH,
        });

        const uR = -0.84 + t * 1.66; // subtle golden stagger
        const envR = flameEnv(uR);
        const spineR = amp * Math.sin(Math.PI * uR) * Math.min(1, envR * 1.05);
        rightPts.push({
          x: 50 + spineR + widthBase * envR * 0.78,
          y: 50 - uR * halfH,
        });
      }

      const rawWisps: WispRibbonSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, p0, 0),
          widthScale: 1.08,
          bellyPos: INV_PHI * 0.62,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, p1, liftL),
          widthScale: 0.86,
          bellyPos: INV_PHI * 0.68,
          nibTilt: nibBase,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightPts, org, p2, liftR),
          widthScale: 0.86,
          bellyPos: INV_PHI * 0.68,
          nibTilt: nibBase,
        },
      ];

      return {
        wisps: opticalCenterWisps(rawWisps),
        cutsByWisp: [[], [{ cutterIndex: 0 }], [{ cutterIndex: 0 }]],
      };
    }

    case "cardioid-seal": {
      // 云印 — Three unison S-ribbons sculpted inside a perfectly balanced circular emblem
      const R = 38.5;
      const amp = 11.5 * flow;
      const sep = 17.8 * spread;

      const centerPts: Vec2[] = [];
      const leftPts: Vec2[] = [];

      for (let i = 0; i <= samples; i++) {
        const u = -0.96 + (1.92 * i) / samples;
        const y = 50 - u * R;
        const circleChord = Math.sqrt(Math.max(0, 1 - u * u));
        const x = 50 + amp * Math.sin(Math.PI * u) * Math.pow(circleChord, 0.7);
        centerPts.push({ x, y });
      }

      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const u = -0.82 + t * 1.62;
        const y = 50 - u * R;
        const chord = Math.sqrt(Math.max(0, 1 - u * u));
        const xBase = amp * Math.sin(Math.PI * u) * Math.pow(chord, 0.7);
        const x = 50 + xBase - sep * (0.24 + 0.76 * chord);
        leftPts.push({ x, y });
      }

      const rightBase = rotate180(leftPts).reverse();

      const rawWisps: WispRibbonSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(centerPts, org, p0, 0),
          widthScale: 1.12,
          bellyPos: 0.5,
          nibTilt: nibBase * 0.7,
        },
        {
          id: "left",
          points: applyOrganicDrift(leftPts, org, p1, liftL),
          widthScale: 0.94,
          bellyPos: 0.46,
          nibTilt: nibBase * 0.7,
        },
        {
          id: "right",
          points: applyOrganicDrift(rightBase, org, p2, liftR),
          widthScale: 0.94,
          bellyPos: 0.54,
          nibTilt: -nibBase * 0.7,
        },
      ];

      return {
        wisps: opticalCenterWisps(rawWisps),
        cutsByWisp: [[], [{ cutterIndex: 0 }], [{ cutterIndex: 0 }]],
      };
    }

    case "torus-braid": {
      // 双螺旋 — 3-phase (120°) harmonic helix inside a symmetrical Gaussian-cosine envelope
      // True over-under weave ordered by exact depth phase!
      const halfH = 39.5;
      const amp = 21.5 * spread;
      const freq = 1.18 * (0.75 + 0.25 * flow);

      const strand = (phaseOffset: number): Vec2[] => {
        const pts: Vec2[] = [];
        for (let i = 0; i <= samples; i++) {
          const u = -1 + (2 * i) / samples;
          const env = Math.pow(Math.max(0, Math.cos((Math.PI * 0.5) * u)), 0.78);
          const y = 50 - u * halfH;
          const x = 50 + amp * Math.sin(Math.PI * freq * u + phaseOffset) * env;
          pts.push({ x, y });
        }
        return pts;
      };

      const rawWisps: WispRibbonSpec[] = [
        {
          id: "center",
          points: applyOrganicDrift(strand(0), org, p0, 0),
          widthScale: 1.0,
          bellyPos: 0.5,
          nibTilt: nibBase,
        },
        {
          id: "left",
          points: applyOrganicDrift(strand((2 * Math.PI) / 3), org, p1, liftL),
          widthScale: 0.92,
          bellyPos: 0.48,
          nibTilt: nibBase,
        },
        {
          id: "right",
          points: applyOrganicDrift(strand((-2 * Math.PI) / 3), org, p2, liftR),
          widthScale: 0.92,
          bellyPos: 0.52,
          nibTilt: -nibBase,
        },
      ];

      // Exact cyclic over-under braid across lower (y > 50) and upper (y <= 50) halves
      const cutsByWisp: KnockoutCut[][] = [
        [
          { cutterIndex: 1, yMin: 50, yMax: 100 },
          { cutterIndex: 2, yMin: 0, yMax: 50 },
        ],
        [
          { cutterIndex: 2, yMin: 50, yMax: 100 },
          { cutterIndex: 0, yMin: 0, yMax: 50 },
        ],
        [
          { cutterIndex: 0, yMin: 50, yMax: 100 },
          { cutterIndex: 1, yMin: 0, yMax: 50 },
        ],
      ];

      return {
        wisps: opticalCenterWisps(rawWisps),
        cutsByWisp,
      };
    }
  }
}

export function renderVaporIcon(
  params: VaporIconParams,
  idPrefix?: string,
): RenderedVaporIcon {
  const { wisps: specs, cutsByWisp } = generateMathIncense(params);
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
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" fill="none" role="img" aria-label="Vapor harmonic calligraphy mark (${params.style} #${params.seed})">`,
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

/**
 * Canonical Vapor brand mark: Euler Spiral (欧拉烟 · Fresnel Clothoid, C₂ point-symmetric).
 * Single source of truth for header, favicon, READMEs, and exported brand SVGs.
 */
export const CANONICAL_VAPOR_ICON_PARAMS: VaporIconParams = {
  style: "euler-ribbon",
  seed: 7,
  flow: 1.0,
  cutout: 2.9,
  thickness: 5.2,
  spread: 1.0,
  taper: 1.2,
  organic: 0.0,
};

export const CURATED_VAPOR_PRESETS: readonly VaporIconPreset[] = [
  {
    id: "euler-ribbon",
    label: "Euler Spiral",
    chinese: "欧拉烟",
    mathBasis: "Fresnel Clothoid · Canonical",
    note: "True Clothoid curves (κ(s) ∝ s) where curvature flows linearly like a master calligrapher's wrist.",
    params: CANONICAL_VAPOR_ICON_PARAMS,
  },
  {
    id: "vesica-stream",
    label: "Vesica Stream",
    chinese: "流韵",
    mathBasis: "C₂ Vesica Piscis",
    note: "Three unison S-streamlines nested inside a symmetrical Vesica with exact 180° balance.",
    params: {
      style: "vesica-stream",
      seed: 11,
      flow: 1.0,
      cutout: 2.8,
      thickness: 5.4,
      spread: 1.0,
      taper: 1.18,
      organic: 0.0,
    },
  },
  {
    id: "taiji-trio",
    label: "Taiji Trio",
    chinese: "太极三韵",
    mathBasis: "C₂ Point Symmetry",
    note: "Unison calligraphic S-flow where left and right wisps are exact 180° rotational conjugates.",
    params: {
      style: "taiji-trio",
      seed: 17,
      flow: 1.0,
      cutout: 3.0,
      thickness: 5.3,
      spread: 1.0,
      taper: 1.22,
      organic: 0.0,
    },
  },
  {
    id: "golden-plume",
    label: "Golden Plume",
    chinese: "黄金焰",
    mathBasis: "φ Flame Envelope",
    note: "Three unison wisps sculpted inside a golden-ratio teardrop silhouette peaking at 1/φ height.",
    params: {
      style: "golden-plume",
      seed: 23,
      flow: 0.96,
      cutout: 2.8,
      thickness: 5.2,
      spread: 1.02,
      taper: 1.24,
      organic: 0.0,
    },
  },
  {
    id: "cardioid-seal",
    label: "Circular Seal",
    chinese: "云印",
    mathBasis: "Inscribed Circle",
    note: "Unison S-ribbons whose outer contour forms a poised circular seal—razor-clear at 16px.",
    params: {
      style: "cardioid-seal",
      seed: 5,
      flow: 1.0,
      cutout: 2.9,
      thickness: 5.8,
      spread: 1.0,
      taper: 1.12,
      organic: 0.0,
    },
  },
  {
    id: "torus-braid",
    label: "Harmonic Helix",
    chinese: "双螺旋",
    mathBasis: "120° 3-Phase Weave",
    note: "Three 120°-phase-locked sine strands braided with cyclic over-under knockout bridges.",
    params: {
      style: "torus-braid",
      seed: 31,
      flow: 1.0,
      cutout: 3.3,
      thickness: 4.9,
      spread: 1.0,
      taper: 1.2,
      organic: 0.0,
    },
  },
];
