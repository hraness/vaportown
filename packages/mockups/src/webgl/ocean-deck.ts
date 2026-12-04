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
  readonly lodTier: "primary" | "secondary" | "far";
  readonly surfRadius: number;
  readonly pineCountHigh: number;
  readonly pineCountLow: number;
}

const ARCHIPELAGO_ISLANDS: ReadonlyArray<IslandSpec> = [
  // 1. Left Vista Pine Island framing the left flank behind the glasslight tumbler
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
  // 2. Right Vista Pine Island framing the right flank of the MacBook Air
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
  // 3. Mid-Left Distant Sunset Island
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
  // 4. Far West Horizon Silhouette Island (pure shader, zero trees)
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
  // 5. Far East Horizon Silhouette Island (pure shader, zero trees)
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
  // Flanking the Left & Right Vista Pine Islands across the sunset bay
  { cx: -122, cz: -136, baseRadius: 9.5, height: 26.0, hazeStrength: 0.24, seed: 1.4 },
  { cx: 124, cz: -140, baseRadius: 8.8, height: 24.0, hazeStrength: 0.25, seed: 2.9 },
  // Guarding the channels toward the Mid-Left & outer flanks
  { cx: -86, cz: -216, baseRadius: 10.6, height: 30.0, hazeStrength: 0.32, seed: 4.7 },
  { cx: -214, cz: -192, baseRadius: 11.5, height: 33.0, hazeStrength: 0.38, seed: 6.2 },
  // Off the back-right flank of the Right Vista Pine Island
  { cx: 108, cz: -226, baseRadius: 9.2, height: 26.0, hazeStrength: 0.31, seed: 8.1 },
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
uniform vec3 uStackSurf[5];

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
  for (int j = 0; j < 5; j++) {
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
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

float fbm3D(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3D(p);
    p = p * 2.04 + vec3(7.3, 11.1, 5.7);
    a *= 0.5;
  }
  return v;
}

// Multi-octave 3D ridged multifractal for jagged California granite crags & fractures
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
  for (int i = 0; i < 4; i++) {
    v += a * noise2D(p);
    p = m * p * 2.08 + vec2(4.1, 2.7);
    a *= 0.5;
  }
  return v;
}

// Seamless 2x2x2 3D Voronoi cellular rock fracture field (x = cell dome, y = sharp crevice edge)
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

// Hyper-organic 3D granite & coastal mountainside relief field (ZERO horizontal striations!)
float evalOrganicRockRelief(vec3 wp, float cliffWeight) {
  // 3D domain warp breaks up any axis alignment so fractures follow natural geology
  vec3 warp = vec3(
    noise3D(wp * 0.048 + vec3(1.7, 4.3, 2.1)),
    noise3D(wp * 0.048 + vec3(8.2, 1.9, 6.4)),
    noise3D(wp * 0.048 + vec3(3.5, 9.1, 0.8))
  ) - 0.5;
  vec3 q = wp + warp * 8.5;

  // Macro & medium 3D Voronoi granite blocks + sharp fissure cracks
  vec2 vMacro = voronoiCrag3D(q * 0.072);
  vec2 vDetail = voronoiCrag3D(q * 0.185 + vec3(4.2, -2.7, 6.1));
  float blockRelief = smoothstep(0.03, 0.36, vMacro.y) * 0.82 + smoothstep(0.02, 0.28, vDetail.y) * 0.44;

  // Multi-scale ridged 3D granite crags + high-frequency talus scree roughness
  float cragRidges = ridged3D(q * 0.095);
  float fineCrags = ridged3D(wp * 0.28 + warp * 2.2);
  float screeGrain = (noise3D(wp * 0.78) - 0.5) * 0.32;

  return (blockRelief * 0.92 + cragRidges * 1.18 + fineCrags * 0.52 + screeGrain) * cliffWeight;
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
  float steepCliffMask = 1.0 - smoothstep(0.46, 0.72, geomUp);
  float upperSlopeMask = smoothstep(0.48, 0.70, geomUp);
  float vegHeightMask = smoothstep(4.2, 14.5, heightAboveSea);

  // --- Analytical 3D Organic Crag & Fracture Micro-Normal Perturbation ---
  float detailAtten = smoothstep(740.0, 95.0, dist);
  float eps = mix(0.24, 1.05, smoothstep(110.0, 540.0, dist));
  float cliffWeight = mix(0.48, 1.15, steepCliffMask);

  float hC = evalOrganicRockRelief(vWorldPos, cliffWeight);
  float hX = evalOrganicRockRelief(vWorldPos + vec3(eps, 0.0, 0.0), cliffWeight);
  float hY = evalOrganicRockRelief(vWorldPos + vec3(0.0, eps, 0.0), cliffWeight);
  float hZ = evalOrganicRockRelief(vWorldPos + vec3(0.0, 0.0, eps), cliffWeight);

  vec3 rockGrad = vec3(hX - hC, hY - hC, hZ - hC) / eps;

  // Domain-warped organic chaparral & coastal moss/pine understory micro-relief
  vec2 vegWarp = vec2(
    fbmRock(vWorldPos.xz * 0.035 + vec2(3.1, 7.4)),
    fbmRock(vWorldPos.xz * 0.035 + vec2(9.2, 1.8))
  );
  float canopyMacro = fbmRock(vWorldPos.xz * 0.048 + vegWarp * 2.4);
  float canopyMid = noise2D(vWorldPos.xz * 0.36 + vec2(2.1, 5.7));
  float canopyFine = noise2D(vWorldPos.xz * 0.86 - vec2(4.4, 1.3));
  float canopyStipple = canopyMid * 0.60 + canopyFine * 0.40;

  float cEps = mix(0.38, 1.25, smoothstep(110.0, 540.0, dist));
  float cX = noise2D((vWorldPos.xz + vec2(cEps, 0.0)) * 0.44 + vec2(2.1, 5.7));
  float cZ = noise2D((vWorldPos.xz + vec2(0.0, cEps)) * 0.44 + vec2(2.1, 5.7));
  vec3 canopyGrad = vec3(cX - canopyMid, 0.0, cZ - canopyMid) / cEps;

  float forestCoverage = upperSlopeMask * vegHeightMask * smoothstep(0.26, 0.66, canopyMacro + 0.14);
  vec3 totalGrad = mix(rockGrad * 1.72, canopyGrad * 0.82 + rockGrad * 0.52, forestCoverage * 0.80);
  vec3 surfGrad = totalGrad - Ngeom * dot(totalGrad, Ngeom);
  vec3 N = normalize(Ngeom - surfGrad * (0.58 * (0.38 + 0.62 * detailAtten)));

  // --- Hyper-Organic California Granite, Talus Scree & Coastal Moss/Chaparral Albedo ---
  vec3 rockWarp = vec3(
    noise3D(vWorldPos * 0.045 + vec3(2.4, 5.1, 1.3)),
    noise3D(vWorldPos * 0.045 + vec3(6.8, 0.9, 4.7)),
    noise3D(vWorldPos * 0.045 + vec3(1.1, 8.3, 7.2))
  ) - 0.5;
  vec3 rockSamplePos = vWorldPos + rockWarp * 7.5;
  vec2 vCell = voronoiCrag3D(rockSamplePos * 0.078);
  float rockFbm = fbm3D(rockSamplePos * 0.068);
  float fineGrain = noise3D(vWorldPos * 0.48);
  float talusNoise = fbmRock(vWorldPos.xz * 0.18 + vec2(vWorldPos.y * 0.04, -vWorldPos.y * 0.03));

  vec3 darkBasalt = vec3(0.095, 0.102, 0.125);
  vec3 coastalGranite = vec3(0.245, 0.232, 0.222);
  vec3 weatheredGranite = vec3(0.395, 0.345, 0.285);
  vec3 warmCliffOchre = vec3(0.485, 0.370, 0.265);
  vec3 talusScree = vec3(0.320, 0.290, 0.248);

  // Organic 3D granite blotches & mineral variation (zero horizontal bands!)
  vec3 rockAlbedo = mix(darkBasalt, coastalGranite, smoothstep(0.22, 0.72, rockFbm));
  rockAlbedo = mix(rockAlbedo, weatheredGranite, smoothstep(0.42, 0.82, vCell.x * 0.55 + rockFbm * 0.55) * 0.78);
  rockAlbedo = mix(rockAlbedo, warmCliffOchre, smoothstep(0.56, 0.88, fineGrain * 0.45 + rockFbm * 0.65) * 0.42);

  // Rocky talus scree on mid-steepness shoulders (geomUp ~ 0.35..0.62)
  float talusMask = smoothstep(0.28, 0.48, geomUp) * (1.0 - smoothstep(0.54, 0.74, geomUp));
  rockAlbedo = mix(rockAlbedo, talusScree * (0.78 + 0.44 * fineGrain), talusMask * smoothstep(0.30, 0.78, talusNoise) * 0.55);

  // Deep dark crevices along 3D Voronoi fractures
  float fractureCrack = 1.0 - smoothstep(0.015, 0.16, vCell.y);
  rockAlbedo *= 1.0 - fractureCrack * 0.48;

  // Irregular dark coastal moss, pine-needle loam & olive chaparral patches on upper slopes
  vec3 deepPineMoss = vec3(0.036, 0.078, 0.052);
  vec3 coastalOlive = vec3(0.088, 0.148, 0.082);
  vec3 sunlitChaparral = vec3(0.185, 0.215, 0.110);
  vec3 goldenScrub = vec3(0.315, 0.255, 0.135);

  float chaparralPatch = smoothstep(0.52, 0.84, canopyMacro);
  vec3 mossCanopy = mix(deepPineMoss, coastalOlive, smoothstep(0.22, 0.70, canopyStipple));
  mossCanopy = mix(mossCanopy, sunlitChaparral, smoothstep(0.64, 0.92, canopyStipple) * 0.75);
  vec3 vegAlbedo = mix(mossCanopy, goldenScrub, chaparralPatch * 0.52);

  // Exposed granite outcrops poke organically through vegetation where perturbed normal is steep
  float outcropBreak = smoothstep(0.32, 0.60, clamp(N.y, 0.0, 1.0));
  float perturbedForestMask = forestCoverage * outcropBreak;
  vec3 albedo = mix(rockAlbedo, vegAlbedo, perturbedForestMask * 0.90);

  // Dark wet intertidal basalt shelf right above the waterline
  float wetMask = 1.0 - smoothstep(0.0, 5.4, heightAboveSea);
  albedo = mix(albedo, vec3(0.052, 0.060, 0.082), wetMask * 0.82);

  // --- Crisp Molten-Gold Sunset Lighting vs. Deep Atmospheric Blue-Violet Shadows ---
  float rawNdotL = dot(N, L);
  float sunLit = smoothstep(-0.10, 0.68, rawNdotL);

  // Strong crevice ambient occlusion in Voronoi fractures & rugged rock pockets
  float rockCreviceAO = mix(0.44, 1.12, clamp(hC * 0.42 + 0.34, 0.0, 1.0)) * (1.0 - fractureCrack * 0.26);
  float canopyPocketAO = mix(0.46, 1.12, smoothstep(0.18, 0.82, canopyStipple));
  float microAO = mix(rockCreviceAO, canopyPocketAO, perturbedForestMask);

  vec3 moltenSunCol = vec3(2.42, 1.10, 0.45);
  vec3 deepShadowBlueViolet = vec3(0.115, 0.145, 0.305);
  vec3 sunsetSkyBounce = vec3(0.44, 0.24, 0.32) * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

  vec3 litColor = albedo * (deepShadowBlueViolet * 0.92 + sunsetSkyBounce * 0.34 + moltenSunCol * sunLit * 1.28) * microAO;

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
  litColor += rimGlow * smoothstep(0.8, 12.0, heightAboveSea) * 0.72;

  // Animated whitewater surf foam lapping the island base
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

  float distHaze = smoothstep(135.0, 660.0, dist);
  float lowMist = 1.0 - smoothstep(0.0, 36.0, heightAboveSea);

  vec3 coolHaze = vec3(0.40, 0.33, 0.48);
  vec3 warmHaze = vec3(1.28, 0.64, 0.35);
  vec3 hazeCol = mix(coolHaze, warmHaze, clamp(pow(sunAzimuth, 1.25) * 0.78 + lowMist * 0.25, 0.0, 1.0));

  float hazeFactor = clamp(distHaze * uHazeStrength + lowMist * 0.12, 0.0, 0.82);
  vec3 finalCol = mix(litColor, hazeCol, hazeFactor);

  gl_FragColor = vec4(acesFilm(finalCol * 0.96), 1.0);
}
`;

// ---------------------------------------------------------------------------
// 4. Detailed Procedural Coastal Pine Tree Shader (Single InstancedMesh)
// ---------------------------------------------------------------------------

const RIDGE_CONIFER_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying float vCrownT;
varying float vIsFoliage;
varying float vTierShade;

void main() {
  // Normalized vertical height along sculpted 5-tier conifer (0 = trunk base, 1 = spire tip)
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
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

// Multi-scale 3D pine-needle clump FBM for crisp evergreen bough & needle-tuft texture
float fbmNeedle3D(vec3 p) {
  float v = 0.0;
  float a = 0.52;
  for (int i = 0; i < 3; i++) {
    v += a * noise3D(p);
    p = p * 2.15 + vec3(5.7, 9.3, 4.1);
    a *= 0.48;
  }
  return v;
}

float evalNeedleRelief(vec3 wp) {
  float boughClump = fbmNeedle3D(wp * 0.58);
  float needleTuft = noise3D(wp * 1.95 + vec3(2.3, -4.1, 6.7));
  float needleGrain = noise3D(wp * 4.35 - vec3(1.9, 3.2, 5.4));
  return boughClump * 0.50 + needleTuft * 0.34 + needleGrain * 0.16;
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
  float foliageMask = smoothstep(0.25, 0.75, vIsFoliage);

  // --- High-Frequency 3D Needle-Clump Relief & Analytical Micro-Normal Perturbation ---
  float detailAtten = smoothstep(540.0, 85.0, dist);
  float eps = mix(0.14, 0.55, smoothstep(95.0, 420.0, dist));
  float nC = evalNeedleRelief(vWorldPos);
  float nX = evalNeedleRelief(vWorldPos + vec3(eps, 0.0, 0.0));
  float nY = evalNeedleRelief(vWorldPos + vec3(0.0, eps, 0.0));
  float nZ = evalNeedleRelief(vWorldPos + vec3(0.0, 0.0, eps));
  vec3 needleGrad = vec3(nX - nC, nY - nC, nZ - nC) / eps;
  vec3 surfGrad = needleGrad - Ngeom * dot(needleGrad, Ngeom);
  vec3 N = normalize(Ngeom - surfGrad * (0.68 * foliageMask * (0.35 + 0.65 * detailAtten)));

  // Fine high-frequency granular needle speckle for crisp coastal conifer silhouette detail
  float fineSpeckle = noise3D(vWorldPos * 3.6 + vec3(7.1, 1.4, -3.8));
  float tuftDensity = clamp(nC * 0.72 + fineSpeckle * 0.28, 0.0, 1.0);

  // --- Mottled Coastal Douglas-Fir / Monterey-Pine Albedo & Weathered Bark ---
  float treeVar = hash21(floor(vWorldPos.xz * 0.22));
  float barkGrain = noise3D(vec3(vWorldPos.x * 3.2, vWorldPos.y * 0.75, vWorldPos.z * 3.2));
  vec3 trunkCol = mix(vec3(0.062, 0.042, 0.032), vec3(0.118, 0.082, 0.056), barkGrain);

  // Deep forest pine (#101d15), coastal blue-spruce (#1b3024), warm sunlit olive tips (#3b4b2a)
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

  // --- Interior Bough Crevice Occlusion (AO) & Sunset Needle-Tuft Illumination ---
  float boughCreviceAO = mix(0.36, 1.08, smoothstep(0.06, 0.78, vTierShade));
  float needlePocketAO = mix(0.52, 1.16, smoothstep(0.18, 0.84, tuftDensity));
  float ao = mix(0.85, boughCreviceAO * needlePocketAO * (0.62 + 0.38 * vCrownT), foliageMask);

  float rawNdotL = dot(N, L);
  float sunLit = smoothstep(-0.18, 0.72, rawNdotL);
  float westSide = clamp(dot(normalize(vec2(N.x, N.z) + vec2(1e-5)), normalize(L.xz + vec2(1e-5))), 0.0, 1.0);
  float tipCatch = smoothstep(0.45, 0.86, tuftDensity) * (0.35 + 0.65 * sunLit);

  vec3 sunLight = vec3(2.38, 1.12, 0.46) * (sunLit * 0.96 + westSide * 0.30 + tipCatch * 0.32);
  vec3 skyFill = vec3(0.17, 0.22, 0.37) * (0.68 + 0.32 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
  vec3 litColor = baseCol * (skyFill + sunLight) * ao;

  // --- Rich Golden-Amber Sunset Rim-Glow on Western Needle Tips ---
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.35);
  float backGlow = pow(max(dot(-V, L), 0.0), 2.1);
  float needleTipMask = smoothstep(0.28, 0.82, tuftDensity) * smoothstep(0.16, 0.75, vTierShade);
  vec3 amberRimCol = vec3(2.85, 1.28, 0.42);
  litColor += amberRimCol * rim * (0.24 + 0.72 * westSide + 0.65 * backGlow) * foliageMask * (0.38 + 0.62 * vCrownT) * (0.45 + 0.75 * needleTipMask) * 0.78;

  // Coherent golden-hour aerial perspective
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(L.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);

  float distHaze = smoothstep(135.0, 640.0, dist);
  vec3 coolHaze = vec3(0.42, 0.34, 0.48);
  vec3 warmHaze = vec3(1.28, 0.64, 0.35);
  vec3 hazeCol = mix(coolHaze, warmHaze, pow(sunAzimuth, 1.25) * 0.80);

  vec3 finalCol = mix(litColor, hazeCol, clamp(distHaze * 0.38, 0.0, 0.74));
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
    Math.sin(nx * 2.1 + spec.seedOffset) * 0.22 +
    Math.cos(nx * 3.4 - spec.seedOffset) * 0.09;
  const coveWarp =
    (fbmRock(nx * 2.3 + spec.seedOffset, nz * 2.3 - spec.seedOffset, 4) - 0.5) * 0.30;
  const radial = Math.sqrt(nx * nx * 0.86 + Math.pow(nz - spineCurve, 2) * 1.16) + coveWarp;

  const baseMask = THREE.MathUtils.clamp(1.0 - radial, 0, 1);
  const cliffShelf = THREE.MathUtils.smoothstep(baseMask, 0.02, 0.22);
  const mountainRise = Math.pow(baseMask, 1.26);

  // Primary eroded mountain spine & secondary craggy rocky shoulders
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

  // Organic radial gullies & rocky spurs
  const angle = Math.atan2(nz - spineCurve, nx);
  const gullies =
    Math.sin(angle * 9.0 + fbmRock(nx * 3.2 + spec.seedOffset, nz * 3.2, 3) * 5.0) * 0.5 + 0.5;
  const gullyCarve = (1.0 - gullies) * baseMask * (1.0 - baseMask) * (spec.peakHeight * 0.18);

  // Higher-frequency eroded rock outcrops & crag bumps
  const fineCrags = (fbmRock(lx * 0.088 + 5.3, lz * 0.088 - 3.2, 4) - 0.5) * (spec.peakHeight * 0.15);

  const rawElev =
    cliffShelf * (spec.peakHeight * 0.20) +
    mountainRise * spec.peakHeight * (0.44 + spineRidge * 0.72 + shoulderCrags * 0.26) +
    baseMask * fineCrags -
    gullyCarve;

  return OCEAN_Y - 5.2 + rawElev;
}

// Sculpted 5-tier coastal conifer branch-whorl geometry:
// Alternating serrated drooping bough arms & recessed notches + tapered bark trunk (84 triangles)
function createConiferSilhouetteGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const detRand = (seed: number): number => {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Tapered dark bark trunk at the base (4 triangles)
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
        Math.cos(a0) * nr,
        ny,
        Math.sin(a0) * nr,
        Math.cos(a1) * nr,
        ny,
        Math.sin(a1) * nr,
        Math.cos(midA) * nr,
        ny,
        Math.sin(midA) * nr,
      );
      uvs.push(0.0, 0.25, 0.0, 0.25, 0.0, 0.65);
      indices.push(base, base + 2, base + 1);
    }
  };

  // Star-scalloped branch whorl with alternating extended drooping bough arms & recessed crevices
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
        // Extended drooping conifer bough tip
        r = radiusBottom * (0.94 + 0.26 * r1);
        y = yBottom - droopAmp * (0.48 + 0.72 * r2);
        shade = 0.56 + 0.28 * r1;
      } else {
        // Recessed shadowed notch between bough arms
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

      // Outward geometric facet normal: (apex - p0) x (p1 - p0)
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

      // Blend 70% sculpted bough facet normal + 30% radial-upward normal for organic volume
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

  // Tapered dark bark trunk (4 triangles)
  addTrunk(4, 0.0, 4.2, 0.46, 0.14);
  // 5-tier irregular sculpted conifer branch whorls (18 + 18 + 18 + 14 + 12 = 80 triangles; total 84)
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
// 5. Archipelago, Sea Stacks & Single-InstancedMesh Coastal Pine Builder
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

  // Collect coastal pine transforms for primary, secondary & right-flank islands (both tiers!)
  const treeTransforms: THREE.Matrix4[] = [];
  const treeRand = mulberry32(88421);
  const dummy = new THREE.Object3D();

  for (const spec of ARCHIPELAGO_ISLANDS) {
    // High-resolution organic terrain displacement:
    // Primary vista island: 72x72 high / 44x44 low
    // Secondary islands:    56x56 high / 36x36 low
    // Far horizon islands:  32x32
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

    // Populate dense coastal pines crowning the ridges, shoulders & upper slopes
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

        // Place on ridges, shoulders, and upper slopes above the splash zone
        if (heightAboveSea < spec.peakHeight * 0.16) {
          continue;
        }

        // Avoid sheer vertical cliff faces so trees sit naturally on shoulders & ridges
        const eps = 2.0;
        const dHx = evaluateIslandElevation(spec, lx + eps, lz) - elev;
        const dHz = evaluateIslandElevation(spec, lx, lz + eps) - elev;
        const slope = Math.sqrt(dHx * dHx + dHz * dHz) / eps;
        if (slope > 1.12) {
          continue;
        }

        // Subtle organic grove clumping so pines form rich coastal forest stands
        const groveNoise = fbmRock(lx * 0.055 + spec.seedOffset, lz * 0.055 - spec.seedOffset, 2);
        if (treeRand() > 0.35 + groveNoise * 0.85) {
          continue;
        }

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

  // Single fast InstancedMesh for ALL coastal pine trees (~360 high / ~155 low)
  if (treeTransforms.length > 0) {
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
    coniferInstanced.name = "VistaIslandCoastalPines";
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

  // 5 Craggy offshore sea stack spires emerging from foamy surf collars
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
