import * as THREE from "three";
import type { SeascapeState } from "./seascape-sim.js";

export interface OceanDeckAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape?: SeascapeState) => void;
  readonly dispose: () => void;
}

export type QualityTier = "low" | "high";

// True-scale world contract: 1 Three.js unit = 10 cm = 0.1 m
const OCEAN_Y = -28.0;
const HERO_ISLAND_CENTER_X = 6.0;
const HERO_ISLAND_CENTER_Z = -2.0;

// Distant Point Sur-inspired headland lighthouse perched on western promontory of MidLeftDistantSunsetIsland
const LIGHTHOUSE_WORLD_X = -194.0;
const LIGHTHOUSE_WORLD_Z = -234.0;

// ---------------------------------------------------------------------------
// Deterministic PRNG & Resource Registry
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

interface DisposableRegistry {
  readonly trackGeo: <T extends THREE.BufferGeometry>(geo: T) => T;
  readonly trackMat: <T extends THREE.Material>(mat: T) => T;
  readonly trackTex: <T extends THREE.Texture>(tex: T) => T;
  readonly dispose: () => void;
}

function createRegistry(): DisposableRegistry {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  return {
    trackGeo<T extends THREE.BufferGeometry>(geo: T): T {
      geometries.push(geo);
      return geo;
    },
    trackMat<T extends THREE.Material>(mat: T): T {
      materials.push(mat);
      return mat;
    },
    trackTex<T extends THREE.Texture>(tex: T): T {
      textures.push(tex);
      return tex;
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
      geometries.length = 0;
      materials.length = 0;
      textures.length = 0;
    },
  };
}

// ---------------------------------------------------------------------------
// Archipelago & Sea Stack Layout (360° Pacific Horizon, 1 unit = 10 cm)
// ---------------------------------------------------------------------------

interface IslandSpec {
  readonly name: string;
  readonly centerX: number;
  readonly centerZ: number;
  readonly spanX: number;
  readonly spanZ: number;
  readonly peakHeight: number;
  readonly hazeStrength: number;
  readonly seedOffset: number;
  readonly rotationY: number;
  readonly lodTier: "primary" | "secondary" | "far";
  readonly surfRadius: number;
  readonly pineCountHigh: number;
  readonly pineCountLow: number;
}

const ARCHIPELAGO_ISLANDS: ReadonlyArray<IslandSpec> = [
  {
    name: "LeftVistaPineIsland",
    centerX: -48,
    centerZ: -148,
    spanX: 140,
    spanZ: 140,
    peakHeight: 38,
    hazeStrength: 0.24,
    seedOffset: 1.45,
    rotationY: 0.18,
    lodTier: "primary",
    surfRadius: 64,
    pineCountHigh: 150,
    pineCountLow: 65,
  },
  {
    name: "RightVistaPineIsland",
    centerX: 54,
    centerZ: -152,
    spanX: 132,
    spanZ: 132,
    peakHeight: 36,
    hazeStrength: 0.25,
    seedOffset: 6.25,
    rotationY: 0.36,
    lodTier: "primary",
    surfRadius: 60,
    pineCountHigh: 130,
    pineCountLow: 55,
  },
  {
    name: "MidLeftDistantSunsetIsland",
    centerX: -145,
    centerZ: -245,
    spanX: 168,
    spanZ: 168,
    peakHeight: 46,
    hazeStrength: 0.36,
    seedOffset: 3.9,
    rotationY: -0.24,
    lodTier: "secondary",
    surfRadius: 76,
    pineCountHigh: 80,
    pineCountLow: 35,
  },
  {
    name: "FarWestHorizonIsland",
    centerX: -240,
    centerZ: -380,
    spanX: 230,
    spanZ: 205,
    peakHeight: 74,
    hazeStrength: 0.64,
    seedOffset: 8.85,
    rotationY: -0.16,
    lodTier: "far",
    surfRadius: 92,
    pineCountHigh: 0,
    pineCountLow: 0,
  },
  {
    name: "FarEastHorizonIsland",
    centerX: 185,
    centerZ: -360,
    spanX: 215,
    spanZ: 195,
    peakHeight: 68,
    hazeStrength: 0.66,
    seedOffset: 11.35,
    rotationY: 0.48,
    lodTier: "far",
    surfRadius: 86,
    pineCountHigh: 0,
    pineCountLow: 0,
  },
];

interface SeaStackSpec {
  readonly cx: number;
  readonly cz: number;
  readonly baseRadius: number;
  readonly height: number;
  readonly hazeStrength: number;
  readonly seed: number;
}

const SEA_STACK_SPIRES: ReadonlyArray<SeaStackSpec> = [
  { cx: -122, cz: -136, baseRadius: 9.5, height: 26.0, hazeStrength: 0.24, seed: 1.4 },
  { cx: 124, cz: -140, baseRadius: 8.8, height: 24.0, hazeStrength: 0.25, seed: 2.9 },
  { cx: -86, cz: -216, baseRadius: 10.6, height: 30.0, hazeStrength: 0.32, seed: 4.7 },
  { cx: -214, cz: -192, baseRadius: 11.5, height: 33.0, hazeStrength: 0.38, seed: 6.2 },
  { cx: 108, cz: -226, baseRadius: 9.2, height: 26.0, hazeStrength: 0.31, seed: 8.1 },
];

// ---------------------------------------------------------------------------
// 1. 360° Full-Diurnal Sky Dome: Rayleigh/Mie Day -> Golden Hour -> Belt of Venus
//    -> Lunar Mare/Terminator/Earthshine -> Milky Way Core & Great Rift ->
//    Spectral Twinkling Stars -> Sporadic Shooting Stars -> LEO Satellites
// ---------------------------------------------------------------------------

const SKY_DOME_VERT = /* glsl */ `
varying vec3 vWorldDir;

void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SKY_DOME_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec2 uWindDir;
uniform float uWindSpeed;
uniform float uSidereal;
uniform float uDaylight;
uniform float uGolden;
uniform float uTwilight;
uniform float uNight;
uniform float uDarkClarity;
uniform float uGreenFlash;
uniform float uTime;

varying vec3 vWorldDir;

const float PI = 3.14159265359;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

float fbmClouds(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 2.04 + vec2(13.7, 5.9);
    amp *= 0.5;
  }
  return value;
}

float fbmCirrus(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.84, 0.54, -0.54, 0.84);
  for (int i = 0; i < 3; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 2.09 + vec2(9.1, 4.3);
    amp *= 0.5;
  }
  return value;
}

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.0005);
  return (1.0 - g2) / (4.0 * PI * pow(denom, 1.5));
}

// Rotate sky direction around North Celestial Pole (36.24° N along camera bearing 325°)
vec3 rotateCelestial(vec3 d, float angle) {
  // True North is +35° clockwise (+X) from -Z forward, elevated at 36.24°
  const vec3 poleAxis = normalize(vec3(0.463, 0.591, -0.661));
  float c = cos(angle);
  float s = sin(angle);
  return d * c + cross(poleAxis, d) * s + poleAxis * dot(poleAxis, d) * (1.0 - c);
}

// Planckian stellar blackbody tint (0=K/M orange-amber, 0.5=F/G warm-white, 1.0=O/B blue-white)
vec3 starBlackbody(float tempNorm) {
  vec3 kmGiant = vec3(1.00, 0.66, 0.38);
  vec3 fgSolar = vec3(1.00, 0.96, 0.90);
  vec3 obBlue = vec3(0.68, 0.82, 1.00);
  return tempNorm < 0.5
    ? mix(kmGiant, fgSolar, tempNorm * 2.0)
    : mix(fgSolar, obBlue, (tempNorm - 0.5) * 2.0);
}

// Crisp anti-aliased 3D grid star layer with spectral colors & airmass scintillation
vec3 sampleStarLayer(vec3 cDir, float cellScale, float densityThresh, float magScale, float airmass, float time) {
  vec3 p = cDir * cellScale;
  vec3 cell = floor(p);
  vec3 fracP = fract(p) - 0.5;
  vec3 rnd = hash33(cell);
  if (rnd.x < densityThresh) return vec3(0.0);

  vec3 starOffset = (rnd - 0.5) * 0.68;
  float dist = length(fracP - starOffset);

  // Power-law brightness distribution (few brilliant beacons, many delicate faint stars)
  float lum = pow((rnd.x - densityThresh) / max(1.0 - densityThresh, 1e-4), 2.45) * magScale;

  // Resolution-independent crisp angular core + soft optical diffraction airy skirt
  float core = smoothstep(0.14, 0.022, dist);
  float halo = exp(-dist * 14.0) * 0.22;
  if (core + halo < 0.002) return vec3(0.0);

  // Kolmogorov atmospheric scintillation: gentle overhead, lively low near the marine horizon
  float scintStrength = clamp(airmass * 0.11, 0.06, 0.52);
  float twinkle = 1.0 + scintStrength * sin(time * (2.4 + rnd.y * 5.2) + rnd.z * 42.0)
                      * cos(time * (1.7 + rnd.z * 3.1) - rnd.x * 19.0);

  return starBlackbody(rnd.y) * lum * (core + halo) * max(twinkle, 0.25);
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);

  float elev = clamp(dir.y, -0.35, 1.0);
  float upT = clamp(dir.y, 0.0, 1.0);

  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizDir, sunHoriz);
  float sunCos = dot(dir, sunDir);
  float sunCosPos = max(sunCos, 0.0);

  float airmass = 1.0 / (upT + 0.095);
  float horizonDensity = clamp(1.0 - exp(-airmass * 0.24), 0.0, 1.0);

  // --- 1. Full-Diurnal Atmospheric Sky Palette (Noon -> Golden Hour -> Twilight -> Night) ---
  // A) Crisp California Midday / Morning Rayleigh Sky
  vec3 dayZenith = vec3(0.044, 0.185, 0.545);
  vec3 dayMid = vec3(0.165, 0.425, 0.785);
  vec3 dayHorizon = mix(vec3(0.48, 0.68, 0.88), vec3(0.66, 0.80, 0.94), pow(sunAzimuth, 1.4));
  vec3 skyDay = mix(dayHorizon, dayMid, smoothstep(0.015, 0.30, upT));
  skyDay = mix(skyDay, dayZenith, smoothstep(0.24, 0.86, upT));

  // B) Molten California Sunset / Dawn Golden-Hour Sky
  vec3 zenithCerulean = vec3(0.064, 0.144, 0.312);
  vec3 antiSolarIndigo = vec3(0.112, 0.152, 0.285);
  vec3 midLavender = vec3(0.405, 0.305, 0.460);
  vec3 dustyRose = vec3(0.710, 0.365, 0.388);
  vec3 warmApricot = vec3(1.22, 0.53, 0.25);
  vec3 moltenGold = vec3(1.62, 0.75, 0.29);

  vec3 eastHorizon = vec3(0.39, 0.33, 0.47);
  vec3 sunSideHorizon = mix(warmApricot, moltenGold, pow(sunAzimuth, 2.1));
  vec3 goldHorizon = mix(eastHorizon, sunSideHorizon, pow(sunAzimuth, 1.15));
  vec3 goldZenith = mix(antiSolarIndigo, zenithCerulean, 0.45 + 0.55 * sunAzimuth);
  vec3 goldMid = mix(vec3(0.24, 0.25, 0.42), mix(midLavender, dustyRose, pow(sunAzimuth, 1.35)), 0.68);
  vec3 skyGold = mix(goldHorizon, goldMid, smoothstep(0.015, 0.28, upT));
  skyGold = mix(skyGold, goldZenith, smoothstep(0.22, 0.85, upT));

  // C) Civil & Nautical Twilight (Belt of Venus anti-solar rose arch + Earth's cobalt shadow wedge!)
  vec3 twiZenith = vec3(0.014, 0.032, 0.095);
  vec3 twiWestAfterglow = mix(vec3(0.22, 0.15, 0.28), vec3(0.92, 0.34, 0.18), pow(sunAzimuth, 2.4));
  vec3 skyTwi = mix(twiWestAfterglow, vec3(0.055, 0.082, 0.195), smoothstep(0.01, 0.26, upT));
  skyTwi = mix(skyTwi, twiZenith, smoothstep(0.22, 0.78, upT));

  // Authentic anti-solar Belt of Venus & Earth's rising dark shadow band
  float antiSolar = 1.0 - sunAzimuth;
  float earthShadowTop = clamp(-sunDir.y * 1.65 + 0.03, 0.0, 0.24);
  float beltBand = exp(-pow((upT - (earthShadowTop + 0.055)) / 0.055, 2.0)) * pow(antiSolar, 1.4);
  float earthShadowMask = (1.0 - smoothstep(earthShadowTop - 0.02, earthShadowTop + 0.035, upT)) * pow(antiSolar, 1.2);
  skyTwi = mix(skyTwi, vec3(0.038, 0.052, 0.115), earthShadowMask * 0.65);
  skyTwi += vec3(0.36, 0.16, 0.24) * beltBand * (uGolden * 0.45 + uTwilight * 0.95);

  // D) Deep Bortle-1 Pacific Night Sky with subtle natural marine airglow
  vec3 nightZenith = vec3(0.0038, 0.0068, 0.0175);
  vec3 nightHorizon = vec3(0.0105, 0.0175, 0.036);
  vec3 skyNight = mix(nightHorizon, nightZenith, smoothstep(0.0, 0.58, upT));

  // Blend smoothly across all 4 radiometric regimes
  float sunEl = sunDir.y;
  vec3 sky = mix(skyNight, skyTwi, smoothstep(-0.26, -0.06, sunEl));
  sky = mix(sky, skyGold, smoothstep(-0.065, 0.08, sunEl));
  sky = mix(sky, skyDay, smoothstep(0.15, 0.44, sunEl));

  // Rayleigh & Multi-lobe Henyey-Greenstein Mie Solar Forward Scattering (active down to civil twilight)
  float solarScatterVis = smoothstep(-0.14, 0.06, sunEl);
  if (solarScatterVis > 0.002) {
    float rayleighPhase = 0.75 * (1.0 + sunCos * sunCos);
    vec3 rayleighTint = mix(
      vec3(0.14, 0.28, 0.56),
      mix(vec3(0.98, 0.49, 0.26), vec3(0.45, 0.66, 0.95), uDaylight),
      horizonDensity * (0.35 + 0.65 * sunAzimuth)
    );
    sky += rayleighTint * rayleighPhase * (0.08 + 0.12 * horizonDensity) * smoothstep(-0.08, 0.05, dir.y) * solarScatterVis;

    float mieBroad = hgPhase(sunCos, 0.52);
    float mieMid = hgPhase(sunCos, 0.82);
    float mieAureole = hgPhase(sunCos, 0.948);
    float aboveHorizonMask = smoothstep(-0.07, 0.04, dir.y) * solarScatterVis;

    vec3 mieCoral = mix(vec3(1.28, 0.46, 0.22), vec3(0.62, 0.76, 0.96), uDaylight * 0.85);
    vec3 mieGold = mix(vec3(1.92, 0.95, 0.42), vec3(1.45, 1.42, 1.32), uDaylight * 0.85);
    vec3 mieCoreHalo = mix(vec3(2.95, 1.92, 0.98), vec3(3.4, 3.3, 3.0), uDaylight * 0.85);

    sky += mieCoral * mieBroad * (1.18 - 0.55 * uDaylight) * aboveHorizonMask;
    sky += mieGold * mieMid * 0.62 * aboveHorizonMask;
    sky += mieCoreHalo * mieAureole * 0.32 * aboveHorizonMask;
  }

  // --- 2. Limb-Darkened Solar Disk + Fleeting Coastal Green Flash at Horizon ---
  float sunAngle = acos(clamp(sunCos, -1.0, 1.0));
  float sunRadius = 0.0245;
  float diskHorizonClip = smoothstep(-0.004, 0.012, dir.y);
  if (sunDir.y > -0.04 && diskHorizonClip > 0.001) {
    float diskEdge = 1.0 - smoothstep(sunRadius * 0.88, sunRadius * 1.05, sunAngle);
    float rNorm = clamp(sunAngle / sunRadius, 0.0, 1.0);
    float mu = sqrt(max(1.0 - rNorm * rNorm, 0.0));
    vec3 lowLimb = mix(vec3(0.96, 0.34, 0.09), vec3(1.0, 0.97, 0.88), pow(mu, 0.46));
    vec3 highLimb = mix(vec3(1.0, 0.92, 0.78), vec3(1.0, 0.99, 0.96), pow(mu, 0.32));
    vec3 solarRadiance = mix(vec3(6.8, 4.4, 2.3) * lowLimb, vec3(9.5, 9.1, 8.4) * highLimb, uDaylight);

    // Atmospheric refraction green flash on the uppermost solar rim right at 0° sunset/sunrise
    float upperRim = smoothstep(0.62, 0.98, (dir.y - sunDir.y) / sunRadius) * smoothstep(0.72, 0.98, rNorm);
    solarRadiance += vec3(0.20, 3.8, 2.1) * upperRim * uGreenFlash * 1.8;

    float tightCorona = exp(-sunAngle * 34.0) * 1.85 + exp(-sunAngle * 11.0) * 0.54;
    vec3 coronaTint = mix(vec3(3.3, 1.80, 0.74), vec3(2.4, 2.35, 2.2), uDaylight);
    sky += coronaTint * tightCorona * diskHorizonClip * smoothstep(-0.035, 0.02, sunDir.y);
    sky += solarRadiance * diskEdge * diskHorizonClip;
  }

  // --- 3. Deep Night Sky: Milky Way, Spectral Stars, Meteors, Satellites & Moon ---
  float moonCos = dot(dir, moonDir);
  float moonAngle = acos(clamp(moonCos, -1.0, 1.0));
  float moonRadius = 0.0215;
  float moonDiskMask = (moonDir.y > -0.03)
    ? (1.0 - smoothstep(moonRadius * 0.90, moonRadius * 1.04, moonAngle)) * smoothstep(-0.004, 0.012, dir.y)
    : 0.0;

  if (uNight > 0.015 && dir.y > 0.002) {
    float horizonExtinction = smoothstep(0.002, 0.052, dir.y);
    float starVis = uNight * horizonExtinction * (1.0 - moonDiskMask);
    // Lunar Mie glare gently washes out the faintest stars right next to the Moon
    float moonGlareDim = 1.0 - clamp(exp(-moonAngle * 7.5) * smoothstep(-0.02, 0.15, moonDir.y) * 0.65, 0.0, 0.65);

    vec3 celDir = rotateCelestial(dir, uSidereal);

    // A) Tilted Milky Way Galactic Plane, Sagittarius Core Bulge & Great Rift Dark Dust Lanes
    //    Sampled in isotropic 3D celestial sphere space (zero stretched banding artifacts!)
    const vec3 galNormal = normalize(vec3(0.32, 0.87, 0.37));
    const vec3 galCoreDir = normalize(vec3(-0.56, 0.08, -0.825));
    vec3 galLonAxis = normalize(galCoreDir - galNormal * dot(galCoreDir, galNormal));
    vec3 galBinorm = cross(galNormal, galLonAxis);

    vec3 mwDir = rotateCelestial(dir, (uSidereal - 2.25) * 0.22);
    float galLat = dot(mwDir, galNormal);
    float galLon = atan(dot(mwDir, galBinorm), dot(mwDir, galLonAxis));

    float bandProfile = exp(-pow(galLat / 0.19, 2.0));
    float coreBulge = exp(-pow(galLon / 0.78, 2.0)) * exp(-pow(galLat / 0.25, 2.0));

    if ((bandProfile > 0.01 || coreBulge > 0.01) && uDarkClarity > 0.02) {
      // Isotropic 3D curl-warped star-clouds on the unit sphere
      vec3 pSphere = mwDir * 4.2;
      vec3 mwWarp = vec3(
        noise3D(pSphere + vec3(1.7, 4.3, 2.9)),
        noise3D(pSphere + vec3(6.2, 1.4, 8.1)),
        noise3D(pSphere + vec3(3.8, 7.6, 0.5))
      ) - 0.5;
      vec3 qMw = pSphere + mwWarp * 1.15;

      float cloudMacro = noise3D(qMw * 1.65);
      float cloudMid = noise3D(qMw * 3.8 + vec3(2.4, -3.1, 5.2));
      float cloudFine = noise3D(pSphere * 9.5 + mwWarp * 2.2);
      float starCloud = cloudMacro * 0.50 + cloudMid * 0.32 + cloudFine * 0.18;

      // Bifurcated Great Rift dark molecular dust filaments along the galactic equator
      float riftMeander = (noise3D(qMw * 2.1 + vec3(5.1, 2.7, -1.9)) - 0.5) * 0.095;
      float riftSpine = exp(-pow((galLat - riftMeander) / 0.058, 2.0));
      float dustFilaments = smoothstep(0.30, 0.72, noise3D(qMw * 4.4 + vec3(-3.2, 6.4, 1.8)) * 0.65 + cloudFine * 0.35);
      float dustTrans = 1.0 - clamp(riftSpine * dustFilaments * 0.88, 0.0, 0.86);

      vec3 outerArmCol = vec3(0.082, 0.128, 0.225);
      vec3 coreWarmCol = vec3(0.32, 0.245, 0.175);
      // Subtle compact H-II emission nebulae (Lagoon / North America nebula knots, never stripes!)
      float nebulaCluster = smoothstep(0.76, 0.92, noise3D(qMw * 6.8 + vec3(4.1, -2.3, 3.7)))
                          * exp(-pow(galLat / 0.11, 2.0));
      vec3 nebulaTint = vec3(0.28, 0.095, 0.155);

      vec3 mwLight = mix(outerArmCol, coreWarmCol, clamp(coreBulge * 1.3, 0.0, 1.0));
      mwLight += nebulaTint * nebulaCluster * (0.4 + 0.6 * coreBulge);
      float mwIntensity = (bandProfile * 0.68 + coreBulge * 1.15)
                        * smoothstep(0.22, 0.82, starCloud) * 1.55 * dustTrans;

      sky += mwLight * mwIntensity * uDarkClarity * horizonExtinction * moonGlareDim * (1.0 - moonDiskMask);
    }

    // B) 3-Layer Planckian Starfield (denser inside the Milky Way plane!)
    float mwBoost = 1.0 - 0.032 * bandProfile;
    vec3 stars = vec3(0.0);
    stars += sampleStarLayer(celDir, 72.0, 0.972 * mwBoost, 3.25, airmass, uTime);
    stars += sampleStarLayer(celDir * 1.07 + vec3(4.2, -1.9, 2.7), 156.0, 0.962 * mwBoost, 1.55, airmass, uTime) * moonGlareDim;
    if (uDarkClarity > 0.12) {
      stars += sampleStarLayer(celDir * 0.93 - vec3(2.1, 6.3, 1.1), 275.0, 0.948 * mwBoost, 0.82, airmass, uTime) * uDarkClarity * moonGlareDim;
    }
    sky += stars * starVis;

    // C) Sporadic High-Altitude Shooting Stars (Magnesium-Emerald Head + Sodium Trail)
    float meteorSlot = floor(uTime / 9.5);
    float slotFrac = fract(uTime / 9.5);
    // Active during first ~0.075 of slot (~0.71 seconds swift atmospheric entry!)
    if (slotFrac < 0.085 && uNight > 0.35) {
      vec2 mSeed = hash22(vec2(meteorSlot * 1.73 + 3.1, meteorSlot * 2.91 + 7.4));
      // Alternate smoothly between left & right sky windows so meteors surprise across the vista!
      float azCenter = mix(-0.56, 0.56, fract(meteorSlot * 0.61803 + mSeed.x * 0.28));
      float elStart = 0.16 + mSeed.y * 0.16;
      vec3 pStart = normalize(vec3(sin(azCenter), elStart, -cos(azCenter)));
      vec3 tangent = normalize(cross(pStart, normalize(vec3(0.35 - mSeed.x * 0.7, 0.85, 0.1))));
      // Downward-angled entry chord
      tangent = normalize(tangent - vec3(0.0, 0.36, 0.0));

      float uProg = slotFrac / 0.085;
      float headDist = uProg * 0.24;
      float trailLen = 0.095 * sin(uProg * PI);
      vec3 pHead = normalize(pStart + tangent * headDist);

      // Project view ray onto great-circle meteor segment [headDist - trailLen, headDist]
      vec3 rel = dir - pStart;
      float along = dot(rel, tangent);
      float segLo = max(0.0, headDist - trailLen);
      float clampedAlong = clamp(along, segLo, headDist);
      vec3 closest = normalize(pStart + tangent * clampedAlong);
      float perpDist = length(dir - closest);

      float wakeT = clamp((along - segLo) / max(trailLen, 1e-4), 0.0, 1.0);
      float streakWidth = mix(0.0005, 0.0016, wakeT);
      float streakCore = smoothstep(streakWidth, 0.0, perpDist) * step(segLo, along) * step(along, headDist + 0.002);
      float headSpark = exp(-length(dir - pHead) * 950.0) * sin(uProg * PI);

      vec3 meteorCol = mix(vec3(1.1, 0.65, 0.28), vec3(0.65, 1.85, 1.55), pow(wakeT, 1.6));
      sky += (meteorCol * streakCore * pow(wakeT, 1.5) * sin(uProg * PI) * 2.1 + vec3(2.2, 2.5, 2.4) * headSpark * 1.8)
           * uNight * horizonExtinction * (1.0 - moonDiskMask);
    }

    // D) Sunlit LEO Satellites Gliding Steady Orbits & Fading into Earth's Umbra Shadow Cone!
    for (int sat = 0; sat < 2; sat++) {
      float fSat = float(sat);
      float inc = sat == 0 ? 0.92 : -1.12;
      float nodeAz = sat == 0 ? -0.42 : 0.38;
      // Realistic steady angular velocity (~0.026 rad/s across the dome)
      float orbAng = mod(uTime * (0.024 + fSat * 0.007) + fSat * 2.4, PI) - PI * 0.5;
      vec3 satLocal = vec3(sin(orbAng), cos(orbAng) * cos(inc) * 0.42, -cos(orbAng));
      float ca = cos(nodeAz);
      float sa = sin(nodeAz);
      vec3 satDir = normalize(vec3(satLocal.x * ca + satLocal.z * sa, abs(satLocal.y) + 0.05, -satLocal.x * sa + satLocal.z * ca));

      float satAngDist = length(dir - satDir);
      if (satAngDist < 0.006 && satDir.y > 0.04) {
        // Earth umbra shadow check at 550 km LEO altitude (R_earth / (R_earth + 550) ≈ 0.9206 -> horizon dip -23°)
        // Satellite is sunlit when its 3D orbital point p_sat = (0, R_e, 0) + t * satDir lies outside Earth's shadow cylinder!
        const float RE = 6371.0;
        const float R_ORB = 6921.0;
        float bDot = RE * satDir.y;
        float distOrb = -bDot + sqrt(bDot * bDot + (R_ORB * R_ORB - RE * RE));
        vec3 satEarthPos = vec3(0.0, RE, 0.0) + satDir * distOrb;
        float projSun = dot(satEarthPos, sunDir);
        float perpSunSq = dot(satEarthPos, satEarthPos) - projSun * projSun;
        float inSunlight = projSun > 0.0 ? 1.0 : smoothstep(RE * RE * 0.985, RE * RE * 1.025, perpSunSq);

        float pinpoint = smoothstep(0.0022, 0.00045, satAngDist);
        sky += vec3(0.82, 0.89, 1.0) * pinpoint * inSunlight * uNight * horizonExtinction * (1.0 - moonDiskMask) * 1.35;
      }
    }
  }

  // --- 4. Physical Lunar Disk: Lunar Maria, Sun-Aligned Phase Terminator, Earthshine & Corona ---
  if (moonDir.y > -0.04 && diskHorizonClip > 0.001) {
    // Soft atmospheric lunar corona & aureole through coastal marine haze
    float moonVis = smoothstep(-0.02, 0.05, moonDir.y) * (0.22 + 0.78 * (1.0 - uDaylight));
    float moonCorona = exp(-moonAngle * 38.0) * 0.52 + exp(-moonAngle * 11.0) * 0.14;
    sky += vec3(0.55, 0.68, 0.92) * moonCorona * moonVis * diskHorizonClip;

    if (moonDiskMask > 0.001) {
      vec3 moonRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
      vec3 moonUp = cross(moonDir, moonRight);
      vec2 diskXY = vec2(dot(dir, moonRight), dot(dir, moonUp)) / moonRadius;
      float rSq = clamp(dot(diskXY, diskXY), 0.0, 1.0);
      float zSphere = sqrt(max(1.0 - rSq, 0.0));

      // True 3D lunar surface normal in world space
      vec3 lunarWorldN = normalize(moonRight * diskXY.x + moonUp * diskXY.y + moonDir * zSphere);

      // Procedural selenographic albedo: dark basaltic Maria (Imbrium/Serenitatis/Tranquillitatis) + highland craters
      vec2 selenoUV = diskXY * 2.15;
      float mareMacro = valueNoise(selenoUV * 1.35 + vec2(1.8, 3.4)) * 0.62
                      + valueNoise(selenoUV * 2.9 - vec2(0.7, 2.1)) * 0.38;
      float mareMask = smoothstep(0.47, 0.68, mareMacro) * smoothstep(1.0, 0.35, rSq);
      float craterDetail = (valueNoise(selenoUV * 7.8 + vec2(4.2, 1.9)) - 0.5) * 0.22;
      float craterMicro = (valueNoise(selenoUV * 18.0 - vec2(2.3, 5.1)) - 0.5) * 0.12;

      // Perturb terminator normal slightly by crater relief for realistic ragged cratered terminator!
      vec3 regolithN = normalize(lunarWorldN + (moonRight * craterDetail + moonUp * craterMicro) * 0.32);
      float sunDot = dot(regolithN, sunDir);

      // Lommel-Seeliger lunar regolith reflectance (flat bright limb + crisp cratered phase terminator)
      float viewDot = max(zSphere, 0.08);
      float lommel = max(sunDot, 0.0) / (max(sunDot, 0.0) + viewDot * 0.55);
      float terminator = smoothstep(-0.04, 0.09, sunDot);
      float sunlitRegolith = mix(lommel, 1.0, 0.32) * terminator;

      vec3 highlandAlbedo = vec3(0.86, 0.84, 0.80) * (1.0 + craterDetail * 0.35 + craterMicro * 0.25);
      vec3 mareAlbedo = vec3(0.42, 0.44, 0.48) * (1.0 + craterMicro * 0.22);
      vec3 lunarAlbedo = mix(highlandAlbedo, mareAlbedo, mareMask * 0.85);

      // Horizon reddening when the Moon is low over the Pacific (< 8°)
      vec3 moonSunTint = mix(vec3(1.55, 1.12, 0.72), vec3(1.85, 1.88, 1.96), smoothstep(0.02, 0.16, moonDir.y));
      // Subtle cool oceanic Earthshine illuminating the dark lunar hemisphere at night!
      vec3 earthshine = vec3(0.036, 0.052, 0.088) * (1.0 - terminator) * uNight;

      vec3 moonSurface = lunarAlbedo * (moonSunTint * sunlitRegolith + earthshine);
      // In daytime sky, sunlit crescent blends additively over blue Rayleigh foreground scattering
      vec3 finalMoon = mix(moonSurface + sky * uDaylight * 0.85, moonSurface, uNight * 0.92 + 0.08);
      sky = mix(sky, finalMoon, moonDiskMask);
    }
  }

  // --- 5. Two-Layer Wind-Advected Coastal Clouds (Delicate Cirrus + Alto-Cumulus) ---
  if (dir.y > 0.012) {
    float horizonFade = smoothstep(0.015, 0.16, dir.y);
    float zenithFade = 1.0 - smoothstep(0.58, 0.98, dir.y) * 0.42;
    vec2 windVec = normalize(uWindDir + vec2(1e-5, 0.0)) * (0.0008 + uWindSpeed * 0.00075);

    // Layer 1: High-altitude cirrus wisps
    vec2 cirrusUV = dir.xz / (dir.y + 0.13);
    vec2 cirrusWind = windVec * uTime * 0.75;
    vec2 stretched = vec2(cirrusUV.x * 0.52, cirrusUV.y * 1.55) + cirrusWind;
    float cWarp = fbmCirrus(stretched * 0.68 + vec2(3.1, 7.4));
    float cWisp = fbmCirrus(stretched * 1.38 + vec2(cWarp * 1.25, -cWarp * 0.7));
    float cirrusMask = smoothstep(0.52, 0.83, cWisp);
    // Clouds thin gracefully at deep dark-sky hours so stars & Milky Way shine through
    float cloudNightThin = 1.0 - uDarkClarity * 0.58;
    float cirrusAlpha = cirrusMask * horizonFade * zenithFade * 0.44 * cloudNightThin;

    vec3 cirrusDay = vec3(0.95, 0.97, 1.02);
    vec3 cirrusGold = mix(vec3(0.46, 0.36, 0.48), vec3(1.58, 0.86, 0.49), clamp(pow(sunCosPos, 2.2) * 0.85 + sunAzimuth * 0.32, 0.0, 1.0));
    vec3 cirrusNight = vec3(0.022, 0.032, 0.062) + vec3(0.09, 0.12, 0.18) * pow(max(moonCos, 0.0), 4.0) * step(0.0, moonDir.y);
    vec3 cirrusCol = mix(cirrusNight, cirrusGold, smoothstep(-0.14, 0.04, sunDir.y));
    cirrusCol = mix(cirrusCol, cirrusDay, uDaylight);
    sky = mix(sky, cirrusCol, cirrusAlpha);

    // Layer 2: Mid-altitude alto-cumulus banks with directional solar/lunar silver linings
    vec2 altoUV = dir.xz / (dir.y + 0.22) * 0.62;
    vec2 pCloud = altoUV + windVec * uTime * 1.15;
    float w1 = fbmClouds(pCloud * 0.85 + vec2(1.7, 9.2));
    float density = fbmClouds(pCloud * 1.45 + vec2(w1 * 0.85, -w1 * 0.65));

    float sunClear = smoothstep(0.055, 0.22, sunAngle) * smoothstep(0.045, 0.18, moonAngle);
    float cloudShape = smoothstep(0.52, 0.80, density) * (0.30 + 0.70 * sunClear);
    float altoHorizonFade = smoothstep(0.028, 0.15, dir.y) * (1.0 - smoothstep(0.38, 0.82, dir.y));
    float cloudAlpha = clamp(cloudShape * altoHorizonFade * 0.76 * cloudNightThin, 0.0, 0.86);

    if (cloudAlpha > 0.005) {
      vec2 lightHoriz = sunDir.y > -0.05 ? sunHoriz : normalize(moonDir.xz + vec2(1e-5, 0.0));
      float densityLit = fbmClouds((pCloud + lightHoriz * 0.11) * 1.45 + vec2(w1 * 0.85, -w1 * 0.65));
      float litEdge = clamp((density - densityLit) * 3.8 + 0.42, 0.0, 1.0);

      // Sunset / Golden Hour cloud shading
      float silverLining = pow(sunCosPos, 5.0) * (1.0 - cloudShape * 0.55) * 1.45;
      float underGlow = smoothstep(0.45, 0.06, dir.y) * (0.35 + 0.65 * sunAzimuth);
      vec3 goldCloud = mix(vec3(0.16, 0.17, 0.29), vec3(0.52, 0.31, 0.39), litEdge * 0.75 + 0.15);
      goldCloud = mix(goldCloud, vec3(1.72, 0.76, 0.34), clamp(litEdge * underGlow * 0.95 + pow(sunAzimuth, 2.0) * 0.28, 0.0, 1.0));
      goldCloud += vec3(2.65, 1.58, 0.80) * silverLining * (0.45 + 0.55 * litEdge);

      // Daytime crisp sunlit cumulus shading
      vec3 dayCloud = mix(vec3(0.52, 0.62, 0.76), vec3(1.12, 1.12, 1.10), litEdge * 0.82 + 0.18);
      dayCloud += vec3(0.85, 0.85, 0.80) * pow(sunCosPos, 6.0) * 0.45;

      // Night moonlit dark marine cloud banks
      float moonLining = pow(max(moonCos, 0.0), 6.0) * step(0.0, moonDir.y);
      vec3 nightCloud = mix(vec3(0.008, 0.013, 0.028), vec3(0.038, 0.055, 0.098), litEdge * 0.75);
      nightCloud += vec3(0.28, 0.36, 0.52) * moonLining * (0.35 + 0.65 * litEdge);

      vec3 cloudCol = mix(nightCloud, goldCloud, smoothstep(-0.12, 0.04, sunDir.y));
      cloudCol = mix(cloudCol, dayCloud, uDaylight);
      sky = mix(sky, cloudCol, cloudAlpha);
    }
  }

  // Smooth transition below horizon & coherent atmospheric horizon band
  vec3 hazeDay = mix(vec3(0.50, 0.69, 0.86), vec3(0.72, 0.84, 0.95), pow(sunAzimuth, 1.2));
  vec3 hazeGold = mix(vec3(0.48, 0.36, 0.44), vec3(1.34, 0.65, 0.32), clamp(pow(sunAzimuth, 1.2) * 0.78 + pow(sunCosPos, 3.0) * 0.35, 0.0, 1.0));
  vec3 hazeTwi = mix(vec3(0.06, 0.08, 0.16), vec3(0.48, 0.22, 0.20), pow(sunAzimuth, 2.0));
  vec3 hazeNight = vec3(0.012, 0.020, 0.042) + vec3(0.028, 0.042, 0.072) * pow(max(moonCos, 0.0), 3.0) * step(0.0, moonDir.y);

  vec3 hazeCol = mix(hazeNight, hazeTwi, smoothstep(-0.24, -0.06, sunEl));
  hazeCol = mix(hazeCol, hazeGold, smoothstep(-0.06, 0.08, sunEl));
  hazeCol = mix(hazeCol, hazeDay, smoothstep(0.15, 0.44, sunEl));

  if (elev < 0.0) {
    sky = mix(hazeCol, hazeCol * 0.58, smoothstep(0.0, -0.22, elev));
  }

  float atmHaze = exp(-abs(dir.y) * 15.0);
  sky = mix(sky, hazeCol, atmHaze * 0.48);

  vec3 finalCol = acesFilm(sky * 0.96);
  gl_FragColor = vec4(finalCol, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 2. 360° Pacific Ocean: Coupled Tides, Wind-Vector Swell Spectrum,
//    Solar + Lunar Glitter Paths, Noctiluca Bioluminescence & Beacons
// ---------------------------------------------------------------------------

const PACIFIC_OCEAN_VERT = /* glsl */ `
varying vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const PACIFIC_OCEAN_FRAG = /* glsl */ `
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec2 uWindDir;
uniform float uTurbulence;
uniform float uSwellScale;
uniform float uWhitecap;
uniform float uTideOffset;
uniform float uDaylight;
uniform float uGolden;
uniform float uNight;
uniform float uBioLum;
uniform float uBeaconIntensity;
uniform float uLighthouseAngle;
uniform vec3 uIslandSurf[5];
uniform vec3 uStackSurf[5];

varying vec3 vWorldPos;

const vec2 HERO_CENTER = vec2(${HERO_ISLAND_CENTER_X.toFixed(1)}, ${HERO_ISLAND_CENTER_Z.toFixed(1)});
const vec2 LIGHTHOUSE_XZ = vec2(${LIGHTHOUSE_WORLD_X.toFixed(1)}, ${LIGHTHOUSE_WORLD_Z.toFixed(1)});
const vec2 DOCK_LANTERN_XZ = vec2(-84.5, -2.0);

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    v += a * noise2D(p);
    p = m * p * 2.04 + vec2(5.2, 1.3);
    a *= 0.5;
  }
  return v;
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Coupled Wind-Aligned Gerstner-Inspired Swells + Beaufort Turbulence Chop
float oceanWaveHeight(vec2 xz, float t, float detailAtten, vec2 wDir, float swellScale, float turb) {
  vec2 wCross = vec2(-wDir.y, wDir.x);
  float speedBoost = 0.82 + 0.35 * turb;
  float h = 0.0;

  // Primary long-period Pacific groundswell blended with live wind direction
  vec2 k1 = normalize(mix(vec2(0.95, 0.28), wDir, 0.55)) * 0.076;
  float p1 = dot(xz, k1) - t * 1.06 * speedBoost;
  float w1 = pow(0.5 + 0.5 * sin(p1 + 0.52 * sin(dot(xz, wCross) * 0.017)), 1.65);
  h += w1 * 0.96 * swellScale;

  // Secondary oblique cross-swell
  vec2 k2 = normalize(wDir * 0.82 - wCross * 0.57) * 0.128;
  float p2 = dot(xz, k2) - t * 1.42 * speedBoost;
  float w2 = pow(0.5 + 0.5 * sin(p2 + 0.34 * cos(dot(xz, wDir) * 0.022)), 1.5);
  h += w2 * 0.50 * swellScale;

  // Wind-driven mid-scale gravity waves
  vec2 k3 = normalize(wDir * 0.88 + wCross * 0.46) * 0.235;
  h += (0.5 + 0.5 * sin(dot(xz, k3) - t * 1.95 * speedBoost)) * 0.24 * turb;

  if (detailAtten > 0.02) {
    vec2 k4 = normalize(wDir * 0.78 - wCross * 0.62) * 0.38;
    h += (0.5 + 0.5 * sin(dot(xz, k4) - t * 2.48 * speedBoost)) * 0.13 * turb * detailAtten;

    vec2 warpUV = xz * 0.074 - wDir * (t * 0.34 * speedBoost);
    float warp = noise2D(warpUV * 0.65);
    float chop = fbm2(warpUV + vec2(warp * 0.95, -warp * 0.72));
    h += (chop - 0.5) * 0.48 * turb * detailAtten;

    float capillary = noise2D(xz * 0.48 - wDir * (t * 0.95 * speedBoost));
    h += (capillary - 0.5) * 0.11 * turb * detailAtten * detailAtten;
  }

  return h;
}

// Coherent diurnal sky reflection lookup matched to SKY_DOME_FRAG across all 24 hours
vec3 sampleDiurnalSky(vec3 dir, vec3 sunDir, vec3 moonDir, float daylight, float night) {
  float upT = clamp(dir.y, 0.0, 1.0);
  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizDir, sunHoriz);
  float sunCos = max(dot(dir, sunDir), 0.0);
  float moonCos = max(dot(dir, moonDir), 0.0);

  // Day cerulean reflection
  vec3 dayCol = mix(
    mix(vec3(0.48, 0.68, 0.86), vec3(0.66, 0.80, 0.94), pow(sunAzimuth, 1.3)),
    vec3(0.06, 0.22, 0.56),
    smoothstep(0.02, 0.72, upT)
  );

  // Sunset molten gold-lavender reflection
  vec3 goldZenith = mix(vec3(0.112, 0.152, 0.285), vec3(0.064, 0.144, 0.312), 0.45 + 0.55 * sunAzimuth);
  vec3 goldMid = mix(vec3(0.24, 0.25, 0.42), vec3(0.64, 0.35, 0.42), 0.55 * sunAzimuth + 0.25);
  vec3 goldHorizon = mix(vec3(0.42, 0.34, 0.46), vec3(1.48, 0.66, 0.28), pow(sunAzimuth, 1.25));
  vec3 goldCol = mix(goldHorizon, goldMid, smoothstep(0.015, 0.28, upT));
  goldCol = mix(goldCol, goldZenith, smoothstep(0.24, 0.85, upT));

  // Twilight & Night sky reflection (with subtle starlight & lunar glow)
  vec3 twiCol = mix(
    mix(vec3(0.06, 0.08, 0.16), vec3(0.46, 0.20, 0.20), pow(sunAzimuth, 2.2)),
    vec3(0.016, 0.032, 0.092),
    smoothstep(0.02, 0.55, upT)
  );
  vec3 nightCol = mix(vec3(0.011, 0.018, 0.038), vec3(0.004, 0.008, 0.019), smoothstep(0.0, 0.55, upT));
  nightCol += vec3(0.18, 0.24, 0.38) * pow(moonCos, 8.0) * step(0.0, moonDir.y);

  float sunEl = sunDir.y;
  vec3 col = mix(nightCol, twiCol, smoothstep(-0.24, -0.06, sunEl));
  col = mix(col, goldCol, smoothstep(-0.06, 0.08, sunEl));
  col = mix(col, dayCol, smoothstep(0.15, 0.44, sunEl));

  if (sunEl > -0.06) {
    float vis = smoothstep(-0.06, 0.04, sunEl);
    vec3 haloTint = mix(vec3(1.68, 0.80, 0.34), vec3(1.35, 1.32, 1.22), daylight);
    col += haloTint * pow(sunCos, 6.0) * 0.44 * vis;
    col += mix(vec3(2.9, 1.70, 0.76), vec3(2.6, 2.55, 2.4), daylight) * pow(sunCos, 38.0) * 0.82 * vis;
  }
  return col;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec2 windDir = normalize(uWindDir + vec2(1e-5, 0.0));
  float dist = length(cameraPosition - vWorldPos);

  float detailAtten = smoothstep(760.0, 65.0, dist);
  float eps = mix(0.28, 2.6, smoothstep(48.0, 640.0, dist));

  float hC = oceanWaveHeight(vWorldPos.xz, uTime, detailAtten, windDir, uSwellScale, uTurbulence);
  float hX = oceanWaveHeight(vWorldPos.xz + vec2(eps, 0.0), uTime, detailAtten, windDir, uSwellScale, uTurbulence);
  float hZ = oceanWaveHeight(vWorldPos.xz + vec2(0.0, eps), uTime, detailAtten, windDir, uSwellScale, uTurbulence);

  vec3 N = normalize(vec3(hC - hX, eps * 0.86, hC - hZ));

  // Diurnal Pacific water body: sapphire-emerald at noon -> twilight teal -> abyssal navy at night
  vec3 deepTrough = mix(
    mix(vec3(0.004, 0.013, 0.028), vec3(0.022, 0.088, 0.168), smoothstep(-0.14, 0.06, sunDir.y)),
    vec3(0.016, 0.115, 0.245),
    uDaylight
  );
  vec3 crestTeal = mix(
    mix(vec3(0.012, 0.036, 0.065), vec3(0.078, 0.275, 0.345), smoothstep(-0.14, 0.06, sunDir.y)),
    vec3(0.048, 0.345, 0.425),
    uDaylight
  );

  float crestFactor = smoothstep(0.32 * uSwellScale, 1.38 * uSwellScale, hC);
  vec3 activeLightDir = sunDir.y > -0.02 ? sunDir : moonDir;
  float sssGlow = pow(max(dot(V, normalize(-activeLightDir + N * 0.55)), 0.0), 3.2) * 0.65;
  vec3 waterBody = mix(deepTrough, crestTeal, clamp(crestFactor * 0.72 + sssGlow * 0.85, 0.0, 1.0));
  waterBody += mix(vec3(0.04, 0.09, 0.14), vec3(0.25, 0.21, 0.09), smoothstep(-0.04, 0.06, sunDir.y)) * sssGlow * crestFactor;

  // Tide-coupled shallow turquoise cove shelf around the Hero Island shoreline
  vec2 heroDelta = vWorldPos.xz - HERO_CENTER;
  float heroDist = length(heroDelta);
  float heroAngle = atan(heroDelta.y, heroDelta.x);
  // High tide (+uTideOffset) pushes shoreline inward; low tide exposes wider intertidal shelf!
  float heroShoreR = 68.5 - uTideOffset * 1.85
    + 4.8 * sin(heroAngle * 2.0 + 0.4)
    + 2.8 * cos(heroAngle * 3.0 - 0.9)
    + 1.8 * sin(heroAngle * 5.0 + 1.2);
  float distFromHeroShore = heroDist - heroShoreR;
  float coastalShallow = 1.0 - smoothstep(2.0, 46.0, max(distFromHeroShore, 0.0));
  vec3 shallowTint = mix(vec3(0.015, 0.048, 0.072), vec3(0.095, 0.365, 0.415), smoothstep(-0.12, 0.22, sunDir.y));
  waterBody = mix(waterBody, shallowTint, coastalShallow * 0.46);

  // Physical Schlick Fresnel reflecting the full-diurnal sky dome
  float NdotV = max(dot(N, V), 0.001);
  float fresnel = 0.022 + 0.978 * pow(1.0 - NdotV, 5.0);
  vec3 R = reflect(-V, N);
  R.y = max(R.y, 0.003);
  vec3 skyRefl = sampleDiurnalSky(normalize(R), sunDir, moonDir, uDaylight, uNight);

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel * 0.94, 0.0, 0.96));

  float sparkle = 0.70 + 0.58 * noise2D(vWorldPos.xz * 0.65 - windDir * (uTime * 1.15));

  // A) Solar Glitter Path (white-diamond noon -> molten amber sunset)
  if (sunDir.y > -0.025) {
    float sunVis = smoothstep(-0.025, 0.025, sunDir.y);
    vec3 Hsun = normalize(sunDir + V);
    float NdotH = max(dot(N, Hsun), 0.0);
    float sunSpecCore = pow(NdotH, 420.0);
    float sunSpecTight = pow(NdotH, 92.0);
    float sunSpecBroad = pow(NdotH, 18.0);

    vec3 coreCol = mix(vec3(4.9, 3.25, 1.55), vec3(5.8, 5.6, 5.2), uDaylight);
    vec3 tightCol = mix(vec3(2.35, 1.18, 0.42), vec3(2.1, 2.15, 2.2), uDaylight);
    vec3 broadCol = mix(vec3(1.18, 0.49, 0.20), vec3(0.55, 0.68, 0.85), uDaylight);

    color += coreCol * sunSpecCore * sparkle * sunVis;
    color += tightCol * sunSpecTight * (0.85 + 0.35 * sparkle) * sunVis;
    color += broadCol * sunSpecBroad * 0.24 * sunVis;
  }

  // B) Shimmering Silver-Blue Lunar Glitter Path across Night Swells!
  if (moonDir.y > 0.0 && uNight > 0.05) {
    float moonVis = smoothstep(0.0, 0.06, moonDir.y) * uNight;
    vec3 Hmoon = normalize(moonDir + V);
    float mNdotH = max(dot(N, Hmoon), 0.0);
    float moonCore = pow(mNdotH, 360.0);
    float moonTight = pow(mNdotH, 76.0);
    float moonBroad = pow(mNdotH, 16.0);
    color += vec3(1.85, 2.15, 2.75) * moonCore * sparkle * moonVis;
    color += vec3(0.58, 0.76, 1.12) * moonTight * (0.8 + 0.4 * sparkle) * moonVis;
    color += vec3(0.14, 0.21, 0.36) * moonBroad * moonVis;
  }

  // Diurnal Foam Albedo + Electric-Cyan Noctiluca Bioluminescence at Night!
  vec3 dayFoam = vec3(0.92, 0.95, 0.98);
  vec3 goldFoam = mix(vec3(0.88, 0.72, 0.64), vec3(1.18, 0.86, 0.66), 0.65);
  vec3 nightFoam = vec3(0.08, 0.11, 0.17) + vec3(0.10, 0.14, 0.22) * step(0.0, moonDir.y);
  vec3 foamCol = mix(nightFoam, goldFoam, smoothstep(-0.10, 0.05, sunDir.y));
  foamCol = mix(foamCol, dayFoam, uDaylight);

  float totalBioFoam = 0.0;
  float surfEnergy = 0.65 + 0.50 * uTurbulence;

  // --- 1) Surf Rings around Hero Island Shoreline ---
  if (distFromHeroShore > -14.0 && distFromHeroShore < 34.0) {
    float foamNoise = fbm2(vWorldPos.xz * 0.14 - windDir * (uTime * 0.18));
    float fineLace = noise2D(vWorldPos.xz * 0.55 - windDir * (uTime * 0.38));
    float surfPhase = distFromHeroShore * 0.34 + uTime * 1.28 * surfEnergy + foamNoise * 2.8;
    float waveBand = smoothstep(0.56, 0.93, 0.5 + 0.5 * sin(surfPhase));
    float shoreEnv = smoothstep(-8.0, 1.5, distFromHeroShore) * (1.0 - smoothstep(10.0, 32.0, distFromHeroShore));
    float rockWash = (1.0 - smoothstep(-6.0, 8.5, distFromHeroShore))
      * smoothstep(0.28, 0.72, foamNoise * 0.70 + fineLace * 0.45);

    float heroFoam = clamp((waveBand * shoreEnv * (0.55 + 0.55 * fineLace) + rockWash * 0.92) * surfEnergy, 0.0, 1.0);
    heroFoam *= smoothstep(0.22, 0.74, foamNoise + 0.24);
    color = mix(color, foamCol, heroFoam * 0.86);
    totalBioFoam = max(totalBioFoam, heroFoam);
  }

  // --- 2) Spatial-Bounded Surf Rings around Archipelago Islands & Sea Stacks ---
  if (vWorldPos.z < -68.0 && vWorldPos.z > -495.0 && abs(vWorldPos.x) < 375.0) {
    float archiFoam = 0.0;
    for (int i = 0; i < 5; i++) {
      vec3 isl = uIslandSurf[i];
      vec2 dVec = vWorldPos.xz - isl.xy;
      float rawDist = length(dVec);
      if (abs(rawDist - isl.z) < 26.0) {
        float islAng = atan(dVec.y, dVec.x);
        float fi = float(i) * 1.9;
        float coveContour = 5.2 * sin(islAng * 3.0 + fi) + 3.4 * cos(islAng * 5.0 - fi);
        float dIsl = rawDist - (isl.z + coveContour - uTideOffset * 1.5);
        if (dIsl > -14.0 && dIsl < 18.0) {
          float rNoise = fbm2(vWorldPos.xz * 0.14 - windDir * (uTime * 0.15));
          float rPulse = smoothstep(0.58, 0.94, 0.5 + 0.5 * sin(dIsl * 0.38 + uTime * 1.18 * surfEnergy + rNoise * 3.4));
          float rEnv = smoothstep(-9.0, 0.0, dIsl) * (1.0 - smoothstep(4.0, 16.0, dIsl));
          float collar = (1.0 - smoothstep(-7.0, 5.5, dIsl)) * smoothstep(0.32, 0.74, rNoise + 0.18);
          archiFoam = max(archiFoam, clamp((rPulse * rEnv * 0.72 + collar * 0.68) * surfEnergy, 0.0, 1.0));
        }
      }
    }
    if (archiFoam > 0.005) {
      color = mix(color, foamCol, archiFoam * 0.78);
      totalBioFoam = max(totalBioFoam, archiFoam * 0.9);
    }

    float stackFoam = 0.0;
    for (int j = 0; j < 5; j++) {
      vec3 st = uStackSurf[j];
      float dSt = length(vWorldPos.xz - st.xy) - (st.z - uTideOffset * 0.9);
      if (dSt > -6.0 && dSt < 18.0) {
        float sNoise = fbm2(vWorldPos.xz * 0.18 - windDir * (uTime * 0.18));
        float sPulse = smoothstep(0.52, 0.92, 0.5 + 0.5 * sin(dSt * 0.52 - uTime * 1.45 * surfEnergy + sNoise * 2.5));
        float sMask = (1.0 - smoothstep(2.5, 17.0, max(dSt, 0.0))) * sPulse * smoothstep(0.26, 0.72, sNoise + 0.22);
        stackFoam = max(stackFoam, clamp(sMask * surfEnergy, 0.0, 1.0));
      }
    }
    if (stackFoam > 0.005) {
      color = mix(color, foamCol, stackFoam * 0.82);
      totalBioFoam = max(totalBioFoam, stackFoam);
    }
  }

  // --- 3) Wind-Driven Open-Ocean Whitecaps & Langmuir Foam Streaks ---
  if (uWhitecap > 0.02 && detailAtten > 0.02) {
    float whitecapNoise = noise2D(vWorldPos.xz * 0.22 - windDir * (uTime * 0.35));
    float crestThresh = mix(1.42, 0.92, uWhitecap) * uSwellScale;
    float whitecap = smoothstep(crestThresh, crestThresh + 0.45, hC)
                   * smoothstep(0.48, 0.82, whitecapNoise) * uWhitecap * detailAtten;
    color = mix(color, foamCol, whitecap * 0.62);
    totalBioFoam = max(totalBioFoam, whitecap * 0.85);
  }

  // --- 4) Noctiluca Bioluminescent Surf Glow at Night! ---
  if (uBioLum > 0.01 && totalBioFoam > 0.02) {
    float bioSparkle = 0.65 + 0.65 * noise2D(vWorldPos.xz * 0.78 + vec2(uTime * 0.45, -uTime * 0.32));
    vec3 bioCyan = vec3(0.05, 0.82, 1.48);
    color += bioCyan * pow(totalBioFoam, 1.35) * bioSparkle * uBioLum * smoothstep(520.0, 45.0, dist) * 0.92;
  }

  // --- 5) Warm Cove Dock Lantern Shimmer & Rotating Headland Lighthouse Sweep ---
  if (uBeaconIntensity > 0.01) {
    // Warm 2200K brass lantern reflection pool on cove water around (-84.5, -2.0)
    float dockDist = length(vWorldPos.xz - DOCK_LANTERN_XZ);
    if (dockDist < 42.0) {
      float lanternFalloff = exp(-dockDist * 0.095);
      float waveGlint = 0.55 + 0.45 * pow(max(dot(N, normalize(vec3(0.0, 0.85, 0.52))), 0.0), 14.0);
      color += vec3(1.45, 0.72, 0.22) * lanternFalloff * waveGlint * uBeaconIntensity * 0.65;
    }

    // Rotating coastal lighthouse grazing sweep on western swells
    vec2 fromLH = vWorldPos.xz - LIGHTHOUSE_XZ;
    float lhDist = length(fromLH);
    if (lhDist > 8.0 && lhDist < 340.0) {
      vec2 lhDir = fromLH / lhDist;
      vec2 beamDir = vec2(cos(uLighthouseAngle), sin(uLighthouseAngle));
      float align = abs(dot(lhDir, beamDir)); // Dual-sided Fresnel lens!
      float beamCone = pow(smoothstep(0.965, 1.0, align), 3.0);
      color += vec3(1.15, 0.92, 0.55) * beamCone * exp(-lhDist * 0.0085) * uBeaconIntensity * 0.34;
    }
  }

  // Seamless diurnal horizon blend matched to SKY_DOME_FRAG
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);
  float moonCosH = max(dot(viewDir, moonDir), 0.0);

  vec3 hazeDay = mix(vec3(0.50, 0.69, 0.86), vec3(0.72, 0.84, 0.95), pow(sunAzimuth, 1.2));
  vec3 hazeGold = mix(vec3(0.46, 0.35, 0.45), vec3(1.34, 0.65, 0.32), pow(sunAzimuth, 1.2));
  vec3 hazeTwi = mix(vec3(0.06, 0.08, 0.16), vec3(0.48, 0.22, 0.20), pow(sunAzimuth, 2.0));
  vec3 hazeNight = vec3(0.012, 0.020, 0.042) + vec3(0.028, 0.042, 0.072) * pow(moonCosH, 3.0) * step(0.0, moonDir.y);

  vec3 horizonHaze = mix(hazeNight, hazeTwi, smoothstep(-0.24, -0.06, sunDir.y));
  horizonHaze = mix(horizonHaze, hazeGold, smoothstep(-0.06, 0.08, sunDir.y));
  horizonHaze = mix(horizonHaze, hazeDay, smoothstep(0.15, 0.44, sunDir.y));

  float distFade = smoothstep(320.0, 1080.0, dist);
  float edgeFade = smoothstep(960.0, 1180.0, max(abs(vWorldPos.x), abs(vWorldPos.z)));
  float totalHaze = clamp(max(distFade, edgeFade), 0.0, 1.0);
  color = mix(color, horizonHaze, pow(totalHaze, 1.22));

  gl_FragColor = vec4(acesFilm(color * 0.96), 1.0);
}
`;

// ---------------------------------------------------------------------------
// 3. Coastal Islands & Sea Stacks Shader (Screen-Space Derivative Relief +
//    Full-Diurnal Sun/Moon/Bioluminescent Surf + Dynamic Tidal Wet Zone)
// ---------------------------------------------------------------------------

const ISLAND_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const ISLAND_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uSkyAmbient;
uniform float uTime;
uniform float uHazeStrength;
uniform float uTideOffset;
uniform float uDaylight;
uniform float uGolden;
uniform float uNight;
uniform float uBioLum;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float noise2D(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

float fbm3D(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise3D(p);
    p = p * 2.04 + vec3(7.3, 11.1, 5.7);
    a *= 0.5;
  }
  return v;
}

float ridged3D(vec3 p) {
  float sum = 0.0;
  float amp = 0.54;
  float weight = 1.0;
  for (int i = 0; i < 3; i++) {
    float n = noise3D(p);
    float sig = 1.0 - abs(n * 2.0 - 1.0);
    sig = sig * sig * weight;
    weight = clamp(sig * 1.85, 0.18, 1.0);
    sum += sig * amp;
    p = p * 2.12 + vec3(5.3, 3.7, 9.1);
    amp *= 0.48;
  }
  return sum;
}

float fbmRock(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    v += a * noise2D(p);
    p = m * p * 2.08 + vec2(4.1, 2.7);
    a *= 0.5;
  }
  return v;
}

vec2 voronoiCrag3D(vec3 p) {
  vec3 n = floor(p);
  vec3 f = fract(p);
  vec3 s = step(0.5, f) - 1.0;
  float f1 = 8.0;
  float f2 = 8.0;
  for (int k = 0; k <= 1; k++) {
    for (int j = 0; j <= 1; j++) {
      for (int i = 0; i <= 1; i++) {
        vec3 g = s + vec3(float(i), float(j), float(k));
        vec3 o = 0.18 + 0.64 * hash33(n + g);
        vec3 r = g + o - f;
        float d = dot(r, r);
        if (d < f1) {
          f2 = f1;
          f1 = d;
        } else if (d < f2) {
          f2 = d;
        }
      }
    }
  }
  return vec2(sqrt(f1), sqrt(f2) - sqrt(f1));
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 Ngeom = normalize(vWorldNormal);
  vec3 L = normalize(uKeyDir);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float dist = length(cameraPosition - vWorldPos);

  float currentSeaY = (${OCEAN_Y.toFixed(2)}) + uTideOffset;
  float heightAboveSea = vWorldPos.y - currentSeaY;
  // Below submarine skirt -> clip cleanly
  if (heightAboveSea < -1.8) discard;

  float geomUp = clamp(Ngeom.y, 0.0, 1.0);
  float steepCliffMask = 1.0 - smoothstep(0.46, 0.72, geomUp);
  float upperSlopeMask = smoothstep(0.48, 0.70, geomUp);
  float vegHeightMask = smoothstep(4.2, 14.5, vWorldPos.y - (${OCEAN_Y.toFixed(2)}));

  // Single-evaluation rock relief + hardware screen-space Mikkelsen bump gradient (4x faster ALU!)
  vec3 warp = vec3(
    noise3D(vWorldPos * 0.048 + vec3(1.7, 4.3, 2.1)),
    noise3D(vWorldPos * 0.048 + vec3(8.2, 1.9, 6.4)),
    noise3D(vWorldPos * 0.048 + vec3(3.5, 9.1, 0.8))
  ) - 0.5;
  vec3 q = vWorldPos + warp * 8.0;
  vec2 vCell = voronoiCrag3D(q * 0.075);
  float rockFbm = fbm3D(q * 0.068);
  float cragRidges = ridged3D(q * 0.095);
  float fineGrain = noise3D(vWorldPos * 0.46);

  float cliffWeight = mix(0.48, 1.15, steepCliffMask);
  float hC = (smoothstep(0.03, 0.36, vCell.y) * 0.85 + cragRidges * 1.22 + (fineGrain - 0.5) * 0.38) * cliffWeight;

  float canopyMacro = fbmRock(vWorldPos.xz * 0.048 + warp.xz * 2.2);
  float canopyStipple = noise2D(vWorldPos.xz * 0.36 + vec2(2.1, 5.7)) * 0.60
                      + noise2D(vWorldPos.xz * 0.86 - vec2(4.4, 1.3)) * 0.40;
  float forestCoverage = upperSlopeMask * vegHeightMask * smoothstep(0.26, 0.66, canopyMacro + 0.14);

  float combinedRelief = mix(hC * 1.45, canopyStipple * 0.68 + hC * 0.42, forestCoverage * 0.80);
  vec3 dpdx = dFdx(vWorldPos);
  vec3 dpdy = dFdy(vWorldPos);
  float dhdx = dFdx(combinedRelief);
  float dhdy = dFdy(combinedRelief);
  vec3 r1 = cross(dpdy, Ngeom);
  vec3 r2 = cross(Ngeom, dpdx);
  float det = dot(dpdx, r1);
  vec3 surfGrad = sign(det) * (dhdx * r1 + dhdy * r2) / max(abs(det), 1e-4);
  float detailAtten = smoothstep(740.0, 95.0, dist);
  vec3 N = normalize(Ngeom - surfGrad * (0.88 * (0.35 + 0.65 * detailAtten)));

  // Granite, basalt, talus & coastal chaparral albedo
  vec3 darkBasalt = vec3(0.095, 0.102, 0.125);
  vec3 coastalGranite = vec3(0.245, 0.232, 0.222);
  vec3 weatheredGranite = vec3(0.395, 0.345, 0.285);
  vec3 warmCliffOchre = vec3(0.485, 0.370, 0.265);

  vec3 rockAlbedo = mix(darkBasalt, coastalGranite, smoothstep(0.22, 0.72, rockFbm));
  rockAlbedo = mix(rockAlbedo, weatheredGranite, smoothstep(0.42, 0.82, vCell.x * 0.55 + rockFbm * 0.55) * 0.78);
  rockAlbedo = mix(rockAlbedo, warmCliffOchre, smoothstep(0.56, 0.88, fineGrain * 0.45 + rockFbm * 0.65) * 0.42);

  float fractureCrack = 1.0 - smoothstep(0.015, 0.16, vCell.y);
  rockAlbedo *= 1.0 - fractureCrack * 0.46;

  vec3 deepPineMoss = vec3(0.036, 0.078, 0.052);
  vec3 coastalOlive = vec3(0.088, 0.148, 0.082);
  vec3 sunlitChaparral = vec3(0.185, 0.215, 0.110);
  vec3 goldenScrub = vec3(0.315, 0.255, 0.135);

  vec3 mossCanopy = mix(deepPineMoss, coastalOlive, smoothstep(0.22, 0.70, canopyStipple));
  mossCanopy = mix(mossCanopy, sunlitChaparral, smoothstep(0.64, 0.92, canopyStipple) * 0.75);
  vec3 vegAlbedo = mix(mossCanopy, goldenScrub, smoothstep(0.52, 0.84, canopyMacro) * 0.52);

  float perturbedForestMask = forestCoverage * smoothstep(0.32, 0.60, clamp(N.y, 0.0, 1.0));
  vec3 albedo = mix(rockAlbedo, vegAlbedo, perturbedForestMask * 0.90);

  // Dynamic intertidal wet basalt zone extending up to high-water mark (-23.8) so low tide gleams!
  float highWaterHeight = (${(OCEAN_Y + 4.8).toFixed(2)}) - vWorldPos.y;
  float wetMask = clamp(max(1.0 - smoothstep(0.0, 4.8, heightAboveSea), smoothstep(-0.5, 2.2, highWaterHeight) * 0.85), 0.0, 1.0);
  albedo = mix(albedo, vec3(0.048, 0.056, 0.076), wetMask * 0.82);

  // Full-diurnal lighting (Daylight -> Golden Hour -> Moonlit Night)
  float rawNdotL = dot(N, L);
  float sunLit = smoothstep(-0.10, 0.68, rawNdotL);
  float rockCreviceAO = mix(0.46, 1.12, clamp(hC * 0.42 + 0.34, 0.0, 1.0)) * (1.0 - fractureCrack * 0.24);
  float microAO = mix(rockCreviceAO, mix(0.48, 1.12, smoothstep(0.18, 0.82, canopyStipple)), perturbedForestMask);

  vec3 directRadiance = uKeyColor * (0.42 + 1.95 * smoothstep(-0.08, 0.25, sunDir.y) + 0.45 * uGolden);
  vec3 shadowFill = uSkyAmbient * (0.38 + 0.48 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 litColor = albedo * (shadowFill + directRadiance * sunLit) * microAO;

  // Wet intertidal rock specular glint (catches sun by day, silver moon by night!)
  vec3 H = normalize(L + V);
  float wetSpec = pow(max(dot(N, H), 0.0), 48.0) * wetMask * smoothstep(-0.05, 0.35, rawNdotL);
  litColor += uKeyColor * wetSpec * (0.35 + 0.45 * smoothstep(-0.08, 0.15, sunDir.y));

  // Rim-glow on ridges (molten amber at golden hour, subtle silver-blue under moonlight)
  float fresnelRim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float sunFacing = clamp(rawNdotL * 0.5 + 0.5, 0.0, 1.0);
  float silhouetteBoost = pow(max(dot(-V, L), 0.0), 2.5);
  vec3 rimTint = mix(uKeyColor * 0.45, vec3(2.65, 1.18, 0.40), uGolden);
  litColor += rimTint * fresnelRim * (0.20 + 0.62 * sunFacing + 0.55 * silhouetteBoost)
            * smoothstep(0.8, 12.0, heightAboveSea) * (0.18 + 0.58 * uGolden + 0.22 * uDaylight);

  // Tide-coupled surf collar + Noctiluca bioluminescence lapping island base
  float surfNoise = fbmRock(vWorldPos.xz * 0.12 + vec2(uTime * 0.16, -uTime * 0.10));
  float surfWave = 0.5 + 0.5 * sin(uTime * 1.42 + surfNoise * 5.4);
  float surfBand = (1.0 - smoothstep(0.0, 3.2 + surfWave * 1.6, heightAboveSea)) * smoothstep(-1.0, 0.35, heightAboveSea);
  float surfAlpha = surfBand * smoothstep(0.28, 0.74, surfNoise + 0.12) * 0.86;
  vec3 surfCol = mix(vec3(0.08, 0.12, 0.18), mix(vec3(1.14, 0.86, 0.66), vec3(0.94, 0.96, 0.99), uDaylight), smoothstep(-0.10, 0.05, sunDir.y));
  litColor = mix(litColor, surfCol, surfAlpha);
  litColor += vec3(0.05, 0.82, 1.48) * pow(surfAlpha, 1.3) * uBioLum * 0.85;

  // Coherent diurnal aerial perspective
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);
  float moonCosH = max(dot(viewDir, moonDir), 0.0);

  vec3 hazeDay = mix(vec3(0.50, 0.69, 0.86), vec3(0.72, 0.84, 0.95), pow(sunAzimuth, 1.2));
  vec3 hazeGold = mix(vec3(0.40, 0.33, 0.48), vec3(1.28, 0.64, 0.35), pow(sunAzimuth, 1.25) * 0.82);
  vec3 hazeTwi = mix(vec3(0.06, 0.08, 0.16), vec3(0.44, 0.20, 0.20), pow(sunAzimuth, 2.0));
  vec3 hazeNight = vec3(0.012, 0.020, 0.042) + vec3(0.026, 0.040, 0.068) * pow(moonCosH, 3.0) * step(0.0, moonDir.y);

  vec3 hazeCol = mix(hazeNight, hazeTwi, smoothstep(-0.24, -0.06, sunDir.y));
  hazeCol = mix(hazeCol, hazeGold, smoothstep(-0.06, 0.08, sunDir.y));
  hazeCol = mix(hazeCol, hazeDay, smoothstep(0.15, 0.44, sunDir.y));

  float distHaze = smoothstep(135.0, 660.0, dist);
  float lowMist = 1.0 - smoothstep(0.0, 34.0, heightAboveSea);
  float hazeFactor = clamp(distHaze * uHazeStrength + lowMist * 0.11, 0.0, 0.82);

  gl_FragColor = vec4(acesFilm(mix(litColor, hazeCol, hazeFactor) * 0.96), 1.0);
}
`;

// ---------------------------------------------------------------------------
// 4. Wind-Swaying Coastal Pine Tree Shader (Single InstancedMesh)
// ---------------------------------------------------------------------------

const RIDGE_CONIFER_VERT = /* glsl */ `
uniform float uTime;
uniform vec2 uWindDir;
uniform float uGust;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vCrownT;
varying float vIsFoliage;
varying float vTierShade;

void main() {
  vCrownT = clamp(position.y / 12.2, 0.0, 1.0);
  vIsFoliage = uv.x;
  vTierShade = uv.y;
  vec4 localPos = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    mat4 worldMat = modelMatrix * instanceMatrix;
  #else
    mat4 worldMat = modelMatrix;
  #endif
  vec4 wp = worldMat * localPos;

  // Coherent wind-driven crown bend + per-tree harmonic gust sway
  float treePhase = wp.x * 0.085 + wp.z * 0.065;
  float swayEnv = pow(vCrownT, 1.85) * (0.28 + 0.52 * uGust);
  float swayOsc = 0.65 + 0.35 * sin(uTime * 1.45 + treePhase);
  wp.xz += normalize(uWindDir + vec2(1e-5, 0.0)) * swayEnv * swayOsc * 0.85;

  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(worldMat) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const RIDGE_CONIFER_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uSkyAmbient;
uniform float uDaylight;
uniform float uGolden;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vCrownT;
varying float vIsFoliage;
varying float vTierShade;

float hash21(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 34.53);
  return fract(p.x * p.y);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 Ngeom = normalize(vWorldNormal);
  vec3 L = normalize(uKeyDir);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float dist = length(cameraPosition - vWorldPos);
  float foliageMask = smoothstep(0.25, 0.75, vIsFoliage);

  // Single-pass 3D needle-clump relief + fast screen-space derivative normal perturbation
  float boughClump = noise3D(vWorldPos * 0.58) * 0.62 + noise3D(vWorldPos * 1.45) * 0.38;
  float fineSpeckle = noise3D(vWorldPos * 3.4 + vec3(7.1, 1.4, -3.8));
  float tuftDensity = clamp(boughClump * 0.70 + fineSpeckle * 0.30, 0.0, 1.0);

  vec3 dpdx = dFdx(vWorldPos);
  vec3 dpdy = dFdy(vWorldPos);
  float dhdx = dFdx(tuftDensity);
  float dhdy = dFdy(tuftDensity);
  vec3 r1 = cross(dpdy, Ngeom);
  vec3 r2 = cross(Ngeom, dpdx);
  float det = dot(dpdx, r1);
  vec3 surfGrad = sign(det) * (dhdx * r1 + dhdy * r2) / max(abs(det), 1e-4);
  float detailAtten = smoothstep(520.0, 85.0, dist);
  vec3 N = normalize(Ngeom - surfGrad * (0.62 * foliageMask * (0.35 + 0.65 * detailAtten)));

  float treeVar = hash21(floor(vWorldPos.xz * 0.22));
  vec3 trunkCol = mix(vec3(0.062, 0.042, 0.032), vec3(0.118, 0.082, 0.056), fineSpeckle);

  vec3 deepForestPine = mix(vec3(0.028, 0.058, 0.040), vec3(0.036, 0.068, 0.046), treeVar);
  vec3 coastalBlueSpruce = mix(vec3(0.056, 0.112, 0.082), vec3(0.068, 0.128, 0.092), treeVar);
  vec3 warmOliveTips = mix(vec3(0.155, 0.205, 0.100), vec3(0.185, 0.228, 0.112), treeVar);

  float outerExposure = clamp(vTierShade * 0.62 + tuftDensity * 0.45 + vCrownT * 0.18, 0.0, 1.0);
  vec3 crownCol = mix(deepForestPine, coastalBlueSpruce, smoothstep(0.18, 0.68, outerExposure));
  crownCol = mix(
    crownCol,
    warmOliveTips,
    smoothstep(0.56, 0.90, tuftDensity * 0.68 + vCrownT * 0.36) * (0.35 + 0.65 * vTierShade)
  );
  vec3 baseCol = mix(trunkCol, crownCol, foliageMask);

  float boughCreviceAO = mix(0.36, 1.08, smoothstep(0.06, 0.78, vTierShade));
  float needlePocketAO = mix(0.52, 1.16, smoothstep(0.18, 0.84, tuftDensity));
  float ao = mix(0.85, boughCreviceAO * needlePocketAO * (0.62 + 0.38 * vCrownT), foliageMask);

  float rawNdotL = dot(N, L);
  float sunLit = smoothstep(-0.18, 0.72, rawNdotL);
  float tipCatch = smoothstep(0.45, 0.86, tuftDensity) * (0.35 + 0.65 * sunLit);

  vec3 directLight = uKeyColor * (0.38 + 1.85 * smoothstep(-0.08, 0.25, sunDir.y) + 0.45 * uGolden)
                   * (sunLit * 0.98 + tipCatch * 0.35);
  vec3 skyFill = uSkyAmbient * (0.45 + 0.38 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 litColor = baseCol * (skyFill + directLight) * ao;

  // Golden-amber or silver-moon rim glow on western needle tips
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.35);
  float backGlow = pow(max(dot(-V, L), 0.0), 2.1);
  float needleTipMask = smoothstep(0.28, 0.82, tuftDensity) * smoothstep(0.16, 0.75, vTierShade);
  vec3 rimTint = mix(uKeyColor * 0.55, vec3(2.85, 1.28, 0.42), uGolden);
  litColor += rimTint * rim * (0.24 + 0.72 * backGlow) * foliageMask
            * (0.38 + 0.62 * vCrownT) * (0.45 + 0.75 * needleTipMask) * (0.22 + 0.65 * uGolden + 0.20 * uDaylight);

  // Coherent diurnal aerial perspective
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);
  float moonCosH = max(dot(viewDir, moonDir), 0.0);

  vec3 hazeDay = mix(vec3(0.50, 0.69, 0.86), vec3(0.72, 0.84, 0.95), pow(sunAzimuth, 1.2));
  vec3 hazeGold = mix(vec3(0.42, 0.34, 0.48), vec3(1.28, 0.64, 0.35), pow(sunAzimuth, 1.25) * 0.80);
  vec3 hazeTwi = mix(vec3(0.06, 0.08, 0.16), vec3(0.44, 0.20, 0.20), pow(sunAzimuth, 2.0));
  vec3 hazeNight = vec3(0.012, 0.020, 0.042) + vec3(0.026, 0.040, 0.068) * pow(moonCosH, 3.0) * step(0.0, moonDir.y);

  vec3 hazeCol = mix(hazeNight, hazeTwi, smoothstep(-0.24, -0.06, sunDir.y));
  hazeCol = mix(hazeCol, hazeGold, smoothstep(-0.06, 0.08, sunDir.y));
  hazeCol = mix(hazeCol, hazeDay, smoothstep(0.15, 0.44, sunDir.y));

  float distHaze = smoothstep(135.0, 640.0, dist);
  gl_FragColor = vec4(acesFilm(mix(litColor, hazeCol, clamp(distHaze * 0.38, 0.0, 0.74)) * 0.96), 1.0);
}
`;

// ---------------------------------------------------------------------------
// Procedural Terrain Math (Ridged Multifractal & FBM)
// ---------------------------------------------------------------------------

function hash2(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function smoothNoise2(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz;
}

function fbmRock(x: number, z: number, octaves = 4): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < octaves; i++) {
    v += amp * smoothNoise2(x * freq, z * freq);
    freq *= 2.08;
    amp *= 0.5;
  }
  return v;
}

function ridgedFbm(x: number, z: number, octaves = 5): number {
  let sum = 0;
  let amp = 0.52;
  let freq = 1.0;
  let weight = 1.0;
  for (let i = 0; i < octaves; i++) {
    const n = smoothNoise2(x * freq, z * freq);
    let signal = 1.0 - Math.abs(n * 2.0 - 1.0);
    signal = signal * signal * weight;
    weight = THREE.MathUtils.clamp(signal * 1.8, 0.15, 1.0);
    sum += signal * amp;
    freq *= 2.12;
    amp *= 0.48;
  }
  return sum;
}

function evaluateIslandElevation(spec: IslandSpec, lx: number, lz: number): number {
  const nx = lx / (spec.spanX * 0.5);
  const nz = lz / (spec.spanZ * 0.5);

  const spineCurve =
    Math.sin(nx * 2.1 + spec.seedOffset) * 0.22 +
    Math.cos(nx * 3.4 - spec.seedOffset) * 0.09;
  const coveWarp =
    (fbmRock(nx * 2.3 + spec.seedOffset, nz * 2.3 - spec.seedOffset, 4) - 0.5) * 0.30;
  const radial = Math.sqrt(nx * nx * 0.86 + Math.pow(nz - spineCurve, 2) * 1.16) + coveWarp;

  const baseMask = THREE.MathUtils.clamp(1.0 - radial, 0, 1);
  const cliffShelf = THREE.MathUtils.smoothstep(baseMask, 0.02, 0.22);
  const mountainRise = Math.pow(baseMask, 1.26);

  const spineRidge = ridgedFbm(
    (lx + spec.seedOffset * 55.0) * 0.019,
    (lz - spec.seedOffset * 41.0) * 0.019,
    5,
  );
  const shoulderCrags = ridgedFbm(
    (lx - spec.seedOffset * 29.0) * 0.044,
    (lz + spec.seedOffset * 37.0) * 0.044,
    4,
  );

  const angle = Math.atan2(nz - spineCurve, nx);
  const gullies =
    Math.sin(angle * 9.0 + fbmRock(nx * 3.2 + spec.seedOffset, nz * 3.2, 3) * 5.0) * 0.5 + 0.5;
  const gullyCarve = (1.0 - gullies) * baseMask * (1.0 - baseMask) * (spec.peakHeight * 0.18);
  const fineCrags = (fbmRock(lx * 0.088 + 5.3, lz * 0.088 - 3.2, 4) - 0.5) * (spec.peakHeight * 0.15);

  const rawElev =
    cliffShelf * (spec.peakHeight * 0.20) +
    mountainRise * spec.peakHeight * (0.44 + spineRidge * 0.72 + shoulderCrags * 0.26) +
    baseMask * fineCrags -
    gullyCarve;

  return OCEAN_Y - 5.2 + rawElev;
}

function createConiferSilhouetteGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const detRand = (seed: number): number => {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  const addTrunk = (
    sides: number,
    yBottom: number,
    height: number,
    radiusBottom: number,
    leanTopX: number,
  ): void => {
    const slope = radiusBottom / height;
    const ny = slope / Math.sqrt(1 + slope * slope);
    const nr = 1 / Math.sqrt(1 + slope * slope);

    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2 + 0.3;
      const a1 = ((i + 1) / sides) * Math.PI * 2 + 0.3;
      const x0 = Math.cos(a0) * radiusBottom;
      const z0 = Math.sin(a0) * radiusBottom;
      const x1 = Math.cos(a1) * radiusBottom;
      const z1 = Math.sin(a1) * radiusBottom;
      const midA = (a0 + a1) * 0.5;

      const base = positions.length / 3;
      positions.push(x0, yBottom, z0, x1, yBottom, z1, leanTopX, yBottom + height, 0);
      normals.push(
        Math.cos(a0) * nr, ny, Math.sin(a0) * nr,
        Math.cos(a1) * nr, ny, Math.sin(a1) * nr,
        Math.cos(midA) * nr, ny, Math.sin(midA) * nr,
      );
      uvs.push(0.0, 0.25, 0.0, 0.25, 0.0, 0.65);
      indices.push(base, base + 2, base + 1);
    }
  };

  const addBranchWhorl = (
    arms: number,
    yBottom: number,
    height: number,
    radiusBottom: number,
    droopAmp: number,
    notchRatio: number,
    leanBottomX: number,
    leanTopX: number,
    phaseOffset: number,
    tierSeed: number,
  ): void => {
    const sides = arms * 2;
    const ringX: number[] = [];
    const ringY: number[] = [];
    const ringZ: number[] = [];
    const ringAng: number[] = [];
    const ringShade: number[] = [];

    for (let k = 0; k < sides; k++) {
      const isTip = k % 2 === 0;
      const r1 = detRand(tierSeed * 31.7 + k * 5.3);
      const r2 = detRand(tierSeed * 19.3 + k * 11.1);
      const angJitter = (r1 - 0.5) * (Math.PI / sides) * 0.42;
      const ang = (k / sides) * Math.PI * 2 + phaseOffset + angJitter;

      let r: number;
      let y: number;
      let shade: number;
      if (isTip) {
        r = radiusBottom * (0.94 + 0.26 * r1);
        y = yBottom - droopAmp * (0.48 + 0.72 * r2);
        shade = 0.56 + 0.28 * r1;
      } else {
        r = radiusBottom * (notchRatio + 0.12 * r1);
        y = yBottom + droopAmp * (0.26 + 0.22 * r2);
        shade = 0.06 + 0.08 * r2;
      }

      ringX.push(Math.cos(ang) * r + leanBottomX);
      ringY.push(y);
      ringZ.push(Math.sin(ang) * r);
      ringAng.push(ang);
      ringShade.push(shade);
    }

    const ax = leanTopX;
    const ay = yBottom + height;
    const az = 0;
    const slope = radiusBottom / height;
    const softNy = slope / Math.sqrt(1 + slope * slope);
    const softNr = 1 / Math.sqrt(1 + slope * slope);

    for (let k = 0; k < sides; k++) {
      const kNext = (k + 1) % sides;
      const x0 = ringX[k]!;
      const y0 = ringY[k]!;
      const z0 = ringZ[k]!;
      const x1 = ringX[kNext]!;
      const y1 = ringY[kNext]!;
      const z1 = ringZ[kNext]!;

      const e1x = ax - x0;
      const e1y = ay - y0;
      const e1z = az - z0;
      const e2x = x1 - x0;
      const e2y = y1 - y0;
      const e2z = z1 - z0;
      let fx = e1y * e2z - e1z * e2y;
      let fy = e1z * e2x - e1x * e2z;
      let fz = e1x * e2y - e1y * e2x;
      const fLen = Math.hypot(fx, fy, fz) || 1.0;
      fx /= fLen;
      fy /= fLen;
      fz /= fLen;

      const blendNormal = (ang: number, upBoost: number): [number, number, number] => {
        const nx = fx * 0.70 + Math.cos(ang) * softNr * 0.30;
        const ny = fy * 0.70 + softNy * upBoost * 0.30;
        const nz = fz * 0.70 + Math.sin(ang) * softNr * 0.30;
        const len = Math.hypot(nx, ny, nz) || 1.0;
        return [nx / len, ny / len, nz / len];
      };

      const a0 = ringAng[k]!;
      const a1 = ringAng[kNext]!;
      const midA = a0 + (((a1 - a0 + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 0.5;
      const [n0x, n0y, n0z] = blendNormal(a0, 1.0);
      const [n1x, n1y, n1z] = blendNormal(a1, 1.0);
      const [nAx, nAy, nAz] = blendNormal(midA, 1.25);

      const base = positions.length / 3;
      positions.push(x0, y0, z0, x1, y1, z1, ax, ay, az);
      normals.push(n0x, n0y, n0z, n1x, n1y, n1z, nAx, nAy, nAz);
      uvs.push(1.0, ringShade[k]!, 1.0, ringShade[kNext]!, 1.0, 1.0);
      indices.push(base, base + 2, base + 1);
    }
  };

  addTrunk(4, 0.0, 4.2, 0.46, 0.14);
  addBranchWhorl(9, 2.0, 3.6, 3.12, 0.74, 0.54, 0.06, 0.22, 0.00, 1.0);
  addBranchWhorl(9, 4.0, 3.4, 2.64, 0.64, 0.55, 0.16, 0.34, 0.41, 2.0);
  addBranchWhorl(9, 5.8, 3.1, 2.12, 0.52, 0.57, 0.28, 0.46, 0.87, 3.0);
  addBranchWhorl(7, 7.5, 2.8, 1.56, 0.38, 0.59, 0.38, 0.58, 1.33, 4.0);
  addBranchWhorl(6, 9.0, 3.2, 1.04, 0.24, 0.61, 0.48, 0.68, 1.79, 5.0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------
// 5. Archipelago, Sea Stacks, Pines & Point Sur Headland Lighthouse Builder
// ---------------------------------------------------------------------------

interface SharedDiurnalUniforms {
  readonly uTime: { value: number };
  readonly uSunDir: { value: THREE.Vector3 };
  readonly uMoonDir: { value: THREE.Vector3 };
  readonly uKeyDir: { value: THREE.Vector3 };
  readonly uKeyColor: { value: THREE.Color };
  readonly uSkyAmbient: { value: THREE.Color };
  readonly uWindDir: { value: THREE.Vector2 };
  readonly uWindSpeed: { value: number };
  readonly uGust: { value: number };
  readonly uTideOffset: { value: number };
  readonly uDaylight: { value: number };
  readonly uGolden: { value: number };
  readonly uTwilight: { value: number };
  readonly uNight: { value: number };
  readonly uDarkClarity: { value: number };
  readonly uGreenFlash: { value: number };
  readonly uBioLum: { value: number };
  readonly uBeaconIntensity: { value: number };
  readonly uLighthouseAngle: { value: number };
}

function buildArchipelagoAndLighthouse(
  parent: THREE.Group,
  reg: DisposableRegistry,
  shared: SharedDiurnalUniforms,
  qualityTier: QualityTier,
): { readonly lighthouseRotor: THREE.Group; readonly lanternMat: THREE.MeshBasicMaterial } {
  const archiGroup = new THREE.Group();
  archiGroup.name = "CaliforniaArchipelago";

  const createIslandMaterial = (hazeStrength: number): THREE.ShaderMaterial =>
    reg.trackMat(
      new THREE.ShaderMaterial({
        vertexShader: ISLAND_VERT,
        fragmentShader: ISLAND_FRAG,
        uniforms: {
          uSunDir: shared.uSunDir,
          uMoonDir: shared.uMoonDir,
          uKeyDir: shared.uKeyDir,
          uKeyColor: shared.uKeyColor,
          uSkyAmbient: shared.uSkyAmbient,
          uTime: shared.uTime,
          uHazeStrength: { value: hazeStrength },
          uTideOffset: shared.uTideOffset,
          uDaylight: shared.uDaylight,
          uGolden: shared.uGolden,
          uNight: shared.uNight,
          uBioLum: shared.uBioLum,
        },
        fog: false,
        toneMapped: false,
      }),
    );

  const treeTransforms: THREE.Matrix4[] = [];
  const treeRand = mulberry32(88421);
  const dummy = new THREE.Object3D();

  for (const spec of ARCHIPELAGO_ISLANDS) {
    const segs =
      spec.lodTier === "far"
        ? 32
        : spec.lodTier === "primary"
          ? qualityTier === "high"
            ? 72
            : 44
          : qualityTier === "high"
            ? 56
            : 36;

    const geo = reg.trackGeo(new THREE.PlaneGeometry(spec.spanX, spec.spanZ, segs, segs));
    geo.rotateX(-Math.PI * 0.5);
    const iPos = geo.getAttribute("position");

    if (iPos) {
      for (let i = 0; i < iPos.count; i++) {
        const lx = iPos.getX(i);
        const lz = iPos.getZ(i);
        iPos.setY(i, evaluateIslandElevation(spec, lx, lz));
      }
      iPos.needsUpdate = true;
      geo.computeVertexNormals();
    }

    const mesh = new THREE.Mesh(geo, createIslandMaterial(spec.hazeStrength));
    mesh.name = spec.name;
    mesh.position.set(spec.centerX, 0, spec.centerZ);
    mesh.rotation.y = spec.rotationY;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    archiGroup.add(mesh);

    const targetTrees =
      qualityTier === "high" ? spec.pineCountHigh : spec.pineCountLow;
    if (targetTrees > 0) {
      const cosR = Math.cos(spec.rotationY);
      const sinR = Math.sin(spec.rotationY);
      let placed = 0;
      let attempts = 0;
      const maxAttempts = targetTrees * 14;

      while (placed < targetTrees && attempts < maxAttempts) {
        attempts++;
        const lx = (treeRand() - 0.5) * spec.spanX * 0.72;
        const lz = (treeRand() - 0.5) * spec.spanZ * 0.72;
        const elev = evaluateIslandElevation(spec, lx, lz);
        const heightAboveSea = elev - OCEAN_Y;

        if (heightAboveSea < spec.peakHeight * 0.16) continue;

        const eps = 2.0;
        const dHx = evaluateIslandElevation(spec, lx + eps, lz) - elev;
        const dHz = evaluateIslandElevation(spec, lx, lz + eps) - elev;
        const slope = Math.sqrt(dHx * dHx + dHz * dHz) / eps;
        if (slope > 1.12) continue;

        const groveNoise = fbmRock(lx * 0.055 + spec.seedOffset, lz * 0.055 - spec.seedOffset, 2);
        if (treeRand() > 0.35 + groveNoise * 0.85) continue;

        const wx = spec.centerX + lx * cosR + lz * sinR;
        const wz = spec.centerZ - lx * sinR + lz * cosR;
        const isPrimary = spec.lodTier === "primary";
        const scale = (isPrimary ? 0.68 : 0.72) + treeRand() * (isPrimary ? 0.74 : 0.78);
        const scaleY = scale * (0.88 + treeRand() * 0.44);

        dummy.position.set(wx, elev - 0.65, wz);
        dummy.rotation.set(
          (treeRand() - 0.5) * 0.12,
          treeRand() * Math.PI * 2,
          (treeRand() - 0.5) * 0.12,
        );
        dummy.scale.set(scale, scaleY, scale);
        dummy.updateMatrix();
        treeTransforms.push(dummy.matrix.clone());
        placed++;
      }
    }
  }

  if (treeTransforms.length > 0) {
    const coniferGeo = reg.trackGeo(createConiferSilhouetteGeometry());
    const coniferMat = reg.trackMat(
      new THREE.ShaderMaterial({
        vertexShader: RIDGE_CONIFER_VERT,
        fragmentShader: RIDGE_CONIFER_FRAG,
        uniforms: {
          uTime: shared.uTime,
          uWindDir: shared.uWindDir,
          uGust: shared.uGust,
          uSunDir: shared.uSunDir,
          uMoonDir: shared.uMoonDir,
          uKeyDir: shared.uKeyDir,
          uKeyColor: shared.uKeyColor,
          uSkyAmbient: shared.uSkyAmbient,
          uDaylight: shared.uDaylight,
          uGolden: shared.uGolden,
        },
        fog: false,
        toneMapped: false,
      }),
    );

    const coniferInstanced = new THREE.InstancedMesh(
      coniferGeo,
      coniferMat,
      treeTransforms.length,
    );
    coniferInstanced.name = "VistaIslandCoastalPines";
    coniferInstanced.frustumCulled = false;

    for (let i = 0; i < treeTransforms.length; i++) {
      const mat = treeTransforms[i];
      if (mat) coniferInstanced.setMatrixAt(i, mat);
    }
    coniferInstanced.instanceMatrix.needsUpdate = true;
    coniferInstanced.matrixAutoUpdate = false;
    coniferInstanced.updateMatrix();
    archiGroup.add(coniferInstanced);
  }

  // 5 Craggy offshore sea stack spires
  const stackRadialSegs = qualityTier === "high" ? 20 : 12;
  const stackHeightSegs = qualityTier === "high" ? 14 : 10;

  for (const stack of SEA_STACK_SPIRES) {
    const geo = reg.trackGeo(
      new THREE.CylinderGeometry(
        stack.baseRadius * 0.26,
        stack.baseRadius,
        stack.height,
        stackRadialSegs,
        stackHeightSegs,
        false,
      ),
    );
    geo.translate(0, stack.height * 0.5, 0);
    const sPos = geo.getAttribute("position");

    if (sPos) {
      for (let i = 0; i < sPos.count; i++) {
        const vx = sPos.getX(i);
        const vy = sPos.getY(i);
        const vz = sPos.getZ(i);
        const hT = THREE.MathUtils.clamp(vy / stack.height, 0, 1);
        const ang = Math.atan2(vz, vx);

        const waveNotch = 1.0 - 0.14 * Math.exp(-Math.pow((hT - 0.16) * 7.5, 2));
        const rockRibs =
          0.66 +
          0.56 *
            ridgedFbm(
              Math.cos(ang) * 1.9 + stack.seed,
              Math.sin(ang) * 1.9 + hT * 2.2,
              4,
            );
        const organicCrag =
          0.92 + 0.18 * fbmRock(Math.cos(ang) * 2.6 + hT * 3.1, Math.sin(ang) * 2.6 + stack.seed, 3);
        const leanX = Math.sin(stack.seed * 3.1) * hT * stack.baseRadius * 0.25;
        const leanZ = Math.cos(stack.seed * 2.3) * hT * stack.baseRadius * 0.25;

        const rScale = waveNotch * rockRibs * organicCrag;
        const peakJitter =
          hT > 0.85
            ? (ridgedFbm(vx * 0.25 + stack.seed, vz * 0.25 - stack.seed, 3) - 0.3) *
              stack.height *
              0.16
            : 0;

        sPos.setXYZ(i, vx * rScale + leanX, vy + peakJitter, vz * rScale + leanZ);
      }
      sPos.needsUpdate = true;
      geo.computeVertexNormals();
    }

    const mesh = new THREE.Mesh(geo, createIslandMaterial(stack.hazeStrength));
    mesh.position.set(stack.cx, OCEAN_Y - 3.6, stack.cz);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    archiGroup.add(mesh);
  }

  // Point Sur-Inspired Coastal Lighthouse + Volumetric Rotating Fresnel Light Cone
  const lhSpec = ARCHIPELAGO_ISLANDS[2]!; // MidLeftDistantSunsetIsland
  const cosR = Math.cos(lhSpec.rotationY);
  const sinR = Math.sin(lhSpec.rotationY);
  const dxW = LIGHTHOUSE_WORLD_X - lhSpec.centerX;
  const dzW = LIGHTHOUSE_WORLD_Z - lhSpec.centerZ;
  const lx = dxW * cosR - dzW * sinR;
  const lz = dxW * sinR + dzW * cosR;
  const lhBaseY = Math.max(OCEAN_Y + 6.5, evaluateIslandElevation(lhSpec, lx, lz) - 0.8);

  const lhGroup = new THREE.Group();
  lhGroup.name = "PointSurHeadlandLighthouse";
  lhGroup.position.set(LIGHTHOUSE_WORLD_X, lhBaseY, LIGHTHOUSE_WORLD_Z);

  const towerMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xeae5dc,
      roughness: 0.78,
      metalness: 0.04,
    }),
  );
  const capMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x22262c,
      roughness: 0.5,
      metalness: 0.45,
    }),
  );
  const lanternMat = reg.trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x000000),
      toneMapped: false,
    }),
  );

  const towerGeo = reg.trackGeo(new THREE.CylinderGeometry(0.95, 1.55, 8.2, 12));
  const towerMesh = new THREE.Mesh(towerGeo, towerMat);
  towerMesh.position.y = 4.1;
  lhGroup.add(towerMesh);

  const galleryGeo = reg.trackGeo(new THREE.CylinderGeometry(1.22, 1.22, 0.35, 12));
  const galleryMesh = new THREE.Mesh(galleryGeo, capMat);
  galleryMesh.position.y = 8.3;
  lhGroup.add(galleryMesh);

  const lanternGeo = reg.trackGeo(new THREE.CylinderGeometry(0.82, 0.82, 1.35, 12));
  const lanternMesh = new THREE.Mesh(lanternGeo, lanternMat);
  lanternMesh.position.y = 9.1;
  lhGroup.add(lanternMesh);

  const domeGeo = reg.trackGeo(new THREE.ConeGeometry(1.02, 1.1, 12));
  const domeMesh = new THREE.Mesh(domeGeo, capMat);
  domeMesh.position.y = 10.25;
  lhGroup.add(domeMesh);

  // Dual volumetric atmospheric Fresnel searchlight cones rotating at night
  const lighthouseRotor = new THREE.Group();
  lighthouseRotor.position.y = 9.1;
  lhGroup.add(lighthouseRotor);

  const beamLen = 135.0;
  const beamGeo = reg.trackGeo(new THREE.ConeGeometry(11.5, beamLen, 16, 1, true));
  beamGeo.translate(0, -beamLen * 0.5, 0);
  beamGeo.rotateZ(Math.PI * 0.5); // points along +X

  const beamMat = reg.trackMat(
    new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec3 vLocal;
        varying vec3 vViewNormal;
        void main() {
          vLocal = position;
          vViewNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uBeaconIntensity;
        varying vec3 vLocal;
        varying vec3 vViewNormal;
        void main() {
          if (uBeaconIntensity <= 0.01) discard;
          float along = clamp(abs(vLocal.x) / 135.0, 0.0, 1.0);
          float axialFade = (1.0 - along) * (1.0 - along) * smoothstep(0.0, 0.06, along);
          float edgeSoft = pow(abs(vViewNormal.z), 1.65);
          float alpha = axialFade * edgeSoft * uBeaconIntensity * 0.22;
          if (alpha < 0.0015) discard;
          gl_FragColor = vec4(vec3(1.55, 1.18, 0.66) * alpha, 1.0);
        }
      `,
      uniforms: {
        uBeaconIntensity: shared.uBeaconIntensity,
      },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );

  const beamForward = new THREE.Mesh(beamGeo, beamMat);
  const beamReverse = new THREE.Mesh(beamGeo, beamMat);
  beamReverse.rotation.y = Math.PI;
  lighthouseRotor.add(beamForward, beamReverse);

  parent.add(lhGroup);

  archiGroup.matrixAutoUpdate = false;
  archiGroup.updateMatrix();
  parent.add(archiGroup);

  return { lighthouseRotor, lanternMat };
}

// ---------------------------------------------------------------------------
// Public Entry Point
// ---------------------------------------------------------------------------

export function buildOceanDeck(
  sunDir: THREE.Vector3,
  qualityTier: QualityTier = "high",
): OceanDeckAssembly {
  const reg = createRegistry();
  const group = new THREE.Group();
  group.name = "PacificOceanSkyArchipelago";

  const normalizedSunDir = sunDir.clone();
  if (normalizedSunDir.lengthSq() < 1e-6) {
    normalizedSunDir.set(-135, 24, -145).normalize();
  } else {
    normalizedSunDir.normalize();
  }

  const shared: SharedDiurnalUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: normalizedSunDir.clone() },
    uMoonDir: { value: new THREE.Vector3(-0.45, 0.14, -0.88).normalize() },
    uKeyDir: { value: normalizedSunDir.clone() },
    uKeyColor: { value: new THREE.Color(1.0, 0.72, 0.42) },
    uSkyAmbient: { value: new THREE.Color(0.66, 0.75, 0.90) },
    uWindDir: { value: new THREE.Vector2(0.94, 0.34) },
    uWindSpeed: { value: 5.8 },
    uGust: { value: 0.35 },
    uTideOffset: { value: 0 },
    uDaylight: { value: 0.35 },
    uGolden: { value: 0.85 },
    uTwilight: { value: 0.0 },
    uNight: { value: 0.0 },
    uDarkClarity: { value: 0.0 },
    uGreenFlash: { value: 0.0 },
    uBioLum: { value: 0.0 },
    uBeaconIntensity: { value: 0.0 },
    uLighthouseAngle: { value: 0.0 },
  };

  // 1. 360° Full-Diurnal Sky Dome
  const skyGeo = reg.trackGeo(new THREE.SphereGeometry(1400, 48, 32));
  const skyMat = reg.trackMat(
    new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      uniforms: {
        uSunDir: shared.uSunDir,
        uMoonDir: shared.uMoonDir,
        uWindDir: shared.uWindDir,
        uWindSpeed: shared.uWindSpeed,
        uSidereal: { value: 1.2 },
        uDaylight: shared.uDaylight,
        uGolden: shared.uGolden,
        uTwilight: shared.uTwilight,
        uNight: shared.uNight,
        uDarkClarity: shared.uDarkClarity,
        uGreenFlash: shared.uGreenFlash,
        uTime: shared.uTime,
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  const skySiderealUniform = skyMat.uniforms["uSidereal"] as { value: number };

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = "DiurnalSkyDome";
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // 2. 360° Tide- & Wind-Coupled Pacific Ocean
  const islandSurfVecs = ARCHIPELAGO_ISLANDS.map(
    (isl) => new THREE.Vector3(isl.centerX, isl.centerZ, isl.surfRadius),
  );
  const stackSurfVecs = SEA_STACK_SPIRES.map(
    (st) => new THREE.Vector3(st.cx, st.cz, st.baseRadius * 0.95),
  );

  const uTurbulence = { value: 0.65 };
  const uSwellScale = { value: 0.95 };
  const uWhitecap = { value: 0.25 };

  const oceanGeo = reg.trackGeo(new THREE.PlaneGeometry(2400, 2400, 1, 1));
  oceanGeo.rotateX(-Math.PI * 0.5);
  const oceanMat = reg.trackMat(
    new THREE.ShaderMaterial({
      vertexShader: PACIFIC_OCEAN_VERT,
      fragmentShader: PACIFIC_OCEAN_FRAG,
      uniforms: {
        uTime: shared.uTime,
        uSunDir: shared.uSunDir,
        uMoonDir: shared.uMoonDir,
        uWindDir: shared.uWindDir,
        uTurbulence,
        uSwellScale,
        uWhitecap,
        uTideOffset: shared.uTideOffset,
        uDaylight: shared.uDaylight,
        uGolden: shared.uGolden,
        uNight: shared.uNight,
        uBioLum: shared.uBioLum,
        uBeaconIntensity: shared.uBeaconIntensity,
        uLighthouseAngle: shared.uLighthouseAngle,
        uIslandSurf: { value: islandSurfVecs },
        uStackSurf: { value: stackSurfVecs },
      },
      fog: false,
      toneMapped: false,
    }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.name = "PacificOcean360";
  oceanMesh.position.set(0, OCEAN_Y, 0);
  group.add(oceanMesh);

  // 3. Archipelago, Sea Stacks, Wind-Swaying Pines & Headland Lighthouse
  const { lighthouseRotor, lanternMat } = buildArchipelagoAndLighthouse(
    group,
    reg,
    shared,
    qualityTier,
  );

  const update = (elapsedSec: number, seascape?: SeascapeState): void => {
    shared.uTime.value = elapsedSec;
    if (!seascape) return;

    shared.uSunDir.value.set(seascape.sunDir[0], seascape.sunDir[1], seascape.sunDir[2]);
    shared.uMoonDir.value.set(seascape.moonDir[0], seascape.moonDir[1], seascape.moonDir[2]);
    shared.uKeyDir.value.set(
      seascape.keyLightDir[0],
      seascape.keyLightDir[1],
      seascape.keyLightDir[2],
    );
    shared.uKeyColor.value.setRGB(
      seascape.keyLightColor[0],
      seascape.keyLightColor[1],
      seascape.keyLightColor[2],
    );
    shared.uSkyAmbient.value.setRGB(
      seascape.hemiSkyColor[0],
      seascape.hemiSkyColor[1],
      seascape.hemiSkyColor[2],
    );

    shared.uWindDir.value.set(seascape.windDirXZ[0], seascape.windDirXZ[1]);
    shared.uWindSpeed.value = seascape.windSpeedMps;
    shared.uGust.value = seascape.gustStrength;
    shared.uTideOffset.value = seascape.tideOffsetUnits;
    shared.uDaylight.value = seascape.daylightFactor;
    shared.uGolden.value = seascape.goldenHourFactor;
    shared.uTwilight.value = seascape.twilightFactor;
    shared.uNight.value = seascape.nightFactor;
    shared.uDarkClarity.value = seascape.darkSkyClarity;
    shared.uGreenFlash.value = seascape.greenFlashFactor;
    shared.uBioLum.value = seascape.bioluminescence;
    shared.uBeaconIntensity.value = seascape.beaconIntensity;
    shared.uLighthouseAngle.value = seascape.lighthouseSweepAngleRad;

    skySiderealUniform.value = seascape.siderealAngleRad;
    uTurbulence.value = seascape.waterTurbulence;
    uSwellScale.value = seascape.swellAmplitudeScale;
    uWhitecap.value = seascape.whitecapCoverage;

    // Physically raise & lower ocean level with California mixed semidiurnal tide
    oceanMesh.position.y = OCEAN_Y + seascape.tideOffsetUnits;

    // Rotate Point Sur lighthouse Fresnel beam & kindle lantern room
    lighthouseRotor.rotation.y = -seascape.lighthouseSweepAngleRad;
    const b = seascape.beaconIntensity;
    lanternMat.color.setRGB(0.18 + b * 2.4, 0.16 + b * 1.85, 0.14 + b * 0.95);
    lighthouseRotor.visible = b > 0.01;
  };

  const dispose = (): void => {
    reg.dispose();
  };

  return {
    group,
    update,
    dispose,
  };
}
