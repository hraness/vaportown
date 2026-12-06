/**
 * 3D Solarpunk Metropolis & Intelligence Explosion Architecture Renderer.
 *
 * All 40 architectural milestones (`UNLOCK_IDS` slots 0..39) are compiled into
 * just 3 batched GPU meshes:
 *   1. Opaque Solarpunk Architecture (diurnal sun/moon/sky/fog/ACES via PROP_LIGHT_GLSL)
 *   2. Translucent Glass & Water (Fresnel glass shells, balustrades, aqueduct & waterfalls)
 *   3. Photonic Gold & Emissive Megastructures (additive golden-hour & astral accents)
 *
 * Each vertex carries its milestone slot (`aSlot`), growth/animation parameters
 * (`aAnim`), and local pivot (`aPivot`), so all 40 structures smoothly unfurl
 * from the island terrain and animate in the vertex shader with zero CPU
 * geometry rebuilds.
 */
import * as THREE from "three";
import { islandSurfaceY, SEA_LEVEL_Y, type QualityTier } from "./ocean-deck.js";
import { PROP_LIGHT_GLSL, type PropLightUniforms } from "./prop-lighting.js";
import { townToWorld } from "./village-site.js";

export const SINGULARITY_SLOT_COUNT = 40;

export interface SingularityArchitectureStats {
  readonly vertices: number;
  readonly triangles: number;
  readonly drawCalls: number;
}

export interface SingularityArchitectureAssembly {
  readonly group: THREE.Group;
  readonly stats: SingularityArchitectureStats;
  readonly update: (
    elapsedSec: number,
    buildWeights: readonly number[],
    nightFactor: number,
  ) => void;
  readonly dispose: () => void;
}

type Rgb = readonly [number, number, number];

/** Converts an sRGB hex color to linear reflectance calibrated to PROP_LIGHT_GLSL. */
function hexLinear(hex: number, scale = 0.62): Rgb {
  const sr = ((hex >> 16) & 0xff) / 255;
  const sg = ((hex >> 8) & 0xff) / 255;
  const sb = (hex & 0xff) / 255;
  return [
    Math.pow(sr, 2.2) * scale,
    Math.pow(sg, 2.2) * scale,
    Math.pow(sb, 2.2) * scale,
  ];
}

function shade(c: Rgb, k: number): Rgb {
  return [c[0] * k, c[1] * k, c[2] * k];
}

// Solarpunk material palette (calibrated to Vapor Town's diurnal ACES lighting)
const IVORY = hexLinear(0xebe4d5, 0.66);
const IVORY_WARM = hexLinear(0xf4ede0, 0.72);
const IVORY_SHADOW = hexLinear(0xd4cab8, 0.56);
const LIMESTONE = hexLinear(0xd8cfc0, 0.55);
const CEDAR = hexLinear(0x9b6d46, 0.58);
const TIMBER_DARK = hexLinear(0x6e4a2e, 0.52);
const TERRACOTTA = hexLinear(0xc86d4b, 0.6);
const FOLIAGE_DEEP = hexLinear(0x43784a, 0.55);
const FOLIAGE_BRIGHT = hexLinear(0x5b9452, 0.62);
const FOLIAGE_LIME = hexLinear(0x7ab05c, 0.64);
const CITRUS_GOLD = hexLinear(0xf2c94c, 0.85);
const BRONZE = hexLinear(0xc89b54, 0.68);
const BRONZE_DARK = hexLinear(0x8e6a32, 0.58);
const COPPER_PATINA = hexLinear(0x5e9c8c, 0.62);
const SOLAR_SLATE = hexLinear(0x263b4d, 0.54);
const JADE_GLAZE = hexLinear(0x4a8f74, 0.64);
const JADE_LIGHT = hexLinear(0x7dc2a2, 0.68);
const PEARL = hexLinear(0xf7f3eb, 0.78);

// Translucent & Emissive linear colors
const GLASS_TINT: Rgb = [0.58, 0.8, 0.84];
const GLASS_JADE: Rgb = [0.45, 0.84, 0.72];
const WATER_TINT: Rgb = [0.42, 0.78, 0.88];
const WATER_FOAM: Rgb = [0.85, 0.94, 0.97];
const GOLD_GLOW: Rgb = [1.0, 0.78, 0.38];
const AMBER_WARM: Rgb = [1.0, 0.66, 0.28];
const CHAMPAGNE_GLOW: Rgb = [1.0, 0.91, 0.68];
const TURQUOISE_GLOW: Rgb = [0.28, 0.92, 0.86];
const BEACON_CORE: Rgb = [1.0, 0.95, 0.82];

// ---------------------------------------------------------------------------
// Animation modes encoded in aAnim.y
// ---------------------------------------------------------------------------
const ANIM_STATIC = 0;
const ANIM_ROTOR = 1;
const ANIM_FLOAT = 2;
const ANIM_ORBIT = 3;

interface TagState {
  slot: number;
  baseY: number;
  mode: number;
  phase: number;
  pivotX: number;
  pivotY: number;
  pivotZ: number;
  alpha: number;
}

/**
 * Multi-attribute indexed mesh builder for batched singularity geometry.
 * Tracks per-vertex milestone slot, growth baseY, motion mode, pivot, and alpha.
 */
class TaggedMeshBuilder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly slots: number[] = [];
  private readonly anims: number[] = [];
  private readonly pivots: number[] = [];
  private readonly alphas: number[] = [];
  private readonly indices: number[] = [];

  private tag: TagState = {
    slot: 0,
    baseY: SEA_LEVEL_Y,
    mode: ANIM_STATIC,
    phase: 0,
    pivotX: 0,
    pivotY: 0,
    pivotZ: 0,
    alpha: 1,
  };

  setTag(
    slot: number,
    baseY: number,
    pivotX: number,
    pivotY: number,
    pivotZ: number,
    mode = ANIM_STATIC,
    phase = 0,
    alpha = 1,
  ): void {
    this.tag.slot = slot;
    this.tag.baseY = baseY;
    this.tag.pivotX = pivotX;
    this.tag.pivotY = pivotY;
    this.tag.pivotZ = pivotZ;
    this.tag.mode = mode;
    this.tag.phase = phase;
    this.tag.alpha = alpha;
  }

  vertex(x: number, y: number, z: number, color: Rgb, alphaOverride?: number): number {
    const t = this.tag;
    this.positions.push(x, y, z);
    this.colors.push(color[0], color[1], color[2]);
    this.slots.push(t.slot);
    this.anims.push(t.baseY, t.mode, t.phase);
    this.pivots.push(t.pivotX, t.pivotY, t.pivotZ);
    this.alphas.push(alphaOverride ?? t.alpha);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  /** Axis-aligned or Y-rotated box, optionally tapered toward the top. */
  box(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    color: Rgb,
    topScaleX = 1,
    topScaleZ = 1,
    rotY = 0,
  ): void {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const faces: ReadonlyArray<readonly [number, number, number][]> = [
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
      [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
      [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    ];
    for (const face of faces) {
      const ids = face.map(([dx, dy, dz]) => {
        const lx = dx! * hx * (dy! > 0 ? topScaleX : 1);
        const ly = dy! * hy;
        const lz = dz! * hz * (dy! > 0 ? topScaleZ : 1);
        const wx = cx + lx * cos + lz * sin;
        const wz = cz - lx * sin + lz * cos;
        return this.vertex(wx, cy + ly, wz, color);
      });
      this.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
    }
  }

  /** Tapered cylinder or frustum along Y. */
  cylinder(
    cx: number,
    y0: number,
    cz: number,
    rBottom: number,
    rTop: number,
    height: number,
    segs: number,
    color: Rgb,
    capBottom = true,
    capTop = true,
    twist = 0,
  ): void {
    const y1 = y0 + height;
    const bot: number[] = [];
    const top: number[] = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = a0 + twist;
      bot.push(this.vertex(cx + Math.cos(a0) * rBottom, y0, cz + Math.sin(a0) * rBottom, color));
      top.push(this.vertex(cx + Math.cos(a1) * rTop, y1, cz + Math.sin(a1) * rTop, color));
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      this.quad(bot[i]!, bot[n]!, top[n]!, top[i]!);
    }
    if (capTop && rTop > 0.001) {
      const cTop = this.vertex(cx, y1, cz, shade(color, 1.04));
      for (let i = 0; i < segs; i++) {
        const n = (i + 1) % segs;
        this.triangle(top[i]!, top[n]!, cTop);
      }
    }
    if (capBottom && rBottom > 0.001) {
      const cBot = this.vertex(cx, y0, cz, shade(color, 0.85));
      for (let i = 0; i < segs; i++) {
        const n = (i + 1) % segs;
        this.triangle(bot[n]!, bot[i]!, cBot);
      }
    }
  }

  /** Ellipsoidal dome or hemisphere. */
  dome(
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    segsU: number,
    segsV: number,
    color: Rgb,
    phiStart = 0,
    phiEnd = Math.PI * 0.5,
  ): void {
    const rings: number[][] = [];
    for (let v = 0; v <= segsV; v++) {
      const phi = phiStart + (v / segsV) * (phiEnd - phiStart);
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);
      const ring: number[] = [];
      for (let u = 0; u < segsU; u++) {
        const theta = (u / segsU) * Math.PI * 2;
        ring.push(
          this.vertex(
            cx + Math.cos(theta) * sp * rx,
            cy + cp * ry,
            cz + Math.sin(theta) * sp * rz,
            color,
          ),
        );
      }
      rings.push(ring);
    }
    for (let v = 0; v < segsV; v++) {
      const r0 = rings[v]!;
      const r1 = rings[v + 1]!;
      for (let u = 0; u < segsU; u++) {
        const un = (u + 1) % segsU;
        this.quad(r0[u]!, r1[u]!, r1[un]!, r0[un]!);
      }
    }
  }

  /** Torus or partial ring arc, optionally tilted around X and Z. */
  torus(
    cx: number,
    cy: number,
    cz: number,
    majorR: number,
    minorR: number,
    segsU: number,
    segsV: number,
    color: Rgb,
    tiltX = 0,
    tiltZ = 0,
    arcStart = 0,
    arcEnd = Math.PI * 2,
  ): void {
    const closed = Math.abs(arcEnd - arcStart - Math.PI * 2) < 0.001;
    const countU = closed ? segsU : segsU + 1;
    const cX = Math.cos(tiltX);
    const sX = Math.sin(tiltX);
    const cZ = Math.cos(tiltZ);
    const sZ = Math.sin(tiltZ);

    const rings: number[][] = [];
    for (let i = 0; i < countU; i++) {
      const u = arcStart + (i / segsU) * (arcEnd - arcStart);
      const cu = Math.cos(u);
      const su = Math.sin(u);
      const ring: number[] = [];
      for (let j = 0; j < segsV; j++) {
        const v = (j / segsV) * Math.PI * 2;
        const cv = Math.cos(v);
        const sv = Math.sin(v);
        const r = majorR + minorR * cv;
        let lx = r * cu;
        let ly = minorR * sv;
        let lz = r * su;
        // Tilt X
        const y1 = ly * cX - lz * sX;
        const z1 = ly * sX + lz * cX;
        ly = y1;
        lz = z1;
        // Tilt Z
        const x2 = lx * cZ - ly * sZ;
        const y2 = lx * sZ + ly * cZ;
        lx = x2;
        ly = y2;
        ring.push(this.vertex(cx + lx, cy + ly, cz + lz, color));
      }
      rings.push(ring);
    }
    const maxI = closed ? segsU : segsU;
    for (let i = 0; i < maxI; i++) {
      const next = closed ? (i + 1) % segsU : i + 1;
      const r0 = rings[i]!;
      const r1 = rings[next]!;
      for (let j = 0; j < segsV; j++) {
        const jn = (j + 1) % segsV;
        this.quad(r0[j]!, r1[j]!, r1[jn]!, r0[jn]!);
      }
    }
  }

  /** Extruded tube along a 3D polyline. */
  tube(
    pts: ReadonlyArray<readonly [number, number, number]>,
    rStart: number,
    rEnd: number,
    radialSegs: number,
    color: Rgb,
  ): void {
    if (pts.length < 2) return;
    const rings: number[][] = [];
    const up = new THREE.Vector3(0, 1, 0);
    const altUp = new THREE.Vector3(1, 0, 0);
    const tangent = new THREE.Vector3();
    const right = new THREE.Vector3();
    const normal = new THREE.Vector3();

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const prev = pts[Math.max(0, i - 1)]!;
      const next = pts[Math.min(pts.length - 1, i + 1)]!;
      tangent.set(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]).normalize();
      const ref = Math.abs(tangent.y) > 0.94 ? altUp : up;
      right.crossVectors(tangent, ref).normalize();
      normal.crossVectors(right, tangent).normalize();
      const t = i / (pts.length - 1);
      const rad = rStart + (rEnd - rStart) * t;
      const ring: number[] = [];
      for (let j = 0; j < radialSegs; j++) {
        const a = (j / radialSegs) * Math.PI * 2;
        const ca = Math.cos(a) * rad;
        const sa = Math.sin(a) * rad;
        ring.push(
          this.vertex(
            p[0] + right.x * ca + normal.x * sa,
            p[1] + right.y * ca + normal.y * sa,
            p[2] + right.z * ca + normal.z * sa,
            color,
          ),
        );
      }
      rings.push(ring);
    }
    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i]!;
      const r1 = rings[i + 1]!;
      for (let j = 0; j < radialSegs; j++) {
        const jn = (j + 1) % radialSegs;
        this.quad(r0[j]!, r1[j]!, r1[jn]!, r0[jn]!);
      }
    }
  }

  /** Sweeping arched bridge or viaduct span between two 3D points. */
  archSpan(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    lift: number,
    width: number,
    thickness: number,
    segs: number,
    color: Rgb,
  ): void {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const len = Math.hypot(dx, dz) || 1;
    const rx = (-dz / len) * (width * 0.5);
    const rz = (dx / len) * (width * 0.5);

    const topL: number[] = [];
    const topR: number[] = [];
    const botL: number[] = [];
    const botR: number[] = [];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const px = x0 + dx * t;
      const pz = z0 + dz * t;
      const arch = Math.sin(t * Math.PI) * lift;
      const py = y0 + (y1 - y0) * t + arch;
      topL.push(this.vertex(px - rx, py, pz - rz, color));
      topR.push(this.vertex(px + rx, py, pz + rz, color));
      botL.push(this.vertex(px - rx, py - thickness, pz - rz, shade(color, 0.85)));
      botR.push(this.vertex(px + rx, py - thickness, pz + rz, shade(color, 0.85)));
    }
    for (let i = 0; i < segs; i++) {
      this.quad(topL[i]!, topR[i]!, topR[i + 1]!, topL[i + 1]!);
      this.quad(botR[i]!, botL[i]!, botL[i + 1]!, botR[i + 1]!);
      this.quad(botL[i]!, topL[i]!, topL[i + 1]!, botL[i + 1]!);
      this.quad(topR[i]!, botR[i]!, botR[i + 1]!, topR[i + 1]!);
    }
  }

  /** Curved flat ribbon along a 3D spine with explicit lateral vector. */
  ribbon(
    pts: ReadonlyArray<readonly [number, number, number]>,
    sideDir: readonly [number, number, number],
    halfWidthStart: number,
    halfWidthEnd: number,
    color: Rgb,
    alphaStart = 1,
    alphaEnd = 1,
  ): void {
    if (pts.length < 2) return;
    const leftIds: number[] = [];
    const rightIds: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!;
      const t = i / (pts.length - 1);
      const hw = halfWidthStart + (halfWidthEnd - halfWidthStart) * t;
      const al = (alphaStart + (alphaEnd - alphaStart) * t) * this.tag.alpha;
      leftIds.push(
        this.vertex(p[0] - sideDir[0] * hw, p[1] - sideDir[1] * hw, p[2] - sideDir[2] * hw, color, al),
      );
      rightIds.push(
        this.vertex(p[0] + sideDir[0] * hw, p[1] + sideDir[1] * hw, p[2] + sideDir[2] * hw, color, al),
      );
    }
    for (let i = 0; i < pts.length - 1; i++) {
      this.quad(leftIds[i]!, rightIds[i]!, rightIds[i + 1]!, leftIds[i + 1]!);
    }
  }

  /** Lush tiered solarpunk tree canopy cluster. */
  treeCluster(cx: number, y: number, cz: number, radius: number, height: number, color: Rgb): void {
    this.cylinder(cx, y - 0.3, cz, radius * 0.16, radius * 0.1, height * 0.45, 5, TIMBER_DARK, false, false);
    this.dome(cx, y + height * 0.36, cz, radius, height * 0.42, radius, 7, 3, color, 0, Math.PI * 0.72);
    this.dome(
      cx + radius * 0.28,
      y + height * 0.56,
      cz - radius * 0.18,
      radius * 0.68,
      height * 0.34,
      radius * 0.68,
      6,
      3,
      shade(color, 1.12),
      0,
      Math.PI * 0.7,
    );
  }

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  get triangleCount(): number {
    return this.indices.length / 3;
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute("aSlot", new THREE.Float32BufferAttribute(this.slots, 1));
    geo.setAttribute("aAnim", new THREE.Float32BufferAttribute(this.anims, 3));
    geo.setAttribute("aPivot", new THREE.Float32BufferAttribute(this.pivots, 3));
    geo.setAttribute("aAlpha", new THREE.Float32BufferAttribute(this.alphas, 1));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    return geo;
  }
}

// ---------------------------------------------------------------------------
// Shared Vertex Shader with Per-Slot Unfurl + Motion Modes
// ---------------------------------------------------------------------------

const ARCH_VERT_COMMON = /* glsl */ `
attribute vec3 color;
attribute float aSlot;
attribute vec3 aAnim;
attribute vec3 aPivot;
attribute float aAlpha;

uniform float uBuild[${SINGULARITY_SLOT_COUNT}];
uniform float uTime;

varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vAlpha;
varying float vPhase;
varying float vBuild;

void main() {
  int slot = clamp(int(aSlot + 0.5), 0, ${SINGULARITY_SLOT_COUNT - 1});
  float w = uBuild[slot];
  if (w <= 0.001) {
    gl_Position = vec4(0.0, -9999.0, 0.0, 1.0);
    vColor = vec3(0.0);
    vNormal = vec3(0.0, 1.0, 0.0);
    vWorldPos = vec3(0.0);
    vAlpha = 0.0;
    vPhase = 0.0;
    vBuild = 0.0;
    return;
  }

  float ease = 1.0 - pow(1.0 - clamp(w, 0.0, 1.0), 3.0);
  vec3 p = position;
  vec3 n = normal;

  float mode = aAnim.y;
  float phase = aAnim.z;
  if (mode > 0.5 && mode < 1.5) {
    // Wind-harp harmonic rotor rotation around local hub pivot
    float ang = uTime * 2.35 + phase;
    float c = cos(ang);
    float s = sin(ang);
    vec3 rel = p - aPivot;
    p = aPivot + vec3(rel.x * c - rel.y * s, rel.x * s + rel.y * c, rel.z);
    n = vec3(n.x * c - n.y * s, n.x * s + n.y * c, n.z);
  } else if (mode >= 1.5 && mode < 2.5) {
    // Gentle buoyant vertical bobbing
    float bob = sin(uTime * 0.8 + phase) * 1.15;
    p.y += bob;
  } else if (mode >= 2.5) {
    // Slow majestic orbital rotation around Y axis through aPivot
    float ang = uTime * 0.042 + phase;
    float c = cos(ang);
    float s = sin(ang);
    vec3 rel = p - aPivot;
    p = aPivot + vec3(rel.x * c + rel.z * s, rel.y, -rel.x * s + rel.z * c);
    n = vec3(n.x * c + n.z * s, n.y, -n.x * s + n.z * c);
  }

  // Smooth architectural unfurl from baseY around pivot XZ
  float baseY = aAnim.x;
  float xzScale = mix(0.24, 1.0, ease);
  p.x = aPivot.x + (p.x - aPivot.x) * xzScale;
  p.z = aPivot.z + (p.z - aPivot.z) * xzScale;
  p.y = baseY + (p.y - baseY) * ease;

  vColor = color;
  vNormal = normalize(mat3(modelMatrix) * n);
  vec4 worldPos = modelMatrix * vec4(p, 1.0);
  vWorldPos = worldPos.xyz;
  vAlpha = aAlpha * smoothstep(0.0, 0.22, w);
  vPhase = phase;
  vBuild = ease;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const OPAQUE_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vAlpha;
varying float vPhase;
varying float vBuild;

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uKeyDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndl = max(dot(N, L), 0.0);
  vec3 lit = vColor * (propKeyRadiance() * ndl + propSkyFill(N));

  // Subtle sunlit sheen on bronze, solar panels, and ivory ribs
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 36.0);
  lit += propKeyRadiance() * spec * 0.14;

  // Warm 2700K architectural ambient bounce at dusk/night
  float warmGlow = uNight * 0.085 * (0.4 + 0.6 * clamp(1.0 - abs(N.y), 0.0, 1.0));
  lit += vColor * vec3(1.15, 0.82, 0.45) * warmGlow;

  gl_FragColor = propFinish(lit, vWorldPos);
}
`;

const GLASS_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vAlpha;
varying float vPhase;
varying float vBuild;

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uKeyDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 64.0);
  float ndl = max(dot(N, L), 0.0);

  vec3 base = vColor * (propKeyRadiance() * (0.3 + 0.7 * ndl) + propSkyFill(N) * 1.15);
  vec3 lit = base + propKeyRadiance() * spec * 0.75 + uSkyAmbient * fresnel * 0.55;
  // Subtle warm interior bounce through conservatory glass at night
  lit += vec3(1.0, 0.76, 0.42) * uNight * 0.16;

  vec4 finished = propFinish(lit, vWorldPos);
  float alpha = clamp(vAlpha * (0.62 + 0.38 * fresnel + 0.22 * spec), 0.04, 0.92);
  gl_FragColor = vec4(finished.rgb, alpha);
}
`;

const EMISSIVE_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vAlpha;
varying float vPhase;
varying float vBuild;

void main() {
  float pulse = 0.86 + 0.14 * sin(uTime * 1.7 + vPhase * 2.3);
  float boost = (0.72 + 0.48 * uNight + 0.28 * uGolden) * pulse;
  float dist = length(cameraPosition - vWorldPos);
  float farAtten = 1.0 - smoothstep(460.0, 1150.0, dist) * 0.45;
  vec3 col = vColor * boost * vAlpha * farAtten;
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Main Metropolis Builder
// ---------------------------------------------------------------------------

export function buildSingularityArchitecture(
  lightUniforms: PropLightUniforms,
  qualityTier: QualityTier,
): SingularityArchitectureAssembly {
  const high = qualityTier === "high";
  const seg = (hi: number, lo: number): number => (high ? hi : lo);

  const opaque = new TaggedMeshBuilder();
  const glass = new TaggedMeshBuilder();
  const emissive = new TaggedMeshBuilder();

  const groundY = (x: number, z: number): number => islandSurfaceY(0, x, z, qualityTier);
  const atUV = (u: number, v: number): { x: number; z: number; y: number } => {
    const [x, z] = townToWorld(u, v);
    return { x, z, y: groundY(x, z) };
  };

  // Helper to record eco-tower tops for slots 11, 12, 15, 34
  interface TowerAnchor {
    readonly x: number;
    readonly z: number;
    readonly baseY: number;
    readonly topY: number;
    readonly radius: number;
  }

  // -------------------------------------------------------------------------
  // SLOT 0: wooden_pier — Extended cedar timber pier + mooring bollards
  // -------------------------------------------------------------------------
  {
    const [px, pz] = townToWorld(34, -24);
    const py = SEA_LEVEL_Y + 0.75;
    opaque.setTag(0, SEA_LEVEL_Y - 2, px, py, pz);
    // Main cedar deck extending seaward along -V
    const [endX, endZ] = townToWorld(34, -36);
    const midX = (px + endX) * 0.5;
    const midZ = (pz + endZ) * 0.5;
    opaque.box(midX, py, midZ, 3.2, 0.42, 13.0, CEDAR, 1, 1, 0.375);
    // Cross-head T-dock at the seaward tip
    opaque.box(endX, py, endZ, 7.6, 0.42, 2.6, CEDAR, 1, 1, 0.375);
    // Timber pilings sunk into the seabed + bronze mooring bollards
    for (let i = 0; i <= 4; i++) {
      const t = i / 4;
      const sx = px + (endX - px) * t;
      const sz = pz + (endZ - pz) * t;
      for (const side of [-1.25, 1.25]) {
        const bx = sx + side * Math.cos(0.375);
        const bz = sz + side * Math.sin(0.375);
        opaque.cylinder(bx, SEA_LEVEL_Y - 4.2, bz, 0.24, 0.22, 5.5, 6, TIMBER_DARK);
        if (i === 2 || i === 4) {
          opaque.cylinder(bx, py + 0.2, bz, 0.22, 0.26, 0.7, 6, BRONZE);
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 1: starter_cottages — 4 passive-solar cedar & limestone cottages
  // -------------------------------------------------------------------------
  const cottageCoords: ReadonlyArray<readonly [number, number, number]> = [
    [36, 12, 0.3],
    [43, 18, 0.5],
    [46, 7, 0.2],
    [39, 26, 0.45],
  ];
  for (let i = 0; i < cottageCoords.length; i++) {
    const [u, v, rot] = cottageCoords[i]!;
    const p = atUV(u, v);
    opaque.setTag(1, p.y - 3, p.x, p.y, p.z, ANIM_STATIC, i * 0.4);
    // Sunken stone plinth
    opaque.box(p.x, p.y - 1.2, p.z, 5.4, 3.4, 4.4, LIMESTONE, 0.96, 0.96, rot);
    // Warm limestone walls + cedar upper gable
    opaque.box(p.x, p.y + 1.8, p.z, 4.8, 2.8, 3.8, IVORY, 1, 1, rot);
    opaque.box(p.x, p.y + 3.6, p.z, 5.3, 1.35, 4.3, TERRACOTTA, 0.42, 0.88, rot);
    // Sun porch canopy
    opaque.box(p.x, p.y + 1.1, p.z, 5.6, 0.25, 4.8, CEDAR, 1, 1, rot);
  }

  // -------------------------------------------------------------------------
  // SLOT 2: solar_shingles — Angled photovoltaic roof arrays + lantern posts
  // -------------------------------------------------------------------------
  for (let i = 0; i < cottageCoords.length; i++) {
    const [u, v, rot] = cottageCoords[i]!;
    const p = atUV(u, v);
    opaque.setTag(2, p.y, p.x, p.y + 3.8, p.z);
    opaque.box(p.x, p.y + 4.35, p.z, 4.1, 0.22, 2.6, SOLAR_SLATE, 0.85, 0.85, rot);
    opaque.box(p.x, p.y + 4.46, p.z, 4.2, 0.08, 0.22, BRONZE, 1, 1, rot);
    // Evening lantern post beside each cottage
    const lx = p.x - 3.0;
    const lz = p.z + 1.8;
    const ly = groundY(lx, lz);
    opaque.setTag(2, ly - 1, lx, ly, lz);
    opaque.cylinder(lx, ly - 1.0, lz, 0.14, 0.1, 3.6, 5, BRONZE_DARK);
    emissive.setTag(2, ly, lx, ly + 2.7, lz, ANIM_STATIC, i * 1.1, 0.85);
    emissive.dome(lx, ly + 2.65, lz, 0.42, 0.48, 0.42, 6, 4, AMBER_WARM, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 3: coastal_lighthouse — Sunlit limestone harbor beacon on east point
  // -------------------------------------------------------------------------
  {
    const p = atUV(54, -18);
    const baseY = Math.max(p.y, SEA_LEVEL_Y + 0.5);
    opaque.setTag(3, baseY - 3.5, p.x, baseY, p.z);
    // Octagonal plinth + slender tapered limestone shaft
    opaque.cylinder(p.x, baseY - 3.5, p.z, 3.4, 2.8, 4.5, 8, LIMESTONE);
    opaque.cylinder(p.x, baseY + 1.0, p.z, 2.4, 1.45, 13.5, 8, IVORY_WARM);
    // Gallery ring & copper-patina dome
    opaque.cylinder(p.x, baseY + 14.3, p.z, 2.25, 2.15, 0.75, 10, BRONZE);
    opaque.dome(p.x, baseY + 17.2, p.z, 1.55, 1.6, 1.55, 10, 5, COPPER_PATINA);
    opaque.cylinder(p.x, baseY + 18.6, p.z, 0.14, 0.05, 1.6, 5, BRONZE);
    // Lantern glass & warm golden beacon core
    glass.setTag(3, baseY, p.x, baseY + 15.8, p.z, ANIM_STATIC, 0, 0.55);
    glass.cylinder(p.x, baseY + 15.0, p.z, 1.35, 1.35, 2.2, 8, GLASS_TINT, false, false);
    emissive.setTag(3, baseY, p.x, baseY + 16.1, p.z, ANIM_STATIC, 0.6, 0.95);
    emissive.dome(p.x, baseY + 16.0, p.z, 1.05, 1.1, 1.05, 8, 5, GOLD_GLOW, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 4: citrus_groves — Terraced lemon orchards with golden fruit dots
  // -------------------------------------------------------------------------
  {
    const terraceRows: ReadonlyArray<readonly [number, number, number]> = [
      [-42, 8, 5],
      [-38, 15, 5],
      [-33, 21, 4],
    ];
    for (let r = 0; r < terraceRows.length; r++) {
      const [uStart, vRow, count] = terraceRows[r]!;
      const pMid = atUV(uStart + count * 1.9, vRow);
      opaque.setTag(4, pMid.y - 3, pMid.x, pMid.y, pMid.z);
      // Limestone garden terrace wall
      opaque.box(pMid.x, pMid.y - 1.2, pMid.z, count * 4.4, 3.0, 1.4, LIMESTONE, 0.95, 0.95, 0.375);
      for (let i = 0; i < count; i++) {
        const tp = atUV(uStart + i * 3.8, vRow + 1.2);
        opaque.setTag(4, tp.y - 1.5, tp.x, tp.y, tp.z);
        opaque.treeCluster(tp.x, tp.y, tp.z, 1.75, 3.4, i % 2 === 0 ? FOLIAGE_BRIGHT : FOLIAGE_DEEP);
        // Warm golden lemon dots on canopy
        opaque.dome(tp.x + 0.7, tp.y + 2.1, tp.z + 0.5, 0.34, 0.34, 0.34, 5, 3, CITRUS_GOLD, 0, Math.PI);
        opaque.dome(tp.x - 0.6, tp.y + 2.4, tp.z - 0.4, 0.3, 0.3, 0.3, 5, 3, CITRUS_GOLD, 0, Math.PI);
      }
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 5: stone_breakwater — Sweeping curved limestone harbor breakwater
  // -------------------------------------------------------------------------
  {
    const bwPts: [number, number, number][] = [];
    const bwSegs = seg(16, 10);
    for (let i = 0; i <= bwSegs; i++) {
      const t = i / bwSegs;
      const u = 18 + t * 44;
      const v = -39 + Math.sin(t * Math.PI) * -9 + t * 11;
      const [x, z] = townToWorld(u, v);
      bwPts.push([x, SEA_LEVEL_Y + 0.85, z]);
    }
    const mid = bwPts[Math.floor(bwPts.length / 2)]!;
    opaque.setTag(5, SEA_LEVEL_Y - 4.5, mid[0], SEA_LEVEL_Y, mid[2]);
    // Heavy armor stone base + flat ivory promenade cap
    for (let i = 0; i < bwPts.length - 1; i++) {
      const a = bwPts[i]!;
      const b = bwPts[i + 1]!;
      const mx = (a[0] + b[0]) * 0.5;
      const mz = (a[2] + b[2]) * 0.5;
      const len = Math.hypot(b[0] - a[0], b[2] - a[2]) + 0.6;
      const ang = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
      opaque.box(mx, SEA_LEVEL_Y - 1.2, mz, len, 4.4, 4.2, LIMESTONE, 0.68, 0.68, ang);
      opaque.box(mx, SEA_LEVEL_Y + 1.15, mz, len, 0.45, 2.4, IVORY_SHADOW, 1, 1, ang);
    }
    // Seaward end beacon bollard
    const tip = bwPts[0]!;
    opaque.cylinder(tip[0], SEA_LEVEL_Y + 1.1, tip[2], 0.9, 0.7, 2.4, 7, IVORY);
    emissive.setTag(5, SEA_LEVEL_Y, tip[0], SEA_LEVEL_Y + 3.6, tip[2], ANIM_STATIC, 1.2, 0.9);
    emissive.dome(tip[0], SEA_LEVEL_Y + 3.6, tip[2], 0.55, 0.55, 0.55, 6, 4, GOLD_GLOW, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 6: harbor_shipyard — Boatbuilding slips + gantry cranes at quay
  // -------------------------------------------------------------------------
  {
    const p = atUV(45, -21);
    const y0 = Math.max(p.y, SEA_LEVEL_Y + 0.4);
    opaque.setTag(6, y0 - 3, p.x, y0, p.z);
    // Boatbuilding timber shed
    opaque.box(p.x, y0 + 2.2, p.z, 8.6, 4.8, 5.4, CEDAR, 0.96, 0.96, 0.375);
    opaque.box(p.x, y0 + 5.1, p.z, 9.4, 1.3, 6.2, TERRACOTTA, 0.55, 0.92, 0.375);
    // Two bronze/steel gantry cranes flanking the slipway
    for (const du of [-5.2, 5.2]) {
      const [gx, gz] = townToWorld(45 + du, -25);
      opaque.box(gx, SEA_LEVEL_Y + 4.2, gz, 0.9, 9.2, 0.9, BRONZE_DARK, 0.75, 0.75, 0.375);
      opaque.box(gx - 1.2, SEA_LEVEL_Y + 8.6, gz + 2.2, 1.1, 0.8, 7.6, BRONZE, 1, 1, 0.375);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 7: sailboats_fleet — Moored masts & harbor channel buoys
  // -------------------------------------------------------------------------
  {
    const moorings: ReadonlyArray<readonly [number, number]> = [
      [28, -30],
      [36, -32],
      [42, -31],
      [48, -28],
    ];
    for (let i = 0; i < moorings.length; i++) {
      const [u, v] = moorings[i]!;
      const [mx, mz] = townToWorld(u, v);
      opaque.setTag(7, SEA_LEVEL_Y - 1, mx, SEA_LEVEL_Y, mz, ANIM_FLOAT, i * 1.4);
      // Sleek moored hull + tall mast
      opaque.box(mx, SEA_LEVEL_Y + 0.2, mz, 1.4, 0.7, 3.8, IVORY_WARM, 0.7, 0.65, 0.4 + i * 0.2);
      opaque.cylinder(mx, SEA_LEVEL_Y + 0.5, mz, 0.09, 0.05, 5.6, 5, CEDAR);
      opaque.box(mx, SEA_LEVEL_Y + 1.8, mz, 0.14, 0.18, 2.4, IVORY, 1, 1, 0.4 + i * 0.2);
    }
    // Harbor buoys
    for (let i = 0; i < 4; i++) {
      const [bx, bz] = townToWorld(18 + i * 9, -35 - (i % 2) * 3);
      opaque.setTag(7, SEA_LEVEL_Y - 1, bx, SEA_LEVEL_Y, bz);
      opaque.cylinder(bx, SEA_LEVEL_Y - 0.4, bz, 0.45, 0.35, 1.3, 6, TERRACOTTA);
      emissive.setTag(7, SEA_LEVEL_Y, bx, SEA_LEVEL_Y + 1.0, bz, ANIM_STATIC, i * 0.8, 0.8);
      emissive.dome(bx, SEA_LEVEL_Y + 1.0, bz, 0.28, 0.28, 0.28, 5, 3, TURQUOISE_GLOW, 0, Math.PI);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 8: ridge_wind_harps — 6 tall harmonic wind-harps along upper ridge
  // -------------------------------------------------------------------------
  {
    const harpCoords: ReadonlyArray<readonly [number, number]> = [
      [-42, 60],
      [-24, 64],
      [-8, 67],
      [10, 67],
      [28, 63],
      [45, 58],
    ];
    for (let i = 0; i < harpCoords.length; i++) {
      const [u, v] = harpCoords[i]!;
      const p = atUV(u, v);
      const towerH = 16.5 + (i % 2) * 2.5;
      const hubY = p.y + towerH;
      opaque.setTag(8, p.y - 3, p.x, p.y, p.z);
      opaque.cylinder(p.x, p.y - 3.0, p.z, 1.15, 0.42, towerH + 3.0, 7, IVORY_WARM);
      opaque.dome(p.x, hubY, p.z, 0.72, 0.72, 0.95, 7, 5, BRONZE, 0, Math.PI);
      // 3 spinning blades (ANIM_ROTOR around hub pivot)
      opaque.setTag(8, p.y - 3, p.x, hubY, p.z, ANIM_ROTOR, i * 1.05);
      for (let b = 0; b < 3; b++) {
        const a = (b / 3) * Math.PI * 2;
        const bx = p.x + Math.cos(a) * 3.1;
        const by = hubY + Math.sin(a) * 3.1;
        opaque.tube(
          [
            [p.x, hubY, p.z + 0.55],
            [bx, by, p.z + 0.65],
            [p.x + Math.cos(a) * 6.0, hubY + Math.sin(a) * 6.0, p.z + 0.6],
          ],
          0.34,
          0.08,
          4,
          PEARL,
        );
      }
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 9: hillside_aqueduct — Multi-arched Roman-grade limestone aqueduct
  // -------------------------------------------------------------------------
  {
    const aqPiers = 9;
    const aqPoints: [number, number, number][] = [];
    for (let i = 0; i <= aqPiers; i++) {
      const t = i / aqPiers;
      const u = -46 + t * 82;
      const v = 37 - Math.sin(t * Math.PI) * 5;
      const p = atUV(u, v);
      const deckY = Math.max(p.y + 6.5, SEA_LEVEL_Y + 26.5);
      aqPoints.push([p.x, deckY, p.z]);
    }
    const midAq = aqPoints[4]!;
    opaque.setTag(9, midAq[1] - 12, midAq[0], midAq[1] - 8, midAq[2]);
    for (let i = 0; i < aqPoints.length; i++) {
      const pt = aqPoints[i]!;
      const gy = groundY(pt[0], pt[2]);
      const pierH = pt[1] - (gy - 3.5);
      if (pierH > 1) {
        opaque.box(pt[0], gy - 3.5 + pierH * 0.5, pt[2], 1.7, pierH, 1.9, LIMESTONE, 0.85, 0.85, 0.375);
      }
      if (i < aqPoints.length - 1) {
        const nxt = aqPoints[i + 1]!;
        opaque.archSpan(pt[0], pt[1], pt[2], nxt[0], nxt[1], nxt[2], 1.8, 2.2, 1.25, 6, IVORY);
        glass.setTag(9, gy, (pt[0] + nxt[0]) * 0.5, pt[1], (pt[2] + nxt[2]) * 0.5, ANIM_STATIC, 0, 0.65);
        glass.archSpan(pt[0], pt[1] + 0.22, pt[2], nxt[0], nxt[1] + 0.22, nxt[2], 1.8, 1.25, 0.25, 5, WATER_TINT);
      }
    }
    // Plaza mist fountain at (-20, 26)
    const fp = atUV(-20, 26);
    opaque.setTag(9, fp.y - 2.5, fp.x, fp.y, fp.z);
    opaque.cylinder(fp.x, fp.y - 2.5, fp.z, 3.8, 3.6, 3.2, 10, IVORY);
    opaque.cylinder(fp.x, fp.y + 0.7, fp.z, 1.1, 0.6, 2.6, 8, LIMESTONE);
    glass.setTag(9, fp.y, fp.x, fp.y + 1.5, fp.z, ANIM_STATIC, 0, 0.58);
    glass.cylinder(fp.x, fp.y + 0.72, fp.z, 3.2, 3.2, 0.2, 10, WATER_TINT);
    glass.dome(fp.x, fp.y + 2.8, fp.z, 1.4, 2.2, 1.4, 8, 4, WATER_FOAM);
  }

  // -------------------------------------------------------------------------
  // SLOT 10: hydrofoil_fleet — Curved hydrofoil docking pier & charging arches
  // -------------------------------------------------------------------------
  {
    const [hx, hz] = townToWorld(22, -28);
    const py = SEA_LEVEL_Y + 0.8;
    opaque.setTag(10, SEA_LEVEL_Y - 2.5, hx, py, hz);
    const dockPts: [number, number, number][] = [];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      const [x, z] = townToWorld(22 - t * 6, -28 - t * 14);
      dockPts.push([x, py, z]);
    }
    opaque.tube(dockPts, 1.15, 0.95, 6, IVORY_WARM);
    for (let i = 1; i <= 5; i += 2) {
      const pt = dockPts[i]!;
      opaque.torus(pt[0], py + 0.2, pt[2], 2.4, 0.22, 12, 6, BRONZE, Math.PI * 0.5, 0, 0, Math.PI);
      emissive.setTag(10, SEA_LEVEL_Y, pt[0], py + 2.4, pt[2], ANIM_STATIC, i * 0.7, 0.85);
      emissive.torus(pt[0], py + 0.2, pt[2], 2.15, 0.1, 10, 4, TURQUOISE_GLOW, Math.PI * 0.5, 0, 0, Math.PI);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 11: eco_towers_1 — 5 stepped terraced Soleri eco-towers
  // -------------------------------------------------------------------------
  const ecoTowerSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-38, 34, 22, 4.4],
    [-22, 42, 26, 4.8],
    [28, 40, 28, 5.0],
    [44, 30, 21, 4.3],
    [54, 16, 18, 4.0],
  ];
  const ecoAnchors: TowerAnchor[] = [];
  for (let i = 0; i < ecoTowerSpecs.length; i++) {
    const [u, v, height, rad] = ecoTowerSpecs[i]!;
    const p = atUV(u, v);
    ecoAnchors.push({ x: p.x, z: p.z, baseY: p.y, topY: p.y + height, radius: rad });
    opaque.setTag(11, p.y - 3.5, p.x, p.y, p.z, ANIM_STATIC, i * 0.45);
    // Sunken plinth
    opaque.cylinder(p.x, p.y - 4.0, p.z, rad * 1.18, rad * 1.05, 5.2, seg(10, 8), LIMESTONE);
    // 4 stepped terraced stories with cantilevered ivory slabs & cedar cores
    const tiers = 4;
    for (let t = 0; t < tiers; t++) {
      const f0 = t / tiers;
      const f1 = (t + 1) / tiers;
      const y0 = p.y + f0 * height;
      const h = (f1 - f0) * height;
      const rCore = rad * (0.86 - f0 * 0.24);
      const rBalc = rad * (1.06 - f0 * 0.24);
      opaque.cylinder(p.x, y0, p.z, rCore, rCore * 0.94, h, seg(10, 7), t % 2 === 0 ? CEDAR : IVORY_SHADOW);
      opaque.cylinder(p.x, y0 + h - 0.55, p.z, rBalc, rBalc * 0.98, 0.65, seg(10, 7), IVORY_WARM);
    }
    // Crown bronze ring
    opaque.torus(p.x, p.y + height + 0.2, p.z, rad * 0.62, 0.26, 12, 5, BRONZE);
  }

  // -------------------------------------------------------------------------
  // SLOT 12: vertical_farms — Aeroponic terrace greenery & glass crowns
  // -------------------------------------------------------------------------
  for (let i = 0; i < ecoAnchors.length; i++) {
    const a = ecoAnchors[i]!;
    const height = a.topY - a.baseY;
    opaque.setTag(12, a.baseY, a.x, a.baseY + height * 0.5, a.z);
    for (let t = 0; t < 4; t++) {
      const ty = a.baseY + ((t + 1) / 4) * height;
      const rBalc = a.radius * (1.04 - (t / 4) * 0.24);
      opaque.torus(a.x, ty + 0.28, a.z, rBalc * 0.92, 0.52, seg(10, 7), 5, t % 2 === 0 ? FOLIAGE_BRIGHT : FOLIAGE_DEEP);
      // Hanging vine curtains
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + t * 0.6;
        const vx = a.x + Math.cos(ang) * rBalc * 0.98;
        const vz = a.z + Math.sin(ang) * rBalc * 0.98;
        opaque.box(vx, ty - 1.3, vz, 0.5, 2.6, 0.35, FOLIAGE_LIME, 1.1, 1, ang);
      }
    }
    // Glass greenhouse crown on top of each eco-tower
    glass.setTag(12, a.baseY, a.x, a.topY, a.z, ANIM_STATIC, i * 0.3, 0.52);
    glass.dome(a.x, a.topY + 0.1, a.z, a.radius * 0.58, a.radius * 0.62, a.radius * 0.58, 10, 5, GLASS_TINT);
  }

  // -------------------------------------------------------------------------
  // SLOT 13: solar_concentrator — Coastal heliostat arcs + molten-salt tower
  // -------------------------------------------------------------------------
  {
    const p = atUV(-62, -6);
    const baseY = Math.max(p.y, SEA_LEVEL_Y + 1.0);
    opaque.setTag(13, baseY - 3.5, p.x, baseY, p.z);
    // Tall slender solar receiver tower
    opaque.cylinder(p.x, baseY - 3.5, p.z, 2.8, 1.35, 24.5, 10, IVORY);
    opaque.cylinder(p.x, baseY + 21.0, p.z, 1.85, 1.65, 3.8, 10, BRONZE_DARK);
    // Concentric heliostat mirror arcs
    for (const [ringR, count] of [[9.5, 9], [14.5, 13]] as const) {
      for (let i = 0; i < count; i++) {
        const a = -0.85 + (i / (count - 1)) * 2.5;
        const mx = p.x + Math.cos(a) * ringR;
        const mz = p.z + Math.sin(a) * ringR;
        const my = Math.max(groundY(mx, mz), SEA_LEVEL_Y + 0.6);
        opaque.setTag(13, my - 2, mx, my, mz);
        opaque.cylinder(mx, my - 2.0, mz, 0.25, 0.2, 2.8, 5, BRONZE_DARK);
        opaque.box(mx, my + 1.2, mz, 2.4, 1.4, 0.22, SOLAR_SLATE, 1, 1, a + Math.PI * 0.5);
      }
    }
    // Radiant molten-salt receiver core & concentrated light halo
    emissive.setTag(13, baseY, p.x, baseY + 23.0, p.z, ANIM_STATIC, 0.4, 1.0);
    emissive.dome(p.x, baseY + 22.8, p.z, 2.1, 2.6, 2.1, 10, 6, CHAMPAGNE_GLOW, 0, Math.PI);
    emissive.cylinder(p.x, baseY + 24.5, p.z, 1.1, 0.2, 7.5, 8, GOLD_GLOW, false, false);
  }

  // -------------------------------------------------------------------------
  // SLOT 14: hillside_funicular — Arched limestone viaduct & funicular track
  // -------------------------------------------------------------------------
  {
    const funPts: [number, number, number][] = [];
    for (let i = 0; i <= 7; i++) {
      const t = i / 7;
      const u = 30 + t * 5;
      const v = -18 + t * 56;
      const p = atUV(u, v);
      funPts.push([p.x, p.y + 3.4, p.z]);
    }
    const midF = funPts[3]!;
    opaque.setTag(14, midF[1] - 8, midF[0], midF[1], midF[2]);
    for (let i = 0; i < funPts.length; i++) {
      const pt = funPts[i]!;
      const gy = groundY(pt[0], pt[2]);
      const h = pt[1] - (gy - 3.0);
      opaque.box(pt[0], gy - 3.0 + h * 0.5, pt[2], 1.6, h, 1.6, LIMESTONE, 0.86, 0.86, 0.375);
      if (i < funPts.length - 1) {
        const nxt = funPts[i + 1]!;
        opaque.archSpan(pt[0], pt[1], pt[2], nxt[0], nxt[1], nxt[2], 1.1, 2.3, 0.85, 5, IVORY_WARM);
      }
    }
    // Lower & upper funicular stations
    for (const st of [funPts[0]!, funPts[funPts.length - 1]!]) {
      opaque.box(st[0], st[1] + 1.3, st[2], 4.2, 2.4, 3.6, IVORY, 1.05, 1.05, 0.375);
      opaque.box(st[0], st[1] + 2.7, st[2], 4.8, 0.35, 4.2, BRONZE, 1, 1, 0.375);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 15: tensegrity_skybridges — Graceful Buckminster skybridges
  // -------------------------------------------------------------------------
  {
    const pairs: ReadonlyArray<readonly [number, number]> = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ];
    for (let i = 0; i < pairs.length; i++) {
      const [ia, ib] = pairs[i]!;
      const a = ecoAnchors[ia]!;
      const b = ecoAnchors[ib]!;
      const yA = a.topY - 4.0;
      const yB = b.topY - 4.0;
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      const my = Math.min(yA, yB);
      opaque.setTag(15, my - 12, mx, my, mz);
      opaque.archSpan(a.x, yA, a.z, b.x, yB, b.z, 3.8, 2.4, 0.65, 8, IVORY_WARM);
      // Tensegrity bronze overhead arch rib
      opaque.archSpan(a.x, yA + 0.5, a.z, b.x, yB + 0.5, b.z, 7.2, 0.35, 0.35, 8, BRONZE);
      // Glass balustrades
      glass.setTag(15, my - 12, mx, my, mz, ANIM_STATIC, i * 0.5, 0.48);
      glass.archSpan(a.x, yA + 1.05, a.z, b.x, yB + 1.05, b.z, 3.8, 2.25, 0.9, 6, GLASS_TINT);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 16: geodesic_biodome — Iconic Fuller Conservatory biodome (r = 13)
  // -------------------------------------------------------------------------
  {
    const p = atUV(-48, 18);
    const rad = 13.0;
    opaque.setTag(16, p.y - 4.5, p.x, p.y, p.z);
    // Terraced limestone ring foundation sunk deep into slope
    opaque.cylinder(p.x, p.y - 5.0, p.z, rad * 1.12, rad * 1.04, 6.2, seg(18, 12), LIMESTONE);
    opaque.torus(p.x, p.y + 1.2, p.z, rad * 1.01, 0.45, seg(18, 12), 6, IVORY_WARM);
    // Structural bronze geodesic meridian & latitude ribs
    const ribMeridians = seg(10, 6);
    for (let i = 0; i < ribMeridians; i++) {
      const a = (i / ribMeridians) * Math.PI;
      const pts: [number, number, number][] = [];
      for (let s = 0; s <= 8; s++) {
        const phi = (s / 8) * Math.PI;
        const r = Math.cos(phi) * rad;
        const y = p.y + 1.2 + Math.sin(phi) * rad * 0.88;
        pts.push([p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r]);
      }
      opaque.tube(pts, 0.22, 0.22, 4, BRONZE);
    }
    opaque.torus(p.x, p.y + 1.2 + rad * 0.42, p.z, rad * 0.86, 0.22, seg(16, 10), 5, BRONZE);
    opaque.torus(p.x, p.y + 1.2 + rad * 0.72, p.z, rad * 0.56, 0.2, seg(14, 8), 5, BRONZE);
    // Lush cloud-forest canopy inside the biodome
    opaque.treeCluster(p.x, p.y + 1.0, p.z, 4.6, 8.8, FOLIAGE_DEEP);
    opaque.treeCluster(p.x - 4.2, p.y + 1.0, p.z + 2.4, 3.2, 6.2, FOLIAGE_BRIGHT);
    opaque.treeCluster(p.x + 3.8, p.y + 1.0, p.z - 2.6, 3.4, 6.6, FOLIAGE_LIME);
    // Translucent faceted geodesic glass shell
    glass.setTag(16, p.y - 4.5, p.x, p.y + 1.2, p.z, ANIM_STATIC, 0.2, 0.46);
    glass.dome(p.x, p.y + 1.2, p.z, rad * 0.99, rad * 0.87, rad * 0.99, seg(16, 10), seg(7, 5), GLASS_TINT);
    // Warm golden interior botanical glow
    emissive.setTag(16, p.y, p.x, p.y + 4.5, p.z, ANIM_STATIC, 0.8, 0.52);
    emissive.dome(p.x, p.y + 2.0, p.z, rad * 0.55, rad * 0.42, rad * 0.55, 10, 4, GOLD_GLOW);
  }

  // -------------------------------------------------------------------------
  // SLOT 17: tidal_turbine_rings — Concentric glowing turquoise-gold bay rings
  // -------------------------------------------------------------------------
  {
    const ringCenters: ReadonlyArray<readonly [number, number, number]> = [
      [140, -184, 7.2],
      [176, -196, 6.0],
      [115, -172, 5.4],
    ];
    for (let i = 0; i < ringCenters.length; i++) {
      const [rx, rz, rad] = ringCenters[i]!;
      opaque.setTag(17, SEA_LEVEL_Y - 2, rx, SEA_LEVEL_Y, rz);
      opaque.torus(rx, SEA_LEVEL_Y + 0.15, rz, rad, 0.34, seg(18, 12), 5, BRONZE);
      emissive.setTag(17, SEA_LEVEL_Y - 1, rx, SEA_LEVEL_Y + 0.2, rz, ANIM_ORBIT, i * 1.2, 0.88);
      emissive.torus(rx, SEA_LEVEL_Y + 0.28, rz, rad * 0.84, 0.22, seg(18, 12), 5, TURQUOISE_GLOW);
      emissive.torus(rx, SEA_LEVEL_Y + 0.22, rz, rad * 0.48, 0.16, seg(14, 10), 4, GOLD_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 18: autonomous_ferry_fleet — Floating circular solar-canopy marinas
  // -------------------------------------------------------------------------
  {
    const marinas: ReadonlyArray<readonly [number, number, number]> = [
      [166, -210, 6.2],
      [192, -222, 5.2],
    ];
    for (let i = 0; i < marinas.length; i++) {
      const [mx, mz, rad] = marinas[i]!;
      opaque.setTag(18, SEA_LEVEL_Y - 2, mx, SEA_LEVEL_Y, mz);
      opaque.torus(mx, SEA_LEVEL_Y + 0.4, mz, rad, 0.65, seg(18, 12), 6, IVORY_WARM);
      opaque.torus(mx, SEA_LEVEL_Y + 2.4, mz, rad * 0.92, 0.45, seg(18, 12), 5, SOLAR_SLATE);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        opaque.cylinder(mx + Math.cos(a) * rad, SEA_LEVEL_Y + 0.4, mz + Math.sin(a) * rad, 0.18, 0.16, 2.1, 5, BRONZE);
      }
      emissive.setTag(18, SEA_LEVEL_Y, mx, SEA_LEVEL_Y + 2.5, mz, ANIM_STATIC, i * 1.1, 0.75);
      emissive.torus(mx, SEA_LEVEL_Y + 2.2, mz, rad * 0.84, 0.12, 14, 4, GOLD_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 19: agent_foundry — Crystalline-and-limestone compute pavilion
  // -------------------------------------------------------------------------
  {
    const p = atUV(52, 42);
    opaque.setTag(19, p.y - 3.5, p.x, p.y, p.z);
    opaque.cylinder(p.x, p.y - 4.0, p.z, 8.8, 7.6, 5.2, 8, LIMESTONE);
    opaque.cylinder(p.x, p.y + 1.2, p.z, 6.4, 7.2, 4.6, 8, IVORY_WARM);
    // Sweeping cantilevered ivory roof wings
    opaque.cylinder(p.x, p.y + 5.8, p.z, 9.6, 4.4, 1.8, 8, PEARL);
    // 3 shimmering golden compute monoliths at the heart
    emissive.setTag(19, p.y, p.x, p.y + 6.0, p.z, ANIM_STATIC, 0.5, 0.95);
    emissive.cylinder(p.x, p.y + 2.2, p.z, 1.4, 0.35, 11.5, 6, GOLD_GLOW);
    emissive.cylinder(p.x - 2.6, p.y + 2.2, p.z + 1.5, 0.9, 0.25, 8.2, 6, CHAMPAGNE_GLOW);
    emissive.cylinder(p.x + 2.6, p.y + 2.2, p.z - 1.5, 0.9, 0.25, 8.6, 6, CHAMPAGNE_GLOW);
  }

  // -------------------------------------------------------------------------
  // SLOT 20: pollinator_drones — Golden-brass apiary towers & charging spires
  // -------------------------------------------------------------------------
  {
    const apiaries: ReadonlyArray<readonly [number, number]> = [
      [-38, 12],
      [-28, 22],
      [-54, 24],
      [46, 22],
    ];
    for (let i = 0; i < apiaries.length; i++) {
      const [u, v] = apiaries[i]!;
      const p = atUV(u, v);
      opaque.setTag(20, p.y - 2.5, p.x, p.y, p.z);
      opaque.cylinder(p.x, p.y - 2.5, p.z, 1.2, 0.55, 9.5, 7, BRONZE);
      opaque.torus(p.x, p.y + 6.8, p.z, 1.35, 0.22, 10, 5, BRONZE);
      emissive.setTag(20, p.y, p.x, p.y + 7.4, p.z, ANIM_STATIC, i * 0.9, 0.9);
      emissive.dome(p.x, p.y + 7.2, p.z, 0.9, 1.2, 0.9, 7, 4, GOLD_GLOW, 0, Math.PI);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 21: atmospheric_processors — 3 tethered buoyant condenser blimps
  // -------------------------------------------------------------------------
  {
    const blimps: ReadonlyArray<readonly [number, number, number]> = [
      [-46, 48, 22],
      [6, 74, 29],
      [56, 46, 25],
    ];
    for (let i = 0; i < blimps.length; i++) {
      const [u, v, y] = blimps[i]!;
      const p = atUV(u, v);
      const tetherLen = Math.max(4.0, y - p.y);
      opaque.setTag(21, p.y, p.x, y, p.z, ANIM_FLOAT, i * 2.1);
      opaque.dome(p.x, y, p.z, 6.2, 3.2, 3.4, seg(14, 10), 6, PEARL, 0, Math.PI);
      opaque.torus(p.x, y, p.z, 4.6, 0.32, 14, 5, BRONZE);
      emissive.setTag(21, p.y, p.x, y, p.z, ANIM_FLOAT, i * 2.1, 0.72);
      emissive.torus(p.x, y - 0.5, p.z, 4.4, 0.16, 12, 4, TURQUOISE_GLOW);
      // Delicate vertical tether down to ridge
      opaque.setTag(21, p.y, p.x, p.y, p.z);
      opaque.cylinder(p.x, p.y - 1.0, p.z, 0.12, 0.1, tetherLen, 4, BRONZE_DARK, false, false);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 22: luminous_midrise — Second ring of 7 mid-rise solarpunk towers
  // -------------------------------------------------------------------------
  const midriseSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [-56, 36, 26, 4.6],
    [-36, 52, 32, 5.2],
    [-12, 54, 36, 5.4],
    [14, 54, 35, 5.4],
    [38, 52, 31, 5.0],
    [58, 34, 27, 4.6],
    [64, 10, 24, 4.3],
  ];
  const midriseAnchors: TowerAnchor[] = [];
  for (let i = 0; i < midriseSpecs.length; i++) {
    const [u, v, h, rad] = midriseSpecs[i]!;
    const p = atUV(u, v);
    midriseAnchors.push({ x: p.x, z: p.z, baseY: p.y, topY: p.y + h, radius: rad });
    opaque.setTag(22, p.y - 4.0, p.x, p.y, p.z);
    opaque.cylinder(p.x, p.y - 4.5, p.z, rad * 1.15, rad * 0.78, h + 4.5, seg(10, 7), IVORY);
    // Curved brise-soleil louver rings & greenery bands
    for (let k = 1; k <= 4; k++) {
      const ly = p.y + (k / 5) * h;
      const lr = rad * (1.06 - k * 0.08);
      opaque.torus(p.x, ly, p.z, lr, 0.34, seg(12, 8), 5, k % 2 === 0 ? BRONZE : IVORY_WARM);
      if (k === 2 || k === 4) {
        opaque.torus(p.x, ly + 0.35, p.z, lr * 0.94, 0.42, seg(10, 7), 4, FOLIAGE_BRIGHT);
      }
    }
    // Warm photonic vertical veins
    emissive.setTag(22, p.y, p.x, p.y + h * 0.5, p.z, ANIM_STATIC, i * 0.7, 0.75);
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2 + i * 0.4;
      const vx = p.x + Math.cos(a) * rad * 0.95;
      const vz = p.z + Math.sin(a) * rad * 0.95;
      emissive.cylinder(vx, p.y + 3.0, vz, 0.16, 0.12, h - 4.0, 4, AMBER_WARM, false, false);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 23: arcology_spires — 3 monumental cloud-piercing arcology spires!
  // -------------------------------------------------------------------------
  const spireSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [2, 64, 33, 7.8], // Central Sovereign Spire (crown ~y = +33, finial ~+37)
    [-30, 60, 23, 6.2], // West Cloud Spire (crown ~y = +23, finial ~+27)
    [34, 58, 26, 6.5], // East Dawn Spire (crown ~y = +26, finial ~+30)
  ];
  const spireAnchors: TowerAnchor[] = [];
  for (let i = 0; i < spireSpecs.length; i++) {
    const [u, v, targetTopY, rad] = spireSpecs[i]!;
    const p = atUV(u, v);
    const height = Math.max(22, targetTopY - p.y);
    spireAnchors.push({ x: p.x, z: p.z, baseY: p.y, topY: p.y + height, radius: rad });
    opaque.setTag(23, p.y - 5.0, p.x, p.y, p.z);
    // Deep terraced foundation plinth
    opaque.cylinder(p.x, p.y - 6.0, p.z, rad * 1.28, rad * 1.05, 8.0, seg(14, 10), LIMESTONE);
    // Tapered glass-slate inner core
    opaque.cylinder(p.x, p.y + 1.5, p.z, rad * 0.8, rad * 0.22, height - 5.0, seg(12, 8), SOLAR_SLATE);
    // 6 sweeping biomimetic ivory buttress ribs spiraling gently up the spire
    const ribCount = 6;
    for (let r = 0; r < ribCount; r++) {
      const a0 = (r / ribCount) * Math.PI * 2;
      const pts: [number, number, number][] = [];
      const steps = seg(10, 6);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const twist = t * 0.55;
        const rr = rad * (1.06 * Math.pow(1 - t, 0.72) + 0.14);
        pts.push([
          p.x + Math.cos(a0 + twist) * rr,
          p.y - 2.0 + t * (height - 2.0),
          p.z + Math.sin(a0 + twist) * rr,
        ]);
      }
      opaque.tube(pts, rad * 0.14, rad * 0.04, 5, IVORY_WARM);
    }
    // Stepped circular sky-garden terraces with lush planted foliage
    const gardenLevels = [0.25, 0.5, 0.74];
    for (const frac of gardenLevels) {
      const gy = p.y + height * frac;
      const gr = rad * (1.04 - frac * 0.62);
      opaque.cylinder(p.x, gy, p.z, gr * 1.08, gr * 0.98, 1.0, seg(14, 9), IVORY);
      opaque.torus(p.x, gy + 0.9, p.z, gr * 0.9, 0.68, seg(14, 9), 5, FOLIAGE_BRIGHT);
    }
    // Golden-bronze spire crown & needle finial
    opaque.cylinder(p.x, p.y + height - 4.5, p.z, rad * 0.28, 0.3, 4.5, 8, BRONZE);
    opaque.cylinder(p.x, p.y + height, p.z, 0.3, 0.05, 4.2, 6, BRONZE);
    opaque.torus(p.x, p.y + height - 3.0, p.z, rad * 0.4, 0.28, 12, 5, BRONZE);
  }

  // -------------------------------------------------------------------------
  // SLOT 24: aerodyne_lanes_1 — Cantilevered landing-petal pads on spires
  // -------------------------------------------------------------------------
  for (let i = 0; i < spireAnchors.length; i++) {
    const sp = spireAnchors[i]!;
    const h = sp.topY - sp.baseY;
    for (let k = 0; k < 3; k++) {
      const frac = 0.34 + k * 0.18;
      const ang = i * 2.1 + k * 2.05;
      const dist = sp.radius * (1.28 - frac * 0.45) + 3.2;
      const lx = sp.x + Math.cos(ang) * dist;
      const lz = sp.z + Math.sin(ang) * dist;
      const ly = sp.baseY + h * frac;
      opaque.setTag(24, sp.baseY, lx, ly, lz);
      // Curved cantilevered landing petal + support strut
      opaque.cylinder(lx, ly, lz, 3.6, 4.1, 0.65, 10, IVORY_WARM);
      opaque.archSpan(sp.x, ly - 1.5, sp.z, lx, ly, lz, 0.6, 1.4, 0.65, 4, BRONZE);
      emissive.setTag(24, sp.baseY, lx, ly + 0.4, lz, ANIM_STATIC, i + k * 0.8, 0.9);
      emissive.torus(lx, ly + 0.42, lz, 3.85, 0.14, 12, 4, TURQUOISE_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 25: suspended_sky_park — 12-hectare botanical sky-deck & waterfalls
  // -------------------------------------------------------------------------
  {
    const central = spireAnchors[0]!;
    const west = spireAnchors[1]!;
    const east = spireAnchors[2]!;
    const deckY = 14.0;

    // Twin sweeping botanical sky-decks linking West ↔ Central ↔ East spires (y ≈ +14..+17.2)
    for (const [a, b] of [[west, central], [central, east]] as const) {
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      opaque.setTag(25, central.baseY, mx, deckY, mz);
      opaque.archSpan(a.x, deckY, a.z, b.x, deckY, b.z, 3.2, 8.8, 1.9, 8, IVORY_WARM);
      // Lush park trees along the sky-deck
      for (let t = 0.2; t <= 0.81; t += 0.2) {
        const tx = a.x + (b.x - a.x) * t;
        const tz = a.z + (b.z - a.z) * t;
        const ty = deckY + Math.sin(t * Math.PI) * 3.2;
        opaque.treeCluster(tx, ty + 0.1, tz, 2.3, 4.4, t > 0.5 ? FOLIAGE_LIME : FOLIAGE_BRIGHT);
      }
      // Curved glass balustrades
      glass.setTag(25, central.baseY, mx, deckY, mz, ANIM_STATIC, 0, 0.46);
      glass.archSpan(a.x, deckY + 1.0, a.z, b.x, deckY + 1.0, b.z, 3.2, 8.5, 0.95, 6, GLASS_TINT);

      // Shimmering mist waterfall cascading from the center of each sky-deck!
      const wfTopY = deckY + 2.4;
      const wfBotY = Math.min(groundY(mx, mz) + 1.0, deckY - 6.0);
      glass.setTag(25, wfBotY, mx, wfTopY, mz, ANIM_STATIC, 0.5, 0.58);
      glass.ribbon(
        [
          [mx, wfTopY, mz + 4.4],
          [mx, (wfTopY + wfBotY) * 0.5, mz + 5.8],
          [mx, wfBotY, mz + 6.6],
        ],
        [1, 0, 0],
        1.5,
        2.4,
        WATER_TINT,
        0.92,
        0.48,
      );
      emissive.setTag(25, wfBotY, mx, wfBotY + 1.6, mz + 6.6, ANIM_STATIC, 0.9, 0.52);
      emissive.dome(mx, wfBotY + 0.6, mz + 6.6, 3.8, 2.2, 3.8, 8, 4, WATER_FOAM);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 26: harbor_monument — Sunlit bronze-and-glass spiral "The First Prompt"
  // -------------------------------------------------------------------------
  {
    const [mx, mz] = townToWorld(60, -24);
    const baseY = Math.max(groundY(mx, mz), SEA_LEVEL_Y + 0.6);
    opaque.setTag(26, baseY - 3.5, mx, baseY, mz);
    opaque.cylinder(mx, baseY - 4.0, mz, 5.2, 4.2, 5.2, 10, LIMESTONE);
    // Twin ascending helical bronze ribbons
    for (let strand = 0; strand < 2; strand++) {
      const pts: [number, number, number][] = [];
      const steps = seg(22, 14);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const a = t * Math.PI * 3.2 + strand * Math.PI;
        const r = 3.2 * (1 - t * 0.68);
        pts.push([mx + Math.cos(a) * r, baseY + 1.2 + t * 25.0, mz + Math.sin(a) * r]);
      }
      opaque.tube(pts, 0.58, 0.22, 6, BRONZE);
    }
    // Translucent crystal core & warm golden apex spark
    glass.setTag(26, baseY, mx, baseY + 13.0, mz, ANIM_STATIC, 0, 0.55);
    glass.cylinder(mx, baseY + 3.0, mz, 1.4, 0.4, 21.0, 8, GLASS_TINT);
    emissive.setTag(26, baseY, mx, baseY + 26.8, mz, ANIM_STATIC, 0.3, 1.0);
    emissive.dome(mx, baseY + 26.8, mz, 1.6, 1.8, 1.6, 8, 5, CHAMPAGNE_GLOW, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 27: reef_fusion_halo — Radiant aneutronic fusion halo beneath the bay
  // -------------------------------------------------------------------------
  {
    const fx = 148;
    const fz = -196;
    const fy = SEA_LEVEL_Y - 0.55;
    emissive.setTag(27, fy - 2.0, fx, fy, fz, ANIM_ORBIT, 0.3, 0.85);
    emissive.torus(fx, fy, fz, 17.5, 0.85, seg(28, 18), 5, TURQUOISE_GLOW);
    emissive.torus(fx, fy + 0.1, fz, 24.5, 0.52, seg(32, 20), 5, GOLD_GLOW);
    emissive.torus(fx, fy + 0.05, fz, 9.5, 0.6, seg(20, 14), 5, CHAMPAGNE_GLOW);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      emissive.tube(
        [
          [fx + Math.cos(a) * 9.5, fy, fz + Math.sin(a) * 9.5],
          [fx + Math.cos(a) * 24.5, fy, fz + Math.sin(a) * 24.5],
        ],
        0.24,
        0.16,
        4,
        TURQUOISE_GLOW,
      );
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 28: floating_sanctuaries — 4 buoyant graphene-aerogel floating islands
  // -------------------------------------------------------------------------
  {
    // World [x, z, y, rad]: 2 over open left/center-left turquoise ocean + 2 flanking Pine Island
    const floaters: ReadonlyArray<readonly [number, number, number, number]> = [
      [-108, -285, 16, 8.0],
      [-52, -325, 24, 9.0],
      [76, -285, 20, 8.2],
      [202, -315, 25, 8.6],
    ];
    for (let i = 0; i < floaters.length; i++) {
      const [fx, fz, y, rad] = floaters[i]!;
      opaque.setTag(28, y - 16, fx, y, fz, ANIM_FLOAT, i * 1.7);
      // Tapered ivory-aerogel hull underside
      opaque.cylinder(fx, y - rad * 0.78, fz, 0.9, rad, rad * 0.78, seg(12, 8), IVORY_WARM);
      // Lush green meadow cap
      opaque.cylinder(fx, y, fz, rad * 0.98, rad * 0.92, 0.9, seg(12, 8), FOLIAGE_BRIGHT);
      // Delicate ivory pavilion & trees on top
      opaque.cylinder(fx, y + 0.9, fz, rad * 0.34, rad * 0.3, 3.2, 8, PEARL);
      opaque.dome(fx, y + 4.0, fz, rad * 0.44, rad * 0.32, rad * 0.44, 8, 4, BRONZE);
      opaque.treeCluster(fx - rad * 0.48, y + 0.8, fz + rad * 0.2, 2.2, 4.4, FOLIAGE_LIME);
      opaque.treeCluster(fx + rad * 0.45, y + 0.8, fz - rad * 0.25, 2.0, 4.0, FOLIAGE_DEEP);
      // Levitation glow ring underneath
      emissive.setTag(28, y - 16, fx, y - rad * 0.4, fz, ANIM_FLOAT, i * 1.7, 0.82);
      emissive.torus(fx, y - rad * 0.35, fz, rad * 0.62, 0.24, 14, 4, TURQUOISE_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 29: aerodyne_skyways_dense — Elevated aerial skyway hoop beacons
  // -------------------------------------------------------------------------
  {
    const hoopCoords: ReadonlyArray<readonly [number, number, number, number]> = [
      [-82, 16, -298, 0.2],
      [-26, 18, -312, 0.35],
      [38, 14, -295, 0.15],
      [96, 11, -285, 0.5],
      [148, 20, -290, 0.85],
      [196, 16, -298, 1.2],
      [165, 6, -255, 0.4],
      [120, 4, -262, -0.3],
    ];
    for (let i = 0; i < hoopCoords.length; i++) {
      const [hx, hy, hz, rot] = hoopCoords[i]!;
      emissive.setTag(29, hy - 8, hx, hy, hz, ANIM_STATIC, i * 0.8, 0.82);
      emissive.torus(hx, hy, hz, 4.4, 0.18, 14, 4, i % 2 === 0 ? TURQUOISE_GLOW : GOLD_GLOW, Math.PI * 0.5, rot);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 30: harmonic_spire_auras — Concentric golden-hour resonance rings
  // -------------------------------------------------------------------------
  for (let i = 0; i < spireAnchors.length; i++) {
    const sp = spireAnchors[i]!;
    const y = sp.topY - 2.2;
    emissive.setTag(30, sp.baseY, sp.x, y, sp.z, ANIM_ORBIT, i * 1.4, 0.94);
    emissive.torus(sp.x, y, sp.z, sp.radius * 1.15, 0.24, seg(20, 14), 5, GOLD_GLOW, 0.22, 0.15);
    emissive.torus(sp.x, y + 2.6, sp.z, sp.radius * 0.78, 0.18, seg(18, 12), 4, CHAMPAGNE_GLOW, -0.25, 0.18);
  }

  // -------------------------------------------------------------------------
  // SLOT 31: space_elevator — Headland tether anchor + luminous 208u ribbon!
  // -------------------------------------------------------------------------
  {
    const [ex, ez] = townToWorld(74, 12);
    const baseY = SEA_LEVEL_Y;
    opaque.setTag(31, baseY - 6, ex, baseY, ez);
    // Massive terraced oceanic/headland anchor ring
    opaque.cylinder(ex, baseY - 6.0, ez, 15.0, 12.0, 10.0, seg(16, 10), LIMESTONE);
    opaque.cylinder(ex, baseY + 4.0, ez, 10.5, 5.2, 16.0, seg(12, 8), IVORY_WARM);
    opaque.torus(ex, baseY + 12.0, ez, 8.6, 0.95, seg(16, 10), 6, BRONZE);
    // 4 heavy buttress struts
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.4;
      opaque.tube(
        [
          [ex + Math.cos(a) * 14.0, baseY + 2.0, ez + Math.sin(a) * 14.0],
          [ex + Math.cos(a) * 3.0, baseY + 24.0, ez + Math.sin(a) * 3.0],
        ],
        1.1,
        0.45,
        5,
        BRONZE_DARK,
      );
    }
    // Colossal vertical carbon-nanotube structural core from y = -10 up to y = +180
    opaque.cylinder(ex, baseY + 18.0, ez, 1.35, 0.55, 190.0, 8, PEARL, false, false);
    // Luminous pearlescent-gold tether beam & visible orbital node rings
    emissive.setTag(31, baseY, ex, baseY + 90.0, ez, ANIM_STATIC, 0.2, 0.95);
    emissive.cylinder(ex, baseY + 14.0, ez, 1.85, 0.85, 196.0, 8, CHAMPAGNE_GLOW, false, false);
    for (const ry of [4, 22, 42, 75, 125]) {
      emissive.torus(ex, ry, ez, 4.2, 0.34, 14, 4, GOLD_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 32: stratosphere_ring — Sweeping golden Geostationary Harbor Ring arc
  // -------------------------------------------------------------------------
  {
    const cx = 20;
    const cy = 48;
    const cz = -200;
    const ringR = 320;
    opaque.setTag(32, cy - 28, cx, cy, cz, ANIM_ORBIT, 0.1);
    opaque.torus(cx, cy, cz, ringR, 1.65, seg(56, 36), 6, IVORY_WARM, 0.03, -0.025);
    opaque.torus(cx, cy + 3.4, cz, ringR * 0.988, 0.9, seg(48, 30), 5, BRONZE, 0.03, -0.025);
    emissive.setTag(32, cy - 28, cx, cy, cz, ANIM_ORBIT, 0.1, 0.92);
    emissive.torus(cx, cy - 1.9, cz, ringR, 1.15, seg(56, 36), 5, GOLD_GLOW, 0.03, -0.025);
    emissive.torus(cx, cy + 1.9, cz, ringR * 1.008, 0.72, seg(48, 30), 4, CHAMPAGNE_GLOW, 0.03, -0.025);
  }

  // -------------------------------------------------------------------------
  // SLOT 33: ascending_star_sails — Offshore star-schooner launch pad & plumes
  // -------------------------------------------------------------------------
  {
    const lx = 195;
    const lz = -172;
    const ly = SEA_LEVEL_Y + 0.6;
    opaque.setTag(33, SEA_LEVEL_Y - 3, lx, ly, lz);
    opaque.cylinder(lx, SEA_LEVEL_Y - 3.0, lz, 9.5, 8.8, 3.8, 6, IVORY_WARM);
    opaque.torus(lx, ly + 0.8, lz, 8.2, 0.55, 12, 5, BRONZE);
    // 3 rising luminous launch plume rings
    emissive.setTag(33, SEA_LEVEL_Y, lx, ly + 8.0, lz, ANIM_STATIC, 1.4, 0.88);
    emissive.torus(lx, ly + 1.5, lz, 7.2, 0.32, 16, 4, GOLD_GLOW);
    emissive.torus(lx, ly + 8.5, lz, 5.4, 0.26, 14, 4, CHAMPAGNE_GLOW);
    emissive.torus(lx, ly + 16.5, lz, 3.8, 0.2, 12, 4, GOLD_GLOW);
  }

  // -------------------------------------------------------------------------
  // SLOT 34: photonic_skyline_glow — Warm 2700K architectural light veins
  // -------------------------------------------------------------------------
  {
    for (let i = 0; i < spireAnchors.length; i++) {
      const sp = spireAnchors[i]!;
      const h = sp.topY - sp.baseY;
      emissive.setTag(34, sp.baseY, sp.x, sp.baseY + h * 0.5, sp.z, ANIM_STATIC, i * 0.9, 0.88);
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + 0.35;
        emissive.tube(
          [
            [sp.x + Math.cos(a) * sp.radius * 0.95, sp.baseY + 4.0, sp.z + Math.sin(a) * sp.radius * 0.95],
            [sp.x + Math.cos(a + 0.45) * sp.radius * 0.25, sp.topY - 2.0, sp.z + Math.sin(a + 0.45) * sp.radius * 0.25],
          ],
          0.32,
          0.16,
          4,
          AMBER_WARM,
        );
      }
      // Crown flare
      emissive.dome(sp.x, sp.topY + 3.2, sp.z, 2.2, 2.6, 2.2, 8, 5, CHAMPAGNE_GLOW, 0, Math.PI);
    }
    for (let i = 0; i < ecoAnchors.length; i++) {
      const a = ecoAnchors[i]!;
      emissive.setTag(34, a.baseY, a.x, a.topY, a.z, ANIM_STATIC, i * 0.6, 0.72);
      emissive.torus(a.x, a.topY + 0.35, a.z, a.radius * 0.64, 0.16, 12, 4, AMBER_WARM);
    }
    for (let i = 0; i < midriseAnchors.length; i++) {
      const a = midriseAnchors[i]!;
      emissive.setTag(34, a.baseY, a.x, a.topY, a.z, ANIM_STATIC, i * 0.5, 0.65);
      emissive.torus(a.x, a.topY + 0.25, a.z, a.radius * 0.72, 0.15, 10, 4, GOLD_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 35: matcha_observatory — Whimsical terraced jade-and-ivory spire!
  // -------------------------------------------------------------------------
  {
    const p = atUV(-62, 54);
    const targetCrownY = 26.0;
    const domeBaseY = targetCrownY - 3.2;
    const towerBaseY = p.y + 1.0;
    const tiers = 4;
    const tierH = Math.max(3.5, (domeBaseY - towerBaseY) / tiers);
    opaque.setTag(35, p.y - 4.5, p.x, p.y, p.z);
    opaque.cylinder(p.x, p.y - 5.0, p.z, 7.2, 6.0, 6.2, 10, LIMESTONE);
    // 4 terraced jade-and-ivory pagoda-like observatory tiers
    for (let t = 0; t < tiers; t++) {
      const y0 = towerBaseY + t * tierH;
      const r = 5.6 - t * 0.78;
      opaque.cylinder(p.x, y0, p.z, r * 0.85, r * 0.78, tierH * 0.92, 10, t % 2 === 0 ? IVORY_WARM : JADE_GLAZE);
      opaque.cylinder(p.x, y0 + tierH * 0.88, p.z, r * 1.24, r * 0.92, 0.95, 10, JADE_LIGHT);
      opaque.torus(p.x, y0 + tierH * 0.92, p.z, r * 1.16, 0.2, 12, 5, BRONZE);
    }
    // Floating translucent jade tea-bowl observatory dome crowning at y ≈ +26
    glass.setTag(35, p.y, p.x, targetCrownY, p.z, ANIM_FLOAT, 0.8, 0.66);
    glass.dome(p.x, targetCrownY, p.z, 4.6, 3.8, 4.6, 12, 6, GLASS_JADE, Math.PI * 0.2, Math.PI);
    // Orbiting brass armillary rings
    opaque.setTag(35, p.y, p.x, targetCrownY + 0.4, p.z, ANIM_ORBIT, 0.5);
    opaque.torus(p.x, targetCrownY + 0.4, p.z, 6.4, 0.26, 18, 5, BRONZE, 0.52, 0.3);
    opaque.torus(p.x, targetCrownY + 0.4, p.z, 5.2, 0.22, 16, 5, BRONZE, -0.62, 0.45);
    emissive.setTag(35, p.y, p.x, targetCrownY + 0.2, p.z, ANIM_FLOAT, 0.8, 0.85);
    emissive.dome(p.x, targetCrownY + 0.2, p.z, 2.0, 2.0, 2.0, 8, 4, TURQUOISE_GLOW, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 36: von_neumann_probes — Orbital seed-catapult rings at spire crown
  // -------------------------------------------------------------------------
  {
    const central = spireAnchors[0]!;
    const y0 = central.topY + 2.2;
    opaque.setTag(36, central.baseY, central.x, y0, central.z);
    for (let k = 0; k < 3; k++) {
      const y = y0 + k * 2.8;
      const r = 4.6 - k * 0.85;
      opaque.torus(central.x, y, central.z, r, 0.22, 16, 5, BRONZE, 0.15, -0.1);
      emissive.setTag(36, central.baseY, central.x, y, central.z, ANIM_ORBIT, k * 1.1, 0.92);
      emissive.torus(central.x, y, central.z, r * 0.88, 0.15, 16, 4, CHAMPAGNE_GLOW, 0.15, -0.1);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 37: orbital_halo_ring — Grand tilted Culture-class Orbital Halo Ring
  // -------------------------------------------------------------------------
  {
    // Sweeps across the far horizon sky (z ≈ -580..-715, y ≈ +22..+72) behind left ocean & right island
    const cx = 10;
    const cy = -180;
    const cz = -650;
    const rad = 258;
    const tiltX = 1.32;
    const tiltZ = -0.04;
    const arcStart = Math.PI * 1.06;
    const arcEnd = Math.PI * 1.94;
    opaque.setTag(37, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6);
    opaque.torus(cx, cy, cz, rad, 3.2, seg(64, 40), 6, IVORY_WARM, tiltX, tiltZ, arcStart, arcEnd);
    glass.setTag(37, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6, 0.4);
    glass.torus(cx, cy, cz, rad * 0.988, 4.8, seg(56, 36), 5, GLASS_TINT, tiltX, tiltZ, arcStart, arcEnd);
    emissive.setTag(37, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6, 0.9);
    emissive.torus(cx, cy, cz, rad * 0.994, 1.7, seg(64, 40), 4, GOLD_GLOW, tiltX, tiltZ, arcStart, arcEnd);
    // Sunlit orbital city-sparkles along the visible skyward inner rim
    const sparkCount = seg(24, 14);
    for (let i = 0; i < sparkCount; i++) {
      const u = arcStart + ((i + 0.5) / sparkCount) * (arcEnd - arcStart);
      let lx = Math.cos(u) * rad * 0.992;
      let ly = 0;
      let lz = Math.sin(u) * rad * 0.992;
      const y1 = ly * Math.cos(tiltX) - lz * Math.sin(tiltX);
      const z1 = ly * Math.sin(tiltX) + lz * Math.cos(tiltX);
      ly = y1;
      lz = z1;
      const x2 = lx * Math.cos(tiltZ) - ly * Math.sin(tiltZ);
      const y2 = lx * Math.sin(tiltZ) + ly * Math.cos(tiltZ);
      emissive.dome(cx + x2, cy + y2, cz + lz, 2.0, 2.0, 2.0, 5, 3, CHAMPAGNE_GLOW, 0, Math.PI);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 38: dyson_bloom_petals — Celestial lotus of golden petals & lattice
  // -------------------------------------------------------------------------
  {
    // High over the open western/northern horizon (x ≈ -160..-40, z ≈ -620, y ≈ +32..+76)
    const cx = -102;
    const cy = 53;
    const cz = -620;
    const tiltX = 0.98; // Tilted toward the coastal desk camera so the full lotus mandala blooms in view
    const cT = Math.cos(tiltX);
    const sT = Math.sin(tiltX);
    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      cx + lx,
      cy + ly * cT - lz * sT,
      cz + ly * sT + lz * cT,
    ];

    const petalCount = 12;
    emissive.setTag(38, cy, cx, cy, cz, ANIM_STATIC, 1.1, 0.9);
    opaque.setTag(38, cy, cx, cy, cz, ANIM_STATIC, 1.1);

    // Radiant celestial lotus heart
    emissive.dome(cx, cy, cz, 5.2, 5.2, 5.2, 10, 6, BEACON_CORE, 0, Math.PI);
    emissive.torus(cx, cy, cz, 8.8, 0.75, seg(28, 18), 4, CHAMPAGNE_GLOW, tiltX, 0);

    for (let i = 0; i < petalCount; i++) {
      const a = (i / petalCount) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const side: readonly [number, number, number] = [-sa, -ca * sT, ca * cT];
      const spine: [number, number, number][] = [
        toWorld(ca * 7, -1, sa * 7),
        toWorld(ca * 17, 3.5, sa * 17),
        toWorld(ca * 27, 8.5, sa * 27),
        toWorld(ca * 35, 11.5, sa * 35),
      ];
      // Gossamer golden solar-collector petal
      emissive.ribbon(spine, side, 2.0, 6.2, i % 2 === 0 ? GOLD_GLOW : CHAMPAGNE_GLOW, 0.96, 0.42);
      // Structural bronze central rib
      opaque.tube(spine, 0.55, 0.2, 4, BRONZE);
    }
    // Matrioshka geometric sky-lattice rings connecting the bloom
    emissive.torus(cx, cy, cz, 19, 0.72, seg(44, 28), 4, GOLD_GLOW, tiltX, 0);
    emissive.torus(cx, cy, cz, 32, 0.62, seg(48, 30), 4, CHAMPAGNE_GLOW, tiltX, 0);
  }

  // -------------------------------------------------------------------------
  // SLOT 39: interstellar_beacon — Coherent golden-hour beam to Alpha Centauri
  // -------------------------------------------------------------------------
  {
    const central = spireAnchors[0]!;
    const y0 = central.topY + 1.5;
    const beamH = 260.0;
    emissive.setTag(39, y0, central.x, y0 + beamH * 0.5, central.z, ANIM_STATIC, 0.0, 1.0);
    // Inner white-gold coherent core
    emissive.cylinder(central.x, y0, central.z, 1.4, 4.2, beamH, 10, BEACON_CORE, false, false);
    // Outer warm amber halo sheath
    emissive.setTag(39, y0, central.x, y0 + beamH * 0.5, central.z, ANIM_STATIC, 0.7, 0.5);
    emissive.cylinder(central.x, y0, central.z, 3.6, 11.0, beamH, 10, GOLD_GLOW, false, false);
    // Ascending harmonic wave-crest rings (starting visibly right above the spire apex)
    for (let k = 0; k < 6; k++) {
      const ry = y0 + 4 + k * 15;
      emissive.torus(central.x, ry, central.z, 4.8 + k * 1.4, 0.42, 16, 4, CHAMPAGNE_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // Compile 3 Batched GPU Meshes (3 draw calls total!)
  // -------------------------------------------------------------------------
  const uBuildValues = new Float32Array(SINGULARITY_SLOT_COUNT);
  const sharedUniforms: Record<string, THREE.IUniform> = {
    ...lightUniforms,
    uBuild: { value: uBuildValues },
  };

  const opaqueGeo = opaque.build();
  const glassGeo = glass.build();
  const emissiveGeo = emissive.build();

  const opaqueMat = new THREE.ShaderMaterial({
    vertexShader: ARCH_VERT_COMMON,
    fragmentShader: OPAQUE_FRAG,
    uniforms: sharedUniforms,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const glassMat = new THREE.ShaderMaterial({
    vertexShader: ARCH_VERT_COMMON,
    fragmentShader: GLASS_FRAG,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const emissiveMat = new THREE.ShaderMaterial({
    vertexShader: ARCH_VERT_COMMON,
    fragmentShader: EMISSIVE_FRAG,
    uniforms: sharedUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const opaqueMesh = new THREE.Mesh(opaqueGeo, opaqueMat);
  opaqueMesh.frustumCulled = false;
  opaqueMesh.renderOrder = 1;

  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.frustumCulled = false;
  glassMesh.renderOrder = 2;

  const emissiveMesh = new THREE.Mesh(emissiveGeo, emissiveMat);
  emissiveMesh.frustumCulled = false;
  emissiveMesh.renderOrder = 3;

  const group = new THREE.Group();
  group.name = "SingularityArchitecture";
  group.add(opaqueMesh, glassMesh, emissiveMesh);

  const stats: SingularityArchitectureStats = {
    vertices: opaque.vertexCount + glass.vertexCount + emissive.vertexCount,
    triangles: opaque.triangleCount + glass.triangleCount + emissive.triangleCount,
    drawCalls: 3,
  };

  const update = (
    _elapsedSec: number,
    buildWeights: readonly number[],
    _nightFactor: number,
  ): void => {
    let anyVisible = false;
    for (let i = 0; i < SINGULARITY_SLOT_COUNT; i++) {
      const w = buildWeights[i] ?? 0;
      const clamped = w > 0.001 ? (w > 1 ? 1 : w) : 0;
      uBuildValues[i] = clamped;
      if (clamped > 0.001) anyVisible = true;
    }
    group.visible = anyVisible;
  };

  const dispose = (): void => {
    opaqueGeo.dispose();
    glassGeo.dispose();
    emissiveGeo.dispose();
    opaqueMat.dispose();
    glassMat.dispose();
    emissiveMat.dispose();
  };

  return { group, stats, update, dispose };
}
