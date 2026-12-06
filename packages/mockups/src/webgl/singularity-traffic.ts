/**
 * 3D Solarpunk Metropolis — Sculpted Dynamic Maritime, Aerial & Star-Galleon Traffic.
 *
 * Compiled into 4 lightweight draw calls (7 total with the 3 architecture meshes):
 *   1. Autonomous Hydrofoils & Atlantean Catamarans (`InstancedMesh`, 14 high / 7 low)
 *      Unlocks with `buildWeights[7]`, `[10]`, `[15]` (including sailing through the Sea-Gate).
 *   2. 3D Sculpted Flying Cars / Aerodynes (`InstancedMesh`, 120 high / 50 low)
 *      Unlocks with `buildWeights[28]` along 5 laminar skyways across `y = -4..+24`.
 *   3. 3D Sculpted Golden Solar-Sail Star-Galleons (`InstancedMesh`, 12 high / 6 low)
 *      Unlocks with `buildWeights[35]` / `[39]` — sleek hulls + tall masts + unfurled
 *      golden solar sails ascending from the drydock and gliding around the Mothership & Stargate.
 *   4. Minimal Tasteful Atmospheric Accents (`THREE.Points`, 1 draw call):
 *      ONLY golden space-elevator climber lights on the tether (`buildWeights[35]`)
 *      and subtle waterfall mist spray at the Sea-Ziggurat (`[22]`) & Sky-Park (`[27]`).
 */
import * as THREE from "three";
import { SEA_LEVEL_Y, type QualityTier } from "./ocean-deck.js";
import { PROP_LIGHT_GLSL, PropMeshBuilder, type PropLightUniforms } from "./prop-lighting.js";
import { townToWorld } from "./village-site.js";

export interface SingularityTrafficStats {
  readonly waterCraft: number;
  readonly aerodynes: number;
  readonly starGalleons: number;
  readonly particles: number;
  readonly drawCalls: number;
}

export interface SingularityTrafficAssembly {
  readonly group: THREE.Group;
  readonly stats: SingularityTrafficStats;
  readonly update: (
    elapsedSec: number,
    buildWeights: readonly number[],
    nightFactor: number,
  ) => void;
  readonly dispose: () => void;
}

type Rgb = readonly [number, number, number];

function hexLinear(hex: number, scale = 0.65): Rgb {
  const sr = ((hex >> 16) & 0xff) / 255;
  const sg = ((hex >> 8) & 0xff) / 255;
  const sb = (hex & 0xff) / 255;
  return [
    Math.pow(sr, 2.2) * scale,
    Math.pow(sg, 2.2) * scale,
    Math.pow(sb, 2.2) * scale,
  ];
}

const IVORY = hexLinear(0xf2ece0, 0.72);
const IVORY_BRIGHT = hexLinear(0xfffaf0, 0.86);
const CEDAR = hexLinear(0x9b6d46, 0.58);
const BRONZE = hexLinear(0xc89b54, 0.68);
const BRONZE_DARK = hexLinear(0x8e6a32, 0.58);
const GOLD_LEAF = hexLinear(0xf0c248, 0.84);
const GOLD_SAIL = hexLinear(0xf6d570, 0.88);
const SEAFOAM = hexLinear(0x5da89b, 0.66);
const SOLAR_SLATE = hexLinear(0x263b4d, 0.56);
// High-value marker colors for glowing headlight/taillight/engine trails (> 0.92 triggers emissive)
const HEADLIGHT_TIP: Rgb = [1.0, 0.96, 0.85];
const TAILLIGHT_TIP: Rgb = [1.0, 0.42, 0.22];
const GOLD_TRAIL: Rgb = [1.0, 0.82, 0.34];
const SEAFOAM_TRAIL: Rgb = [0.34, 0.96, 0.88];

// ---------------------------------------------------------------------------
// Instanced Craft Shader (matches PROP_LIGHT_GLSL diurnal lighting + glow tips)
// ---------------------------------------------------------------------------

const INSTANCED_CRAFT_VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;

void main() {
  vColor = color;
  mat4 instModel = modelMatrix * instanceMatrix;
  vNormal = normalize(mat3(instModel) * normal);
  vec4 worldPos = instModel * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const INSTANCED_CRAFT_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
uniform float uTrafficNight;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;

void main() {
  // Detect luminous headlight/taillight/engine trails encoded with high R or G channel (> 0.92)
  float isLight = step(0.92, max(vColor.r, vColor.g));
  if (isLight > 0.5) {
    float boost = 1.0 + 0.85 * max(uNight, uTrafficNight) + 0.35 * uGolden;
    gl_FragColor = propFinish(vColor * boost * 1.5, vWorldPos);
    return;
  }

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uKeyDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float ndl = max(dot(N, L), 0.0);
  vec3 lit = vColor * (propKeyRadiance() * ndl + propSkyFill(N));
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 48.0);
  lit += propKeyRadiance() * spec * 0.26;
  gl_FragColor = propFinish(lit, vWorldPos);
}
`;

// ---------------------------------------------------------------------------
// Minimal Atmospheric Accents Shader (Elevator Climbers + Waterfall Mist ONLY)
// ---------------------------------------------------------------------------

const ACCENT_VERT = /* glsl */ `
// aKind: 0 = space elevator climber light on tether, 1 = ziggurat waterfall mist, 2 = sky-park waterfall mist
attribute float aKind;
// aParams: (phase, speed, radius, altOffset)
attribute vec4 aParams;
attribute vec3 aColor;
attribute float aSize;

uniform float uTime;
uniform float uViewportHeight;
uniform vec3 uAccentWeights; // (w35_elevator, w22_ziggurat, w27_skypark)
uniform vec3 uElevatorAnchor;
uniform vec3 uZigguratBase;
uniform vec3 uSkyParkMist;

varying vec4 vColor;

void main() {
  int kind = int(aKind + 0.5);
  float w = 0.0;
  if (kind == 0) w = uAccentWeights.x;
  else if (kind == 1) w = uAccentWeights.y;
  else w = uAccentWeights.z;

  if (w <= 0.002) {
    gl_Position = vec4(0.0, -9999.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec4(0.0);
    return;
  }

  float phase = aParams.x;
  float speed = aParams.y;
  float rad = aParams.z;
  float alt = aParams.w;

  vec3 pos = vec3(0.0);
  float alpha = w;

  if (kind == 0) {
    // Golden space elevator climber lights strictly on the vertical tether
    float cyc = fract(uTime * speed * 0.09 + phase);
    float dir = mod(floor(phase * 10.0), 2.0) < 0.5 ? 1.0 : -1.0;
    float frac = dir > 0.0 ? cyc : (1.0 - cyc);
    pos.x = uElevatorAnchor.x + dir * 1.5;
    pos.z = uElevatorAnchor.z + cos(phase * 6.2831) * 0.8;
    pos.y = uElevatorAnchor.y + 12.0 + frac * 62.0;
    alpha *= smoothstep(0.0, 0.08, frac) * (1.0 - smoothstep(0.92, 1.0, frac));
  } else if (kind == 1) {
    // Subtle turquoise-white waterfall mist spray rising at the Sea-Ziggurat splash base
    float cyc = fract(uTime * speed * 0.22 + phase);
    float ang = phase * 6.2831;
    pos.x = uZigguratBase.x + cos(ang) * (15.5 + cyc * rad);
    pos.z = uZigguratBase.z + sin(ang) * (15.5 + cyc * rad);
    pos.y = uZigguratBase.y + 0.5 + cyc * alt;
    alpha *= 0.35 * sin(cyc * 3.14159);
  } else {
    // Subtle waterfall mist spray below the Suspended Sky-Park cascades
    float cyc = fract(uTime * speed * 0.24 + phase);
    float ang = phase * 6.2831;
    pos.x = uSkyParkMist.x + cos(ang) * rad;
    pos.z = uSkyParkMist.z + sin(ang) * rad * 0.6;
    pos.y = uSkyParkMist.y + cyc * alt;
    alpha *= 0.32 * sin(cyc * 3.14159);
  }

  vec4 mv = viewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float px = aSize * projectionMatrix[1][1] * uViewportHeight * 0.5 / max(-mv.z, 0.1);
  gl_PointSize = clamp(max(px, 2.0 * uViewportHeight / 600.0), 0.0, 34.0);
  vColor = vec4(aColor, alpha);
}
`;

const ACCENT_FRAG = /* glsl */ `
uniform float uTrafficNight;
uniform float uGolden;
varying vec4 vColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 5.2) + exp(-r2 * 1.8) * 0.25;
  float boost = 0.78 + 0.38 * uTrafficNight + 0.22 * uGolden;
  gl_FragColor = vec4(vColor.rgb * core * vColor.a * boost, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Geometry Builders for Sculpted 3D Craft
// ---------------------------------------------------------------------------

function buildHydrofoilGeometry(): THREE.BufferGeometry {
  const b = new PropMeshBuilder();
  // Twin slender catamaran hulls aligned along +Z (forward)
  b.box(-0.72, 0.22, 0, 0.34, 0.42, 4.4, IVORY, 0.65, 0.72);
  b.box(0.72, 0.22, 0, 0.34, 0.42, 4.4, IVORY, 0.65, 0.72);
  // Cedar cross-deck & streamlined Atlantean cabin
  b.box(0, 0.52, -0.1, 1.75, 0.24, 2.6, CEDAR, 0.9, 0.85);
  b.box(0, 0.88, -0.2, 1.25, 0.52, 1.9, IVORY, 0.72, 0.68);
  // Seafoam solar canopy roof
  b.box(0, 1.18, -0.25, 1.38, 0.12, 2.1, SEAFOAM, 0.9, 0.88);
  // Hydrofoil bronze struts dipping below waterline
  b.box(-0.68, -0.18, 0.7, 0.12, 0.5, 0.35, BRONZE);
  b.box(0.68, -0.18, 0.7, 0.12, 0.5, 0.35, BRONZE);
  // Subtle bow & stern lights
  b.box(0, 0.62, 2.05, 0.28, 0.16, 0.2, HEADLIGHT_TIP);
  b.box(0, 0.65, -2.0, 0.34, 0.14, 0.16, TAILLIGHT_TIP);
  return b.build();
}

function buildAerodyneGeometry(): THREE.BufferGeometry {
  const b = new PropMeshBuilder();
  // Bold sleek tapered bright warm ivory fuselage (+Z forward)
  b.box(0, 0, 0, 1.24, 0.62, 4.15, IVORY_BRIGHT, 0.64, 0.7);
  // Panoramic dark-solar canopy
  b.box(0, 0.36, 0.2, 0.92, 0.36, 2.05, SOLAR_SLATE, 0.56, 0.64);
  // Twin swept seafoam ducted winglet pods
  b.box(-1.24, -0.02, -0.18, 1.28, 0.22, 1.55, SEAFOAM, 0.76, 0.72);
  b.box(1.24, -0.02, -0.18, 1.28, 0.22, 1.55, SEAFOAM, 0.76, 0.72);
  // Warm headlight nose
  b.box(0, -0.02, 2.04, 0.62, 0.22, 0.3, HEADLIGHT_TIP);
  // Glowing golden center exhaust & twin seafoam engine trails
  b.box(0, 0.04, -2.55, 0.54, 0.22, 1.35, GOLD_TRAIL, 0.75, 0.75);
  b.box(-1.18, -0.02, -2.15, 0.32, 0.16, 1.9, SEAFOAM_TRAIL, 0.65, 0.65);
  b.box(1.18, -0.02, -2.15, 0.32, 0.16, 1.9, SEAFOAM_TRAIL, 0.65, 0.65);
  return b.build();
}

/**
 * Builds an unmistakable 3D Sculpted Golden Solar-Sail Star-Galleon (+Z forward):
 * carved ivory-and-gold galleon hull, raised quarterdeck, twin tall bronze masts,
 * horizontal yardarms, billowing golden mainsail + topsail, and wide swept solar wings!
 */
function buildStarGalleonGeometry(): THREE.BufferGeometry {
  const b = new PropMeshBuilder();

  // Carved ivory & gilded-bronze galleon hull (+Z bow, -Z stern)
  b.box(0, 0, 0, 2.2, 1.15, 7.6, IVORY_BRIGHT, 1.12, 0.82);
  b.box(0, -0.62, 0, 1.4, 0.45, 6.2, BRONZE_DARK, 1.2, 0.9);
  // Swept golden bowsprit prow
  b.box(0, 0.35, 4.4, 0.45, 0.32, 2.4, GOLD_LEAF, 0.45, 0.7);
  // Raised gilded stern quarterdeck cabin
  b.box(0, 0.95, -2.6, 2.1, 0.95, 2.4, GOLD_LEAF, 0.92, 0.9);
  // Luminous turquoise-gold solar propulsion wake at stern
  b.box(0, 0.1, -4.15, 1.1, 0.45, 1.1, SEAFOAM_TRAIL, 0.7, 0.7);

  // Tall central bronze mainmast & foremast
  b.box(0, 3.6, 0.3, 0.26, 6.4, 0.26, BRONZE, 0.65, 0.65);
  b.box(0, 2.7, 2.5, 0.2, 4.4, 0.2, BRONZE, 0.65, 0.65);
  // Horizontal bronze yardarms
  b.box(0, 4.8, 0.35, 6.2, 0.18, 0.18, GOLD_LEAF);
  b.box(0, 6.3, 0.35, 4.2, 0.14, 0.14, GOLD_LEAF);
  b.box(0, 3.6, 2.55, 4.0, 0.16, 0.16, GOLD_LEAF);

  // Billowing unfurled Golden Solar Mainsail (curved quad strip bulging forward +Z)
  const addBillowingSail = (
    zMast: number,
    yBot: number,
    yTop: number,
    halfWBot: number,
    halfWTop: number,
    bulgeZ: number,
    col: Rgb,
  ): void => {
    const yMid = (yBot + yTop) * 0.5;
    const hwMid = (halfWBot + halfWTop) * 0.5;
    const bl = b.vertex(-halfWBot, yBot, zMast + 0.12, col);
    const br = b.vertex(halfWBot, yBot, zMast + 0.12, col);
    const ml = b.vertex(-hwMid, yMid, zMast + bulgeZ, col);
    const mr = b.vertex(hwMid, yMid, zMast + bulgeZ, col);
    const tl = b.vertex(-halfWTop, yTop, zMast + 0.12, col);
    const tr = b.vertex(halfWTop, yTop, zMast + 0.12, col);
    b.quad(bl, br, mr, ml);
    b.quad(ml, mr, tr, tl);
  };

  addBillowingSail(0.35, 1.6, 4.8, 2.7, 3.0, 1.05, GOLD_SAIL);
  addBillowingSail(0.35, 4.9, 6.3, 2.2, 1.9, 0.72, GOLD_LEAF);
  addBillowingSail(2.55, 1.4, 3.6, 1.8, 1.95, 0.75, GOLD_SAIL);

  // Twin vast swept lateral golden solar-collector wing sails
  b.box(-3.6, 0.55, -0.3, 4.6, 0.14, 2.4, GOLD_SAIL, 0.85, 0.72);
  b.box(3.6, 0.55, -0.3, 4.6, 0.14, 2.4, GOLD_SAIL, 0.85, 0.72);
  // Bright golden prow lantern
  b.box(0, 0.52, 5.5, 0.36, 0.36, 0.36, GOLD_TRAIL);

  return b.build();
}

// ---------------------------------------------------------------------------
// Deterministic PRNG
// ---------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Main Traffic Builder
// ---------------------------------------------------------------------------

export function buildSingularityTraffic(
  lightUniforms: PropLightUniforms,
  qualityTier: QualityTier,
): SingularityTrafficAssembly {
  const high = qualityTier === "high";
  const waterCount = high ? 14 : 7;
  const aeroCount = high ? 120 : 50;
  const galleonCount = high ? 12 : 6;
  const rand = mulberry32(0x501a4902);

  const uTrafficNight = { value: 0 };
  const craftUniforms: Record<string, THREE.IUniform> = {
    ...lightUniforms,
    uTrafficNight,
  };

  const craftMat = new THREE.ShaderMaterial({
    vertexShader: INSTANCED_CRAFT_VERT,
    fragmentShader: INSTANCED_CRAFT_FRAG,
    uniforms: craftUniforms,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  // -------------------------------------------------------------------------
  // 1. Autonomous Hydrofoils & Atlantean Catamarans (slots 7, 10, 15)
  // -------------------------------------------------------------------------
  const hydroGeo = buildHydrofoilGeometry();
  const hydroMesh = new THREE.InstancedMesh(hydroGeo, craftMat, waterCount);
  hydroMesh.frustumCulled = false;
  hydroMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const [gateX, gateZ] = townToWorld(16, -44);

  interface WaterRoute {
    readonly cx: number;
    readonly cz: number;
    readonly rx: number;
    readonly rz: number;
    readonly tilt: number;
    readonly speed: number;
    readonly phase: number;
    readonly scale: number;
    readonly slot: 7 | 10 | 15;
  }

  // All bay loops stay cleanly outside the sailboat circuit at (74, -189)
  const waterRoutes: WaterRoute[] = [];
  for (let i = 0; i < waterCount; i++) {
    const frac = i / waterCount;
    const slot: 7 | 10 | 15 = frac < 0.28 ? 7 : frac < 0.65 ? 10 : 15;
    const band = i % 3;
    // Band 2 routes glide cleanly past/through the Great Harbor Sea-Gate!
    const cx = band === 0 ? 156 : band === 1 ? 186 : gateX + 12;
    const cz = band === 0 ? -198 : band === 1 ? -214 : gateZ + 8;
    const rx = 16 + (i % 4) * 6.5;
    const rz = 8.5 + (i % 3) * 4.2;
    waterRoutes.push({
      cx,
      cz,
      rx,
      rz,
      tilt: 0.25 + (i % 3) * 0.16,
      speed: (slot === 10 ? 0.26 : slot === 15 ? 0.17 : 0.13) * (i % 2 === 0 ? 1 : -1),
      phase: rand() * Math.PI * 2,
      scale: slot === 15 ? 1.28 : slot === 10 ? 0.96 : 0.84,
      slot,
    });
  }

  // -------------------------------------------------------------------------
  // 2. 3D Sculpted Flying Cars / Aerodynes along 5 laminar skyways (slot 28)
  // -------------------------------------------------------------------------
  const aeroGeo = buildAerodyneGeometry();
  const aeroMesh = new THREE.InstancedMesh(aeroGeo, craftMat, aeroCount);
  aeroMesh.frustumCulled = false;
  aeroMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  const [spireCx, spireCz] = townToWorld(2, 64);

  interface AeroSpec {
    readonly lane: number;
    readonly phase: number;
    readonly speed: number;
    readonly radialOff: number;
    readonly yOff: number;
    readonly scale: number;
    readonly upperTier: boolean;
  }

  const aeroSpecs: AeroSpec[] = [];
  for (let i = 0; i < aeroCount; i++) {
    const lane = i % 5;
    const dir = lane % 2 === 0 ? 1 : -1;
    aeroSpecs.push({
      lane,
      phase: (i / aeroCount) * Math.PI * 2 + rand() * 0.4,
      speed: (0.14 + lane * 0.025 + rand() * 0.024) * dir,
      radialOff: (rand() - 0.5) * 8.5,
      yOff: (rand() - 0.5) * 2.8,
      scale: 1.0 + rand() * 0.42,
      upperTier: lane >= 3,
    });
  }

  // Evaluate a 3D laminar skyway point for lane 0..4 (all within y = -4 .. +24)
  const evalSkyway = (
    lane: number,
    t: number,
    radOff: number,
    yOff: number,
    out: THREE.Vector3,
  ): void => {
    if (lane === 0) {
      const rx = 68 + radOff;
      const rz = 26 + radOff * 0.5;
      out.set(
        spireCx - 4 + Math.cos(t) * rx,
        -0.5 + yOff * 0.6 + Math.sin(t * 2) * 2.2,
        spireCz + 42 + Math.sin(t) * rz,
      );
    } else if (lane === 1) {
      const rx = 60 + radOff;
      const rz = 30 + radOff * 0.55;
      out.set(
        spireCx + Math.sin(t) * rx,
        8.0 + yOff * 0.6 + Math.cos(t * 2) * 2.2,
        spireCz + 10 + Math.sin(t * 2) * rz * 0.55,
      );
    } else if (lane === 2) {
      const rx = 148 + radOff * 1.2;
      const rz = 26 + radOff * 0.5;
      out.set(
        42 + Math.cos(t) * rx,
        14.0 + yOff * 0.6 + Math.sin(t) * 2.2,
        -302 + Math.sin(t) * rz,
      );
    } else if (lane === 3) {
      const r = 64 + radOff;
      out.set(
        spireCx - 12 + Math.cos(t) * r * 1.2,
        18.5 + yOff * 0.5 + Math.sin(t * 3) * 1.8,
        spireCz - 4 + Math.sin(t) * r * 0.62,
      );
    } else {
      const rx = 128 + radOff;
      const rz = 22 + radOff * 0.45;
      out.set(
        56 + Math.sin(t) * rx,
        22.0 + yOff * 0.45 + Math.cos(t * 2) * 1.5,
        -308 + Math.sin(t * 2) * rz * 0.6,
      );
    }
  };

  // -------------------------------------------------------------------------
  // 3. 3D Sculpted Golden Solar-Sail Star-Galleons (slots 35 & 39)
  // Ascending from drydock (195, -28, -172), gliding around Mothership & Stargate!
  // -------------------------------------------------------------------------
  const galleonGeo = buildStarGalleonGeometry();
  const galleonMesh = new THREE.InstancedMesh(galleonGeo, craftMat, galleonCount);
  galleonMesh.frustumCulled = false;
  galleonMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  interface GalleonSpec {
    readonly routeKind: 0 | 1 | 2; // 0 = ascending from drydock, 1 = orbiting Mothership, 2 = Stargate approach
    readonly phase: number;
    readonly speed: number;
    readonly altOff: number;
    readonly radOff: number;
    readonly scale: number;
    readonly earlyUnlock: boolean; // unlocks with slot 35 space elevator; rest unlock with slot 39
  }

  const galleonSpecs: GalleonSpec[] = [];
  for (let i = 0; i < galleonCount; i++) {
    const routeKind = (i % 3) as 0 | 1 | 2;
    galleonSpecs.push({
      routeKind,
      phase: (i / galleonCount) * Math.PI * 2 + rand() * 0.35,
      speed: 0.085 + rand() * 0.04,
      altOff: (rand() - 0.5) * 6.0,
      radOff: (rand() - 0.5) * 14.0,
      scale: 1.25 + rand() * 0.45,
      earlyUnlock: i < Math.ceil(galleonCount / 3),
    });
  }

  const evalGalleonRoute = (
    sp: GalleonSpec,
    t: number,
    out: THREE.Vector3,
  ): void => {
    if (sp.routeKind === 0) {
      // Graceful spiral ascent from the offshore golden drydock (195, SEA_LEVEL_Y, -172) across the sky
      const frac = ((t * 0.32 + sp.phase / (Math.PI * 2)) % 1 + 1) % 1;
      const ang = frac * Math.PI * 2.2 + sp.phase;
      const spiralR = 14 + frac * (34 + sp.radOff);
      out.set(
        195 - frac * 220 + Math.cos(ang) * spiralR,
        SEA_LEVEL_Y + 6.0 + frac * 62.0 + sp.altOff * 0.4,
        -172 - frac * 185 + Math.sin(ang) * spiralR * 0.65,
      );
    } else if (sp.routeKind === 1) {
      // Majestic grand circuit around the Alien Mothership Ark (-128, +32, -430)
      const rx = 56 + sp.radOff;
      const rz = 40 + sp.radOff * 0.6;
      out.set(
        -128 + Math.cos(t) * rx,
        28 + sp.altOff + Math.sin(t * 2) * 5.0,
        -430 + Math.sin(t) * rz,
      );
    } else {
      // Diplomatic sailing loop linking the Atlantean Stargate (-152, -14, -255) & Embassy Atoll (-76, -28, -220)
      const rx = 52 + sp.radOff * 0.7;
      const rz = 28 + sp.radOff * 0.5;
      out.set(
        -112 + Math.cos(t) * rx,
        4.0 + sp.altOff + Math.sin(t) * 8.5,
        -260 + Math.sin(t) * rz,
      );
    }
  };

  // -------------------------------------------------------------------------
  // 4. Minimal Tasteful Atmospheric Accents (Elevator Climbers + Waterfall Mist ONLY)
  // -------------------------------------------------------------------------
  const climberCount = high ? 24 : 12;
  const zigMistCount = high ? 20 : 10;
  const skyMistCount = high ? 16 : 8;
  const totalParticles = climberCount + zigMistCount + skyMistCount;

  const pPos = new Float32Array(totalParticles * 3);
  const pKind = new Float32Array(totalParticles);
  const pParams = new Float32Array(totalParticles * 4);
  const pColor = new Float32Array(totalParticles * 3);
  const pSize = new Float32Array(totalParticles);

  let idx = 0;
  const pushAccent = (
    kind: number,
    phase: number,
    speed: number,
    rad: number,
    alt: number,
    r: number,
    g: number,
    b: number,
    size: number,
  ): void => {
    pKind[idx] = kind;
    pParams[idx * 4] = phase;
    pParams[idx * 4 + 1] = speed;
    pParams[idx * 4 + 2] = rad;
    pParams[idx * 4 + 3] = alt;
    pColor[idx * 3] = r;
    pColor[idx * 3 + 1] = g;
    pColor[idx * 3 + 2] = b;
    pSize[idx] = size;
    idx++;
  };

  // Kind 0: Golden space elevator climber carriage lights on tether
  for (let i = 0; i < climberCount; i++) {
    pushAccent(0, i / climberCount + rand() * 0.02, 0.75 + rand() * 0.35, 0, 0, 1.0, 0.9, 0.56, 3.2 + rand() * 1.4);
  }
  // Kind 1: Subtle turquoise-white waterfall mist spray at Sea-Ziggurat (-46, SEA_LEVEL_Y, -235)
  for (let i = 0; i < zigMistCount; i++) {
    pushAccent(1, rand(), 0.7 + rand() * 0.5, 4.5 + rand() * 4.0, 4.0 + rand() * 3.5, 0.78, 0.94, 0.98, 4.2 + rand() * 2.4);
  }
  // Kind 2: Subtle waterfall mist spray below Suspended Sky-Park
  for (let i = 0; i < skyMistCount; i++) {
    pushAccent(2, rand(), 0.65 + rand() * 0.5, 8.0 + rand() * 10.0, 5.5 + rand() * 3.5, 0.8, 0.95, 0.98, 4.0 + rand() * 2.2);
  }

  const accentGeo = new THREE.BufferGeometry();
  accentGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  accentGeo.setAttribute("aKind", new THREE.BufferAttribute(pKind, 1));
  accentGeo.setAttribute("aParams", new THREE.BufferAttribute(pParams, 4));
  accentGeo.setAttribute("aColor", new THREE.BufferAttribute(pColor, 3));
  accentGeo.setAttribute("aSize", new THREE.BufferAttribute(pSize, 1));

  const [elevX, elevZ] = townToWorld(74, 12);
  const uViewportHeight = { value: 600 };
  const uAccentWeights = { value: new THREE.Vector3(0, 0, 0) };

  const accentMat = new THREE.ShaderMaterial({
    vertexShader: ACCENT_VERT,
    fragmentShader: ACCENT_FRAG,
    uniforms: {
      uTime: lightUniforms.uTime,
      uGolden: lightUniforms.uGolden,
      uTrafficNight,
      uViewportHeight,
      uAccentWeights,
      uElevatorAnchor: { value: new THREE.Vector3(elevX, SEA_LEVEL_Y, elevZ) },
      uZigguratBase: { value: new THREE.Vector3(-46, SEA_LEVEL_Y, -235) },
      uSkyParkMist: { value: new THREE.Vector3(spireCx, 2.5, spireCz + 6) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const accentPoints = new THREE.Points(accentGeo, accentMat);
  accentPoints.frustumCulled = false;
  accentPoints.renderOrder = 4;
  const vpSize = new THREE.Vector2();
  accentPoints.onBeforeRender = (renderer) => {
    uViewportHeight.value = renderer.getDrawingBufferSize(vpSize).y;
  };

  const group = new THREE.Group();
  group.name = "SingularityTraffic";
  group.add(hydroMesh, aeroMesh, galleonMesh, accentPoints);

  // Scratch objects reused every frame (zero GC pressure)
  const dummy = new THREE.Object3D();
  const posNow = new THREE.Vector3();
  const posAhead = new THREE.Vector3();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  const stats: SingularityTrafficStats = {
    waterCraft: waterCount,
    aerodynes: aeroCount,
    starGalleons: galleonCount,
    particles: totalParticles,
    drawCalls: 4,
  };

  const update = (
    elapsedSec: number,
    buildWeights: readonly number[],
    nightFactor: number,
  ): void => {
    uTrafficNight.value = nightFactor;
    const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;

    // 1. Update water craft (hydrofoils & Atlantean catamarans)
    const w7 = buildWeights[7] ?? 0;
    const w10 = buildWeights[10] ?? 0;
    const w15 = buildWeights[15] ?? 0;
    const anyWater = w7 > 0.002 || w10 > 0.002 || w15 > 0.002;
    hydroMesh.visible = anyWater;

    if (anyWater) {
      for (let i = 0; i < waterCount; i++) {
        const r = waterRoutes[i]!;
        const w = r.slot === 7 ? w7 : r.slot === 10 ? w10 : w15;
        if (w <= 0.002) {
          hydroMesh.setMatrixAt(i, zeroMat);
          continue;
        }
        const a0 = t * r.speed + r.phase;
        const a1 = a0 + (r.speed >= 0 ? 0.08 : -0.08);
        const ct = Math.cos(r.tilt);
        const st = Math.sin(r.tilt);

        const lx0 = Math.cos(a0) * r.rx;
        const lz0 = Math.sin(a0) * r.rz;
        const x0 = r.cx + lx0 * ct - lz0 * st;
        const z0 = r.cz + lx0 * st + lz0 * ct;

        const lx1 = Math.cos(a1) * r.rx;
        const lz1 = Math.sin(a1) * r.rz;
        const x1 = r.cx + lx1 * ct - lz1 * st;
        const z1 = r.cz + lx1 * st + lz1 * ct;

        const y = SEA_LEVEL_Y + (r.slot === 10 ? 0.36 : 0.16) + Math.sin(t * 2.1 + r.phase) * 0.1;
        const s = r.scale * (1 - Math.pow(1 - Math.min(1, w), 3));

        dummy.position.set(x0, y, z0);
        dummy.lookAt(x1, y, z1);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        hydroMesh.setMatrixAt(i, dummy.matrix);
      }
      hydroMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update 3D sculpted flying cars / aerodynes (unlocks with slot 28, densifies with 29)
    const w28 = buildWeights[28] ?? 0;
    const w29 = buildWeights[29] ?? 0;
    const anyAero = w28 > 0.002 || w29 > 0.002;
    aeroMesh.visible = anyAero;

    if (anyAero) {
      for (let i = 0; i < aeroCount; i++) {
        const sp = aeroSpecs[i]!;
        const w = sp.upperTier ? Math.max(w28 * 0.65, w29) : w28;
        if (w <= 0.002) {
          aeroMesh.setMatrixAt(i, zeroMat);
          continue;
        }
        const a0 = t * sp.speed + sp.phase;
        const a1 = a0 + (sp.speed >= 0 ? 0.04 : -0.04);
        evalSkyway(sp.lane, a0, sp.radialOff, sp.yOff, posNow);
        evalSkyway(sp.lane, a1, sp.radialOff, sp.yOff, posAhead);

        const s = sp.scale * (1 - Math.pow(1 - Math.min(1, w), 3));
        dummy.position.copy(posNow);
        dummy.lookAt(posAhead);
        dummy.rotateZ(sp.speed >= 0 ? -0.14 : 0.14);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        aeroMesh.setMatrixAt(i, dummy.matrix);
      }
      aeroMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Update 3D Sculpted Golden Solar-Sail Star-Galleons (unlocks with slots 35 & 39)
    const w35 = buildWeights[35] ?? 0;
    const w39 = buildWeights[39] ?? 0;
    const anyGalleon = w35 > 0.002 || w39 > 0.002;
    galleonMesh.visible = anyGalleon;

    if (anyGalleon) {
      for (let i = 0; i < galleonCount; i++) {
        const sp = galleonSpecs[i]!;
        const w = sp.earlyUnlock ? Math.max(w35, w39) : w39;
        if (w <= 0.002) {
          galleonMesh.setMatrixAt(i, zeroMat);
          continue;
        }
        const a0 = t * sp.speed + sp.phase;
        const a1 = a0 + 0.05;
        evalGalleonRoute(sp, a0, posNow);
        evalGalleonRoute(sp, a1, posAhead);

        const s = sp.scale * (1 - Math.pow(1 - Math.min(1, w), 3));
        dummy.position.copy(posNow);
        dummy.lookAt(posAhead);
        dummy.rotateZ(Math.sin(t * 0.7 + sp.phase) * 0.08);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        galleonMesh.setMatrixAt(i, dummy.matrix);
      }
      galleonMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Update minimal atmospheric accents (elevator climber lights + waterfall mist ONLY)
    const w22 = Math.min(1, Math.max(0, buildWeights[22] ?? 0));
    const w27 = Math.min(1, Math.max(0, buildWeights[27] ?? 0));
    const w35Clamped = Math.min(1, Math.max(0, w35));
    uAccentWeights.value.set(w35Clamped, w22, w27);
    accentPoints.visible = w35Clamped > 0.002 || w22 > 0.002 || w27 > 0.002;

    group.visible =
      hydroMesh.visible || aeroMesh.visible || galleonMesh.visible || accentPoints.visible;
  };

  const dispose = (): void => {
    hydroGeo.dispose();
    aeroGeo.dispose();
    galleonGeo.dispose();
    craftMat.dispose();
    accentGeo.dispose();
    accentMat.dispose();
  };

  return { group, stats, update, dispose };
}
