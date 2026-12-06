/**
 * 3D Solarpunk Metropolis — 48-Slot Ancient-Futuristic Atlantis, Acts of God,
 * Alien Visitation & Celestial Clockwork Architecture Renderer.
 *
 * All 48 architectural & narrative milestones (slots 0..47) are compiled into
 * just 3 batched GPU meshes:
 *   1. Opaque Architecture (diurnal sun/moon/sky/fog/ACES via PROP_LIGHT_GLSL)
 *   2. Translucent Glass & Water (Fresnel glass, waterfalls, rain curtains, portals)
 *   3. Photonic Gold, Fire & Emissive Accents (additive golden-hour, flames, beams)
 *
 * Each vertex carries its milestone slot (`aSlot`), growth/animation parameters
 * (`aAnim`), and local pivot (`aPivot`), so all 48 structures smoothly unfurl
 * from terrain/sea/sky and animate in the vertex shader with zero CPU rebuilds.
 */
import * as THREE from "three";
import { islandSurfaceY, SEA_LEVEL_Y, type QualityTier } from "./ocean-deck.js";
import { PROP_LIGHT_GLSL, type PropLightUniforms } from "./prop-lighting.js";
import { townToWorld } from "./village-site.js";

export const SINGULARITY_SLOT_COUNT = 48;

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

// Ancient-Futuristic Atlantis & Solarpunk material palette (calibrated to ACES)
const MARBLE_WHITE = hexLinear(0xf6f1e6, 0.78);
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
const GOLD_LEAF = hexLinear(0xf0c248, 0.84);
const BRONZE = hexLinear(0xc89b54, 0.68);
const BRONZE_DARK = hexLinear(0x8e6a32, 0.58);
const COPPER_PATINA = hexLinear(0x5e9c8c, 0.62);
const SOLAR_SLATE = hexLinear(0x263b4d, 0.54);
const JADE_GLAZE = hexLinear(0x4a8f74, 0.64);
const JADE_LIGHT = hexLinear(0x7dc2a2, 0.68);
const PEARL = hexLinear(0xf7f3eb, 0.78);
const OBSIDIAN = hexLinear(0x1b222c, 0.48);
const OBSIDIAN_SHEEN = hexLinear(0x2d3a4b, 0.54);
const BASALT_DARK = hexLinear(0x2b2421, 0.48);
const CHARCOAL_SMOKE = hexLinear(0x3a3638, 0.5);
const BREAD_GOLD = hexLinear(0xdca052, 0.68);
const OLIVE_GREEN = hexLinear(0x6d8e3e, 0.62);
const TOMATO_RED = hexLinear(0xc93b2b, 0.64);

// Translucent & Emissive linear colors
const GLASS_TINT: Rgb = [0.58, 0.8, 0.84];
const GLASS_JADE: Rgb = [0.45, 0.84, 0.72];
const WATER_TINT: Rgb = [0.38, 0.82, 0.9];
const WATER_FOAM: Rgb = [0.85, 0.95, 0.98];
const RAIN_MIST: Rgb = [0.64, 0.84, 0.92];
const GOLD_GLOW: Rgb = [1.0, 0.78, 0.38];
const AMBER_WARM: Rgb = [1.0, 0.66, 0.28];
const CHAMPAGNE_GLOW: Rgb = [1.0, 0.91, 0.68];
const TURQUOISE_GLOW: Rgb = [0.28, 0.92, 0.86];
const EMERALD_GLOW: Rgb = [0.24, 0.94, 0.68];
const BEACON_CORE: Rgb = [1.0, 0.95, 0.82];
const FLAME_ORANGE: Rgb = [1.0, 0.46, 0.12];
const FLAME_YELLOW: Rgb = [1.0, 0.82, 0.24];
const MOLTEN_RED: Rgb = [1.0, 0.26, 0.08];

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
    const rb = Math.max(0.02, rBottom);
    const rt = Math.max(0.02, rTop);
    const y1 = y0 + height;
    const bot: number[] = [];
    const top: number[] = [];
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = a0 + twist;
      bot.push(this.vertex(cx + Math.cos(a0) * rb, y0, cz + Math.sin(a0) * rb, color));
      top.push(this.vertex(cx + Math.cos(a1) * rt, y1, cz + Math.sin(a1) * rt, color));
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      this.quad(bot[i]!, bot[n]!, top[n]!, top[i]!);
    }
    if (capTop && rt > 0.025) {
      const cTop = this.vertex(cx, y1, cz, shade(color, 1.04));
      for (let i = 0; i < segs; i++) {
        const n = (i + 1) % segs;
        this.triangle(top[i]!, top[n]!, cTop);
      }
    }
    if (capBottom && rb > 0.025) {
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
      const sp = Math.max(0.002, Math.sin(phi));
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
        const y1 = ly * cX - lz * sX;
        const z1 = ly * sX + lz * cX;
        ly = y1;
        lz = z1;
        const x2 = lx * cZ - ly * sZ;
        const y2 = lx * sZ + ly * cZ;
        lx = x2;
        ly = y2;
        ring.push(this.vertex(cx + lx, cy + ly, cz + lz, color));
      }
      rings.push(ring);
    }
    const maxI = segsU;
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
      tangent.set(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
      if (tangent.lengthSq() < 1e-8) tangent.set(0, 1, 0);
      else tangent.normalize();
      const ref = Math.abs(tangent.y) > 0.94 ? altUp : up;
      right.crossVectors(tangent, ref).normalize();
      normal.crossVectors(right, tangent).normalize();
      const t = i / (pts.length - 1);
      const rad = Math.max(0.02, rStart + (rEnd - rStart) * t);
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

  /** Flat disc in XY plane (oriented toward +Z, optionally rotated around Y). */
  verticalDisc(
    cx: number,
    cy: number,
    cz: number,
    radius: number,
    segs: number,
    color: Rgb,
    rotY = 0,
    innerAlpha = 1,
    outerAlpha = 0.7,
  ): void {
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const cId = this.vertex(cx, cy, cz, shade(color, 1.12), innerAlpha * this.tag.alpha);
    const rim: number[] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const lx = Math.cos(a) * radius;
      const ly = Math.sin(a) * radius;
      rim.push(
        this.vertex(
          cx + lx * cos,
          cy + ly,
          cz - lx * sin,
          color,
          outerAlpha * this.tag.alpha,
        ),
      );
    }
    for (let i = 0; i < segs; i++) {
      const n = (i + 1) % segs;
      this.triangle(cId, rim[i]!, rim[n]!);
    }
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
// Shared Vertex Shader with Per-Slot Unfurl + Motion Modes (48 slots)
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
    // Gentle buoyant vertical bobbing (zeppelins, sanctuaries, saucers, mothership, mini-island)
    float bob = sin(uTime * 0.8 + phase) * 1.15;
    p.y += bob;
  } else if (mode >= 2.5) {
    // Slow majestic orbital/clockwork rotation around Y axis through aPivot
    float ang = uTime * 0.055 + phase;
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

  // Sunlit sheen on carved marble, bronze, obsidian, and gilded domes
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 36.0);
  lit += propKeyRadiance() * spec * 0.16;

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
  float farAtten = 1.0 - smoothstep(480.0, 1200.0, dist) * 0.42;
  vec3 col = vColor * boost * vAlpha * farAtten;
  gl_FragColor = vec4(col, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Main 48-Slot Metropolis Builder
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
    const [endX, endZ] = townToWorld(34, -36);
    const midX = (px + endX) * 0.5;
    const midZ = (pz + endZ) * 0.5;
    opaque.box(midX, py, midZ, 3.2, 0.42, 13.0, CEDAR, 1, 1, 0.375);
    opaque.box(endX, py, endZ, 7.6, 0.42, 2.6, CEDAR, 1, 1, 0.375);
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
    opaque.box(p.x, p.y - 1.2, p.z, 5.4, 3.4, 4.4, LIMESTONE, 0.96, 0.96, rot);
    opaque.box(p.x, p.y + 1.8, p.z, 4.8, 2.8, 3.8, IVORY, 1, 1, rot);
    opaque.box(p.x, p.y + 3.6, p.z, 5.3, 1.35, 4.3, TERRACOTTA, 0.42, 0.88, rot);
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
    opaque.cylinder(p.x, baseY - 3.5, p.z, 3.4, 2.8, 4.5, 8, LIMESTONE);
    opaque.cylinder(p.x, baseY + 1.0, p.z, 2.4, 1.45, 13.5, 8, IVORY_WARM);
    opaque.cylinder(p.x, baseY + 14.3, p.z, 2.25, 2.15, 0.75, 10, BRONZE);
    opaque.dome(p.x, baseY + 17.2, p.z, 1.55, 1.6, 1.55, 10, 5, COPPER_PATINA);
    opaque.cylinder(p.x, baseY + 18.6, p.z, 0.14, 0.05, 1.6, 5, BRONZE);
    glass.setTag(3, baseY, p.x, baseY + 15.8, p.z, ANIM_STATIC, 0, 0.55);
    glass.cylinder(p.x, baseY + 15.0, p.z, 1.35, 1.35, 2.2, 8, GLASS_TINT, false, false);
    emissive.setTag(3, baseY, p.x, baseY + 16.1, p.z, ANIM_STATIC, 0.6, 0.95);
    emissive.dome(p.x, baseY + 16.0, p.z, 1.05, 1.1, 1.05, 8, 5, GOLD_GLOW, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 4: citrus_groves — Terraced lemon orchards with golden fruit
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
      opaque.box(pMid.x, pMid.y - 1.2, pMid.z, count * 4.4, 3.0, 1.4, LIMESTONE, 0.95, 0.95, 0.375);
      for (let i = 0; i < count; i++) {
        const tp = atUV(uStart + i * 3.8, vRow + 1.2);
        opaque.setTag(4, tp.y - 1.5, tp.x, tp.y, tp.z);
        opaque.treeCluster(tp.x, tp.y, tp.z, 1.75, 3.4, i % 2 === 0 ? FOLIAGE_BRIGHT : FOLIAGE_DEEP);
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
    opaque.box(p.x, y0 + 2.2, p.z, 8.6, 4.8, 5.4, CEDAR, 0.96, 0.96, 0.375);
    opaque.box(p.x, y0 + 5.1, p.z, 9.4, 1.3, 6.2, TERRACOTTA, 0.55, 0.92, 0.375);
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
      opaque.box(mx, SEA_LEVEL_Y + 0.2, mz, 1.4, 0.7, 3.8, IVORY_WARM, 0.7, 0.65, 0.4 + i * 0.2);
      opaque.cylinder(mx, SEA_LEVEL_Y + 0.5, mz, 0.09, 0.05, 5.6, 5, CEDAR);
      opaque.box(mx, SEA_LEVEL_Y + 1.8, mz, 0.14, 0.18, 2.4, IVORY, 1, 1, 0.4 + i * 0.2);
    }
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
    opaque.cylinder(p.x, p.y - 4.0, p.z, rad * 1.18, rad * 1.05, 5.2, seg(10, 8), LIMESTONE);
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
    opaque.torus(p.x, p.y + height + 0.2, p.z, rad * 0.62, 0.26, 12, 5, BRONZE);
  }

  // -------------------------------------------------------------------------
  // SLOT 12: ridge_wildfire — Sculpted fiery wildfire + billowing smoke cones
  // (Automatically fades back to 0 on beat 13 when hydro-zeppelins put it out!)
  // -------------------------------------------------------------------------
  {
    const fireSites: ReadonlyArray<readonly [number, number, number]> = [
      [-34, 54, 1.1],
      [-16, 60, 1.35],
      [4, 65, 1.45],
      [22, 60, 1.25],
      [38, 53, 1.05],
    ];
    for (let i = 0; i < fireSites.length; i++) {
      const [u, v, sc] = fireSites[i]!;
      const p = atUV(u, v);

      // Jagged sculpted amber-orange & bright-gold flame tongues
      emissive.setTag(12, p.y - 2, p.x, p.y + 4 * sc, p.z, ANIM_STATIC, i * 1.3, 0.98);
      for (let f = 0; f < 4; f++) {
        const a = (f / 4) * Math.PI * 2 + i * 0.7;
        const ox = Math.cos(a) * 2.2 * sc;
        const oz = Math.sin(a) * 2.2 * sc;
        const fh = (7.5 + (f % 2) * 3.8) * sc;
        emissive.cylinder(p.x + ox, p.y - 1.0, p.z + oz, 2.4 * sc, 0.12, fh, 5, FLAME_ORANGE, false, false, 0.45);
        emissive.cylinder(p.x + ox * 0.5, p.y - 0.5, p.z + oz * 0.5, 1.4 * sc, 0.08, fh * 0.72, 5, FLAME_YELLOW, false, false);
      }
      // Molten ember bed at base
      emissive.dome(p.x, p.y - 0.4, p.z, 4.4 * sc, 2.2 * sc, 4.4 * sc, 7, 4, MOLTEN_RED);

      // Tall dark charcoal billowing sculpted smoke cones rising from the ridge
      opaque.setTag(12, p.y, p.x, p.y + 12 * sc, p.z, ANIM_FLOAT, i * 1.15);
      opaque.cylinder(p.x - 0.8, p.y + 4.5 * sc, p.z - 0.6, 2.2 * sc, 5.4 * sc, 15.0 * sc, 7, CHARCOAL_SMOKE, false, true);
      opaque.dome(p.x - 1.4, p.y + 18.5 * sc, p.z - 1.2, 5.8 * sc, 4.6 * sc, 5.2 * sc, 8, 5, CHARCOAL_SMOKE, 0, Math.PI);
      opaque.dome(p.x + 1.8, p.y + 12.0 * sc, p.z + 1.0, 4.2 * sc, 3.8 * sc, 4.2 * sc, 7, 4, BASALT_DARK, 0, Math.PI);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 13: hydro_zeppelins — 3 sculpted ivory-and-brass cloud-seeding blimps
  // -------------------------------------------------------------------------
  {
    const zeppSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
      [-26, 56, 18.5, 1.05],
      [8, 62, 23.0, 1.22],
      [40, 34, 17.0, 1.0],
    ];
    for (let i = 0; i < zeppSpecs.length; i++) {
      const [u, v, y, sc] = zeppSpecs[i]!;
      const p = atUV(u, v);
      const phase = i * 2.1;

      opaque.setTag(13, p.y, p.x, y, p.z, ANIM_FLOAT, phase);
      // Elongated sculpted ivory dirigible hull
      opaque.dome(p.x, y, p.z, 8.6 * sc, 3.6 * sc, 3.7 * sc, seg(16, 10), seg(8, 6), PEARL, 0, Math.PI);
      // Sculpted bronze structural ribs around hull
      for (const dx of [-3.6, 0, 3.6]) {
        const ribR = (dx === 0 ? 3.75 : 3.25) * sc;
        opaque.torus(p.x + dx * sc, y, p.z, ribR, 0.24 * sc, 14, 5, BRONZE, 0, Math.PI * 0.5);
      }
      // 4 cruciform sculpted tail fins at rear (-X)
      opaque.box(p.x - 7.4 * sc, y + 2.4 * sc, p.z, 3.4 * sc, 2.8 * sc, 0.28 * sc, BRONZE, 0.62, 1);
      opaque.box(p.x - 7.4 * sc, y - 2.4 * sc, p.z, 3.4 * sc, 2.8 * sc, 0.28 * sc, BRONZE, 1, 1);
      opaque.box(p.x - 7.4 * sc, y, p.z + 2.3 * sc, 3.4 * sc, 0.28 * sc, 2.6 * sc, IVORY_WARM);
      opaque.box(p.x - 7.4 * sc, y, p.z - 2.3 * sc, 3.4 * sc, 0.28 * sc, 2.6 * sc, IVORY_WARM);
      // Slung bronze gondola & suspension struts
      opaque.box(p.x + 0.6 * sc, y - 4.7 * sc, p.z, 5.2 * sc, 1.45 * sc, 1.9 * sc, BRONZE_DARK, 0.85, 0.85);
      opaque.box(p.x + 0.6 * sc, y - 5.4 * sc, p.z, 4.4 * sc, 0.35 * sc, 1.6 * sc, GOLD_LEAF);
      for (const sx of [-1.4, 2.4]) {
        opaque.cylinder(p.x + sx * sc, y - 4.2 * sc, p.z, 0.14, 0.12, 1.8 * sc, 5, BRONZE);
      }
      // Subtle turquoise navigation beacon on nose
      emissive.setTag(13, p.y, p.x, y, p.z, ANIM_FLOAT, phase, 0.85);
      emissive.dome(p.x + 8.5 * sc, y, p.z, 0.55 * sc, 0.55 * sc, 0.55 * sc, 6, 4, TURQUOISE_GLOW, 0, Math.PI);

      // Translucent rain-mist curtain hanging beneath each hydro-zeppelin
      const rainDrop = Math.max(12.0, y - p.y - 4.0);
      glass.setTag(13, p.y, p.x, y - 5.2 * sc, p.z, ANIM_FLOAT, phase, 0.42);
      glass.cylinder(
        p.x,
        y - 5.2 * sc - rainDrop,
        p.z,
        5.8 * sc,
        2.6 * sc,
        rainDrop,
        10,
        RAIN_MIST,
        false,
        false,
      );
      glass.ribbon(
        [
          [p.x - 2.0 * sc, y - 5.2 * sc, p.z],
          [p.x - 2.4 * sc, y - 5.2 * sc - rainDrop * 0.5, p.z + 0.6],
          [p.x - 2.8 * sc, y - 5.2 * sc - rainDrop, p.z + 1.2],
        ],
        [0, 0, 1],
        2.2 * sc,
        4.4 * sc,
        WATER_FOAM,
        0.72,
        0.18,
      );
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 14: prayer_temple — Colonnaded Marble Temple of the Prompt (-34, 32)
  // -------------------------------------------------------------------------
  const templePos = atUV(-34, 32);
  {
    const p = templePos;
    const rot = 0.375;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const toT = (lx: number, lz: number): [number, number] => [
      p.x + lx * cos + lz * sin,
      p.z - lx * sin + lz * cos,
    ];

    opaque.setTag(14, p.y - 4.5, p.x, p.y, p.z);
    // 3-stepped white marble stylobate sunk deeply into the west headland
    opaque.box(p.x, p.y - 2.2, p.z, 15.6, 5.4, 12.2, LIMESTONE, 0.96, 0.96, rot);
    opaque.box(p.x, p.y + 0.9, p.z, 14.2, 0.9, 10.8, MARBLE_WHITE, 0.98, 0.98, rot);
    opaque.box(p.x, p.y + 1.65, p.z, 13.0, 0.7, 9.6, MARBLE_WHITE, 1, 1, rot);

    // 12 fluted white marble columns (4 front, 4 back, 2 each side)
    const colOffsets: ReadonlyArray<readonly [number, number]> = [
      [-5.2, -3.6], [-1.75, -3.6], [1.75, -3.6], [5.2, -3.6],
      [-5.2, 3.6], [-1.75, 3.6], [1.75, 3.6], [5.2, 3.6],
      [-5.2, -1.2], [-5.2, 1.2],
      [5.2, -1.2], [5.2, 1.2],
    ];
    for (const [lx, lz] of colOffsets) {
      const [cx, cz] = toT(lx, lz);
      opaque.cylinder(cx, p.y + 2.0, cz, 0.56, 0.44, 6.8, seg(10, 7), MARBLE_WHITE);
      opaque.cylinder(cx, p.y + 8.65, cz, 0.64, 0.72, 0.45, 8, GOLD_LEAF);
    }

    // Carved marble architrave + triangular classical pediment
    opaque.box(p.x, p.y + 9.45, p.z, 13.4, 0.9, 10.0, MARBLE_WHITE, 1, 1, rot);
    opaque.box(p.x, p.y + 10.05, p.z, 14.0, 0.36, 10.6, GOLD_LEAF, 1, 1, rot);
    opaque.box(p.x, p.y + 11.45, p.z, 13.8, 2.5, 10.4, IVORY_WARM, 1.0, 0.06, rot);

    // Gilded bronze resonant bell hanging in the open sanctuary
    opaque.cylinder(p.x, p.y + 6.9, p.z, 0.14, 0.14, 2.3, 6, BRONZE_DARK);
    opaque.cylinder(p.x, p.y + 4.8, p.z, 1.65, 0.85, 2.2, 12, GOLD_LEAF);
    opaque.dome(p.x, p.y + 7.0, p.z, 0.9, 0.75, 0.9, 10, 5, GOLD_LEAF);
    opaque.dome(p.x, p.y + 4.5, p.z, 0.36, 0.42, 0.36, 6, 4, BRONZE_DARK, 0, Math.PI);

    // Warm sanctuary hearth glow beneath the resonant bell
    emissive.setTag(14, p.y, p.x, p.y + 5.2, p.z, ANIM_STATIC, 0.5, 0.9);
    emissive.dome(p.x, p.y + 3.2, p.z, 2.4, 1.8, 2.4, 8, 5, GOLD_GLOW, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 15: sea_breaker_gate — Colossal Atlantean Great Harbor Sea-Gate
  // Rising straight out of the ocean at (u = 16, v = -44, y = SEA_LEVEL_Y)
  // -------------------------------------------------------------------------
  const seaGateCenter = townToWorld(16, -44);
  {
    const [gx, gz] = seaGateCenter;
    const rot = 0.375;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    const span = 9.5; // 19u clear channel between pylon centers so boats sail right underneath!
    const leftX = gx - span * cos;
    const leftZ = gz + span * sin;
    const rightX = gx + span * cos;
    const rightZ = gz - span * sin;

    opaque.setTag(15, SEA_LEVEL_Y - 6, gx, SEA_LEVEL_Y + 8, gz);
    for (const [px, pz] of [[leftX, leftZ], [rightX, rightZ]] as const) {
      // Massive stepped limestone & marble pylon rising from the seabed
      opaque.box(px, SEA_LEVEL_Y - 1.0, pz, 7.6, 10.0, 7.6, LIMESTONE, 0.86, 0.86, rot);
      opaque.box(px, SEA_LEVEL_Y + 8.5, pz, 5.8, 9.6, 5.8, MARBLE_WHITE, 0.82, 0.82, rot);
      opaque.box(px, SEA_LEVEL_Y + 15.8, pz, 4.6, 5.4, 4.6, IVORY_WARM, 0.88, 0.88, rot);
      // Gilded bronze frieze collars
      opaque.box(px, SEA_LEVEL_Y + 13.4, pz, 5.4, 0.65, 5.4, BRONZE, 1, 1, rot);
      opaque.box(px, SEA_LEVEL_Y + 18.7, pz, 5.0, 0.7, 5.0, GOLD_LEAF, 1, 1, rot);
      // Sculpted bronze brazier bowl on pylon summit
      opaque.cylinder(px, SEA_LEVEL_Y + 19.0, pz, 1.3, 2.3, 1.9, 10, BRONZE_DARK);
      opaque.torus(px, SEA_LEVEL_Y + 20.9, pz, 2.25, 0.32, 12, 5, GOLD_LEAF);
      // Fiery brazier flame tongue
      emissive.setTag(15, SEA_LEVEL_Y, px, SEA_LEVEL_Y + 22.0, pz, ANIM_STATIC, px * 0.05, 1.0);
      emissive.cylinder(px, SEA_LEVEL_Y + 20.6, pz, 1.65, 0.14, 4.8, 7, FLAME_ORANGE, false, false);
      emissive.cylinder(px, SEA_LEVEL_Y + 20.8, pz, 0.95, 0.08, 3.2, 6, FLAME_YELLOW, false, false);
    }

    // Monumental carved arch spanning high between the twin pylons
    opaque.archSpan(leftX, SEA_LEVEL_Y + 12.5, leftZ, rightX, SEA_LEVEL_Y + 12.5, rightZ, 6.2, 4.2, 2.4, 12, MARBLE_WHITE);
    opaque.archSpan(leftX, SEA_LEVEL_Y + 13.6, leftZ, rightX, SEA_LEVEL_Y + 13.6, rightZ, 6.4, 4.5, 0.65, 12, GOLD_LEAF);
    // Carved keystone sun-medallion at crown of arch
    opaque.dome(gx, SEA_LEVEL_Y + 19.2, gz, 2.1, 2.1, 2.4, 10, 6, GOLD_LEAF, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 16: vertical_farms — Aeroponic terrace greenery & glass crowns
  // -------------------------------------------------------------------------
  for (let i = 0; i < ecoAnchors.length; i++) {
    const a = ecoAnchors[i]!;
    const height = a.topY - a.baseY;
    opaque.setTag(16, a.baseY, a.x, a.baseY + height * 0.5, a.z);
    for (let t = 0; t < 4; t++) {
      const ty = a.baseY + ((t + 1) / 4) * height;
      const rBalc = a.radius * (1.04 - (t / 4) * 0.24);
      opaque.torus(a.x, ty + 0.28, a.z, rBalc * 0.92, 0.52, seg(10, 7), 5, t % 2 === 0 ? FOLIAGE_BRIGHT : FOLIAGE_DEEP);
      for (let k = 0; k < 4; k++) {
        const ang = (k / 4) * Math.PI * 2 + t * 0.6;
        const vx = a.x + Math.cos(ang) * rBalc * 0.98;
        const vz = a.z + Math.sin(ang) * rBalc * 0.98;
        opaque.box(vx, ty - 1.3, vz, 0.5, 2.6, 0.35, FOLIAGE_LIME, 1.1, 1, ang);
      }
    }
    glass.setTag(16, a.baseY, a.x, a.topY, a.z, ANIM_STATIC, i * 0.3, 0.52);
    glass.dome(a.x, a.topY + 0.1, a.z, a.radius * 0.58, a.radius * 0.62, a.radius * 0.58, 10, 5, GLASS_TINT);
  }

  // -------------------------------------------------------------------------
  // SLOT 17: solar_concentrator — Coastal heliostat arcs + molten-salt tower
  // -------------------------------------------------------------------------
  {
    const p = atUV(-62, -6);
    const baseY = Math.max(p.y, SEA_LEVEL_Y + 1.0);
    opaque.setTag(17, baseY - 3.5, p.x, baseY, p.z);
    opaque.cylinder(p.x, baseY - 3.5, p.z, 2.8, 1.35, 24.5, 10, IVORY);
    opaque.cylinder(p.x, baseY + 21.0, p.z, 1.85, 1.65, 3.8, 10, BRONZE_DARK);
    for (const [ringR, count] of [[9.5, 9], [14.5, 13]] as const) {
      for (let i = 0; i < count; i++) {
        const a = -0.85 + (i / (count - 1)) * 2.5;
        const mx = p.x + Math.cos(a) * ringR;
        const mz = p.z + Math.sin(a) * ringR;
        const my = Math.max(groundY(mx, mz), SEA_LEVEL_Y + 0.6);
        opaque.setTag(17, my - 2, mx, my, mz);
        opaque.cylinder(mx, my - 2.0, mz, 0.25, 0.2, 2.8, 5, BRONZE_DARK);
        opaque.box(mx, my + 1.2, mz, 2.4, 1.4, 0.22, SOLAR_SLATE, 1, 1, a + Math.PI * 0.5);
      }
    }
    emissive.setTag(17, baseY, p.x, baseY + 23.0, p.z, ANIM_STATIC, 0.4, 1.0);
    emissive.dome(p.x, baseY + 22.8, p.z, 2.1, 2.6, 2.1, 10, 6, CHAMPAGNE_GLOW, 0, Math.PI);
    emissive.cylinder(p.x, baseY + 24.5, p.z, 1.1, 0.2, 7.5, 8, GOLD_GLOW, false, false);
  }

  // -------------------------------------------------------------------------
  // SLOT 18: hillside_funicular — Arched limestone viaduct & funicular track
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
    opaque.setTag(18, midF[1] - 8, midF[0], midF[1], midF[2]);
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
    for (const st of [funPts[0]!, funPts[funPts.length - 1]!]) {
      opaque.box(st[0], st[1] + 1.3, st[2], 4.2, 2.4, 3.6, IVORY, 1.05, 1.05, 0.375);
      opaque.box(st[0], st[1] + 2.7, st[2], 4.8, 0.35, 4.2, BRONZE, 1, 1, 0.375);
    }
    // Sculpted cedar-and-brass funicular carriage ascending mid-viaduct
    opaque.box(midF[0], midF[1] + 1.4, midF[2], 2.1, 1.8, 3.8, CEDAR, 0.92, 0.92, 0.375);
    opaque.box(midF[0], midF[1] + 2.45, midF[2], 2.3, 0.28, 4.0, GOLD_LEAF, 1, 1, 0.375);
  }

  // -------------------------------------------------------------------------
  // SLOT 19: tensegrity_skybridges — Graceful Buckminster skybridges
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
      opaque.setTag(19, my - 12, mx, my, mz);
      opaque.archSpan(a.x, yA, a.z, b.x, yB, b.z, 3.8, 2.4, 0.65, 8, IVORY_WARM);
      opaque.archSpan(a.x, yA + 0.5, a.z, b.x, yB + 0.5, b.z, 7.2, 0.35, 0.35, 8, BRONZE);
      glass.setTag(19, my - 12, mx, my, mz, ANIM_STATIC, i * 0.5, 0.48);
      glass.archSpan(a.x, yA + 1.05, a.z, b.x, yB + 1.05, b.z, 3.8, 2.25, 0.9, 6, GLASS_TINT);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 20: geodesic_biodome — Iconic Fuller Conservatory biodome (r = 13)
  // -------------------------------------------------------------------------
  {
    const p = atUV(-48, 18);
    const rad = 13.0;
    opaque.setTag(20, p.y - 4.5, p.x, p.y, p.z);
    opaque.cylinder(p.x, p.y - 5.0, p.z, rad * 1.12, rad * 1.04, 6.2, seg(18, 12), LIMESTONE);
    opaque.torus(p.x, p.y + 1.2, p.z, rad * 1.01, 0.45, seg(18, 12), 6, IVORY_WARM);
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
    opaque.treeCluster(p.x, p.y + 1.0, p.z, 4.6, 8.8, FOLIAGE_DEEP);
    opaque.treeCluster(p.x - 4.2, p.y + 1.0, p.z + 2.4, 3.2, 6.2, FOLIAGE_BRIGHT);
    opaque.treeCluster(p.x + 3.8, p.y + 1.0, p.z - 2.6, 3.4, 6.6, FOLIAGE_LIME);
    glass.setTag(20, p.y - 4.5, p.x, p.y + 1.2, p.z, ANIM_STATIC, 0.2, 0.46);
    glass.dome(p.x, p.y + 1.2, p.z, rad * 0.99, rad * 0.87, rad * 0.99, seg(16, 10), seg(7, 5), GLASS_TINT);
    emissive.setTag(20, p.y, p.x, p.y + 4.5, p.z, ANIM_STATIC, 0.8, 0.52);
    emissive.dome(p.x, p.y + 2.0, p.z, rad * 0.55, rad * 0.42, rad * 0.55, 10, 4, GOLD_GLOW);
  }

  // -------------------------------------------------------------------------
  // SLOT 21: sunken_obelisks — 6 towering Atlantean Marble-and-Gold Obelisks
  // Rising straight out of the turquoise ocean around the cove
  // -------------------------------------------------------------------------
  {
    const obelisks: ReadonlyArray<readonly [number, number, number, number]> = [
      [-18, -214, 24.5, 0.2],
      [24, -198, 22.0, 0.45],
      [62, -176, 20.5, 0.15],
      [108, -168, 23.0, 0.35],
      [158, -184, 25.5, 0.55],
      [196, -208, 24.0, 0.25],
    ];
    for (let i = 0; i < obelisks.length; i++) {
      const [ox, oz, height, rot] = obelisks[i]!;
      opaque.setTag(21, SEA_LEVEL_Y - 7, ox, SEA_LEVEL_Y, oz, ANIM_STATIC, i * 0.5);
      // Stepped submerged limestone plinth breaking the waterline
      opaque.box(ox, SEA_LEVEL_Y - 2.5, oz, 5.4, 7.0, 5.4, LIMESTONE, 0.84, 0.84, rot);
      opaque.box(ox, SEA_LEVEL_Y + 1.8, oz, 4.0, 1.8, 4.0, MARBLE_WHITE, 0.88, 0.88, rot);
      // Tall 4-sided tapered carved white-marble obelisk shaft
      const shaftH = height - 5.2;
      opaque.box(ox, SEA_LEVEL_Y + 2.7 + shaftH * 0.5, oz, 2.7, shaftH, 2.7, MARBLE_WHITE, 0.48, 0.48, rot);
      // 2 bronze collar rings
      opaque.box(ox, SEA_LEVEL_Y + 2.7 + shaftH * 0.35, oz, 2.55, 0.48, 2.55, BRONZE, 1, 1, rot);
      opaque.box(ox, SEA_LEVEL_Y + 2.7 + shaftH * 0.72, oz, 1.95, 0.45, 1.95, BRONZE, 1, 1, rot);
      // Gleaming gilded gold pyramidion tip
      opaque.cylinder(ox, SEA_LEVEL_Y + 2.7 + shaftH, oz, 0.96, 0.04, 3.1, 4, GOLD_LEAF, true, false, 0);
      emissive.setTag(21, SEA_LEVEL_Y, ox, SEA_LEVEL_Y + height, oz, ANIM_STATIC, i * 0.9, 0.82);
      emissive.cylinder(ox, SEA_LEVEL_Y + 2.7 + shaftH + 0.4, oz, 0.82, 0.05, 2.8, 4, GOLD_GLOW, false, false);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 22: sea_ziggurat — Colossal Stepped Atlantean Sea-Ziggurat (-46, -235)
  // Visible right between the iPhone and MacBook with 4 pouring waterfalls!
  // -------------------------------------------------------------------------
  const zigX = -46;
  const zigZ = -235;
  const zigTopY = SEA_LEVEL_Y + 24.5;
  {
    const rot = 0.22;
    const cos = Math.cos(rot);
    const sin = Math.sin(rot);
    opaque.setTag(22, SEA_LEVEL_Y - 7, zigX, SEA_LEVEL_Y + 8, zigZ);

    // 5 dramatic receding white-marble & jade-terrace tiers
    const tiers = 5;
    const baseW = 34.0;
    const tierH = 4.6;
    for (let t = 0; t < tiers; t++) {
      const w = baseW - t * 4.8;
      const y0 = SEA_LEVEL_Y - 2.0 + t * tierH;
      const yMid = y0 + tierH * 0.5;
      opaque.box(zigX, yMid, zigZ, w, tierH, w, t % 2 === 0 ? MARBLE_WHITE : IVORY_WARM, 0.93, 0.93, rot);
      // Jade glaze & bronze terrace cornice trim
      opaque.box(zigX, y0 + tierH - 0.3, zigZ, w * 0.96, 0.55, w * 0.96, JADE_GLAZE, 1, 1, rot);
      opaque.box(zigX, y0 + tierH + 0.15, zigZ, w * 0.92, 0.25, w * 0.92, BRONZE, 1, 1, rot);
      // Lush emerald terrace hedges on corners
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const lx = sx * (w * 0.41);
          const lz = sz * (w * 0.41);
          const wx = zigX + lx * cos + lz * sin;
          const wz = zigZ - lx * sin + lz * cos;
          opaque.dome(wx, y0 + tierH + 0.4, wz, 1.6, 1.3, 1.6, 6, 3, t % 2 === 0 ? FOLIAGE_BRIGHT : FOLIAGE_LIME);
        }
      }
    }

    // Grand central ceremonial staircase ascending the front (+Z) face
    for (let s = 0; s < 5; s++) {
      const dist = 15.8 - s * 2.4;
      const sy = SEA_LEVEL_Y + 0.2 + s * tierH;
      const wx = zigX + dist * sin;
      const wz = zigZ + dist * cos;
      opaque.box(wx, sy, wz, 5.4, tierH * 0.95, 3.6, MARBLE_WHITE, 0.95, 0.95, rot);
      opaque.box(wx - 2.6 * cos, sy + 1.4, wz + 2.6 * sin, 0.5, 1.2, 3.6, BRONZE, 1, 1, rot);
      opaque.box(wx + 2.6 * cos, sy + 1.4, wz - 2.6 * sin, 0.5, 1.2, 3.6, BRONZE, 1, 1, rot);
    }

    // Golden sanctuary crown pavilion on top of ziggurat
    const crownY = SEA_LEVEL_Y - 2.0 + tiers * tierH;
    opaque.box(zigX, crownY + 0.6, zigZ, 9.6, 1.2, 9.6, GOLD_LEAF, 0.96, 0.96, rot);
    for (const sx of [-3.2, 3.2]) {
      for (const sz of [-3.2, 3.2]) {
        const px = zigX + sx * cos + sz * sin;
        const pz = zigZ - sx * sin + sz * cos;
        opaque.cylinder(px, crownY + 1.2, pz, 0.55, 0.48, 5.2, 8, MARBLE_WHITE);
      }
    }
    opaque.dome(zigX, crownY + 6.4, zigZ, 4.6, 3.6, 4.6, 12, 6, GOLD_LEAF);
    opaque.cylinder(zigX, crownY + 9.8, zigZ, 0.25, 0.05, 2.8, 6, GOLD_LEAF);
    emissive.setTag(22, SEA_LEVEL_Y, zigX, crownY + 4.0, zigZ, ANIM_STATIC, 0.6, 0.92);
    emissive.dome(zigX, crownY + 3.4, zigZ, 2.3, 2.5, 2.3, 8, 5, GOLD_GLOW, 0, Math.PI);

    // 4 translucent turquoise waterfalls pouring down all 4 stepped faces into the ocean!
    const wfDirs: ReadonlyArray<readonly [number, number]> = [
      [0, 1],
      [1, 0],
      [-1, 0],
      [0, -1],
    ];
    for (let f = 0; f < wfDirs.length; f++) {
      const [dx, dz] = wfDirs[f]!;
      const wxDir = dx * cos + dz * sin;
      const wzDir = -dx * sin + dz * cos;
      const sideX = -wzDir;
      const sideZ = wxDir;
      // Offset front waterfall slightly beside the grand staircase
      const latOff = f === 0 ? 4.4 : 0;
      const pts: [number, number, number][] = [
        [zigX + wxDir * 5.8 + sideX * latOff, crownY + 0.2, zigZ + wzDir * 5.8 + sideZ * latOff],
        [zigX + wxDir * 11.2 + sideX * latOff, SEA_LEVEL_Y + 11.0, zigZ + wzDir * 11.2 + sideZ * latOff],
        [zigX + wxDir * 16.8 + sideX * latOff, SEA_LEVEL_Y + 0.1, zigZ + wzDir * 16.8 + sideZ * latOff],
      ];
      glass.setTag(22, SEA_LEVEL_Y, zigX, SEA_LEVEL_Y + 10, zigZ, ANIM_STATIC, f * 0.7, 0.68);
      glass.ribbon(pts, [sideX, 0, sideZ], 1.4, 2.5, WATER_TINT, 0.95, 0.65);
      // Foaming turquoise splash basin at sea level
      const endPt = pts[2]!;
      glass.torus(endPt[0], SEA_LEVEL_Y + 0.25, endPt[2], 2.6, 0.55, 10, 4, WATER_FOAM);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 23: colossus_statue — Monumental Bronze Colossus of the Prompt (h ~28)
  // Standing proudly on the harbor breakwater headland (u = 42, v = -24)
  // -------------------------------------------------------------------------
  {
    const p = atUV(42, -24);
    const baseY = Math.max(p.y, SEA_LEVEL_Y + 0.6);
    opaque.setTag(23, baseY - 4, p.x, baseY + 12, p.z);

    // Monumental stepped marble & limestone pedestal (h = 6)
    opaque.box(p.x, baseY - 1.5, p.z, 9.6, 5.0, 9.6, LIMESTONE, 0.88, 0.88, 0.375);
    opaque.box(p.x, baseY + 3.0, p.z, 7.6, 4.2, 7.6, MARBLE_WHITE, 0.84, 0.84, 0.375);
    opaque.box(p.x, baseY + 5.4, p.z, 6.8, 0.65, 6.8, GOLD_LEAF, 1, 1, 0.375);

    const feetY = baseY + 5.7;
    // Sculpted heroic robed legs & pleated classical bronze skirt
    opaque.cylinder(p.x, feetY, p.z, 3.0, 2.25, 10.5, seg(12, 8), BRONZE);
    opaque.cylinder(p.x - 1.1, feetY, p.z + 0.4, 1.15, 0.95, 9.8, 7, BRONZE_DARK);
    opaque.cylinder(p.x + 1.1, feetY, p.z - 0.3, 1.15, 0.95, 9.8, 7, BRONZE_DARK);
    // Golden waist sash
    opaque.torus(p.x, feetY + 10.4, p.z, 2.35, 0.36, 12, 5, GOLD_LEAF);
    // Broad heroic bronze torso & draped shoulder cloak
    opaque.box(p.x, feetY + 13.8, p.z, 4.9, 6.6, 2.9, BRONZE, 1.16, 1.08, 0.25);
    opaque.tube(
      [
        [p.x - 2.6, feetY + 16.8, p.z + 0.8],
        [p.x + 0.4, feetY + 13.6, p.z + 1.6],
        [p.x + 2.4, feetY + 10.2, p.z + 0.5],
      ],
      0.85,
      0.65,
      6,
      BRONZE_DARK,
    );
    // Neck & sculpted classical head
    opaque.cylinder(p.x, feetY + 17.0, p.z, 0.95, 0.85, 1.4, 8, BRONZE);
    opaque.dome(p.x, feetY + 19.6, p.z, 1.55, 1.9, 1.65, 10, 6, BRONZE, 0, Math.PI);
    // Radiant 7-ray golden sunburst crown
    opaque.torus(p.x, feetY + 20.6, p.z, 1.62, 0.22, 12, 5, GOLD_LEAF);
    for (let r = 0; r < 7; r++) {
      const a = -Math.PI * 0.42 + (r / 6) * Math.PI * 0.84;
      opaque.tube(
        [
          [p.x + Math.sin(a) * 1.5, feetY + 20.8 + Math.cos(a) * 0.6, p.z],
          [p.x + Math.sin(a) * 4.4, feetY + 22.8 + Math.cos(a) * 2.4, p.z],
        ],
        0.24,
        0.04,
        4,
        GOLD_LEAF,
      );
    }

    // Left arm holding a bronze scroll tablet at chest
    opaque.tube(
      [
        [p.x - 2.8, feetY + 16.4, p.z],
        [p.x - 4.0, feetY + 13.2, p.z + 0.8],
        [p.x - 2.4, feetY + 12.2, p.z + 2.0],
      ],
      0.78,
      0.56,
      6,
      BRONZE,
    );
    // Right arm raised triumphantly skyward!
    const handX = p.x + 3.8;
    const handY = feetY + 23.4;
    const handZ = p.z + 1.2;
    opaque.tube(
      [
        [p.x + 2.8, feetY + 16.4, p.z],
        [p.x + 4.4, feetY + 19.8, p.z + 0.6],
        [handX, handY, handZ],
      ],
      0.8,
      0.56,
      6,
      BRONZE,
    );

    // Glowing golden open laptop/tablet raised skyward!
    opaque.box(handX, handY + 0.35, handZ, 3.6, 0.28, 2.4, GOLD_LEAF, 1, 1, 0.22);
    opaque.box(handX - 0.1, handY + 1.6, handZ - 1.0, 3.6, 2.4, 0.24, GOLD_LEAF, 1, 1, 0.22);
    emissive.setTag(23, baseY, handX, handY + 1.6, handZ, ANIM_STATIC, 0.4, 1.0);
    emissive.box(handX - 0.05, handY + 1.6, handZ - 0.82, 3.1, 1.95, 0.14, CHAMPAGNE_GLOW, 1, 1, 0.22);
    emissive.dome(handX, handY + 1.9, handZ - 0.4, 2.4, 2.2, 2.4, 8, 5, GOLD_GLOW, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 24: agent_foundry — Crystalline-and-limestone compute pavilion
  // -------------------------------------------------------------------------
  {
    const p = atUV(52, 42);
    opaque.setTag(24, p.y - 3.5, p.x, p.y, p.z);
    opaque.cylinder(p.x, p.y - 4.0, p.z, 8.8, 7.6, 5.2, 8, LIMESTONE);
    opaque.cylinder(p.x, p.y + 1.2, p.z, 6.4, 7.2, 4.6, 8, IVORY_WARM);
    opaque.cylinder(p.x, p.y + 5.8, p.z, 9.6, 4.4, 1.8, 8, PEARL);
    emissive.setTag(24, p.y, p.x, p.y + 6.0, p.z, ANIM_STATIC, 0.5, 0.95);
    emissive.cylinder(p.x, p.y + 2.2, p.z, 1.4, 0.35, 11.5, 6, GOLD_GLOW);
    emissive.cylinder(p.x - 2.6, p.y + 2.2, p.z + 1.5, 0.9, 0.25, 8.2, 6, CHAMPAGNE_GLOW);
    emissive.cylinder(p.x + 2.6, p.y + 2.2, p.z - 1.5, 0.9, 0.25, 8.6, 6, CHAMPAGNE_GLOW);
  }

  // -------------------------------------------------------------------------
  // SLOT 25: luminous_midrise — Second ring of 7 mid-rise solarpunk towers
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
    opaque.setTag(25, p.y - 4.0, p.x, p.y, p.z);
    opaque.cylinder(p.x, p.y - 4.5, p.z, rad * 1.15, rad * 0.78, h + 4.5, seg(10, 7), IVORY);
    for (let k = 1; k <= 4; k++) {
      const ly = p.y + (k / 5) * h;
      const lr = rad * (1.06 - k * 0.08);
      opaque.torus(p.x, ly, p.z, lr, 0.34, seg(12, 8), 5, k % 2 === 0 ? BRONZE : IVORY_WARM);
      if (k === 2 || k === 4) {
        opaque.torus(p.x, ly + 0.35, p.z, lr * 0.94, 0.42, seg(10, 7), 4, FOLIAGE_BRIGHT);
      }
    }
    emissive.setTag(25, p.y, p.x, p.y + h * 0.5, p.z, ANIM_STATIC, i * 0.7, 0.75);
    for (let s = 0; s < 3; s++) {
      const a = (s / 3) * Math.PI * 2 + i * 0.4;
      const vx = p.x + Math.cos(a) * rad * 0.95;
      const vz = p.z + Math.sin(a) * rad * 0.95;
      emissive.cylinder(vx, p.y + 3.0, vz, 0.16, 0.12, h - 4.0, 4, AMBER_WARM, false, false);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 26: arcology_spires — 3 monumental ivory cloud-piercing spires
  // -------------------------------------------------------------------------
  const spireSpecs: ReadonlyArray<readonly [number, number, number, number]> = [
    [2, 64, 33, 7.8],
    [-30, 60, 23, 6.2],
    [34, 58, 26, 6.5],
  ];
  const spireAnchors: TowerAnchor[] = [];
  for (let i = 0; i < spireSpecs.length; i++) {
    const [u, v, targetTopY, rad] = spireSpecs[i]!;
    const p = atUV(u, v);
    const height = Math.max(22, targetTopY - p.y);
    spireAnchors.push({ x: p.x, z: p.z, baseY: p.y, topY: p.y + height, radius: rad });
    opaque.setTag(26, p.y - 5.0, p.x, p.y, p.z);
    opaque.cylinder(p.x, p.y - 6.0, p.z, rad * 1.28, rad * 1.05, 8.0, seg(14, 10), LIMESTONE);
    opaque.cylinder(p.x, p.y + 1.5, p.z, rad * 0.8, rad * 0.22, height - 5.0, seg(12, 8), SOLAR_SLATE);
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
    const gardenLevels = [0.25, 0.5, 0.74];
    for (const frac of gardenLevels) {
      const gy = p.y + height * frac;
      const gr = rad * (1.04 - frac * 0.62);
      opaque.cylinder(p.x, gy, p.z, gr * 1.08, gr * 0.98, 1.0, seg(14, 9), IVORY);
      opaque.torus(p.x, gy + 0.9, p.z, gr * 0.9, 0.68, seg(14, 9), 5, FOLIAGE_BRIGHT);
    }
    opaque.cylinder(p.x, p.y + height - 4.5, p.z, rad * 0.28, 0.3, 4.5, 8, BRONZE);
    opaque.cylinder(p.x, p.y + height, p.z, 0.3, 0.05, 4.2, 6, GOLD_LEAF);
    opaque.torus(p.x, p.y + height - 3.0, p.z, rad * 0.4, 0.28, 12, 5, BRONZE);
  }

  // -------------------------------------------------------------------------
  // SLOT 27: suspended_sky_park — Botanical sky-deck canopy with waterfalls
  // -------------------------------------------------------------------------
  {
    const central = spireAnchors[0]!;
    const west = spireAnchors[1]!;
    const east = spireAnchors[2]!;
    const deckY = 14.0;

    for (const [a, b] of [[west, central], [central, east]] as const) {
      const mx = (a.x + b.x) * 0.5;
      const mz = (a.z + b.z) * 0.5;
      opaque.setTag(27, central.baseY, mx, deckY, mz);
      opaque.archSpan(a.x, deckY, a.z, b.x, deckY, b.z, 3.2, 8.8, 1.9, 8, IVORY_WARM);
      for (let t = 0.2; t <= 0.81; t += 0.2) {
        const tx = a.x + (b.x - a.x) * t;
        const tz = a.z + (b.z - a.z) * t;
        const ty = deckY + Math.sin(t * Math.PI) * 3.2;
        opaque.treeCluster(tx, ty + 0.1, tz, 2.3, 4.4, t > 0.5 ? FOLIAGE_LIME : FOLIAGE_BRIGHT);
      }
      glass.setTag(27, central.baseY, mx, deckY, mz, ANIM_STATIC, 0, 0.46);
      glass.archSpan(a.x, deckY + 1.0, a.z, b.x, deckY + 1.0, b.z, 3.2, 8.5, 0.95, 6, GLASS_TINT);

      const wfTopY = deckY + 2.4;
      const wfBotY = Math.min(groundY(mx, mz) + 1.0, deckY - 6.0);
      glass.setTag(27, wfBotY, mx, wfTopY, mz, ANIM_STATIC, 0.5, 0.58);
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
      glass.dome(mx, wfBotY + 0.6, mz + 6.6, 3.8, 2.0, 3.8, 8, 4, WATER_FOAM);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 28: aerodyne_lanes — Curved ivory landing-petal decks + sculpted aerial arches
  // -------------------------------------------------------------------------
  {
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
        opaque.setTag(28, sp.baseY, lx, ly, lz);
        opaque.cylinder(lx, ly, lz, 3.6, 4.1, 0.65, 10, IVORY_WARM);
        opaque.archSpan(sp.x, ly - 1.5, sp.z, lx, ly, lz, 0.6, 1.4, 0.65, 4, BRONZE);
        emissive.setTag(28, sp.baseY, lx, ly + 0.4, lz, ANIM_STATIC, i + k * 0.8, 0.85);
        emissive.torus(lx, ly + 0.42, lz, 3.85, 0.14, 12, 4, TURQUOISE_GLOW);
      }
    }
    // Sculpted solid ivory-and-bronze aerial arch portals framing flying-car corridors
    const archCoords: ReadonlyArray<readonly [number, number, number, number]> = [
      [-74, 15, -296, 0.2],
      [-18, 17, -308, 0.35],
      [42, 13, -292, 0.15],
      [104, 11, -280, 0.5],
      [158, 18, -286, 0.8],
    ];
    for (let i = 0; i < archCoords.length; i++) {
      const [ax, ay, az, rot] = archCoords[i]!;
      opaque.setTag(28, ay - 8, ax, ay, az);
      opaque.torus(ax, ay, az, 4.8, 0.42, 14, 5, MARBLE_WHITE, Math.PI * 0.5, rot);
      opaque.torus(ax, ay, az, 5.3, 0.24, 14, 5, BRONZE, Math.PI * 0.5, rot);
      emissive.setTag(28, ay - 8, ax, ay, az, ANIM_STATIC, i * 0.7, 0.72);
      emissive.torus(ax, ay, az, 4.35, 0.12, 12, 4, i % 2 === 0 ? TURQUOISE_GLOW : GOLD_GLOW, Math.PI * 0.5, rot);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 29: floating_sanctuaries — 4 terraced Atlantean floating temple-islands
  // with stepped white-marble undersides, lush canopies, pavilions & waterfalls!
  // -------------------------------------------------------------------------
  {
    const floaters: ReadonlyArray<readonly [number, number, number, number]> = [
      [-108, -285, 16, 8.2],
      [-52, -325, 24, 9.2],
      [76, -285, 20, 8.4],
      [202, -315, 25, 8.8],
    ];
    for (let i = 0; i < floaters.length; i++) {
      const [fx, fz, y, rad] = floaters[i]!;
      const phase = i * 1.7;
      opaque.setTag(29, y - 16, fx, y, fz, ANIM_FLOAT, phase);
      // Stepped white-marble underside tiers
      opaque.cylinder(fx, y - rad * 0.34, fz, rad * 0.74, rad * 1.0, rad * 0.34, seg(12, 8), MARBLE_WHITE);
      opaque.cylinder(fx, y - rad * 0.64, fz, rad * 0.42, rad * 0.72, rad * 0.3, seg(12, 8), LIMESTONE);
      opaque.cylinder(fx, y - rad * 0.92, fz, 0.8, rad * 0.42, rad * 0.28, seg(10, 7), BRONZE_DARK);
      opaque.torus(fx, y - rad * 0.34, fz, rad * 0.76, 0.28, 14, 5, GOLD_LEAF);
      // Lush emerald meadow cap
      opaque.cylinder(fx, y, fz, rad * 0.98, rad * 0.92, 0.95, seg(12, 8), FOLIAGE_BRIGHT);
      // Tiny domed Atlantean marble pavilion & trees on top
      opaque.cylinder(fx, y + 0.95, fz, rad * 0.36, rad * 0.32, 3.3, 8, MARBLE_WHITE);
      opaque.dome(fx, y + 4.2, fz, rad * 0.46, rad * 0.34, rad * 0.46, 8, 4, GOLD_LEAF);
      opaque.treeCluster(fx - rad * 0.48, y + 0.85, fz + rad * 0.2, 2.2, 4.4, FOLIAGE_LIME);
      opaque.treeCluster(fx + rad * 0.45, y + 0.85, fz - rad * 0.25, 2.0, 4.0, FOLIAGE_DEEP);
      // Pouring translucent waterfall spilling off the floating sanctuary!
      glass.setTag(29, y - 16, fx, y, fz, ANIM_FLOAT, phase, 0.56);
      glass.ribbon(
        [
          [fx + rad * 0.22, y + 0.4, fz + rad * 0.94],
          [fx + rad * 0.24, y - rad * 1.1, fz + rad * 1.04],
          [fx + rad * 0.26, y - rad * 2.5, fz + rad * 1.12],
        ],
        [1, 0, 0],
        0.95,
        1.8,
        WATER_TINT,
        0.92,
        0.12,
      );
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 30: world_tree_spire — Monumental Sci-Fi Yggdrasil World-Tree Arcology
  // Rising from island summit (u = 4, v = 42), crowning at y = +35!
  // -------------------------------------------------------------------------
  {
    const p = atUV(4, 42);
    const baseY = p.y;
    const targetCrownY = 35.0;
    const h = Math.max(24, targetCrownY - baseY);
    opaque.setTag(30, baseY - 5, p.x, baseY + h * 0.4, p.z);

    // Terraced stone root-sanctuary base
    opaque.cylinder(p.x, baseY - 5.5, p.z, 11.5, 8.8, 7.2, 12, LIMESTONE);
    // 6 braided sculpted golden-cedar & ivory trunk ribs spiraling up to y = +31
    for (let r = 0; r < 6; r++) {
      const a0 = (r / 6) * Math.PI * 2;
      const pts: [number, number, number][] = [];
      const steps = seg(12, 8);
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        const twist = t * 2.1;
        // Wide flared roots -> slender braided waist -> flaring boughs at top
        const rr = 6.8 * Math.pow(1 - t, 1.5) + 2.4 + Math.pow(t, 2.2) * 5.2;
        pts.push([
          p.x + Math.cos(a0 + twist) * rr,
          baseY - 1.0 + t * (h - 3.0),
          p.z + Math.sin(a0 + twist) * rr,
        ]);
      }
      opaque.tube(pts, 1.35, 0.65, 5, r % 2 === 0 ? CEDAR : IVORY_WARM);
    }
    // Central luminous golden sap core
    opaque.cylinder(p.x, baseY + 1.0, p.z, 2.4, 1.6, h - 5.0, 8, GOLD_LEAF);

    // 3 vast cantilevered circular emerald-canopy decks with hanging garden curtains
    const canopyDecks: ReadonlyArray<readonly [number, number]> = [
      [14.0, 12.5],
      [23.0, 16.5],
      [31.0, 11.5],
    ];
    for (let d = 0; d < canopyDecks.length; d++) {
      const [cy, cr] = canopyDecks[d]!;
      // Carved marble underside saucer + bronze rim
      opaque.cylinder(p.x, cy - 1.2, p.z, cr * 0.55, cr, 1.4, seg(16, 10), MARBLE_WHITE);
      opaque.torus(p.x, cy + 0.15, p.z, cr * 0.99, 0.35, seg(16, 10), 5, GOLD_LEAF);
      // Lush layered emerald canopy domes
      opaque.dome(p.x, cy + 0.2, p.z, cr * 0.96, 3.6 + d * 0.5, cr * 0.96, seg(14, 9), 5, d === 1 ? FOLIAGE_BRIGHT : FOLIAGE_DEEP);
      opaque.dome(p.x, cy + 1.8, p.z, cr * 0.68, 2.8, cr * 0.68, seg(12, 8), 4, FOLIAGE_LIME);
      // Hanging emerald garden curtains around perimeter
      const curtains = seg(10, 6);
      for (let c = 0; c < curtains; c++) {
        const a = (c / curtains) * Math.PI * 2 + d * 0.4;
        const cx = p.x + Math.cos(a) * cr * 0.94;
        const cz = p.z + Math.sin(a) * cr * 0.94;
        opaque.box(cx, cy - 2.6, cz, 1.1, 4.4, 0.45, FOLIAGE_LIME, 0.85, 1, a);
      }
    }
    // Radiant golden crown finial at y = +35
    opaque.dome(p.x, targetCrownY - 1.2, p.z, 3.8, 2.4, 3.8, 10, 5, GOLD_LEAF);
    emissive.setTag(30, baseY, p.x, targetCrownY, p.z, ANIM_STATIC, 0.5, 0.78);
    emissive.torus(p.x, targetCrownY - 0.5, p.z, 4.4, 0.22, 16, 4, GOLD_GLOW);
  }

  // -------------------------------------------------------------------------
  // SLOT 31: matcha_observatory — Whimsical terraced jade-and-ivory spire
  // -------------------------------------------------------------------------
  {
    const p = atUV(-62, 54);
    const targetCrownY = 26.0;
    const domeBaseY = targetCrownY - 3.2;
    const towerBaseY = p.y + 1.0;
    const tiers = 4;
    const tierH = Math.max(3.5, (domeBaseY - towerBaseY) / tiers);
    opaque.setTag(31, p.y - 4.5, p.x, p.y, p.z);
    opaque.cylinder(p.x, p.y - 5.0, p.z, 7.2, 6.0, 6.2, 10, LIMESTONE);
    for (let t = 0; t < tiers; t++) {
      const y0 = towerBaseY + t * tierH;
      const r = 5.6 - t * 0.78;
      opaque.cylinder(p.x, y0, p.z, r * 0.85, r * 0.78, tierH * 0.92, 10, t % 2 === 0 ? IVORY_WARM : JADE_GLAZE);
      opaque.cylinder(p.x, y0 + tierH * 0.88, p.z, r * 1.24, r * 0.92, 0.95, 10, JADE_LIGHT);
      opaque.torus(p.x, y0 + tierH * 0.92, p.z, r * 1.16, 0.2, 12, 5, BRONZE);
    }
    glass.setTag(31, p.y, p.x, targetCrownY, p.z, ANIM_FLOAT, 0.8, 0.66);
    glass.dome(p.x, targetCrownY, p.z, 4.6, 3.8, 4.6, 12, 6, GLASS_JADE, Math.PI * 0.2, Math.PI);
    opaque.setTag(31, p.y, p.x, targetCrownY + 0.4, p.z, ANIM_ORBIT, 0.5);
    opaque.torus(p.x, targetCrownY + 0.4, p.z, 6.4, 0.26, 18, 5, BRONZE, 0.52, 0.3);
    opaque.torus(p.x, targetCrownY + 0.4, p.z, 5.2, 0.22, 16, 5, BRONZE, -0.62, 0.45);
    emissive.setTag(31, p.y, p.x, targetCrownY + 0.2, p.z, ANIM_FLOAT, 0.8, 0.85);
    emissive.dome(p.x, targetCrownY + 0.2, p.z, 2.0, 2.0, 2.0, 8, 4, TURQUOISE_GLOW, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 32: incoming_meteor — Colossal Sculpted Fiery Extinction Meteor
  // (-95, +28, -340) in open sky left of MacBook! (Fades to 0 on beat 33)
  // -------------------------------------------------------------------------
  const meteorPos: readonly [number, number, number] = [-95, 28, -340];
  {
    const [mx, my, mz] = meteorPos;
    opaque.setTag(32, my + 24, mx, my, mz, ANIM_STATIC, 0.3);
    // Jagged faceted dark-basalt asteroid body (radius ~10)
    opaque.dome(mx, my, mz, 10.2, 8.6, 9.4, 9, 6, BASALT_DARK, 0, Math.PI);
    // Protruding rocky crag facets
    const crags: ReadonlyArray<readonly [number, number, number, number]> = [
      [5.5, 2.8, 3.5, 4.6],
      [-5.2, -3.2, 4.0, 4.4],
      [2.2, -5.0, -3.5, 4.2],
      [-4.8, 4.2, -3.2, 4.8],
      [6.2, -2.2, -2.8, 3.8],
    ];
    for (const [dx, dy, dz, r] of crags) {
      opaque.dome(mx + dx, my + dy, mz + dz, r, r * 0.82, r * 0.9, 6, 4, OBSIDIAN, 0, Math.PI);
    }

    // Glowing molten magma cracks wrapping the basalt hull
    emissive.setTag(32, my + 24, mx, my, mz, ANIM_STATIC, 0.4, 1.0);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.3;
      emissive.tube(
        [
          [mx + Math.cos(a) * 9.8, my - 2.5, mz + Math.sin(a) * 9.2],
          [mx + Math.cos(a + 0.6) * 10.4, my + 1.8, mz + Math.sin(a + 0.6) * 9.6],
          [mx + Math.cos(a + 1.1) * 9.4, my + 5.2, mz + Math.sin(a + 1.1) * 8.8],
        ],
        0.55,
        0.28,
        5,
        MOLTEN_RED,
      );
    }

    // Dramatic sweeping sculpted fiery atmospheric entry cone & bow shock!
    // Streaks diagonally from upper-left (-158, +64, -390) down toward the island!
    const tailPts: ReadonlyArray<readonly [number, number, number]> = [
      [mx + 4.5, my - 3.0, mz + 3.5],
      [mx - 10, my + 6, mz - 8],
      [mx - 32, my + 19, mz - 26],
      [mx - 58, my + 34, mz - 48],
    ];
    emissive.tube(tailPts, 10.8, 1.6, 10, FLAME_ORANGE);
    emissive.tube(
      [
        [mx + 5.0, my - 3.2, mz + 3.8],
        [mx - 14, my + 8.5, mz - 11],
        [mx - 42, my + 25, mz - 34],
      ],
      6.4,
      0.8,
      8,
      FLAME_YELLOW,
    );
    // Incandescent bow shock cap on leading bottom-right face
    emissive.dome(mx + 4.2, my - 2.6, mz + 3.2, 8.2, 7.2, 7.6, 8, 5, FLAME_YELLOW, 0, Math.PI);

    // Sculpted billowing dark-smoke wake chunks trailing behind
    opaque.dome(mx - 22, my + 14, mz - 18, 6.2, 5.4, 5.8, 7, 5, CHARCOAL_SMOKE, 0, Math.PI);
    opaque.dome(mx - 40, my + 24, mz - 34, 5.2, 4.6, 4.8, 7, 4, CHARCOAL_SMOKE, 0, Math.PI);
  }

  // -------------------------------------------------------------------------
  // SLOT 33: solar_railgun — Colossal Atlantean Gold-and-Marble Solar Cannon
  // On the eastern crest (u = 36, v = 48), aimed toward the western sky!
  // -------------------------------------------------------------------------
  {
    const p = atUV(36, 48);
    const baseY = p.y;
    const pivotY = baseY + 11.5;
    opaque.setTag(33, baseY - 4, p.x, pivotY, p.z);

    // Monumental stepped marble & bronze turret plinth
    opaque.cylinder(p.x, baseY - 4.5, p.z, 9.2, 7.6, 6.5, 10, LIMESTONE);
    opaque.cylinder(p.x, baseY + 2.0, p.z, 6.8, 5.6, 6.2, 10, MARBLE_WHITE);
    opaque.torus(p.x, baseY + 8.2, p.z, 5.8, 0.65, 14, 5, GOLD_LEAF);
    // Twin bronze trunnion cradle arms
    opaque.box(p.x, baseY + 10.6, p.z - 2.8, 2.8, 5.4, 1.3, BRONZE_DARK, 0.85, 1);
    opaque.box(p.x, baseY + 10.6, p.z + 2.8, 2.8, 5.4, 1.3, BRONZE_DARK, 0.85, 1);

    // Aim vector from eastern crest toward western meteor sky (-95, +28, -340)
    const dir = new THREE.Vector3(
      meteorPos[0] - p.x,
      meteorPos[1] - pivotY,
      meteorPos[2] - p.z,
    ).normalize();
    const right = new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize();

    // Giant tilted parabolic golden collector dish behind the breech
    const dishC = new THREE.Vector3(p.x, pivotY, p.z).addScaledVector(dir, -4.5);
    opaque.torus(dishC.x, dishC.y, dishC.z, 6.6, 0.65, 18, 6, GOLD_LEAF, 0.28, 1.25);
    opaque.dome(dishC.x, dishC.y, dishC.z, 5.8, 5.8, 2.6, 12, 5, BRONZE, 0, Math.PI);

    // Twin massive bronze rail-barrels extending 20u toward the western sky
    for (const side of [-1.45, 1.45]) {
      const bStart = new THREE.Vector3(p.x, pivotY, p.z).addScaledVector(right, side);
      const bEnd = bStart.clone().addScaledVector(dir, 20.5);
      opaque.tube(
        [
          [bStart.x, bStart.y, bStart.z],
          [bEnd.x, bEnd.y, bEnd.z],
        ],
        0.95,
        0.58,
        7,
        BRONZE,
      );
    }
    // Accelerator collar rings along the rail barrels
    for (const d of [5.5, 11.5, 17.5]) {
      const rp = new THREE.Vector3(p.x, pivotY, p.z).addScaledVector(dir, d);
      opaque.torus(rp.x, rp.y, rp.z, 2.35, 0.26, 12, 5, GOLD_LEAF, 0.22, 1.35);
      emissive.setTag(33, baseY, rp.x, rp.y, rp.z, ANIM_STATIC, d * 0.2, 0.9);
      emissive.torus(rp.x, rp.y, rp.z, 1.95, 0.14, 12, 4, TURQUOISE_GLOW, 0.22, 1.35);
    }

    // Crisp golden beam lance firing from the muzzle into the western sky!
    const muzzle = new THREE.Vector3(p.x, pivotY, p.z).addScaledVector(dir, 20.0);
    const beamTip = new THREE.Vector3(p.x, pivotY, p.z).addScaledVector(dir, 240.0);
    emissive.setTag(33, baseY, muzzle.x, muzzle.y, muzzle.z, ANIM_STATIC, 0.2, 0.96);
    emissive.tube(
      [
        [muzzle.x, muzzle.y, muzzle.z],
        [beamTip.x, beamTip.y, beamTip.z],
      ],
      1.15,
      0.35,
      8,
      BEACON_CORE,
    );
    emissive.tube(
      [
        [muzzle.x, muzzle.y, muzzle.z],
        [beamTip.x, beamTip.y, beamTip.z],
      ],
      2.3,
      0.85,
      8,
      GOLD_GLOW,
    );
  }

  // -------------------------------------------------------------------------
  // SLOT 34: captured_garden_moon — Sculpted Floating Garden-Moon (-92, 24, -360)
  // Cratered rocky underside + marble ruins + citrus forest + gilded temple + ring!
  // -------------------------------------------------------------------------
  {
    const cx = -92;
    const cy = 24;
    const cz = -360;
    const rad = 12.5;
    const phase = 1.2;

    opaque.setTag(34, cy - 18, cx, cy, cz, ANIM_FLOAT, phase);
    // Rocky cratered basalt asteroid underside hemisphere
    opaque.dome(cx, cy, cz, rad, rad * 0.88, rad, seg(14, 10), 6, BASALT_DARK, Math.PI * 0.48, Math.PI);
    // Crater rim ridges on rocky underside
    opaque.torus(cx - 4.2, cy - 5.2, cz + 6.4, 2.4, 0.52, 10, 4, LIMESTONE, 0.9, 0.4);
    opaque.torus(cx + 4.8, cy - 4.4, cz + 5.8, 1.9, 0.44, 10, 4, LIMESTONE, 0.8, -0.5);

    // Terraced white-marble garden plateau on top
    opaque.cylinder(cx, cy - 0.6, cz, rad * 1.02, rad * 0.95, 1.4, seg(16, 10), MARBLE_WHITE);
    opaque.cylinder(cx, cy + 0.8, cz, rad * 0.92, rad * 0.86, 0.85, seg(14, 10), FOLIAGE_BRIGHT);

    // Terraced marble ruins & colonnade arc
    for (let k = 0; k < 5; k++) {
      const a = -0.8 + k * 0.45;
      const rx = cx + Math.cos(a) * (rad * 0.68);
      const rz = cz + Math.sin(a) * (rad * 0.68);
      opaque.cylinder(rx, cy + 1.5, rz, 0.42, 0.36, 3.6 + (k % 2) * 0.9, 6, MARBLE_WHITE);
    }
    // Lush green citrus forest with golden fruit
    opaque.treeCluster(cx - 5.4, cy + 1.5, cz + 2.2, 2.8, 5.2, FOLIAGE_DEEP);
    opaque.treeCluster(cx + 5.0, cy + 1.5, cz - 2.6, 2.6, 4.8, FOLIAGE_LIME);
    opaque.treeCluster(cx - 2.2, cy + 1.5, cz - 5.4, 2.5, 4.6, FOLIAGE_BRIGHT);
    opaque.dome(cx - 4.6, cy + 4.2, cz + 2.8, 0.55, 0.55, 0.55, 5, 3, CITRUS_GOLD, 0, Math.PI);
    opaque.dome(cx + 4.4, cy + 3.9, cz - 2.0, 0.5, 0.5, 0.5, 5, 3, CITRUS_GOLD, 0, Math.PI);

    // Tiny gilded Atlantean temple crowning the Garden-Moon
    opaque.cylinder(cx, cy + 1.5, cz, 3.4, 3.0, 1.2, 8, MARBLE_WHITE);
    opaque.cylinder(cx, cy + 2.7, cz, 2.2, 2.0, 3.0, 8, IVORY_WARM);
    opaque.dome(cx, cy + 5.7, cz, 2.7, 2.2, 2.7, 10, 5, GOLD_LEAF);

    // Delicate tilted orbital ring around the Garden-Moon
    opaque.torus(cx, cy + 0.5, cz, rad * 1.48, 0.38, seg(28, 18), 5, GOLD_LEAF, 0.34, -0.22);
    emissive.setTag(34, cy - 18, cx, cy, cz, ANIM_FLOAT, phase, 0.72);
    emissive.torus(cx, cy + 0.5, cz, rad * 1.42, 0.16, seg(24, 14), 4, CHAMPAGNE_GLOW, 0.34, -0.22);

    // Waterfall mist trail spilling off the moon's front rim
    glass.setTag(34, cy - 18, cx, cy, cz, ANIM_FLOAT, phase, 0.54);
    glass.ribbon(
      [
        [cx + 1.8, cy + 1.0, cz + rad * 0.94],
        [cx + 2.2, cy - 8.5, cz + rad * 1.08],
        [cx + 2.6, cy - 19.0, cz + rad * 1.22],
      ],
      [1, 0, 0],
      1.2,
      2.8,
      WATER_TINT,
      0.9,
      0.08,
    );
  }

  // -------------------------------------------------------------------------
  // SLOT 35: space_elevator — Colossal marble-and-carbon tether + ribbon
  // -------------------------------------------------------------------------
  {
    const [ex, ez] = townToWorld(74, 12);
    const baseY = SEA_LEVEL_Y;
    opaque.setTag(35, baseY - 6, ex, baseY, ez);
    opaque.cylinder(ex, baseY - 6.0, ez, 15.0, 12.0, 10.0, seg(16, 10), LIMESTONE);
    opaque.cylinder(ex, baseY + 4.0, ez, 10.5, 5.2, 16.0, seg(12, 8), MARBLE_WHITE);
    opaque.torus(ex, baseY + 12.0, ez, 8.6, 0.95, seg(16, 10), 6, GOLD_LEAF);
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
    opaque.cylinder(ex, baseY + 18.0, ez, 1.35, 0.55, 192.0, 8, PEARL, false, false);
    emissive.setTag(35, baseY, ex, baseY + 90.0, ez, ANIM_STATIC, 0.2, 0.95);
    emissive.cylinder(ex, baseY + 14.0, ez, 1.85, 0.85, 196.0, 8, CHAMPAGNE_GLOW, false, false);
    for (const ry of [4, 22, 42, 75, 125]) {
      opaque.setTag(35, baseY, ex, ry, ez);
      opaque.torus(ex, ry, ez, 4.4, 0.42, 14, 5, GOLD_LEAF);
      emissive.torus(ex, ry, ez, 3.9, 0.24, 14, 4, GOLD_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 36: alien_scout_saucers — 3 Unmistakable Sculpted Alien Scout Saucers
  // Hovering in crisp formation over the open left ocean!
  // -------------------------------------------------------------------------
  {
    const saucers: ReadonlyArray<readonly [number, number, number, number]> = [
      [-135, 12, -260, 8.8],
      [-78, 18, -280, 7.8],
      [-112, 6, -230, 8.2],
    ];
    for (let i = 0; i < saucers.length; i++) {
      const [sx, sy, sz, rad] = saucers[i]!;
      const phase = i * 2.1;

      opaque.setTag(36, sy + 18, sx, sy, sz, ANIM_FLOAT, phase);
      // Sleek wide obsidian metallic lenticular disc (upper + lower hulls)
      opaque.dome(sx, sy, sz, rad, rad * 0.24, rad, seg(20, 12), 5, OBSIDIAN_SHEEN, 0, Math.PI * 0.5);
      opaque.dome(sx, sy, sz, rad * 0.96, rad * 0.22, rad * 0.96, seg(20, 12), 5, OBSIDIAN, Math.PI * 0.5, Math.PI);
      // Brushed gold rim bevel ring
      opaque.torus(sx, sy, sz, rad * 0.98, 0.44, seg(22, 14), 5, GOLD_LEAF);
      // 6 sculpted bronze radial rim fins
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2 + i * 0.5;
        const fx = sx + Math.cos(a) * (rad * 1.04);
        const fz = sz + Math.sin(a) * (rad * 1.04);
        opaque.box(fx, sy, fz, 2.2, 0.52, 0.95, BRONZE, 0.72, 0.72, -a);
      }

      // Glowing turquoise upper observation dome
      glass.setTag(36, sy + 18, sx, sy, sz, ANIM_FLOAT, phase, 0.72);
      glass.dome(sx, sy + rad * 0.16, sz, rad * 0.44, rad * 0.34, rad * 0.44, 14, 6, GLASS_JADE);
      emissive.setTag(36, sy + 18, sx, sy, sz, ANIM_FLOAT, phase, 0.92);
      emissive.dome(sx, sy + rad * 0.16, sz, rad * 0.32, rad * 0.24, rad * 0.32, 10, 5, TURQUOISE_GLOW);
      // Underside turquoise core ring
      emissive.torus(sx, sy - rad * 0.16, sz, rad * 0.46, 0.18, 14, 4, TURQUOISE_GLOW);

      // Soft downward observation cone beam toward the ocean
      const beamH = Math.max(10.0, sy - SEA_LEVEL_Y - 1.5);
      glass.setTag(36, sy + 18, sx, sy, sz, ANIM_FLOAT, phase, 0.24);
      glass.cylinder(sx, sy - rad * 0.2 - beamH, sz, rad * 0.75, rad * 0.22, beamH, 12, WATER_TINT, false, false);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 37: alien_mothership — Colossal Sculpted Alien Mothership Ark
  // Hovering majestically in the upper-left sky (-128, +32, -430, r ~32)
  // -------------------------------------------------------------------------
  {
    const mx = -128;
    const my = 32;
    const mz = -430;
    const outerR = 32.0;
    const phase = 0.6;

    opaque.setTag(37, my + 28, mx, my, mz, ANIM_FLOAT, phase);
    // Massive outer concentric obsidian-and-gold ring (radius ~32)
    opaque.torus(mx, my, mz, outerR, 2.4, seg(36, 22), 6, OBSIDIAN_SHEEN, 0.08, -0.04);
    opaque.torus(mx, my + 1.4, mz, outerR * 1.01, 0.85, seg(36, 22), 5, GOLD_LEAF, 0.08, -0.04);
    opaque.torus(mx, my - 1.4, mz, outerR * 0.98, 0.75, seg(32, 20), 5, BRONZE, 0.08, -0.04);

    // Inner counter-stepped ivory & obsidian habitat ring (radius 20)
    opaque.torus(mx, my + 1.8, mz, 20.0, 2.2, seg(28, 18), 6, IVORY_WARM, 0.08, -0.04);
    opaque.torus(mx, my - 1.6, mz, 19.2, 1.5, seg(28, 18), 5, OBSIDIAN, 0.08, -0.04);

    // 8 radial structural spokes connecting outer ring to central command hull
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      opaque.tube(
        [
          [mx + Math.cos(a) * 10.5, my, mz + Math.sin(a) * 10.5],
          [mx + Math.cos(a) * outerR, my + Math.sin(a) * 1.8, mz + Math.sin(a) * outerR],
        ],
        1.45,
        1.1,
        5,
        k % 2 === 0 ? OBSIDIAN_SHEEN : BRONZE,
      );
    }

    // Monumental central terraced obsidian, ivory & gold command hull
    opaque.cylinder(mx, my - 7.5, mz, 6.2, 12.8, 7.5, 8, OBSIDIAN);
    opaque.cylinder(mx, my, mz, 13.4, 9.6, 5.2, 8, MARBLE_WHITE);
    opaque.cylinder(mx, my + 5.2, mz, 8.8, 3.6, 6.4, 8, OBSIDIAN_SHEEN);
    // Central gold-and-emerald core spire above and below
    opaque.cylinder(mx, my + 11.4, mz, 2.4, 0.45, 9.2, 8, GOLD_LEAF);
    opaque.cylinder(mx, my - 14.5, mz, 0.65, 3.2, 7.2, 8, GOLD_LEAF);

    // Glowing emerald-gold heart & hangar bay accents
    emissive.setTag(37, my + 28, mx, my, mz, ANIM_FLOAT, phase, 0.96);
    emissive.dome(mx, my + 6.0, mz, 4.6, 4.2, 4.6, 10, 6, EMERALD_GLOW, 0, Math.PI);
    emissive.torus(mx, my + 0.2, mz, 26.0, 0.42, seg(32, 20), 4, GOLD_GLOW, 0.08, -0.04);
    emissive.torus(mx, my - 4.2, mz, 11.5, 0.36, 20, 4, EMERALD_GLOW);

    // Crisp golden diplomatic light-bridge extending down from the Ark toward the sea!
    const bridgeH = Math.max(24.0, my - 12.0 - SEA_LEVEL_Y);
    glass.setTag(37, my + 28, mx, my, mz, ANIM_FLOAT, phase, 0.34);
    glass.cylinder(mx, SEA_LEVEL_Y, mz, 6.8, 2.8, bridgeH, 12, GOLD_GLOW, false, false);
    emissive.setTag(37, my + 28, mx, my, mz, ANIM_FLOAT, phase, 0.72);
    emissive.cylinder(mx, SEA_LEVEL_Y, mz, 2.2, 1.1, bridgeH, 10, CHAMPAGNE_GLOW, false, false);
    for (let r = 0; r < 4; r++) {
      const ry = SEA_LEVEL_Y + 8.0 + r * (bridgeH * 0.24);
      emissive.torus(mx, ry, mz, 4.6 - r * 0.5, 0.24, 14, 4, GOLD_GLOW);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 38: alien_embassy_atoll — Risen Atlantean-Alien Diplomatic Atoll
  // Emerging from the left-center bay (-76, SEA_LEVEL_Y, -220)
  // -------------------------------------------------------------------------
  {
    const ax = -76;
    const az = -220;
    const baseY = SEA_LEVEL_Y;
    opaque.setTag(38, baseY - 7, ax, baseY + 4, az);

    // Concentric circular marble-and-crystal terrace island
    opaque.cylinder(ax, baseY - 5.5, az, 17.5, 15.8, 6.8, seg(20, 12), LIMESTONE);
    opaque.cylinder(ax, baseY + 1.3, az, 14.2, 13.0, 1.8, seg(20, 12), MARBLE_WHITE);
    opaque.cylinder(ax, baseY + 3.1, az, 10.2, 9.2, 1.6, seg(18, 12), IVORY_WARM);
    opaque.torus(ax, baseY + 3.2, az, 13.2, 0.45, seg(20, 12), 5, GOLD_LEAF);
    // Lush turquoise-jade perimeter planters
    opaque.torus(ax, baseY + 2.4, az, 11.4, 0.65, seg(18, 12), 5, FOLIAGE_BRIGHT);

    // 4 sleek parabolic alien-Atlantean ivory-and-gold arches sweeping over plaza
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + 0.35;
      const x0 = ax + Math.cos(a) * 11.5;
      const z0 = az + Math.sin(a) * 11.5;
      const x1 = ax + Math.cos(a + Math.PI) * 11.5;
      const z1 = az + Math.sin(a + Math.PI) * 11.5;
      opaque.archSpan(x0, baseY + 3.2, z0, x1, baseY + 3.2, z1, 11.8, 1.3, 0.85, 10, MARBLE_WHITE);
      opaque.archSpan(x0, baseY + 3.7, z0, x1, baseY + 3.7, z1, 12.1, 0.6, 0.35, 10, GOLD_LEAF);
    }

    // Central crystalline-and-gold diplomatic spire
    opaque.cylinder(ax, baseY + 4.7, az, 3.2, 0.65, 16.5, 8, GOLD_LEAF);
    glass.setTag(38, baseY, ax, baseY + 12.0, az, ANIM_STATIC, 0.5, 0.62);
    glass.cylinder(ax, baseY + 5.2, az, 4.4, 2.2, 10.5, 10, GLASS_JADE);
    emissive.setTag(38, baseY, ax, baseY + 21.5, az, ANIM_STATIC, 0.8, 0.92);
    emissive.dome(ax, baseY + 21.5, az, 1.6, 2.0, 1.6, 8, 5, TURQUOISE_GLOW, 0, Math.PI);

    // 3 radiating marble docking piers extending into the bay
    for (let d = 0; d < 3; d++) {
      const a = (d / 3) * Math.PI * 2 + 0.5;
      const px = ax + Math.cos(a) * 19.5;
      const pz = az + Math.sin(a) * 19.5;
      opaque.box(
        ax + Math.cos(a) * 16.5,
        baseY + 0.9,
        az + Math.sin(a) * 16.5,
        8.5,
        0.75,
        3.0,
        MARBLE_WHITE,
        1,
        1,
        -a,
      );
      opaque.cylinder(px, baseY - 2.0, pz, 0.7, 0.55, 4.2, 6, BRONZE);
      emissive.setTag(38, baseY, px, baseY + 2.4, pz, ANIM_STATIC, d * 1.1, 0.85);
      emissive.dome(px, baseY + 2.4, pz, 0.45, 0.45, 0.45, 6, 4, GOLD_GLOW, 0, Math.PI);
    }
  }

  // -------------------------------------------------------------------------
  // SLOT 39: star_galleons — Offshore Golden Drydock Slipway + Twin Cranes
  // (Plus sculpted 3D Golden Solar-Sail Star-Galleons in singularity-traffic.ts!)
  // -------------------------------------------------------------------------
  {
    const lx = 195;
    const lz = -172;
    const ly = SEA_LEVEL_Y + 0.6;
    opaque.setTag(39, SEA_LEVEL_Y - 4, lx, ly + 6, lz);
    // Hexagonal marble-and-bronze drydock platform
    opaque.cylinder(lx, SEA_LEVEL_Y - 3.5, lz, 11.2, 10.2, 4.4, 6, MARBLE_WHITE);
    opaque.torus(lx, ly + 0.85, lz, 9.4, 0.65, 14, 5, GOLD_LEAF);

    // Twin sculpted tall bronze launching cranes flanking the slipway
    for (const side of [-7.2, 7.2]) {
      opaque.box(lx + side, ly + 7.5, lz, 1.5, 15.0, 1.8, BRONZE_DARK, 0.72, 0.72);
      opaque.box(lx + side * 0.65, ly + 14.6, lz, 6.2, 1.1, 1.4, GOLD_LEAF, 0.88, 1);
      opaque.tube(
        [
          [lx + side, ly + 2.0, lz],
          [lx + side * 0.4, ly + 15.2, lz],
        ],
        0.52,
        0.35,
        5,
        BRONZE,
      );
    }
    // Ceremonial star-galleon hull resting in the drydock cradle with unfurled sail
    opaque.box(lx, ly + 2.6, lz, 3.2, 1.8, 9.8, GOLD_LEAF, 0.75, 0.65);
    opaque.cylinder(lx, ly + 3.4, lz, 0.25, 0.14, 11.2, 6, BRONZE);
    opaque.box(lx, ly + 9.2, lz, 7.4, 5.4, 0.24, CHAMPAGNE_GLOW, 0.84, 1);

    // Subtle golden launch guide rings rising above the drydock
    emissive.setTag(39, SEA_LEVEL_Y, lx, ly + 12.0, lz, ANIM_STATIC, 1.2, 0.82);
    emissive.torus(lx, ly + 16.5, lz, 6.8, 0.26, 16, 4, GOLD_GLOW);
    emissive.torus(lx, ly + 24.5, lz, 5.2, 0.22, 14, 4, CHAMPAGNE_GLOW);
  }

  // -------------------------------------------------------------------------
  // SLOT 40: stratosphere_ring — Sweeping golden Geostationary Harbor Ring arc
  // -------------------------------------------------------------------------
  {
    const cx = 20;
    const cy = 48;
    const cz = -200;
    const ringR = 320;
    opaque.setTag(40, cy - 28, cx, cy, cz, ANIM_ORBIT, 0.1);
    opaque.torus(cx, cy, cz, ringR, 1.65, seg(56, 36), 6, IVORY_WARM, 0.03, -0.025);
    opaque.torus(cx, cy + 3.4, cz, ringR * 0.988, 0.9, seg(48, 30), 5, BRONZE, 0.03, -0.025);
    emissive.setTag(40, cy - 28, cx, cy, cz, ANIM_ORBIT, 0.1, 0.92);
    emissive.torus(cx, cy - 1.9, cz, ringR, 1.15, seg(56, 36), 5, GOLD_GLOW, 0.03, -0.025);
    emissive.torus(cx, cy + 1.9, cz, ringR * 1.008, 0.72, seg(48, 30), 4, CHAMPAGNE_GLOW, 0.03, -0.025);
  }

  // -------------------------------------------------------------------------
  // SLOT 41: celestial_astrolabe — Monumental Spinning Bronze-and-Ivory Orrery
  // (-118, +46, -540), rotating majestically via ANIM_ORBIT!
  // -------------------------------------------------------------------------
  {
    const cx = -118;
    const cy = 46;
    const cz = -540;
    opaque.setTag(41, cy - 20, cx, cy, cz, ANIM_ORBIT, 0.35);

    // 4 giant interlocking graduated bronze & marble astronomical rings
    const rings: ReadonlyArray<readonly [number, number, number, number, Rgb]> = [
      [27.0, 1.15, 0.38, 0.16, BRONZE],
      [22.0, 0.95, 1.18, -0.32, MARBLE_WHITE],
      [16.8, 0.82, -0.78, 0.56, GOLD_LEAF],
      [11.6, 0.68, 0.65, 1.05, BRONZE],
    ];
    for (const [r, tubeR, tx, tz, col] of rings) {
      opaque.torus(cx, cy, cz, r, tubeR, seg(36, 22), 6, col, tx, tz);
    }

    // 4 engraved cardinal pointer needles piercing the outer ecliptic ring
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      opaque.tube(
        [
          [cx + Math.cos(a) * 14.0, cy, cz + Math.sin(a) * 14.0],
          [cx + Math.cos(a) * 33.5, cy, cz + Math.sin(a) * 33.5],
        ],
        0.72,
        0.12,
        5,
        GOLD_LEAF,
      );
    }
    // 2 small gilded orrery planets mounted on brass arms
    opaque.dome(cx + 16.5, cy + 4.5, cz + 6.0, 2.2, 2.2, 2.2, 8, 5, JADE_LIGHT, 0, Math.PI);
    opaque.dome(cx - 19.0, cy - 3.5, cz - 8.5, 2.8, 2.8, 2.8, 8, 5, GOLD_LEAF, 0, Math.PI);

    // Radiant brass-and-gold sun-sphere at the heart of the astrolabe
    opaque.dome(cx, cy, cz, 5.2, 5.2, 5.2, 12, 8, GOLD_LEAF, 0, Math.PI);
    emissive.setTag(41, cy - 20, cx, cy, cz, ANIM_ORBIT, 0.35, 0.95);
    emissive.dome(cx, cy, cz, 6.2, 6.2, 6.2, 12, 8, CHAMPAGNE_GLOW, 0, Math.PI);
    emissive.torus(cx, cy, cz, 27.2, 0.42, seg(32, 20), 4, GOLD_GLOW, 0.38, 0.16);
  }

  // -------------------------------------------------------------------------
  // SLOT 42: orbital_halo_ring — Grand tilted Culture-class Orbital Halo Ring
  // -------------------------------------------------------------------------
  {
    const cx = 10;
    const cy = -180;
    const cz = -650;
    const rad = 258;
    const tiltX = 1.32;
    const tiltZ = -0.04;
    const arcStart = Math.PI * 1.06;
    const arcEnd = Math.PI * 1.94;
    opaque.setTag(42, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6);
    opaque.torus(cx, cy, cz, rad, 3.2, seg(64, 40), 6, IVORY_WARM, tiltX, tiltZ, arcStart, arcEnd);
    glass.setTag(42, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6, 0.4);
    glass.torus(cx, cy, cz, rad * 0.988, 4.8, seg(56, 36), 5, GLASS_TINT, tiltX, tiltZ, arcStart, arcEnd);
    emissive.setTag(42, cy + 160, cx, 50, cz, ANIM_STATIC, 0.6, 0.9);
    emissive.torus(cx, cy, cz, rad * 0.994, 1.7, seg(64, 40), 4, GOLD_GLOW, tiltX, tiltZ, arcStart, arcEnd);
  }

  // -------------------------------------------------------------------------
  // SLOT 43: dyson_bloom_petals — Sculpted golden lotus Dyson Bloom (-85, 54, -620)
  // -------------------------------------------------------------------------
  {
    const cx = -85;
    const cy = 54;
    const cz = -620;
    const tiltX = 0.98;
    const cT = Math.cos(tiltX);
    const sT = Math.sin(tiltX);
    const toWorld = (lx: number, ly: number, lz: number): [number, number, number] => [
      cx + lx,
      cy + ly * cT - lz * sT,
      cz + ly * sT + lz * cT,
    ];

    const petalCount = 12;
    emissive.setTag(43, cy, cx, cy, cz, ANIM_STATIC, 1.1, 0.9);
    opaque.setTag(43, cy, cx, cy, cz, ANIM_STATIC, 1.1);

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
      emissive.ribbon(spine, side, 2.0, 6.2, i % 2 === 0 ? GOLD_GLOW : CHAMPAGNE_GLOW, 0.96, 0.42);
      opaque.tube(spine, 0.55, 0.2, 4, BRONZE);
    }
    emissive.torus(cx, cy, cz, 19, 0.72, seg(44, 28), 4, GOLD_GLOW, tiltX, 0);
    emissive.torus(cx, cy, cz, 32, 0.62, seg(48, 30), 4, CHAMPAGNE_GLOW, tiltX, 0);
  }

  // -------------------------------------------------------------------------
  // SLOT 44: mini_recursive_island — Sculpted Miniature Recursive Vapor Island
  // Hovering serenely right above the Prayer Temple (u = -34, v = 32, y = +20)!
  // -------------------------------------------------------------------------
  {
    const mx = templePos.x;
    const my = 20.0;
    const mz = templePos.z;
    const phase = 1.5;

    opaque.setTag(44, templePos.y + 8, mx, my, mz, ANIM_FLOAT, phase);
    // Golden levitation ring encircling the miniature island
    opaque.torus(mx, my + 0.4, mz, 7.6, 0.34, 22, 5, GOLD_LEAF, 0.16, -0.1);
    emissive.setTag(44, templePos.y + 8, mx, my, mz, ANIM_FLOAT, phase, 0.85);
    emissive.torus(mx, my + 0.4, mz, 7.2, 0.14, 20, 4, CHAMPAGNE_GLOW, 0.16, -0.1);

    // Recognizable tiny cone-island (rocky inverted cone underside + green hillside cap)
    opaque.cylinder(mx, my - 4.4, mz, 0.45, 5.2, 4.4, 10, LIMESTONE);
    opaque.dome(mx, my, mz, 5.3, 2.6, 5.3, 10, 5, FOLIAGE_BRIGHT);

    // 3 tiny recognizable cottages on the mini-island slope!
    const miniCottages: ReadonlyArray<readonly [number, number, number]> = [
      [-2.1, 1.3, 1.5],
      [2.2, 1.2, 1.4],
      [0.3, 1.6, -2.0],
    ];
    for (const [dx, dy, dz] of miniCottages) {
      opaque.box(mx + dx, my + dy, mz + dz, 1.25, 0.95, 1.05, MARBLE_WHITE);
      opaque.box(mx + dx, my + dy + 0.65, mz + dz, 1.4, 0.55, 1.2, TERRACOTTA, 0.35, 0.85);
    }
    // Tiny central ivory arcology spire crowning the mini-island
    opaque.cylinder(mx, my + 2.2, mz, 0.95, 0.22, 5.4, 8, PEARL);
    opaque.cylinder(mx, my + 7.6, mz, 0.18, 0.04, 1.6, 6, GOLD_LEAF);
  }

  // -------------------------------------------------------------------------
  // SLOT 45: interstellar_archway — Colossal Atlantean Stargate Portal Ring
  // Rising straight out of the western sea (-152, SEA_LEVEL_Y + 14, -255, r = 15)
  // -------------------------------------------------------------------------
  {
    const sx = -152;
    const sy = SEA_LEVEL_Y + 14;
    const sz = -255;
    const rad = 15.0;
    const gateRotY = 0.24; // Angled slightly toward the coastal desk camera
    const cosY = Math.cos(gateRotY);
    const sinY = Math.sin(gateRotY);

    opaque.setTag(45, SEA_LEVEL_Y - 6, sx, sy, sz);
    // Heavy submerged carved limestone causeway & twin sea-plinth buttresses
    opaque.box(sx, SEA_LEVEL_Y - 1.5, sz, 26.0, 7.0, 8.5, LIMESTONE, 0.86, 0.86, gateRotY);
    for (const side of [-11.5, 11.5]) {
      opaque.box(
        sx + side * cosY,
        SEA_LEVEL_Y + 3.2,
        sz - side * sinY,
        5.4,
        8.5,
        6.2,
        MARBLE_WHITE,
        0.78,
        0.78,
        gateRotY,
      );
    }

    // Massive carved limestone-and-bronze standing Stargate ring (vertical)
    // Build ring explicitly rotated around Y by gateRotY for exact alignment with chevrons & disc
    const segU = seg(36, 24);
    const outerPts: [number, number, number][] = [];
    const innerPts: [number, number, number][] = [];
    for (let i = 0; i <= segU; i++) {
      const a = (i / segU) * Math.PI * 2;
      const lx = Math.cos(a) * rad;
      const ly = Math.sin(a) * rad;
      outerPts.push([sx + lx * cosY, sy + ly, sz - lx * sinY]);
      const lx2 = Math.cos(a) * (rad - 1.35);
      const ly2 = Math.sin(a) * (rad - 1.35);
      innerPts.push([sx + lx2 * cosY, sy + ly2, sz - lx2 * sinY]);
    }
    opaque.tube(outerPts, 1.95, 1.95, 7, MARBLE_WHITE);
    opaque.tube(innerPts, 0.72, 0.72, 6, BRONZE);

    // 9 sculpted glowing golden chevrons studded evenly around the ring!
    for (let c = 0; c < 9; c++) {
      const a = (c / 9) * Math.PI * 2 + Math.PI * 0.5;
      const lx = Math.cos(a) * (rad + 1.25);
      const ly = Math.sin(a) * (rad + 1.25);
      const cx = sx + lx * cosY;
      const cy = sy + ly;
      const cz = sz - lx * sinY;
      opaque.box(cx, cy, cz, 2.6, 2.4, 3.2, GOLD_LEAF, 0.72, 0.85, gateRotY);
      emissive.setTag(45, SEA_LEVEL_Y, cx, cy, cz, ANIM_STATIC, c * 0.7, 1.0);
      emissive.dome(cx, cy, cz, 1.15, 1.15, 1.4, 6, 4, AMBER_WARM, 0, Math.PI);
    }

    // Translucent swirling turquoise-gold event horizon disc inside the Stargate!
    glass.setTag(45, SEA_LEVEL_Y, sx, sy, sz, ANIM_STATIC, 0.4, 0.62);
    glass.verticalDisc(sx, sy, sz, rad - 1.5, seg(28, 18), WATER_TINT, gateRotY, 0.95, 0.55);
    emissive.setTag(45, SEA_LEVEL_Y, sx, sy, sz, ANIM_STATIC, 0.9, 0.68);
    emissive.verticalDisc(sx, sy, sz + 0.15, rad * 0.62, seg(24, 16), TURQUOISE_GLOW, gateRotY, 0.9, 0.15);
    emissive.verticalDisc(sx, sy, sz - 0.15, rad * 0.34, seg(18, 12), CHAMPAGNE_GLOW, gateRotY, 0.95, 0.1);
  }

  // -------------------------------------------------------------------------
  // SLOT 46: eternal_golden_horizon — Warm 2700K architectural light veins &
  // gilded temple crown beacons across the entire skyline
  // -------------------------------------------------------------------------
  {
    for (let i = 0; i < spireAnchors.length; i++) {
      const sp = spireAnchors[i]!;
      const h = sp.topY - sp.baseY;
      emissive.setTag(46, sp.baseY, sp.x, sp.baseY + h * 0.5, sp.z, ANIM_STATIC, i * 0.9, 0.88);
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
      emissive.dome(sp.x, sp.topY + 3.2, sp.z, 2.2, 2.6, 2.2, 8, 5, CHAMPAGNE_GLOW, 0, Math.PI);
    }
    for (let i = 0; i < ecoAnchors.length; i++) {
      const a = ecoAnchors[i]!;
      emissive.setTag(46, a.baseY, a.x, a.topY, a.z, ANIM_STATIC, i * 0.6, 0.72);
      emissive.torus(a.x, a.topY + 0.35, a.z, a.radius * 0.64, 0.16, 12, 4, AMBER_WARM);
    }
    for (let i = 0; i < midriseAnchors.length; i++) {
      const a = midriseAnchors[i]!;
      emissive.setTag(46, a.baseY, a.x, a.topY, a.z, ANIM_STATIC, i * 0.5, 0.65);
      emissive.torus(a.x, a.topY + 0.25, a.z, a.radius * 0.72, 0.15, 10, 4, GOLD_GLOW);
    }
    // Gilded crown beacons on the Sea-Ziggurat, Prayer Temple, and Great Sea-Gate
    emissive.setTag(46, SEA_LEVEL_Y, zigX, zigTopY + 5.5, zigZ, ANIM_STATIC, 0.4, 0.9);
    emissive.torus(zigX, zigTopY + 4.0, zigZ, 5.4, 0.22, 16, 4, GOLD_GLOW);
    emissive.setTag(46, templePos.y, templePos.x, templePos.y + 13.5, templePos.z, ANIM_STATIC, 1.0, 0.88);
    emissive.torus(templePos.x, templePos.y + 12.8, templePos.z, 4.8, 0.2, 14, 4, CHAMPAGNE_GLOW);
    emissive.setTag(46, SEA_LEVEL_Y, seaGateCenter[0], SEA_LEVEL_Y + 20.0, seaGateCenter[1], ANIM_STATIC, 1.6, 0.88);
    emissive.torus(seaGateCenter[0], SEA_LEVEL_Y + 20.2, seaGateCenter[1], 3.2, 0.2, 14, 4, GOLD_GLOW);
  }

  // -------------------------------------------------------------------------
  // SLOT 47: sandwich_monument — Gleaming Golden Commemorative Sandwich Monument
  // Unveiled on the harbor breakwater terrace!
  // -------------------------------------------------------------------------
  {
    const [sx, sz] = townToWorld(36, -42);
    const baseY = SEA_LEVEL_Y + 1.2;
    const rot = 0.28;
    opaque.setTag(47, SEA_LEVEL_Y - 4, sx, baseY + 5, sz);

    // Sculpted 2-tier stepped marble & bronze commemorative pedestal
    opaque.box(sx, baseY - 1.2, sz, 9.2, 4.8, 9.2, LIMESTONE, 0.88, 0.88, rot);
    opaque.box(sx, baseY + 2.4, sz, 7.2, 2.8, 7.2, MARBLE_WHITE, 0.92, 0.92, rot);
    opaque.box(sx, baseY + 4.0, sz, 6.8, 0.45, 6.8, GOLD_LEAF, 1, 1, rot);

    // Oversized stylized gilded club sandwich (h ~5.4, w ~6.2)
    const swY = baseY + 4.3;
    // Bottom toasted golden bread slice
    opaque.box(sx, swY + 0.45, sz, 6.2, 0.85, 5.4, BREAD_GOLD, 1.02, 1.02, rot);
    // Ruffled emerald lettuce layer
    opaque.box(sx, swY + 1.12, sz, 6.7, 0.45, 5.8, FOLIAGE_LIME, 1, 1, rot + 0.14);
    // Ruby tomato & golden cheddar layers
    opaque.box(sx, swY + 1.58, sz, 5.9, 0.46, 5.1, TOMATO_RED, 1, 1, rot);
    opaque.box(sx, swY + 2.02, sz, 6.5, 0.36, 5.6, CITRUS_GOLD, 1, 1, rot - 0.12);
    // Middle club-sandwich gilded toast slice
    opaque.box(sx, swY + 2.55, sz, 6.1, 0.72, 5.3, GOLD_LEAF, 1, 1, rot);
    // Upper lettuce & savory layer
    opaque.box(sx, swY + 3.16, sz, 6.6, 0.45, 5.7, FOLIAGE_BRIGHT, 1, 1, rot + 0.2);
    opaque.box(sx, swY + 3.62, sz, 5.8, 0.48, 5.0, TERRACOTTA, 1, 1, rot);
    // Top toasted golden bread slice
    opaque.box(sx, swY + 4.28, sz, 6.2, 0.88, 5.4, GOLD_LEAF, 0.96, 0.96, rot);

    // Monumental gleaming brass toothpick skewer + giant green olive & red pimento finial!
    opaque.cylinder(sx, swY + 4.6, sz, 0.22, 0.16, 4.6, 6, GOLD_LEAF);
    opaque.dome(sx, swY + 7.4, sz, 1.25, 1.55, 1.25, 10, 6, OLIVE_GREEN, 0, Math.PI);
    opaque.dome(sx, swY + 7.5, sz + 1.15, 0.48, 0.48, 0.38, 6, 4, TOMATO_RED, 0, Math.PI);

    // Celebratory warm golden halo around the commemorative sandwich
    emissive.setTag(47, baseY, sx, swY + 4.5, sz, ANIM_STATIC, 0.3, 0.82);
    emissive.torus(sx, swY + 4.5, sz, 5.4, 0.22, 18, 4, CHAMPAGNE_GLOW);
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
