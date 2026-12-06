/**
 * 3D Solarpunk Metropolis Dynamic Traffic & Orbital Swarms Renderer.
 *
 * Compiled into 3 lightweight draw calls:
 *   1. Autonomous Hydrofoils & Culture Ferries (`InstancedMesh`, 14 high / 7 low)
 *   2. 3D Flying Cars / Aerodynes (`InstancedMesh`, 140 high / 55 low)
 *   3. Dynamic Particle Swarms (`THREE.Points`, 100% GPU-animated vertex shader):
 *      - Pollinator micro-drones (`buildWeights[20]`)
 *      - Space elevator climber carriages (`buildWeights[31]`)
 *      - Ascending star-sails (`buildWeights[33]`)
 *      - Von Neumann garden probes (`buildWeights[36]`)
 */
import * as THREE from "three";
import { SEA_LEVEL_Y, type QualityTier } from "./ocean-deck.js";
import { PROP_LIGHT_GLSL, PropMeshBuilder, type PropLightUniforms } from "./prop-lighting.js";
import { townToWorld } from "./village-site.js";

export interface SingularityTrafficStats {
  readonly waterCraft: number;
  readonly aerodynes: number;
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
  lit += propKeyRadiance() * spec * 0.24;
  gl_FragColor = propFinish(lit, vWorldPos);
}
`;

// ---------------------------------------------------------------------------
// GPU-Animated Particle Swarm Shaders (1 Draw Call for all 4 Swarm Types!)
// ---------------------------------------------------------------------------

const SWARM_VERT = /* glsl */ `
// aKind: 0 = pollinator drone, 1 = space elevator climber, 2 = star-sail, 3 = von neumann probe
attribute float aKind;
// aParams: (phase, speed, radius, altOffset)
attribute vec4 aParams;
attribute vec3 aColor;
attribute float aSize;

uniform float uTime;
uniform float uViewportHeight;
uniform vec4 uWeights; // (w20_drones, w31_elevator, w33_starsails, w36_probes)
uniform vec3 uElevatorAnchor;
uniform vec3 uLaunchPad;
uniform vec3 uSpireCrown;
uniform vec3 uTerraceCenter;

varying vec4 vColor;

void main() {
  int kind = int(aKind + 0.5);
  float w = 0.0;
  if (kind == 0) w = uWeights.x;
  else if (kind == 1) w = uWeights.y;
  else if (kind == 2) w = uWeights.z;
  else w = uWeights.w;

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
    // Golden pollinator micro-drones swirling around citrus groves & biodome
    float t = uTime * speed + phase;
    pos.x = uTerraceCenter.x + cos(t) * rad + sin(t * 2.3 + phase) * 3.8;
    pos.z = uTerraceCenter.z + sin(t * 0.85) * rad * 0.82 + cos(t * 1.9) * 3.2;
    pos.y = uTerraceCenter.y + alt + sin(t * 1.7 + phase) * 2.4;
    alpha *= 0.72 + 0.28 * sin(t * 5.0 + phase);
  } else if (kind == 1) {
    // Space elevator climber carriages riding visibly from y = -18 to y = +45
    float cyc = fract(uTime * speed * 0.095 + phase);
    // Half ascend, half descend on opposite faces of the ribbon
    float dir = mod(floor(phase * 10.0), 2.0) < 0.5 ? 1.0 : -1.0;
    float frac = dir > 0.0 ? cyc : (1.0 - cyc);
    float sideOff = dir * 1.9;
    pos.x = uElevatorAnchor.x + sideOff;
    pos.z = uElevatorAnchor.z + cos(phase * 6.28) * 1.2;
    pos.y = uElevatorAnchor.y + 10.0 + frac * 63.0;
    alpha *= smoothstep(0.0, 0.08, frac) * (1.0 - smoothstep(0.92, 1.0, frac));
  } else if (kind == 2) {
    // Ascending gossamer star-sails spiraling gracefully through y = -10 .. +65 across the visible sky
    float frac = fract(uTime * speed * 0.052 + phase);
    float ease = pow(frac, 1.2);
    float ang = frac * 4.8 + phase * 6.2831;
    float spiralR = mix(4.0, rad, frac);
    pos.x = uLaunchPad.x + cos(ang) * spiralR - frac * 52.0;
    pos.z = uLaunchPad.z + sin(ang) * spiralR - frac * 115.0;
    pos.y = uLaunchPad.y + 17.0 + ease * 75.0;
    alpha *= smoothstep(0.0, 0.08, frac) * (1.0 - smoothstep(0.86, 1.0, frac));
  } else {
    // Von Neumann garden probes streaking outward in graceful visible arcs (y ≈ +22 .. +65)
    float frac = fract(uTime * speed * 0.055 + phase);
    float az = phase * 6.28318;
    float dist = frac * rad;
    pos.x = uSpireCrown.x + cos(az) * dist - frac * 80.0;
    pos.z = uSpireCrown.z - abs(sin(az)) * dist * 0.55 - frac * 95.0;
    pos.y = uSpireCrown.y + frac * 22.0 + sin(frac * 3.14159) * 9.0 + alt * frac;
    alpha *= smoothstep(0.0, 0.06, frac) * (1.0 - smoothstep(0.84, 1.0, frac));
  }

  vec4 mv = viewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float px = aSize * projectionMatrix[1][1] * uViewportHeight * 0.5 / max(-mv.z, 0.1);
  gl_PointSize = clamp(max(px, 2.2 * uViewportHeight / 600.0), 0.0, 44.0);
  vColor = vec4(aColor, alpha);
}
`;

const SWARM_FRAG = /* glsl */ `
uniform float uTrafficNight;
uniform float uGolden;
varying vec4 vColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float core = exp(-r2 * 6.5) + exp(-r2 * 1.9) * 0.32;
  float boost = 0.85 + 0.45 * uTrafficNight + 0.25 * uGolden;
  gl_FragColor = vec4(vColor.rgb * core * vColor.a * boost, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Geometry Builders for Craft
// ---------------------------------------------------------------------------

function buildHydrofoilGeometry(): THREE.BufferGeometry {
  const b = new PropMeshBuilder();
  // Twin slender catamaran hulls aligned along +Z (forward)
  b.box(-0.72, 0.22, 0, 0.34, 0.42, 4.4, IVORY, 0.65, 0.72);
  b.box(0.72, 0.22, 0, 0.34, 0.42, 4.4, IVORY, 0.65, 0.72);
  // Cedar cross-deck & streamlined cabin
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
  // Bolder (~1.35x) sleek tapered bright warm ivory fuselage (+Z forward)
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
  const aeroCount = high ? 140 : 55;
  const rand = mulberry32(0x501a4901);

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
  // 1. Autonomous Hydrofoils & Culture Ferries
  // -------------------------------------------------------------------------
  const hydroGeo = buildHydrofoilGeometry();
  const hydroMesh = new THREE.InstancedMesh(hydroGeo, craftMat, waterCount);
  hydroMesh.frustumCulled = false;
  hydroMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

  interface WaterRoute {
    readonly cx: number;
    readonly cz: number;
    readonly rx: number;
    readonly rz: number;
    readonly tilt: number;
    readonly speed: number;
    readonly phase: number;
    readonly scale: number;
    readonly slot: 7 | 10 | 18;
  }

  // All bay loops stay cleanly outside the sailboat circuit at (74, -189) (23 x 6)
  const waterRoutes: WaterRoute[] = [];
  for (let i = 0; i < waterCount; i++) {
    const frac = i / waterCount;
    const slot: 7 | 10 | 18 = frac < 0.28 ? 7 : frac < 0.65 ? 10 : 18;
    const band = i % 3;
    const cx = band === 0 ? 156 : band === 1 ? 186 : 138;
    const cz = band === 0 ? -198 : band === 1 ? -214 : -174;
    const rx = 18 + (i % 4) * 7.5;
    const rz = 9 + (i % 3) * 4.5;
    waterRoutes.push({
      cx,
      cz,
      rx,
      rz,
      tilt: 0.25 + (i % 3) * 0.18,
      speed: (slot === 10 ? 0.26 : slot === 18 ? 0.16 : 0.13) * (i % 2 === 0 ? 1 : -1),
      phase: rand() * Math.PI * 2,
      scale: slot === 18 ? 1.32 : slot === 10 ? 0.96 : 0.82,
      slot,
    });
  }

  // -------------------------------------------------------------------------
  // 2. 3D Flying Cars / Aerodynes along 5 stacked laminar skyways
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
    readonly slot: 24 | 29;
  }

  const aeroSpecs: AeroSpec[] = [];
  for (let i = 0; i < aeroCount; i++) {
    const lane = i % 5;
    const slot: 24 | 29 = i < Math.floor(aeroCount * 0.45) ? 24 : 29;
    const dir = lane % 2 === 0 ? 1 : -1;
    aeroSpecs.push({
      lane,
      phase: (i / aeroCount) * Math.PI * 2 + rand() * 0.4,
      speed: (0.14 + lane * 0.026 + rand() * 0.024) * dir,
      radialOff: (rand() - 0.5) * 9.0,
      yOff: (rand() - 0.5) * 3.0,
      scale: 0.98 + rand() * 0.42,
      slot,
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
      // Low harbor-and-bay sweeping expressway across front of Pine Island (y ≈ -4..+3)
      const rx = 68 + radOff;
      const rz = 26 + radOff * 0.5;
      out.set(
        spireCx - 4 + Math.cos(t) * rx,
        -0.5 + yOff * 0.6 + Math.sin(t * 2) * 2.2,
        spireCz + 42 + Math.sin(t) * rz,
      );
    } else if (lane === 1) {
      // Mid-low figure-8 weaving right through the 3 arcology spires & sky-park (y ≈ +5..+11)
      const rx = 60 + radOff;
      const rz = 30 + radOff * 0.55;
      out.set(
        spireCx + Math.sin(t) * rx,
        8.0 + yOff * 0.6 + Math.cos(t * 2) * 2.2,
        spireCz + 10 + Math.sin(t * 2) * rz * 0.55,
      );
    } else if (lane === 2) {
      // Grand cross-ocean commuter corridor from Pine Island spires over to left floating sanctuaries (y ≈ +11..+17)
      const rx = 148 + radOff * 1.2;
      const rz = 26 + radOff * 0.5;
      out.set(
        42 + Math.cos(t) * rx,
        14.0 + yOff * 0.6 + Math.sin(t) * 2.2,
        -302 + Math.sin(t) * rz,
      );
    } else if (lane === 3) {
      // Observatory-to-sanctuary skyline circuit around Pine Island (y ≈ +16..+21)
      const r = 64 + radOff;
      out.set(
        spireCx - 12 + Math.cos(t) * r * 1.2,
        18.5 + yOff * 0.5 + Math.sin(t * 3) * 1.8,
        spireCz - 4 + Math.sin(t) * r * 0.62,
      );
    } else {
      // Upper spire-crown & left-sanctuary expressway (y ≈ +20..+24)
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
  // 3. Dynamic Particle Swarms (1 Draw Call, GPU-animated!)
  // -------------------------------------------------------------------------
  const droneCount = high ? 160 : 65;
  const climberCount = high ? 36 : 18;
  const sailCount = high ? 70 : 32;
  const probeCount = high ? 150 : 65;
  const totalParticles = droneCount + climberCount + sailCount + probeCount;

  const pPos = new Float32Array(totalParticles * 3);
  const pKind = new Float32Array(totalParticles);
  const pParams = new Float32Array(totalParticles * 4);
  const pColor = new Float32Array(totalParticles * 3);
  const pSize = new Float32Array(totalParticles);

  let idx = 0;
  const pushParticle = (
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

  // Kind 0: Golden pollinator micro-drones
  for (let i = 0; i < droneCount; i++) {
    pushParticle(
      0,
      rand() * Math.PI * 2,
      0.35 + rand() * 0.55,
      8 + rand() * 26,
      (rand() - 0.3) * 14,
      1.0,
      0.82 + rand() * 0.14,
      0.32 + rand() * 0.18,
      1.1 + rand() * 0.85,
    );
  }
  // Kind 1: Space elevator climber carriages
  for (let i = 0; i < climberCount; i++) {
    pushParticle(
      1,
      i / climberCount + rand() * 0.02,
      0.7 + rand() * 0.45,
      0,
      0,
      1.0,
      0.9,
      0.56,
      3.8 + rand() * 2.2,
    );
  }
  // Kind 2: Ascending gossamer star-sails
  for (let i = 0; i < sailCount; i++) {
    pushParticle(
      2,
      i / sailCount + rand() * 0.03,
      0.65 + rand() * 0.5,
      18 + rand() * 48,
      0,
      1.0,
      0.88 + rand() * 0.1,
      0.62 + rand() * 0.22,
      4.2 + rand() * 3.0,
    );
  }
  // Kind 3: Von Neumann garden probes streaking outward in visible sky arcs
  for (let i = 0; i < probeCount; i++) {
    pushParticle(
      3,
      rand(),
      0.6 + rand() * 0.75,
      110 + rand() * 185,
      (rand() - 0.35) * 18,
      0.98,
      0.92 + rand() * 0.08,
      0.72 + rand() * 0.25,
      3.2 + rand() * 2.4,
    );
  }

  const swarmGeo = new THREE.BufferGeometry();
  swarmGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  swarmGeo.setAttribute("aKind", new THREE.BufferAttribute(pKind, 1));
  swarmGeo.setAttribute("aParams", new THREE.BufferAttribute(pParams, 4));
  swarmGeo.setAttribute("aColor", new THREE.BufferAttribute(pColor, 3));
  swarmGeo.setAttribute("aSize", new THREE.BufferAttribute(pSize, 1));

  const [elevX, elevZ] = townToWorld(74, 12);
  const [terrX, terrZ] = townToWorld(-36, 18);
  const uViewportHeight = { value: 600 };
  const uWeights = { value: new THREE.Vector4(0, 0, 0, 0) };

  const swarmMat = new THREE.ShaderMaterial({
    vertexShader: SWARM_VERT,
    fragmentShader: SWARM_FRAG,
    uniforms: {
      uTime: lightUniforms.uTime,
      uGolden: lightUniforms.uGolden,
      uTrafficNight,
      uViewportHeight,
      uWeights,
      uElevatorAnchor: { value: new THREE.Vector3(elevX, SEA_LEVEL_Y, elevZ) },
      uLaunchPad: { value: new THREE.Vector3(195, SEA_LEVEL_Y + 1.0, -172) },
      uSpireCrown: { value: new THREE.Vector3(spireCx, 34, spireCz) },
      uTerraceCenter: { value: new THREE.Vector3(terrX, -8, terrZ) },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });

  const swarmPoints = new THREE.Points(swarmGeo, swarmMat);
  swarmPoints.frustumCulled = false;
  swarmPoints.renderOrder = 4;
  const vpSize = new THREE.Vector2();
  swarmPoints.onBeforeRender = (renderer) => {
    uViewportHeight.value = renderer.getDrawingBufferSize(vpSize).y;
  };

  const group = new THREE.Group();
  group.name = "SingularityTraffic";
  group.add(hydroMesh, aeroMesh, swarmPoints);

  // Scratch objects reused every frame (zero GC pressure)
  const dummy = new THREE.Object3D();
  const posNow = new THREE.Vector3();
  const posAhead = new THREE.Vector3();
  const zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

  const stats: SingularityTrafficStats = {
    waterCraft: waterCount,
    aerodynes: aeroCount,
    particles: totalParticles,
    drawCalls: 3,
  };

  const update = (
    elapsedSec: number,
    buildWeights: readonly number[],
    nightFactor: number,
  ): void => {
    uTrafficNight.value = nightFactor;
    const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;

    // 1. Update water craft (hydrofoils & Culture ferries)
    const w7 = buildWeights[7] ?? 0;
    const w10 = buildWeights[10] ?? 0;
    const w18 = buildWeights[18] ?? 0;
    const anyWater = w7 > 0.002 || w10 > 0.002 || w18 > 0.002;
    hydroMesh.visible = anyWater;

    if (anyWater) {
      for (let i = 0; i < waterCount; i++) {
        const r = waterRoutes[i]!;
        const w = r.slot === 7 ? w7 : r.slot === 10 ? w10 : w18;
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

        const y = SEA_LEVEL_Y + (r.slot === 10 ? 0.36 : 0.14) + Math.sin(t * 2.1 + r.phase) * 0.1;
        const s = r.scale * (1 - Math.pow(1 - Math.min(1, w), 3));

        dummy.position.set(x0, y, z0);
        dummy.lookAt(x1, y, z1);
        dummy.scale.setScalar(s);
        dummy.updateMatrix();
        hydroMesh.setMatrixAt(i, dummy.matrix);
      }
      hydroMesh.instanceMatrix.needsUpdate = true;
    }

    // 2. Update 3D flying cars / aerodynes
    const w24 = buildWeights[24] ?? 0;
    const w29 = buildWeights[29] ?? 0;
    const anyAero = w24 > 0.002 || w29 > 0.002;
    aeroMesh.visible = anyAero;

    if (anyAero) {
      for (let i = 0; i < aeroCount; i++) {
        const sp = aeroSpecs[i]!;
        const w = sp.slot === 24 ? w24 : w29;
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

    // 3. Update GPU particle swarm weights
    const w20 = Math.min(1, Math.max(0, buildWeights[20] ?? 0));
    const w31 = Math.min(1, Math.max(0, buildWeights[31] ?? 0));
    const w33 = Math.min(1, Math.max(0, buildWeights[33] ?? 0));
    const w36 = Math.min(1, Math.max(0, buildWeights[36] ?? 0));
    uWeights.value.set(w20, w31, w33, w36);
    swarmPoints.visible = w20 > 0.002 || w31 > 0.002 || w33 > 0.002 || w36 > 0.002;

    group.visible = hydroMesh.visible || aeroMesh.visible || swarmPoints.visible;
  };

  const dispose = (): void => {
    hydroGeo.dispose();
    aeroGeo.dispose();
    craftMat.dispose();
    swarmGeo.dispose();
    swarmMat.dispose();
  };

  return { group, stats, update, dispose };
}
