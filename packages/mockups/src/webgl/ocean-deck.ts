import * as THREE from "three";

export interface OceanDeckAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

export type QualityTier = "low" | "high";

// True-scale world contract: 1 Three.js unit = 10 cm = 0.1 m
const OCEAN_Y = -28.0;
const HERO_ISLAND_CENTER_X = 6.0;
const HERO_ISLAND_CENTER_Z = -2.0;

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
      for (const geo of geometries) {
        geo.dispose();
      }
      for (const mat of materials) {
        mat.dispose();
      }
      for (const tex of textures) {
        tex.dispose();
      }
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
  readonly lodTier: "mid" | "far";
  readonly surfRadius: number;
}

const ARCHIPELAGO_ISLANDS: ReadonlyArray<IslandSpec> = [
  // 1. Northwest Sunset-Silhouetted Channel Island (dist ~287 units -> mid LOD + ridge conifers)
  {
    name: "NorthwestSunsetIsland",
    centerX: -235,
    centerZ: -165,
    spanX: 152,
    spanZ: 172,
    peakHeight: 68,
    hazeStrength: 0.44,
    seedOffset: 1.25,
    rotationY: 0.22,
    lodTier: "mid",
    surfRadius: 68,
  },
  // 2. Southwest Rocky Islet (dist ~251 units -> mid LOD + ridge conifers)
  {
    name: "SouthwestRockyIslet",
    centerX: -205,
    centerZ: 145,
    spanX: 120,
    spanZ: 136,
    peakHeight: 52,
    hazeStrength: 0.40,
    seedOffset: 3.75,
    rotationY: -0.28,
    lodTier: "mid",
    surfRadius: 54,
  },
  // 3. South Sea-Stack Headland Islet (dist ~300 units -> mid LOD + ridge conifers)
  {
    name: "SouthSeaStackIslet",
    centerX: 55,
    centerZ: 295,
    spanX: 114,
    spanZ: 128,
    peakHeight: 48,
    hazeStrength: 0.46,
    seedOffset: 6.15,
    rotationY: 0.42,
    lodTier: "mid",
    surfRadius: 52,
  },
  // 4. North Big-Sur Headland (dist ~477 units -> far horizon LOD, pure shader, zero trees)
  {
    name: "NorthBigSurHeadland",
    centerX: -40,
    centerZ: -475,
    spanX: 245,
    spanZ: 215,
    peakHeight: 92,
    hazeStrength: 0.68,
    seedOffset: 8.9,
    rotationY: -0.18,
    lodTier: "far",
    surfRadius: 96,
  },
  // 5. Northeast Misty Island (dist ~548 units -> far horizon LOD, pure shader, zero trees)
  {
    name: "NortheastMistyIsland",
    centerX: 430,
    centerZ: -340,
    spanX: 228,
    spanZ: 205,
    peakHeight: 84,
    hazeStrength: 0.74,
    seedOffset: 11.4,
    rotationY: 0.55,
    lodTier: "far",
    surfRadius: 90,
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
  // Guarding the NW sunset island channel
  { cx: -168, cz: -124, baseRadius: 12.5, height: 38.0, hazeStrength: 0.34, seed: 1.4 },
  { cx: -194, cz: -88, baseRadius: 9.2, height: 28.5, hazeStrength: 0.36, seed: 2.9 },
  // Flanking the SW rocky islet
  { cx: -158, cz: 108, baseRadius: 11.0, height: 34.0, hazeStrength: 0.32, seed: 4.7 },
  { cx: -242, cz: 78, baseRadius: 13.5, height: 42.0, hazeStrength: 0.42, seed: 6.2 },
  // Forming the south sea-stack cluster
  { cx: 18, cz: 238, baseRadius: 11.8, height: 36.5, hazeStrength: 0.38, seed: 8.1 },
  { cx: 104, cz: 254, baseRadius: 10.2, height: 31.0, hazeStrength: 0.41, seed: 9.8 },
];

// ---------------------------------------------------------------------------
// 1. 360° Physical Rayleigh + Multi-Lobe Mie Sunset Sky Dome & Solar Disk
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
uniform float uTime;

varying vec3 vWorldDir;

const float PI = 3.14159265359;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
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

float fbmClouds(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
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
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 2.09 + vec2(9.1, 4.3);
    amp *= 0.5;
  }
  return value;
}

// Henyey-Greenstein phase function for physical multi-lobe Mie scattering
float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.0005);
  return (1.0 - g2) / (4.0 * PI * pow(denom, 1.5));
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

  float elev = clamp(dir.y, -0.35, 1.0);
  float upT = clamp(dir.y, 0.0, 1.0);

  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizDir, sunHoriz);
  float sunCos = dot(dir, sunDir);
  float sunCosPos = max(sunCos, 0.0);

  // --- Physical Rayleigh + Multi-Lobe Mie Sunset Atmospheric Gradient ---
  float airmass = 1.0 / (upT + 0.095);
  float horizonDensity = clamp(1.0 - exp(-airmass * 0.24), 0.0, 1.0);

  vec3 zenithCerulean = vec3(0.064, 0.144, 0.312);
  vec3 antiSolarIndigo = vec3(0.112, 0.152, 0.285);
  vec3 midLavender = vec3(0.405, 0.305, 0.460);
  vec3 dustyRose = vec3(0.710, 0.365, 0.388);
  vec3 warmApricot = vec3(1.22, 0.53, 0.25);
  vec3 moltenGold = vec3(1.62, 0.75, 0.29);

  // Anti-solar Belt of Venus twilight rose-indigo vs sun-side molten apricot-gold
  vec3 eastHorizon = vec3(0.39, 0.33, 0.47);
  vec3 sunSideHorizon = mix(warmApricot, moltenGold, pow(sunAzimuth, 2.1));
  vec3 horizonBase = mix(eastHorizon, sunSideHorizon, pow(sunAzimuth, 1.15));

  vec3 zenithBase = mix(antiSolarIndigo, zenithCerulean, 0.45 + 0.55 * sunAzimuth);
  vec3 midSky = mix(vec3(0.24, 0.25, 0.42), mix(midLavender, dustyRose, pow(sunAzimuth, 1.35)), 0.68);

  vec3 sky = mix(horizonBase, midSky, smoothstep(0.015, 0.28, upT));
  sky = mix(sky, zenithBase, smoothstep(0.22, 0.85, upT));

  // Physical Rayleigh phase scattering contribution
  float rayleighPhase = 0.75 * (1.0 + sunCos * sunCos);
  vec3 rayleighTint = mix(vec3(0.14, 0.24, 0.48), vec3(0.98, 0.49, 0.26), horizonDensity * (0.35 + 0.65 * sunAzimuth));
  sky += rayleighTint * rayleighPhase * (0.08 + 0.14 * horizonDensity) * smoothstep(-0.08, 0.05, dir.y);

  // Multi-lobe Henyey-Greenstein Mie forward scattering (coral veil + golden bloom + tight aureole)
  float mieBroad = hgPhase(sunCos, 0.52);
  float mieMid = hgPhase(sunCos, 0.82);
  float mieAureole = hgPhase(sunCos, 0.948);

  float aboveHorizonMask = smoothstep(-0.07, 0.04, dir.y);
  vec3 mieCoral = vec3(1.28, 0.46, 0.22);
  vec3 mieGold = vec3(1.92, 0.95, 0.42);
  vec3 mieCoreHalo = vec3(2.95, 1.92, 0.98);

  sky += mieCoral * mieBroad * 1.18 * aboveHorizonMask;
  sky += mieGold * mieMid * 0.64 * aboveHorizonMask;
  sky += mieCoreHalo * mieAureole * 0.30 * aboveHorizonMask;

  // --- Crisp Limb-Darkened Incandescent Solar Disk aligned with uSunDir ---
  float sunAngle = acos(clamp(sunCos, -1.0, 1.0));
  float sunRadius = 0.0245;
  float diskEdge = 1.0 - smoothstep(sunRadius * 0.88, sunRadius * 1.05, sunAngle);

  float rNorm = clamp(sunAngle / sunRadius, 0.0, 1.0);
  float mu = sqrt(max(1.0 - rNorm * rNorm, 0.0));
  vec3 limbColor = mix(vec3(0.96, 0.36, 0.10), vec3(1.0, 0.97, 0.88), pow(mu, 0.46));
  vec3 solarRadiance = vec3(6.8, 4.4, 2.3) * limbColor;

  float tightCorona = exp(-sunAngle * 34.0) * 1.90 + exp(-sunAngle * 11.0) * 0.58;
  float diskHorizonClip = smoothstep(-0.015, 0.018, dir.y);

  sky += vec3(3.3, 1.80, 0.74) * tightCorona * diskHorizonClip;
  sky += solarRadiance * diskEdge * diskHorizonClip;

  // --- Two-Layer Glowing Sunset Clouds (Delicate Cirrus + Backlit Alto-Cumulus) ---
  if (dir.y > 0.012) {
    float horizonFade = smoothstep(0.015, 0.16, dir.y);
    float zenithFade = 1.0 - smoothstep(0.58, 0.98, dir.y) * 0.42;

    // Layer 1: High-altitude delicate cirrus catching golden-coral sunset light
    vec2 cirrusUV = dir.xz / (dir.y + 0.13);
    vec2 cirrusWind = vec2(uTime * 0.0045, uTime * 0.0018);
    vec2 stretched = vec2(cirrusUV.x * 0.52, cirrusUV.y * 1.55) + cirrusWind;
    float cWarp = fbmCirrus(stretched * 0.68 + vec2(3.1, 7.4));
    float cWisp = fbmCirrus(stretched * 1.38 + vec2(cWarp * 1.25, -cWarp * 0.7));
    float cDetail = fbmCirrus(stretched * 2.9 - cirrusWind * 1.5);
    float cirrusMask = smoothstep(0.51, 0.82, cWisp * 0.76 + cDetail * 0.30);
    float cirrusAlpha = cirrusMask * horizonFade * zenithFade * 0.46;

    vec3 cirrusShadow = vec3(0.46, 0.36, 0.48);
    vec3 cirrusLit = vec3(1.58, 0.86, 0.49);
    vec3 cirrusCol = mix(cirrusShadow, cirrusLit, clamp(pow(sunCosPos, 2.2) * 0.85 + sunAzimuth * 0.32, 0.0, 1.0));
    sky = mix(sky, cirrusCol, cirrusAlpha);

    // Layer 2: Mid-altitude backlit alto-cumulus banks with directional sun self-shadowing
    vec2 altoUV = dir.xz / (dir.y + 0.22) * 0.62;
    vec2 altoWind = vec2(uTime * 0.0065, -uTime * 0.0020);
    vec2 pCloud = altoUV + altoWind;

    float w1 = fbmClouds(pCloud * 0.85 + vec2(1.7, 9.2));
    float density = fbmClouds(pCloud * 1.45 + vec2(w1 * 0.85, -w1 * 0.65));

    vec2 sunStep = sunHoriz * 0.11;
    float densitySun = fbmClouds((pCloud + sunStep) * 1.45 + vec2(w1 * 0.85, -w1 * 0.65));

    // Keep direct solar disk unobstructed
    float sunClear = smoothstep(0.055, 0.22, sunAngle);
    float cloudShape = smoothstep(0.50, 0.79, density) * (0.35 + 0.65 * sunClear);
    float altoHorizonFade = smoothstep(0.028, 0.15, dir.y) * (1.0 - smoothstep(0.38, 0.82, dir.y));
    float cloudAlpha = clamp(cloudShape * altoHorizonFade * 0.78, 0.0, 0.88);

    if (cloudAlpha > 0.005) {
      float litEdge = clamp((density - densitySun) * 3.8 + 0.42, 0.0, 1.0);
      float silverLining = pow(sunCosPos, 5.0) * (1.0 - cloudShape * 0.55) * 1.45;
      float underGlow = smoothstep(0.45, 0.06, dir.y) * (0.35 + 0.65 * sunAzimuth);

      vec3 cloudShadowTop = vec3(0.16, 0.17, 0.29);
      vec3 cloudMidTone = vec3(0.52, 0.31, 0.39);
      vec3 cloudGoldUnder = vec3(1.72, 0.76, 0.34);
      vec3 cloudSilverRim = vec3(2.65, 1.58, 0.80);

      vec3 cloudCol = mix(cloudShadowTop, cloudMidTone, litEdge * 0.75 + 0.15);
      cloudCol = mix(cloudCol, cloudGoldUnder, clamp(litEdge * underGlow * 0.95 + pow(sunAzimuth, 2.0) * 0.28, 0.0, 1.0));
      cloudCol += cloudSilverRim * silverLining * (0.45 + 0.55 * litEdge);

      sky = mix(sky, cloudCol, cloudAlpha);
    }
  }

  // Smooth transition below horizon
  if (elev < 0.0) {
    vec3 belowHorizon = mix(vec3(0.24, 0.21, 0.30), vec3(0.84, 0.45, 0.24), pow(sunAzimuth, 1.3));
    sky = mix(horizonBase, belowHorizon, smoothstep(0.0, -0.22, elev));
  }

  // Warm atmospheric horizon band seamlessly meeting the Pacific horizon
  float atmHaze = exp(-abs(dir.y) * 15.0);
  vec3 hazeCol = mix(
    vec3(0.48, 0.36, 0.44),
    vec3(1.34, 0.65, 0.32),
    clamp(pow(sunAzimuth, 1.2) * 0.78 + pow(sunCosPos, 3.0) * 0.35, 0.0, 1.0)
  );
  sky = mix(sky, hazeCol, atmHaze * 0.48);

  vec3 finalCol = acesFilm(sky * 0.96);
  gl_FragColor = vec4(finalCol, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 2. 360° Sunset Pacific Ocean (1 unit = 10 cm, Swells 15-90 units)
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
uniform vec3 uIslandSurf[5];
uniform vec3 uStackSurf[6];

varying vec3 vWorldPos;

const vec2 HERO_CENTER = vec2(${HERO_ISLAND_CENTER_X.toFixed(1)}, ${HERO_ISLAND_CENTER_Z.toFixed(1)});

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

// Multi-octave Gerstner-inspired Pacific swells (wavelengths 15-90 units = 1.5m-9m)
// + fine capillary wind ripples scaled cleanly to 1 unit = 10 cm
float oceanWaveHeight(vec2 xz, float t, float detailAtten) {
  float h = 0.0;

  // Primary long-period Pacific swell (wavelength ~82 units = 8.2m) rolling shoreward (+x)
  float p1 = dot(xz, vec2(0.074, 0.022)) - t * 1.05;
  float w1 = pow(0.5 + 0.5 * sin(p1 + 0.55 * sin(xz.y * 0.016)), 1.65);
  h += w1 * 0.95;

  // Secondary cross-swell (wavelength ~48 units = 4.8m)
  float p2 = dot(xz, vec2(0.115, -0.062)) - t * 1.38;
  float w2 = pow(0.5 + 0.5 * sin(p2 + 0.34 * cos(xz.x * 0.021)), 1.5);
  h += w2 * 0.50;

  // Mid-scale wind waves (wavelength ~26 units = 2.6m)
  float p3 = dot(xz, vec2(0.212, 0.118)) - t * 1.88;
  h += (0.5 + 0.5 * sin(p3)) * 0.22;

  // Shorter wind wave (wavelength ~16 units = 1.6m)
  float p4 = dot(xz, vec2(0.342, -0.192)) - t * 2.35;
  h += (0.5 + 0.5 * sin(p4)) * 0.12 * detailAtten;

  // Domain-warped FBM wind chop & fine capillary ripples for blazing sunset glitter
  vec2 warpUV = xz * 0.072 + vec2(-t * 0.32, t * 0.12);
  float warp = noise2D(warpUV * 0.65);
  float chop = fbm2(warpUV + vec2(warp * 0.95, -warp * 0.72));
  h += (chop - 0.5) * 0.42 * detailAtten;

  float capillary = noise2D(xz * 0.46 + vec2(-t * 0.88, t * 0.44));
  h += (capillary - 0.5) * 0.095 * detailAtten * detailAtten;

  return h;
}

// Coherent sunset sky lookup for physical Schlick Fresnel reflections
vec3 sampleSunsetSky(vec3 dir, vec3 sunDir) {
  float upT = clamp(dir.y, 0.0, 1.0);
  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizDir, sunHoriz);
  float sunCos = max(dot(dir, sunDir), 0.0);

  vec3 zenithCol = mix(vec3(0.112, 0.152, 0.285), vec3(0.064, 0.144, 0.312), 0.45 + 0.55 * sunAzimuth);
  vec3 midCol = mix(vec3(0.24, 0.25, 0.42), vec3(0.64, 0.35, 0.42), 0.55 * sunAzimuth + 0.25);
  vec3 horizonCol = mix(vec3(0.42, 0.34, 0.46), vec3(1.48, 0.66, 0.28), pow(sunAzimuth, 1.25));

  vec3 col = mix(horizonCol, midCol, smoothstep(0.015, 0.28, upT));
  col = mix(col, zenithCol, smoothstep(0.24, 0.85, upT));

  col += vec3(1.68, 0.80, 0.34) * pow(sunCos, 6.0) * 0.48;
  col += vec3(2.9, 1.70, 0.76) * pow(sunCos, 38.0) * 0.88;
  return col;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(cameraPosition - vWorldPos);

  // Distance attenuation keeps foreground swells crisp and far horizon alias-free
  float detailAtten = smoothstep(760.0, 65.0, dist);
  float eps = mix(0.28, 2.6, smoothstep(48.0, 640.0, dist));

  float hC = oceanWaveHeight(vWorldPos.xz, uTime, detailAtten);
  float hX = oceanWaveHeight(vWorldPos.xz + vec2(eps, 0.0), uTime, detailAtten);
  float hZ = oceanWaveHeight(vWorldPos.xz + vec2(0.0, eps), uTime, detailAtten);

  vec3 N = normalize(vec3(hC - hX, eps * 0.86, hC - hZ));

  // Deep Pacific twilight indigo-teal troughs to warm-backlit emerald-teal crests
  vec3 deepTrough = vec3(0.022, 0.088, 0.168);
  vec3 crestTeal = vec3(0.078, 0.275, 0.345);
  float crestFactor = smoothstep(0.38, 1.42, hC);
  float sssGlow = pow(max(dot(V, normalize(-sunDir + N * 0.55)), 0.0), 3.2) * 0.65;
  vec3 waterBody = mix(deepTrough, crestTeal, clamp(crestFactor * 0.72 + sssGlow * 0.85, 0.0, 1.0));
  waterBody += vec3(0.25, 0.21, 0.09) * sssGlow * crestFactor;

  // Shallow coastal turquoise shelf around the hero island shoreline
  vec2 heroDelta = vWorldPos.xz - HERO_CENTER;
  float heroDist = length(heroDelta);
  float heroAngle = atan(heroDelta.y, heroDelta.x);
  // Organic rocky cove & headland contour around r ≈ 62..76
  float heroShoreR = 68.5
    + 4.8 * sin(heroAngle * 2.0 + 0.4)
    + 2.8 * cos(heroAngle * 3.0 - 0.9)
    + 1.8 * sin(heroAngle * 5.0 + 1.2);
  float distFromHeroShore = heroDist - heroShoreR;
  float coastalShallow = 1.0 - smoothstep(2.0, 46.0, max(distFromHeroShore, 0.0));
  waterBody = mix(waterBody, vec3(0.095, 0.305, 0.365), coastalShallow * 0.42);

  // Physical Schlick Fresnel reflecting the sunset sky dome
  float NdotV = max(dot(N, V), 0.001);
  float fresnel = 0.022 + 0.978 * pow(1.0 - NdotV, 5.0);
  vec3 R = reflect(-V, N);
  R.y = max(R.y, 0.003);
  vec3 skyRefl = sampleSunsetSky(normalize(R), sunDir);

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel * 0.94, 0.0, 0.96));

  // Blazing golden sunset glitter path aligned with uSunDir
  vec3 Hsun = normalize(sunDir + V);
  float NdotH = max(dot(N, Hsun), 0.0);
  float sunSpecCore = pow(NdotH, 420.0);
  float sunSpecTight = pow(NdotH, 92.0);
  float sunSpecBroad = pow(NdotH, 18.0);

  float sparkle = 0.72 + 0.55 * noise2D(vWorldPos.xz * 0.65 + vec2(-uTime * 1.1, uTime * 0.6));
  color += vec3(4.9, 3.25, 1.55) * sunSpecCore * sparkle;
  color += vec3(2.35, 1.18, 0.42) * sunSpecTight * (0.85 + 0.35 * sparkle);
  color += vec3(1.18, 0.49, 0.20) * sunSpecBroad * 0.26;

  // Sunset-kissed warm ivory whitewater foam tint
  vec3 foamCol = mix(vec3(0.88, 0.72, 0.64), vec3(1.18, 0.86, 0.66), 0.65);

  // --- Animated Whitewater Surf Rings around Hero Island Shoreline (r ≈ 62..76) ---
  if (distFromHeroShore > -14.0 && distFromHeroShore < 34.0) {
    float foamNoise = fbm2(vWorldPos.xz * 0.14 + vec2(uTime * 0.18, -uTime * 0.08));
    float fineLace = noise2D(vWorldPos.xz * 0.55 - vec2(uTime * 0.36, uTime * 0.14));

    // Concentric shoreward-rolling surf rings + lacy rock wash
    float surfPhase = distFromHeroShore * 0.34 + uTime * 1.25 + foamNoise * 2.8;
    float waveBand = smoothstep(0.56, 0.93, 0.5 + 0.5 * sin(surfPhase));
    float shoreEnv = smoothstep(-8.0, 1.5, distFromHeroShore) * (1.0 - smoothstep(10.0, 32.0, distFromHeroShore));
    float rockWash = (1.0 - smoothstep(-6.0, 8.5, distFromHeroShore))
      * smoothstep(0.28, 0.72, foamNoise * 0.70 + fineLace * 0.45);

    float heroFoam = clamp(waveBand * shoreEnv * (0.55 + 0.55 * fineLace) + rockWash * 0.92, 0.0, 1.0);
    heroFoam *= smoothstep(0.22, 0.74, foamNoise + 0.24);
    color = mix(color, foamCol, heroFoam * 0.86);
  }

  // --- Animated Surf Rings around the 5 Distant Archipelago Islands ---
  float archiFoam = 0.0;
  for (int i = 0; i < 5; i++) {
    vec3 isl = uIslandSurf[i];
    float dIsl = length(vWorldPos.xz - isl.xy) - isl.z;
    if (dIsl > -16.0 && dIsl < 26.0) {
      float rNoise = fbm2(vWorldPos.xz * 0.11 + vec2(uTime * 0.15, -uTime * 0.10));
      float rPulse = smoothstep(0.52, 0.92, 0.5 + 0.5 * sin(dIsl * 0.32 + uTime * 1.15 + rNoise * 2.6));
      float rEnv = smoothstep(-10.0, 0.0, dIsl) * (1.0 - smoothstep(6.0, 24.0, dIsl));
      float collar = (1.0 - smoothstep(-8.0, 7.0, dIsl)) * smoothstep(0.26, 0.70, rNoise + 0.20);
      archiFoam = max(archiFoam, clamp(rPulse * rEnv * 0.88 + collar * 0.75, 0.0, 1.0));
    }
  }
  if (archiFoam > 0.005) {
    color = mix(color, foamCol, archiFoam * 0.78);
  }

  // --- Animated Foamy Surf Collars around Offshore Sea Stack Spires ---
  float stackFoam = 0.0;
  for (int j = 0; j < 6; j++) {
    vec3 st = uStackSurf[j];
    float dSt = length(vWorldPos.xz - st.xy) - st.z;
    if (dSt > -6.0 && dSt < 18.0) {
      float sNoise = fbm2(vWorldPos.xz * 0.18 + vec2(uTime * 0.18, -uTime * 0.14));
      float sPulse = smoothstep(0.52, 0.92, 0.5 + 0.5 * sin(dSt * 0.52 - uTime * 1.45 + sNoise * 2.5));
      float sMask = (1.0 - smoothstep(2.5, 17.0, max(dSt, 0.0))) * sPulse * smoothstep(0.26, 0.72, sNoise + 0.22);
      stackFoam = max(stackFoam, sMask);
    }
  }
  if (stackFoam > 0.005) {
    color = mix(color, foamCol, stackFoam * 0.82);
  }

  // Open-ocean whitecap flecks on the highest foreground swells
  float whitecapNoise = noise2D(vWorldPos.xz * 0.22 + vec2(-uTime * 0.28, uTime * 0.12));
  float whitecap = smoothstep(1.22, 1.65, hC) * smoothstep(0.58, 0.86, whitecapNoise) * detailAtten;
  color = mix(color, vec3(1.02, 0.82, 0.68), whitecap * 0.30);

  // Seamless distance fade into the sunset atmospheric horizon (matched to sky dome)
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);
  vec3 horizonHaze = mix(vec3(0.46, 0.35, 0.45), vec3(1.34, 0.65, 0.32), pow(sunAzimuth, 1.2));

  float distFade = smoothstep(320.0, 1080.0, dist);
  float edgeFade = smoothstep(960.0, 1180.0, max(abs(vWorldPos.x), abs(vWorldPos.z)));
  float totalHaze = clamp(max(distFade, edgeFade), 0.0, 1.0);
  color = mix(color, horizonHaze, pow(totalHaze, 1.22));

  vec3 finalCol = acesFilm(color * 0.96);
  gl_FragColor = vec4(finalCol, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 3. Detailed Coastal Islands & Sea Stacks Shader (Sunset Rim-Lit + Surf)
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
uniform float uTime;
uniform float uHazeStrength;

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

float fbmRock(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2D(p);
    p = m * p * 2.08 + vec2(4.1, 2.7);
    a *= 0.5;
  }
  return v;
}

// Multi-octave ridged multifractal for sharp cliff crags & vertical fissures
float ridgedRock(vec2 p) {
  float sum = 0.0;
  float amp = 0.52;
  float weight = 1.0;
  mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    float n = noise2D(p);
    float sig = 1.0 - abs(n * 2.0 - 1.0);
    sig = sig * sig * weight;
    weight = clamp(sig * 1.75, 0.2, 1.0);
    sum += sig * amp;
    p = m * p * 2.14 + vec2(6.3, 3.1);
    amp *= 0.48;
  }
  return sum;
}

// World-space analytical cliff relief field: stepped sedimentary strata + vertical crag fissures
float evalCliffRelief(vec3 wp, float cliffWeight) {
  // Warped horizontal sedimentary cliff ledges
  float strataWarp = noise2D(wp.xz * 0.028) * 7.8 + noise2D(wp.xz * 0.095) * 1.9;
  float strataCoord = (wp.y + strataWarp) * 0.62;
  float strataLedge = sin(strataCoord) * 0.55 + sin(strataCoord * 2.35 + 0.8) * 0.28;

  // Vertical crag fissures & angular rock facets
  vec2 cragUV = wp.xz * 0.088 + vec2(wp.y * 0.018, -wp.y * 0.014);
  float cragRidges = ridgedRock(cragUV);
  float fineFacet = ridgedRock(wp.xz * 0.24 + vec2(wp.y * 0.065, -wp.y * 0.05));

  return (strataLedge * 0.42 + cragRidges * 1.15 + fineFacet * 0.48) * cliffWeight;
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
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float dist = length(cameraPosition - vWorldPos);

  float heightAboveSea = vWorldPos.y - (${OCEAN_Y.toFixed(2)});
  float geomUp = clamp(Ngeom.y, 0.0, 1.0);

  // Biome masks from geometric normal before micro-perturbation
  float steepCliffMask = 1.0 - smoothstep(0.50, 0.70, geomUp);
  float upperSlopeMask = smoothstep(0.52, 0.68, geomUp);
  float vegHeightMask = smoothstep(5.5, 19.0, heightAboveSea);

  // --- Analytical World-Space Cliff Micro-Normal Perturbation (Zero Extra Vertices) ---
  float detailAtten = smoothstep(760.0, 120.0, dist);
  float eps = mix(0.32, 1.10, smoothstep(140.0, 560.0, dist));
  float cliffWeight = mix(0.32, 1.0, steepCliffMask);

  float hC = evalCliffRelief(vWorldPos, cliffWeight);
  float hX = evalCliffRelief(vWorldPos + vec3(eps, 0.0, 0.0), cliffWeight);
  float hY = evalCliffRelief(vWorldPos + vec3(0.0, eps, 0.0), cliffWeight);
  float hZ = evalCliffRelief(vWorldPos + vec3(0.0, 0.0, eps), cliffWeight);

  vec3 rockGrad = vec3(hX - hC, hY - hC, hZ - hC) / eps;

  // High-frequency coastal pine/cypress forest canopy stipple & dappled micro-relief
  float canopyMacro = fbmRock(vWorldPos.xz * 0.046 + vec2(7.3, 1.9));
  float canopyMid = noise2D(vWorldPos.xz * 0.34 + vec2(2.1, 5.7));
  float canopyFine = noise2D(vWorldPos.xz * 0.78 - vec2(4.4, 1.3));
  float canopyStipple = canopyMid * 0.62 + canopyFine * 0.38;

  // Analytical canopy micro-gradient on upper forested slopes
  float cEps = mix(0.45, 1.35, smoothstep(140.0, 560.0, dist));
  float cX = noise2D((vWorldPos.xz + vec2(cEps, 0.0)) * 0.42 + vec2(2.1, 5.7));
  float cZ = noise2D((vWorldPos.xz + vec2(0.0, cEps)) * 0.42 + vec2(2.1, 5.7));
  vec3 canopyGrad = vec3(cX - canopyMid, 0.0, cZ - canopyMid) / cEps;

  float forestCoverage = upperSlopeMask * vegHeightMask * smoothstep(0.24, 0.66, canopyMacro + 0.18);
  vec3 totalGrad = mix(rockGrad * 1.45, canopyGrad * 0.72 + rockGrad * 0.35, forestCoverage * 0.85);
  vec3 surfGrad = totalGrad - Ngeom * dot(totalGrad, Ngeom);
  vec3 N = normalize(Ngeom - surfGrad * (0.46 * (0.35 + 0.65 * detailAtten)));

  // --- Rich Multi-Biome Distant Island Albedo ---
  // 1. Stratified warm sandstone & dark coastal basalt cliff bands (N.y < 0.65)
  float strataWarp = fbmRock(vWorldPos.xz * 0.024) * 9.2;
  float strataBand = 0.5 + 0.5 * sin((vWorldPos.y + strataWarp) * 0.58);
  float fineStrata = 0.5 + 0.5 * sin((vWorldPos.y + strataWarp * 0.65) * 1.85);
  float microRock = fbmRock(vWorldPos.xz * 0.092 + vec2(vWorldPos.y * 0.055, -vWorldPos.y * 0.042));

  vec3 darkBasalt = vec3(0.115, 0.118, 0.152);
  vec3 coastalGranite = vec3(0.24, 0.225, 0.235);
  vec3 warmSandstone = vec3(0.50, 0.36, 0.25);
  vec3 ochreVein = vec3(0.60, 0.44, 0.28);

  vec3 rockAlbedo = mix(darkBasalt, coastalGranite, smoothstep(0.20, 0.75, microRock));
  rockAlbedo = mix(rockAlbedo, warmSandstone, clamp(strataBand * 0.68 + fineStrata * 0.24, 0.0, 1.0) * (0.45 + 0.55 * steepCliffMask));
  rockAlbedo = mix(rockAlbedo, ochreVein, smoothstep(0.76, 0.96, strataBand * fineStrata) * 0.42);

  // 2. Coastal pine/cypress forest canopy stipple & golden chaparral patches (N.y >= 0.55)
  vec3 deepCypressShadow = vec3(0.038, 0.082, 0.062);
  vec3 coastalPine = vec3(0.088, 0.165, 0.105);
  vec3 sunlitCanopyTip = vec3(0.175, 0.245, 0.132);
  vec3 goldenChaparral = vec3(0.38, 0.31, 0.155);

  float chaparralPatch = smoothstep(0.56, 0.84, canopyMacro);
  vec3 pineCanopy = mix(deepCypressShadow, coastalPine, smoothstep(0.22, 0.68, canopyStipple));
  pineCanopy = mix(pineCanopy, sunlitCanopyTip, smoothstep(0.66, 0.92, canopyStipple) * 0.78);
  vec3 vegAlbedo = mix(pineCanopy, goldenChaparral, chaparralPatch * 0.62);

  // Blend rock and forest cleanly using perturbed normal slope as well for rocky outcrops
  float perturbedForestMask = forestCoverage * smoothstep(0.34, 0.58, clamp(N.y, 0.0, 1.0));
  vec3 albedo = mix(rockAlbedo, vegAlbedo, perturbedForestMask * 0.92);

  // 3. Dark wet intertidal basalt shelf right above the waterline
  float wetMask = 1.0 - smoothstep(0.0, 5.6, heightAboveSea);
  albedo = mix(albedo, vec3(0.058, 0.066, 0.090), wetMask * 0.80);

  // --- Crisp Molten-Gold Sunset Lighting vs. Deep Atmospheric Blue-Violet Shadows ---
  float rawNdotL = dot(N, L);
  float sunLit = smoothstep(-0.08, 0.68, rawNdotL);
  // Subtle micro-shadow pocket AO in cliff fissures & between forest crowns
  float rockCreviceAO = mix(0.56, 1.08, clamp(hC * 0.48 + 0.42, 0.0, 1.0));
  float canopyPocketAO = mix(0.46, 1.12, smoothstep(0.18, 0.82, canopyStipple));
  float microAO = mix(rockCreviceAO, canopyPocketAO, perturbedForestMask);

  vec3 moltenSunCol = vec3(2.38, 1.08, 0.44);
  vec3 deepShadowBlueViolet = vec3(0.115, 0.145, 0.305);
  vec3 sunsetSkyBounce = vec3(0.44, 0.24, 0.32) * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

  vec3 litColor = albedo * (deepShadowBlueViolet * 0.92 + sunsetSkyBounce * 0.34 + moltenSunCol * sunLit * 1.24) * microAO;

  // Wet tidal rock specular glint catching low sunset light
  vec3 H = normalize(L + V);
  float wetSpec = pow(max(dot(N, H), 0.0), 46.0) * wetMask * smoothstep(0.0, 0.35, rawNdotL);
  litColor += vec3(1.85, 0.92, 0.44) * wetSpec * 0.48;

  // Crisp molten-gold sunset rim-lighting on western-facing ridges & silhouettes
  float fresnelRim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float sunFacing = clamp(rawNdotL * 0.5 + 0.5, 0.0, 1.0);
  float westRidge = clamp(dot(normalize(vec2(N.x, N.z) + vec2(1e-5)), normalize(L.xz + vec2(1e-5))), 0.0, 1.0);
  float silhouetteBoost = pow(max(dot(-V, L), 0.0), 2.5);
  vec3 rimGlow = vec3(2.65, 1.18, 0.40) * fresnelRim * (0.24 + 0.68 * sunFacing + 0.52 * westRidge + 0.55 * silhouetteBoost);
  litColor += rimGlow * smoothstep(0.8, 14.0, heightAboveSea) * 0.72;

  // 4. Animated whitewater surf foam lapping the island base
  float surfNoise = fbmRock(vWorldPos.xz * 0.12 + vec2(uTime * 0.16, -uTime * 0.10));
  float surfFine = noise2D(vWorldPos.xz * 0.42 - vec2(uTime * 0.28, uTime * 0.16));
  float surfWave = 0.5 + 0.5 * sin(uTime * 1.42 + surfNoise * 5.4);
  float surfBand = (1.0 - smoothstep(0.0, 3.4 + surfWave * 1.6, heightAboveSea)) * smoothstep(-1.2, 0.35, heightAboveSea);
  float surfAlpha = surfBand * smoothstep(0.26, 0.74, surfNoise * 0.72 + surfFine * 0.38 + 0.12) * 0.88;
  vec3 surfColor = vec3(1.14, 0.86, 0.66);
  litColor = mix(litColor, surfColor, surfAlpha);

  // Golden-hour aerial perspective matched seamlessly to the sunset sky dome
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(L.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);

  float distHaze = smoothstep(150.0, 700.0, dist);
  float lowMist = 1.0 - smoothstep(0.0, 42.0, heightAboveSea);

  vec3 coolHaze = vec3(0.40, 0.33, 0.48);
  vec3 warmHaze = vec3(1.28, 0.64, 0.35);
  vec3 hazeCol = mix(coolHaze, warmHaze, clamp(pow(sunAzimuth, 1.25) * 0.78 + lowMist * 0.25, 0.0, 1.0));

  float hazeFactor = clamp(distHaze * uHazeStrength + lowMist * 0.15, 0.0, 0.84);
  vec3 finalCol = mix(litColor, hazeCol, hazeFactor);

  gl_FragColor = vec4(acesFilm(finalCol * 0.96), 1.0);
}
`;

// ---------------------------------------------------------------------------
// 4. Lightweight Instanced Coastal Conifer / Cypress Silhouette Shader (High LOD)
// ---------------------------------------------------------------------------

const RIDGE_CONIFER_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vCrownT;

void main() {
  // Normalized vertical height along tree silhouette (0 = trunk base, 1 = crown tip)
  vCrownT = clamp(position.y / 10.5, 0.0, 1.0);
  vec4 localPos = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    mat4 worldMat = modelMatrix * instanceMatrix;
  #else
    mat4 worldMat = modelMatrix;
  #endif
  vec4 wp = worldMat * localPos;
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(worldMat) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const RIDGE_CONIFER_FRAG = /* glsl */ `
uniform vec3 uSunDir;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vCrownT;

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);

  vec3 trunkCol = vec3(0.11, 0.085, 0.07);
  vec3 cypressDark = vec3(0.055, 0.105, 0.075);
  vec3 cypressCrown = vec3(0.095, 0.165, 0.105);
  vec3 baseCol = mix(trunkCol, mix(cypressDark, cypressCrown, vCrownT), smoothstep(0.08, 0.24, vCrownT));

  float sunLit = smoothstep(-0.18, 0.72, dot(N, L));
  vec3 sunLight = vec3(2.05, 0.98, 0.44) * sunLit * 0.95;
  vec3 skyFill = vec3(0.18, 0.22, 0.36) * (0.68 + 0.32 * vCrownT);
  vec3 litColor = baseCol * (skyFill + sunLight);

  // Backlit golden sunset rim on ridge conifer crowns
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.8);
  float backGlow = pow(max(dot(-V, L), 0.0), 2.4);
  litColor += vec3(2.15, 0.96, 0.36) * rim * (0.22 + 0.78 * backGlow) * vCrownT * 0.62;

  // Coherent golden-hour aerial perspective
  float dist = length(cameraPosition - vWorldPos);
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(L.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);

  float distHaze = smoothstep(140.0, 680.0, dist);
  vec3 coolHaze = vec3(0.42, 0.34, 0.48);
  vec3 warmHaze = vec3(1.28, 0.64, 0.35);
  vec3 hazeCol = mix(coolHaze, warmHaze, pow(sunAzimuth, 1.25) * 0.80);

  vec3 finalCol = mix(litColor, hazeCol, clamp(distHaze * 0.48, 0.0, 0.78));
  gl_FragColor = vec4(acesFilm(finalCol * 0.96), 1.0);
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
    Math.sin(nx * 2.1 + spec.seedOffset) * 0.24 +
    Math.cos(nx * 3.4 - spec.seedOffset) * 0.08;
  const coveWarp =
    (fbmRock(nx * 2.2 + spec.seedOffset, nz * 2.2 - spec.seedOffset, 3) - 0.5) * 0.26;
  const radial = Math.sqrt(nx * nx * 0.88 + Math.pow(nz - spineCurve, 2) * 1.18) + coveWarp;

  const baseMask = THREE.MathUtils.clamp(1.0 - radial, 0, 1);
  const cliffShelf = THREE.MathUtils.smoothstep(baseMask, 0.02, 0.20);
  const mountainRise = Math.pow(baseMask, 1.32);

  const spineRidge = ridgedFbm(
    (lx + spec.seedOffset * 55.0) * 0.017,
    (lz - spec.seedOffset * 41.0) * 0.017,
    5,
  );
  const angle = Math.atan2(nz - spineCurve, nx);
  const gullies =
    Math.sin(angle * 11.0 + fbmRock(nx * 3.0 + spec.seedOffset, nz * 3.0, 3) * 4.5) * 0.5 + 0.5;
  const gullyCarve = (1.0 - gullies) * baseMask * (1.0 - baseMask) * (spec.peakHeight * 0.16);

  const crags = fbmRock(lx * 0.048 + 5.3, lz * 0.048 - 3.2, 4);
  const rawElev =
    cliffShelf * (spec.peakHeight * 0.22) +
    mountainRise * spec.peakHeight * (0.48 + spineRidge * 0.82) +
    mountainRise * crags * (spec.peakHeight * 0.12) -
    gullyCarve;

  return OCEAN_Y - 5.2 + rawElev;
}

// Builds a single lightweight merged BufferGeometry for a wind-swept coastal cypress/conifer
function createConiferSilhouetteGeometry(): THREE.BufferGeometry {
  const tiers: Array<{
    readonly radiusBottom: number;
    readonly radiusTop: number;
    readonly height: number;
    readonly yBottom: number;
    readonly leanX: number;
    readonly radialSegs: number;
  }> = [
    // Short tapered trunk
    { radiusBottom: 0.45, radiusTop: 0.28, height: 2.8, yBottom: 0.0, leanX: 0.12, radialSegs: 5 },
    // Lower foliage tier
    { radiusBottom: 2.35, radiusTop: 0.65, height: 3.6, yBottom: 2.1, leanX: 0.25, radialSegs: 6 },
    // Mid foliage tier
    { radiusBottom: 1.95, radiusTop: 0.42, height: 3.4, yBottom: 4.5, leanX: 0.45, radialSegs: 6 },
    // Wind-swept crown spire
    { radiusBottom: 1.35, radiusTop: 0.05, height: 3.2, yBottom: 7.0, leanX: 0.68, radialSegs: 5 },
  ];

  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];
  let vertexOffset = 0;

  for (const tier of tiers) {
    const segs = tier.radialSegs;
    const slope = (tier.radiusBottom - tier.radiusTop) / tier.height;
    const ny = slope / Math.sqrt(1 + slope * slope);
    const nr = 1 / Math.sqrt(1 + slope * slope);

    for (let i = 0; i <= segs; i++) {
      const theta = (i / segs) * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Bottom ring vertex
      positions.push(
        cosT * tier.radiusBottom + tier.leanX * 0.6,
        tier.yBottom,
        sinT * tier.radiusBottom,
      );
      normals.push(cosT * nr, ny, sinT * nr);

      // Top ring vertex
      positions.push(
        cosT * tier.radiusTop + tier.leanX,
        tier.yBottom + tier.height,
        sinT * tier.radiusTop,
      );
      normals.push(cosT * nr, ny, sinT * nr);
    }

    for (let i = 0; i < segs; i++) {
      const b0 = vertexOffset + i * 2;
      const t0 = b0 + 1;
      const b1 = b0 + 2;
      const t1 = b0 + 3;
      indices.push(b0, b1, t0);
      indices.push(t0, b1, t1);
    }

    vertexOffset += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

// ---------------------------------------------------------------------------
// 5. Archipelago, Sea Stacks & Smart-LOD Conifer Builder
// ---------------------------------------------------------------------------

interface IslandUniformTracker {
  readonly uTime: { value: number };
}

function buildArchipelagoAndStacks(
  parent: THREE.Group,
  reg: DisposableRegistry,
  sunDir: THREE.Vector3,
  qualityTier: QualityTier,
): IslandUniformTracker[] {
  const archiGroup = new THREE.Group();
  archiGroup.name = "CaliforniaArchipelago";
  const islandUniforms: IslandUniformTracker[] = [];

  const createIslandMaterial = (hazeStrength: number): THREE.ShaderMaterial => {
    const uTime = { value: 0 };
    islandUniforms.push({ uTime });
    return reg.trackMat(
      new THREE.ShaderMaterial({
        vertexShader: ISLAND_VERT,
        fragmentShader: ISLAND_FRAG,
        uniforms: {
          uSunDir: { value: sunDir.clone() },
          uTime,
          uHazeStrength: { value: hazeStrength },
        },
        fog: false,
        toneMapped: false,
      }),
    );
  };

  // Collect ridge conifer transforms for mid-distance islands (high tier only)
  const treeTransforms: THREE.Matrix4[] = [];
  const treeRand = mulberry32(88421);
  const dummy = new THREE.Object3D();

  for (const spec of ARCHIPELAGO_ISLANDS) {
    // Smart LOD segment resolution:
    // Mid-distance: 64x64 on high, 36x36 on low
    // Far-horizon:  32x32 (pure shader silhouette, zero tree instances)
    const segs =
      spec.lodTier === "far" ? 32 : qualityTier === "high" ? 64 : 36;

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

    // Populate ~60 coastal conifer/cypress silhouettes on each mid-distance island's ridges
    // (3 mid-distance islands * ~60 = ~180 total instances in one InstancedMesh; skipped on "low"!)
    if (qualityTier === "high" && spec.lodTier === "mid") {
      const targetTrees = 60;
      const cosR = Math.cos(spec.rotationY);
      const sinR = Math.sin(spec.rotationY);
      let placed = 0;
      let attempts = 0;

      while (placed < targetTrees && attempts < 480) {
        attempts++;
        const lx = (treeRand() - 0.5) * spec.spanX * 0.68;
        const lz = (treeRand() - 0.5) * spec.spanZ * 0.68;
        const elev = evaluateIslandElevation(spec, lx, lz);
        const heightAboveSea = elev - OCEAN_Y;

        // Place only on elevated mossy ridges well above wave splash
        if (heightAboveSea < spec.peakHeight * 0.24) {
          continue;
        }

        // Estimate local slope to avoid sheer vertical cliff faces
        const eps = 2.0;
        const dHx = evaluateIslandElevation(spec, lx + eps, lz) - elev;
        const dHz = evaluateIslandElevation(spec, lx, lz + eps) - elev;
        const slope = Math.sqrt(dHx * dHx + dHz * dHz) / eps;
        if (slope > 0.85) {
          continue;
        }

        const wx = spec.centerX + lx * cosR + lz * sinR;
        const wz = spec.centerZ - lx * sinR + lz * cosR;
        const scale = 0.65 + treeRand() * 0.72;
        const scaleY = scale * (0.85 + treeRand() * 0.45);

        dummy.position.set(wx, elev - 0.6, wz);
        dummy.rotation.set(
          (treeRand() - 0.5) * 0.10,
          treeRand() * Math.PI * 2,
          (treeRand() - 0.5) * 0.10,
        );
        dummy.scale.set(scale, scaleY, scale);
        dummy.updateMatrix();
        treeTransforms.push(dummy.matrix.clone());
        placed++;
      }
    }
  }

  // Single lightweight InstancedMesh for all mid-distance island conifers (high tier only)
  if (qualityTier === "high" && treeTransforms.length > 0) {
    const coniferGeo = reg.trackGeo(createConiferSilhouetteGeometry());
    const coniferMat = reg.trackMat(
      new THREE.ShaderMaterial({
        vertexShader: RIDGE_CONIFER_VERT,
        fragmentShader: RIDGE_CONIFER_FRAG,
        uniforms: {
          uSunDir: { value: sunDir.clone() },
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
    coniferInstanced.name = "MidDistanceRidgeConifers";
    coniferInstanced.frustumCulled = false;

    for (let i = 0; i < treeTransforms.length; i++) {
      const mat = treeTransforms[i];
      if (mat) {
        coniferInstanced.setMatrixAt(i, mat);
      }
    }
    coniferInstanced.instanceMatrix.needsUpdate = true;
    coniferInstanced.matrixAutoUpdate = false;
    coniferInstanced.updateMatrix();
    archiGroup.add(coniferInstanced);
  }

  // Craggy offshore sea stack spires emerging from foamy surf collars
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
          0.68 +
          0.55 *
            ridgedFbm(
              Math.cos(ang) * 1.8 + stack.seed,
              Math.sin(ang) * 1.8 + hT * 2.4,
              4,
            );
        const strataStep = 1.0 + Math.sin(hT * 16.0 + stack.seed) * 0.07;
        const leanX = Math.sin(stack.seed * 3.1) * hT * stack.baseRadius * 0.25;
        const leanZ = Math.cos(stack.seed * 2.3) * hT * stack.baseRadius * 0.25;

        const rScale = waveNotch * rockRibs * strataStep;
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

  archiGroup.matrixAutoUpdate = false;
  archiGroup.updateMatrix();
  parent.add(archiGroup);
  return islandUniforms;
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
    normalizedSunDir.set(-180, 42, -32).normalize();
  } else {
    normalizedSunDir.normalize();
  }

  // 1. State-of-the-Art Physical Sunset Sky Dome (SphereGeometry(1400, 48, 32), BackSide)
  const skyUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
  };
  const skyGeo = reg.trackGeo(new THREE.SphereGeometry(1400, 48, 32));
  const skyMat = reg.trackMat(
    new THREE.ShaderMaterial({
      vertexShader: SKY_DOME_VERT,
      fragmentShader: SKY_DOME_FRAG,
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.name = "SunsetSkyDome";
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // 2. 360° Sunset Pacific Ocean (PlaneGeometry(2400, 2400, 1, 1) at y = -28.0)
  const islandSurfVecs = ARCHIPELAGO_ISLANDS.map(
    (isl) => new THREE.Vector3(isl.centerX, isl.centerZ, isl.surfRadius),
  );
  const stackSurfVecs = SEA_STACK_SPIRES.map(
    (st) => new THREE.Vector3(st.cx, st.cz, st.baseRadius * 0.95),
  );

  const oceanUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: normalizedSunDir.clone() },
    uIslandSurf: { value: islandSurfVecs },
    uStackSurf: { value: stackSurfVecs },
  };
  const oceanGeo = reg.trackGeo(new THREE.PlaneGeometry(2400, 2400, 1, 1));
  oceanGeo.rotateX(-Math.PI * 0.5);
  const oceanMat = reg.trackMat(
    new THREE.ShaderMaterial({
      vertexShader: PACIFIC_OCEAN_VERT,
      fragmentShader: PACIFIC_OCEAN_FRAG,
      uniforms: oceanUniforms,
      fog: false,
      toneMapped: false,
    }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.name = "PacificOcean360";
  oceanMesh.position.set(0, OCEAN_Y, 0);
  group.add(oceanMesh);

  // 3. 5 Detailed Neighboring California Coastal Islands, Smart-LOD Ridge Conifers & Sea Stacks
  const islandUniforms = buildArchipelagoAndStacks(
    group,
    reg,
    normalizedSunDir,
    qualityTier,
  );

  const update = (elapsedSec: number): void => {
    skyUniforms.uTime.value = elapsedSec;
    oceanUniforms.uTime.value = elapsedSec;
    for (const u of islandUniforms) {
      u.uTime.value = elapsedSec;
    }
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
