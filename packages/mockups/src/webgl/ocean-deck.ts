import * as THREE from "three";

export interface OceanDeckAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

const DECK_TOP_Y = -2.36;
const OCEAN_Y = -6.4;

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
// 1. 360° Physical Rayleigh + Mie Sunset Sky Dome & Blazing Solar Disk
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

// Henyey-Greenstein phase function for physical Mie aerosol scattering
float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.0005);
  return (1.0 - g2) / (4.0 * PI * pow(denom, 1.5));
}

// ACES Filmic tone mapping so blazing HDR sun radiance rolls off cleanly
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

  // Horizontal alignment with sun azimuth (1 toward sunset, 0 opposite)
  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizDir, sunHoriz);
  float sunCos = dot(dir, sunDir);
  float sunCosPos = max(sunCos, 0.0);

  // --- Physical Rayleigh + Mie Sunset Atmospheric Gradient ---
  // Optical depth increases dramatically near the horizon
  float airmass = 1.0 / (upT + 0.095);
  float horizonDensity = clamp(1.0 - exp(-airmass * 0.24), 0.0, 1.0);

  // Rayleigh molecular twilight palette (deep cerulean zenith -> dusty lavender -> warm horizon)
  vec3 zenithCerulean = vec3(0.068, 0.148, 0.315);
  vec3 antiSolarIndigo = vec3(0.115, 0.155, 0.285);
  vec3 midLavender = vec3(0.395, 0.305, 0.455);
  vec3 dustyRose = vec3(0.685, 0.365, 0.385);
  vec3 warmApricot = vec3(1.18, 0.52, 0.25);
  vec3 moltenGold = vec3(1.55, 0.72, 0.28);

  // Opposite-the-sun twilight horizon (Belt of Venus soft rose-indigo)
  vec3 eastHorizon = vec3(0.38, 0.33, 0.46);
  vec3 sunSideHorizon = mix(warmApricot, moltenGold, pow(sunAzimuth, 2.2));
  vec3 horizonBase = mix(eastHorizon, sunSideHorizon, pow(sunAzimuth, 1.15));

  vec3 zenithBase = mix(antiSolarIndigo, zenithCerulean, 0.45 + 0.55 * sunAzimuth);
  vec3 midSky = mix(vec3(0.24, 0.25, 0.42), mix(midLavender, dustyRose, pow(sunAzimuth, 1.4)), 0.68);

  vec3 sky = mix(horizonBase, midSky, smoothstep(0.015, 0.28, upT));
  sky = mix(sky, zenithBase, smoothstep(0.22, 0.85, upT));

  // Physical Rayleigh phase scattering contribution
  float rayleighPhase = 0.75 * (1.0 + sunCos * sunCos);
  vec3 rayleighTint = mix(vec3(0.14, 0.24, 0.48), vec3(0.95, 0.48, 0.26), horizonDensity * (0.35 + 0.65 * sunAzimuth));
  sky += rayleighTint * rayleighPhase * (0.08 + 0.14 * horizonDensity) * smoothstep(-0.08, 0.05, dir.y);

  // Physical Mie forward-scattering (broad golden-coral glow + tight solar aureole)
  float mieBroad = hgPhase(sunCos, 0.52);
  float mieMid = hgPhase(sunCos, 0.82);
  float mieAureole = hgPhase(sunCos, 0.945);

  float aboveHorizonMask = smoothstep(-0.07, 0.04, dir.y);
  vec3 mieCoral = vec3(1.25, 0.46, 0.22);
  vec3 mieGold = vec3(1.85, 0.92, 0.42);
  vec3 mieCoreHalo = vec3(2.8, 1.85, 0.95);

  sky += mieCoral * mieBroad * 1.15 * aboveHorizonMask;
  sky += mieGold * mieMid * 0.62 * aboveHorizonMask;
  sky += mieCoreHalo * mieAureole * 0.28 * aboveHorizonMask;

  // --- Blazing Clear Limb-Darkened Solar Disk aligned with uSunDir ---
  float sunAngle = acos(clamp(sunCos, -1.0, 1.0));
  float sunRadius = 0.0245; // Crisp, unmistakable low California coastal sun disk
  float diskEdge = 1.0 - smoothstep(sunRadius * 0.88, sunRadius * 1.06, sunAngle);

  // Physical limb darkening: hotter incandescent white-gold center, fiery amber limb
  float rNorm = clamp(sunAngle / sunRadius, 0.0, 1.0);
  float mu = sqrt(max(1.0 - rNorm * rNorm, 0.0));
  vec3 limbColor = mix(vec3(0.95, 0.36, 0.10), vec3(1.0, 0.96, 0.86), pow(mu, 0.48));
  vec3 solarRadiance = vec3(6.5, 4.2, 2.2) * limbColor;

  // Tight incandescent corona just outside the solar limb
  float tightCorona = exp(-sunAngle * 34.0) * 1.85 + exp(-sunAngle * 11.0) * 0.55;
  float diskHorizonClip = smoothstep(-0.015, 0.018, dir.y);

  sky += vec3(3.2, 1.75, 0.72) * tightCorona * diskHorizonClip;
  sky += solarRadiance * diskEdge * diskHorizonClip;

  // --- Multi-Layered Volumetric Sunset Clouds ---
  if (dir.y > 0.012) {
    float horizonFade = smoothstep(0.015, 0.16, dir.y);
    float zenithFade = 1.0 - smoothstep(0.58, 0.98, dir.y) * 0.42;

    // Layer 1: High-altitude wispy cirrus catching golden-coral light
    vec2 cirrusUV = dir.xz / (dir.y + 0.13);
    vec2 cirrusWind = vec2(uTime * 0.0045, uTime * 0.0018);
    vec2 stretched = vec2(cirrusUV.x * 0.52, cirrusUV.y * 1.55) + cirrusWind;
    float cWarp = fbmCirrus(stretched * 0.68 + vec2(3.1, 7.4));
    float cWisp = fbmCirrus(stretched * 1.38 + vec2(cWarp * 1.25, -cWarp * 0.7));
    float cDetail = fbmCirrus(stretched * 2.9 - cirrusWind * 1.5);
    float cirrusMask = smoothstep(0.51, 0.82, cWisp * 0.76 + cDetail * 0.30);
    float cirrusAlpha = cirrusMask * horizonFade * zenithFade * 0.46;

    vec3 cirrusShadow = vec3(0.46, 0.36, 0.48);
    vec3 cirrusLit = vec3(1.55, 0.84, 0.48);
    vec3 cirrusCol = mix(cirrusShadow, cirrusLit, clamp(pow(sunCosPos, 2.2) * 0.85 + sunAzimuth * 0.32, 0.0, 1.0));
    sky = mix(sky, cirrusCol, cirrusAlpha);

    // Layer 2: Mid-altitude domain-warped volumetric alto-cumulus banks
    // Self-shadowed by sampling density offset toward the setting sun
    vec2 altoUV = dir.xz / (dir.y + 0.22) * 0.62;
    vec2 altoWind = vec2(uTime * 0.0065, -uTime * 0.0020);
    vec2 pCloud = altoUV + altoWind;

    float w1 = fbmClouds(pCloud * 0.85 + vec2(1.7, 9.2));
    float density = fbmClouds(pCloud * 1.45 + vec2(w1 * 0.85, -w1 * 0.65));

    // Directional light marching step toward sun azimuth for glowing undersides & sun-facing rims
    vec2 sunStep = sunHoriz * 0.11;
    float densitySun = fbmClouds((pCloud + sunStep) * 1.45 + vec2(w1 * 0.85, -w1 * 0.65));

    // Carve natural sky openings and keep direct solar disk clear
    float sunClear = smoothstep(0.055, 0.22, sunAngle);
    float cloudShape = smoothstep(0.50, 0.79, density) * (0.35 + 0.65 * sunClear);
    float altoHorizonFade = smoothstep(0.028, 0.15, dir.y) * (1.0 - smoothstep(0.38, 0.82, dir.y));
    float cloudAlpha = clamp(cloudShape * altoHorizonFade * 0.78, 0.0, 0.88);

    if (cloudAlpha > 0.005) {
      // Edge / underside illumination: bright where cloud thins toward the sun
      float litEdge = clamp((density - densitySun) * 3.8 + 0.42, 0.0, 1.0);
      float silverLining = pow(sunCosPos, 5.0) * (1.0 - cloudShape * 0.55) * 1.4;
      float underGlow = smoothstep(0.45, 0.06, dir.y) * (0.35 + 0.65 * sunAzimuth);

      vec3 cloudShadowTop = vec3(0.16, 0.17, 0.29);
      vec3 cloudMidTone = vec3(0.52, 0.31, 0.39);
      vec3 cloudGoldUnder = vec3(1.68, 0.74, 0.34);
      vec3 cloudSilverRim = vec3(2.6, 1.55, 0.78);

      vec3 cloudCol = mix(cloudShadowTop, cloudMidTone, litEdge * 0.75 + 0.15);
      cloudCol = mix(cloudCol, cloudGoldUnder, clamp(litEdge * underGlow * 0.95 + pow(sunAzimuth, 2.0) * 0.28, 0.0, 1.0));
      cloudCol += cloudSilverRim * silverLining * (0.45 + 0.55 * litEdge);

      sky = mix(sky, cloudCol, cloudAlpha);
    }
  }

  // Smooth transition below horizon so the ocean horizon never reveals a hard seam
  if (elev < 0.0) {
    vec3 belowHorizon = mix(vec3(0.24, 0.21, 0.30), vec3(0.82, 0.44, 0.24), pow(sunAzimuth, 1.3));
    sky = mix(horizonBase, belowHorizon, smoothstep(0.0, -0.22, elev));
  }

  // Warm atmospheric horizon band blending seamlessly into the Pacific horizon
  float atmHaze = exp(-abs(dir.y) * 15.0);
  vec3 hazeCol = mix(
    vec3(0.48, 0.36, 0.44),
    vec3(1.32, 0.64, 0.32),
    clamp(pow(sunAzimuth, 1.2) * 0.78 + pow(sunCosPos, 3.0) * 0.35, 0.0, 1.0)
  );
  sky = mix(sky, hazeCol, atmHaze * 0.48);

  // ACES filmic tone map + subtle sRGB gamma polish
  vec3 finalCol = acesFilm(sky * 0.96);
  gl_FragColor = vec4(finalCol, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 2. Real-Time Procedural GLSL Sunset Pacific Ocean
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

varying vec3 vWorldPos;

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

// Multi-octave Gerstner-inspired Pacific swells + domain-warped capillary ripples
float oceanWaveHeight(vec2 xz, float t, float detailAtten) {
  float h = 0.0;

  // Primary long-period Pacific swell rolling shoreward (+x)
  float p1 = dot(xz, vec2(0.28, 0.08)) - t * 1.12;
  float w1 = pow(0.5 + 0.5 * sin(p1 + 0.52 * sin(xz.y * 0.055)), 1.65);
  h += w1 * 0.27;

  // Secondary cross-swell
  float p2 = dot(xz, vec2(0.44, -0.21)) - t * 1.46;
  float w2 = pow(0.5 + 0.5 * sin(p2 + 0.3 * cos(xz.x * 0.07)), 1.5);
  h += w2 * 0.14;

  // Mid-scale wind waves
  float p3 = dot(xz, vec2(0.86, 0.44)) - t * 2.02;
  h += (0.5 + 0.5 * sin(p3)) * 0.058;

  float p4 = dot(xz, vec2(1.42, -0.76)) - t * 2.48;
  h += (0.5 + 0.5 * sin(p4)) * 0.032 * detailAtten;

  // Domain-warped FBM wind chop & fine capillary ripples for crisp sunset glitter
  vec2 warpUV = xz * 0.27 + vec2(-t * 0.34, t * 0.12);
  float warp = noise2D(warpUV * 0.68);
  float chop = fbm2(warpUV + vec2(warp * 0.95, -warp * 0.72));
  h += (chop - 0.5) * 0.125 * detailAtten;

  float capillary = noise2D(xz * 1.85 + vec2(-t * 0.92, t * 0.45));
  h += (capillary - 0.5) * 0.028 * detailAtten * detailAtten;

  return h;
}

// Matches the physical sunset sky dome for coherent Fresnel reflections
vec3 sampleSunsetSky(vec3 dir, vec3 sunDir) {
  float upT = clamp(dir.y, 0.0, 1.0);
  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizDir, sunHoriz);
  float sunCos = max(dot(dir, sunDir), 0.0);

  vec3 zenithCol = mix(vec3(0.115, 0.155, 0.285), vec3(0.068, 0.148, 0.315), 0.45 + 0.55 * sunAzimuth);
  vec3 midCol = mix(vec3(0.24, 0.25, 0.42), vec3(0.62, 0.35, 0.42), 0.55 * sunAzimuth + 0.25);
  vec3 horizonCol = mix(vec3(0.42, 0.34, 0.46), vec3(1.45, 0.65, 0.28), pow(sunAzimuth, 1.25));

  vec3 col = mix(horizonCol, midCol, smoothstep(0.015, 0.28, upT));
  col = mix(col, zenithCol, smoothstep(0.24, 0.85, upT));

  // Forward-scattering golden solar aureole reflection
  col += vec3(1.65, 0.78, 0.34) * pow(sunCos, 6.0) * 0.48;
  col += vec3(2.8, 1.65, 0.75) * pow(sunCos, 38.0) * 0.85;
  return col;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(cameraPosition - vWorldPos);

  // Distance attenuation prevents far-field aliasing while keeping foreground waves crisp
  float detailAtten = smoothstep(168.0, 18.0, dist);
  float eps = mix(0.075, 0.58, smoothstep(14.0, 150.0, dist));

  float hC = oceanWaveHeight(vWorldPos.xz, uTime, detailAtten);
  float hX = oceanWaveHeight(vWorldPos.xz + vec2(eps, 0.0), uTime, detailAtten);
  float hZ = oceanWaveHeight(vWorldPos.xz + vec2(0.0, eps), uTime, detailAtten);

  vec3 N = normalize(vec3(hC - hX, eps * 0.82, hC - hZ));

  // Deep Pacific twilight indigo-teal troughs to warm-backlit emerald-teal crests
  vec3 deepTrough = vec3(0.022, 0.088, 0.165);
  vec3 crestTeal = vec3(0.075, 0.265, 0.335);
  float crestFactor = smoothstep(0.11, 0.40, hC);
  float sssGlow = pow(max(dot(V, normalize(-sunDir + N * 0.55)), 0.0), 3.2) * 0.62;
  vec3 waterBody = mix(deepTrough, crestTeal, clamp(crestFactor * 0.72 + sssGlow * 0.85, 0.0, 1.0));
  // Warm golden-emerald subsurface scattering through thin sunlit wave crests
  waterBody += vec3(0.24, 0.20, 0.09) * sssGlow * crestFactor;

  // Slightly shallower coastal turquoise tint near the rocky bluff
  float coastalShallow = smoothstep(-36.0, -19.5, vWorldPos.x);
  waterBody = mix(waterBody, vec3(0.095, 0.295, 0.355), coastalShallow * 0.36);

  // Physical Schlick Fresnel reflecting the sunset sky gradient
  float NdotV = max(dot(N, V), 0.001);
  float fresnel = 0.022 + 0.978 * pow(1.0 - NdotV, 5.0);
  vec3 R = reflect(-V, N);
  R.y = max(R.y, 0.003);
  vec3 skyRefl = sampleSunsetSky(normalize(R), sunDir);

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel * 0.94, 0.0, 0.96));

  // Blazing golden sunset glitter path aligned directly with uSunDir
  vec3 Hsun = normalize(sunDir + V);
  float NdotH = max(dot(N, Hsun), 0.0);
  float sunSpecCore = pow(NdotH, 420.0);
  float sunSpecTight = pow(NdotH, 92.0);
  float sunSpecBroad = pow(NdotH, 18.0);

  // Subtle sparkle modulation from fine capillary facets
  float sparkle = 0.72 + 0.55 * noise2D(vWorldPos.xz * 2.6 + vec2(-uTime * 1.1, uTime * 0.6));
  color += vec3(4.8, 3.2, 1.55) * sunSpecCore * sparkle;
  color += vec3(2.3, 1.15, 0.42) * sunSpecTight * (0.85 + 0.35 * sparkle);
  color += vec3(1.15, 0.48, 0.20) * sunSpecBroad * 0.26;

  // Animated breaking shoreline surf foam bands along the rocky bluff (x in [-18, -30])
  float shoreContour = -21.2 + 1.8 * sin(vWorldPos.z * 0.14) + 1.1 * cos(vWorldPos.z * 0.31);
  float distFromShore = shoreContour - vWorldPos.x; // > 0 moving seaward (-x)

  if (distFromShore > -5.5 && distFromShore < 13.0) {
    float foamNoise = fbm2(vWorldPos.xz * 0.50 + vec2(uTime * 0.22, -uTime * 0.09));
    float fineLace = noise2D(vWorldPos.xz * 2.1 - vec2(uTime * 0.40, 0.0));

    float surfPhase = distFromShore * 1.12 + uTime * 1.28 + foamNoise * 2.4;
    float waveBand = smoothstep(0.60, 0.94, 0.5 + 0.5 * sin(surfPhase));
    float shoreEnvelope = smoothstep(-2.4, 0.9, distFromShore) * (1.0 - smoothstep(3.4, 11.8, distFromShore));
    float rockWash = (1.0 - smoothstep(-1.8, 3.0, distFromShore)) * smoothstep(0.30, 0.72, foamNoise * 0.72 + fineLace * 0.44);

    float foam = clamp(waveBand * shoreEnvelope * (0.55 + 0.55 * fineLace) + rockWash * 0.94, 0.0, 1.0);
    foam *= smoothstep(0.24, 0.76, foamNoise + 0.25);

    // Sunset-kissed warm ivory foam
    vec3 foamCol = mix(vec3(0.88, 0.72, 0.64), vec3(1.18, 0.86, 0.66), 0.65);
    color = mix(color, foamCol, foam * 0.86);
  }

  // Animated surf rings breaking around nearshore sea stacks & rocks
  vec2 stack1 = vec2(-29.2, -13.8);
  vec2 stack2 = vec2(-31.8, 15.6);
  float dStack = min(length(vWorldPos.xz - stack1), length(vWorldPos.xz - stack2));
  if (dStack < 6.8) {
    float ringNoise = fbm2(vWorldPos.xz * 0.72 + vec2(uTime * 0.18, -uTime * 0.14));
    float ringPulse = smoothstep(0.54, 0.92, 0.5 + 0.5 * sin(dStack * 1.75 - uTime * 1.5 + ringNoise * 2.6));
    float ringMask = (1.0 - smoothstep(1.8, 6.5, dStack)) * ringPulse * smoothstep(0.28, 0.72, ringNoise + 0.22);
    color = mix(color, vec3(1.10, 0.82, 0.64), ringMask * 0.82);
  }

  // Open-ocean whitecap flecks on the highest foreground wave crests
  float whitecapNoise = noise2D(vWorldPos.xz * 0.88 + vec2(-uTime * 0.28, uTime * 0.12));
  float whitecap = smoothstep(0.35, 0.49, hC) * smoothstep(0.58, 0.86, whitecapNoise) * detailAtten;
  color = mix(color, vec3(1.02, 0.82, 0.68), whitecap * 0.30);

  // Seamless distance fade into the sunset atmospheric horizon (matched to sky dome!)
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);
  vec3 horizonHaze = mix(vec3(0.46, 0.35, 0.45), vec3(1.32, 0.64, 0.32), pow(sunAzimuth, 1.2));

  float distFade = smoothstep(66.0, 188.0, dist);
  float edgeFade = smoothstep(162.0, 198.0, max(abs(vWorldPos.z), abs(vWorldPos.x + 12.0)));
  float totalHaze = clamp(max(distFade, edgeFade), 0.0, 1.0);
  color = mix(color, horizonHaze, pow(totalHaze, 1.22));

  vec3 finalCol = acesFilm(color * 0.96);
  gl_FragColor = vec4(finalCol, 1.0);
}
`;

// ---------------------------------------------------------------------------
// 3. Detailed Coastal Islands & Craggy Sea Stacks Shader (Sunset Rim-Lit)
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

  float heightAboveSea = vWorldPos.y - (${OCEAN_Y.toFixed(2)});
  float slope = 1.0 - clamp(N.y, 0.0, 1.0);

  // World-space procedural sedimentary strata + granite rock fracture detail
  float strataWarp = fbmRock(vWorldPos.xz * 0.085) * 3.2;
  float strata = 0.5 + 0.5 * sin((vWorldPos.y + strataWarp) * 1.85);
  float microRock = fbmRock(vWorldPos.xz * 0.32 + vec2(vWorldPos.y * 0.25, -vWorldPos.y * 0.18));

  // Stratified coastal rock palette (granite slate + warm ochre sandstone bands)
  vec3 darkBasalt = vec3(0.16, 0.15, 0.18);
  vec3 warmSandstone = vec3(0.46, 0.35, 0.27);
  vec3 rockAlbedo = mix(darkBasalt, warmSandstone, clamp(strata * 0.58 + microRock * 0.42, 0.0, 1.0));

  // Dark California coastal Monterey pine & golden-olive chaparral on flatter upper slopes
  float vegHeightMask = smoothstep(2.2, 6.8, heightAboveSea);
  float vegSlopeMask = 1.0 - smoothstep(0.28, 0.62, slope);
  float vegNoise = fbmRock(vWorldPos.xz * 0.19 + vec2(7.3, 1.9));
  float vegMask = vegHeightMask * vegSlopeMask * smoothstep(0.28, 0.68, vegNoise + 0.18);

  vec3 darkPine = vec3(0.085, 0.145, 0.105);
  vec3 goldenChaparral = vec3(0.32, 0.28, 0.14);
  vec3 vegAlbedo = mix(darkPine, goldenChaparral, smoothstep(0.42, 0.78, vegNoise));

  vec3 albedo = mix(rockAlbedo, vegAlbedo, vegMask * 0.85);

  // Dark wet intertidal splash zone right above waterline
  float wetMask = 1.0 - smoothstep(0.0, 1.65, heightAboveSea);
  albedo = mix(albedo, vec3(0.08, 0.085, 0.11), wetMask * 0.72);

  // Physical sunset lighting: direct molten gold sun + cool twilight indigo shadow bounce
  float rawNdotL = dot(N, L);
  float sunLit = smoothstep(-0.12, 0.75, rawNdotL);
  float creviceAO = 0.68 + 0.32 * microRock;

  vec3 sunLightCol = vec3(2.15, 1.02, 0.46);
  vec3 shadowSkyCol = vec3(0.18, 0.22, 0.38);
  vec3 sunsetBounce = vec3(0.42, 0.24, 0.28) * clamp(N.y * 0.5 + 0.5, 0.0, 1.0);

  vec3 litColor = albedo * (shadowSkyCol * 0.85 + sunsetBounce * 0.35 + sunLightCol * sunLit * 1.15) * creviceAO;

  // Warm golden sunset rim-lighting on sun-facing flanks & silhouettes
  float fresnelRim = pow(1.0 - max(dot(N, V), 0.0), 3.2);
  float sunFacing = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  float silhouetteBoost = pow(max(dot(-V, L), 0.0), 2.5);
  vec3 rimGlow = vec3(2.35, 1.05, 0.38) * fresnelRim * (0.28 + 0.72 * sunFacing + 0.55 * silhouetteBoost);
  litColor += rimGlow * smoothstep(0.2, 4.5, heightAboveSea) * 0.65;

  // Animated subtle white surf collar hugging the island waterline
  float surfNoise = fbmRock(vWorldPos.xz * 0.42 + vec2(uTime * 0.16, -uTime * 0.11));
  float surfWave = 0.5 + 0.5 * sin(uTime * 1.35 + surfNoise * 5.2);
  float surfBand = (1.0 - smoothstep(0.0, 1.05 + surfWave * 0.45, heightAboveSea)) * smoothstep(-0.35, 0.12, heightAboveSea);
  float surfAlpha = surfBand * smoothstep(0.32, 0.76, surfNoise + 0.15) * 0.82;
  vec3 surfColor = vec3(1.08, 0.82, 0.64);
  litColor = mix(litColor, surfColor, surfAlpha);

  // Realistic golden-hour aerial perspective matched to sunset sky dome
  float dist = length(cameraPosition - vWorldPos);
  vec3 viewDir = normalize(vWorldPos - cameraPosition);
  vec2 horizView = normalize(viewDir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(L.xz + vec2(1e-5, 0.0));
  float sunAzimuth = 0.5 + 0.5 * dot(horizView, sunHoriz);

  float distHaze = smoothstep(38.0, 165.0, dist);
  float lowMist = 1.0 - smoothstep(0.0, 14.5, heightAboveSea);

  vec3 coolHaze = vec3(0.42, 0.34, 0.48);
  vec3 warmHaze = vec3(1.26, 0.64, 0.36);
  vec3 hazeCol = mix(coolHaze, warmHaze, clamp(pow(sunAzimuth, 1.25) * 0.78 + lowMist * 0.25, 0.0, 1.0));

  float hazeFactor = clamp(distHaze * uHazeStrength + lowMist * 0.18, 0.0, 0.84);
  vec3 finalCol = mix(litColor, hazeCol, hazeFactor);

  gl_FragColor = vec4(acesFilm(finalCol * 0.96), 1.0);
}
`;

// ---------------------------------------------------------------------------
// Procedural Textures: Wide-Plank Teak Deck, Stratified Cliff Rock, Linen
// ---------------------------------------------------------------------------

interface PBRTextureTriplet {
  readonly map: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
}

// 10 realistic 6-inch architectural teak boards per 1.80-unit tile -> 0.18 units per board
const TEAK_PLANK_COUNT = 10;
const TEAK_PLANK_WIDTH = 0.18;
const TEAK_TILE_WORLD_X = TEAK_PLANK_COUNT * TEAK_PLANK_WIDTH; // 1.80 world units
const TEAK_TILE_WORLD_Z = 3.6; // ~12ft architectural board length between butt joints

function createTeakDeckTextures(
  spanX: number,
  spanZ: number,
  offsetX = 0,
): PBRTextureTriplet {
  const size = 1024;
  const rand = mulberry32(41907);

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (aCtx && rCtx && bCtx) {
    // Deep recessed dark shadow-gap drainage seam base (~8mm gap)
    aCtx.fillStyle = "#140e09";
    aCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = "#f2f2f2";
    rCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#0c0c0c";
    bCtx.fillRect(0, 0, size, size);

    const plankW = size / TEAK_PLANK_COUNT; // 102.4px per wide board
    const gapW = 5; // ~8.8mm crisp shadow gap

    for (let i = 0; i < TEAK_PLANK_COUNT; i++) {
      const px = i * plankW + gapW * 0.5;
      const pw = plankW - gapW;

      // Rich weathered honey-teak & sun-warmed cedar plank variation
      const silverMix = rand() * 0.20;
      const warmShift = (rand() - 0.5) * 26;
      const baseR = Math.round(166 + warmShift - silverMix * 18);
      const baseG = Math.round(124 + warmShift * 0.78 - silverMix * 8);
      const baseB = Math.round(82 + warmShift * 0.55 + silverMix * 16);

      aCtx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      aCtx.fillRect(px, 0, pw, size);

      const baseRough = Math.round(158 + (rand() - 0.5) * 30);
      rCtx.fillStyle = `rgb(${baseRough}, ${baseRough}, ${baseRough})`;
      rCtx.fillRect(px, 0, pw, size);

      const baseBump = Math.round(204 + (rand() - 0.5) * 14);
      bCtx.fillStyle = `rgb(${baseBump}, ${baseBump}, ${baseBump})`;
      bCtx.fillRect(px, 0, pw, size);

      // Subtle architectural eased-edge chamfer bevels along left & right board edges
      const bevelGrad = aCtx.createLinearGradient(px, 0, px + pw, 0);
      bevelGrad.addColorStop(0.0, "rgba(22, 13, 7, 0.38)");
      bevelGrad.addColorStop(0.055, "rgba(22, 13, 7, 0.0)");
      bevelGrad.addColorStop(0.945, "rgba(22, 13, 7, 0.0)");
      bevelGrad.addColorStop(1.0, "rgba(22, 13, 7, 0.38)");
      aCtx.fillStyle = bevelGrad;
      aCtx.fillRect(px, 0, pw, size);

      const bumpBevel = bCtx.createLinearGradient(px, 0, px + pw, 0);
      bumpBevel.addColorStop(0.0, "rgba(40, 40, 40, 0.72)");
      bumpBevel.addColorStop(0.06, "rgba(255, 255, 255, 0.08)");
      bumpBevel.addColorStop(0.94, "rgba(255, 255, 255, 0.08)");
      bumpBevel.addColorStop(1.0, "rgba(40, 40, 40, 0.72)");
      bCtx.fillStyle = bumpBevel;
      bCtx.fillRect(px, 0, pw, size);

      // Rich longitudinal honey-teak wood grain fibers & subtle cathedral arcs
      const fiberCount = 68;
      for (let f = 0; f < fiberCount; f++) {
        const fx = px + 3 + rand() * (pw - 6);
        const dark = rand() > 0.36;
        const alpha = 0.055 + rand() * 0.145;
        aCtx.strokeStyle = dark
          ? `rgba(62, 38, 20, ${alpha.toFixed(3)})`
          : `rgba(220, 194, 158, ${(alpha * 0.74).toFixed(3)})`;
        aCtx.lineWidth = 0.8 + rand() * 1.8;
        aCtx.beginPath();
        aCtx.moveTo(fx, 0);
        const sway1 = (rand() - 0.5) * 5.2;
        const sway2 = (rand() - 0.5) * 5.2;
        aCtx.bezierCurveTo(
          fx + sway1,
          size * 0.33,
          fx + sway2,
          size * 0.66,
          fx,
          size,
        );
        aCtx.stroke();

        // Matching fine bump & roughness streaks so grazing sunset light reveals grain
        bCtx.strokeStyle = dark
          ? `rgba(130, 130, 130, ${(alpha * 0.92).toFixed(3)})`
          : `rgba(236, 236, 236, ${(alpha * 0.72).toFixed(3)})`;
        bCtx.lineWidth = 1.1;
        bCtx.beginPath();
        bCtx.moveTo(fx, 0);
        bCtx.lineTo(fx, size);
        bCtx.stroke();

        rCtx.strokeStyle = dark
          ? `rgba(210, 210, 210, ${(alpha * 0.88).toFixed(3)})`
          : `rgba(136, 136, 136, ${(alpha * 0.78).toFixed(3)})`;
        rCtx.lineWidth = 1.3;
        rCtx.beginPath();
        rCtx.moveTo(fx, 0);
        rCtx.lineTo(fx, size);
        rCtx.stroke();
      }

      // Staggered horizontal architectural butt joint
      const jointY = Math.round(((i * 383 + 170) % (size - 140)) + 70);
      aCtx.fillStyle = "rgba(18, 11, 7, 0.82)";
      aCtx.fillRect(px, jointY, pw, 3.0);
      bCtx.fillStyle = "#161616";
      bCtx.fillRect(px, jointY, pw, 3.0);
      rCtx.fillStyle = "#ececec";
      rCtx.fillRect(px, jointY, pw, 3.0);

      // Subtle darker end-grain tone on one side of the butt joint for board realism
      aCtx.fillStyle = "rgba(42, 26, 14, 0.08)";
      aCtx.fillRect(px, jointY + 3, pw, size - (jointY + 3));

      // Teak wood-bung plug fasteners near butt joint
      for (const offsetY of [-13, 16]) {
        for (const offsetX of [pw * 0.25, pw * 0.75]) {
          aCtx.fillStyle = "rgba(78, 52, 32, 0.52)";
          aCtx.beginPath();
          aCtx.arc(px + offsetX, jointY + offsetY, 2.8, 0, Math.PI * 2);
          aCtx.fill();
        }
      }
    }
  }

  const repeatX = spanX / TEAK_TILE_WORLD_X;
  const repeatY = spanZ / TEAK_TILE_WORLD_Z;

  const configureTex = (
    canvas: HTMLCanvasElement,
    isSRGB: boolean,
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isSRGB) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
    tex.offset.set(offsetX, 0);
    tex.anisotropy = 8;
    return tex;
  };

  return {
    map: configureTex(albedoCanvas, true),
    roughnessMap: configureTex(roughCanvas, false),
    bumpMap: configureTex(bumpCanvas, false),
  };
}

function createRockStrataTextures(): PBRTextureTriplet {
  const size = 512;
  const rand = mulberry32(55109);

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  if (aCtx && rCtx && bCtx) {
    aCtx.fillStyle = "#8a7866";
    aCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = "#d8d8d8";
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    // Layered horizontal sedimentary sandstone & granite strata bands
    for (let y = 0; y < size; y += 2) {
      const bandWave =
        Math.sin(y * 0.055) * 0.5 +
        Math.sin(y * 0.14 + 1.3) * 0.35 +
        (rand() - 0.5) * 0.35;
      const lum = Math.round(136 + bandWave * 36);
      const r = Math.min(255, Math.max(45, lum + 18));
      const g = Math.min(255, Math.max(42, lum + 2));
      const b = Math.min(255, Math.max(38, lum - 14));
      aCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      aCtx.fillRect(0, y, size, 2.5);

      const bumpV = Math.min(255, Math.max(20, Math.round(128 + bandWave * 70)));
      bCtx.fillStyle = `rgb(${bumpV}, ${bumpV}, ${bumpV})`;
      bCtx.fillRect(0, y, size, 2.5);
    }

    // Crisp horizontal sedimentary bedding fissures
    for (let i = 0; i < 42; i++) {
      const fy = rand() * size;
      const alpha = 0.20 + rand() * 0.38;
      aCtx.strokeStyle = `rgba(34, 28, 24, ${alpha.toFixed(2)})`;
      aCtx.lineWidth = 1.0 + rand() * 2.4;
      aCtx.beginPath();
      aCtx.moveTo(0, fy);
      aCtx.bezierCurveTo(
        size * 0.33,
        fy + (rand() - 0.5) * 14,
        size * 0.66,
        fy + (rand() - 0.5) * 14,
        size,
        fy,
      );
      aCtx.stroke();

      bCtx.strokeStyle = `rgba(22, 22, 22, ${(alpha * 1.15).toFixed(2)})`;
      bCtx.lineWidth = 1.6 + rand() * 2.2;
      bCtx.stroke();
    }

    // Fine mineral grain speckles & vertical fracture cracks
    for (let s = 0; s < 1400; s++) {
      const sx = rand() * size;
      const sy = rand() * size;
      const dark = rand() > 0.45;
      aCtx.fillStyle = dark ? "rgba(42, 34, 28, 0.22)" : "rgba(218, 198, 174, 0.18)";
      aCtx.fillRect(sx, sy, 1.5 + rand() * 3.0, 1.5 + rand() * 2.5);

      const rVal = dark ? 230 : 185;
      rCtx.fillStyle = `rgba(${rVal}, ${rVal}, ${rVal}, 0.25)`;
      rCtx.fillRect(sx, sy, 2.5, 2.5);
    }
  }

  const setup = (canvas: HTMLCanvasElement, isSRGB: boolean): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 12);
    tex.anisotropy = 4;
    return tex;
  };

  return {
    map: setup(albedoCanvas, true),
    roughnessMap: setup(roughCanvas, false),
    bumpMap: setup(bumpCanvas, false),
  };
}

function createLinenWeaveTexture(): THREE.CanvasTexture {
  const size = 256;
  const rand = mulberry32(98123);
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.fillStyle = "#ddd3c3";
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 3) {
      const shade = 212 + Math.round((rand() - 0.5) * 16);
      ctx.fillStyle = `rgba(${shade}, ${shade - 10}, ${shade - 24}, 0.45)`;
      ctx.fillRect(0, y, size, 1.5);
    }
    for (let x = 0; x < size; x += 3) {
      const shade = 205 + Math.round((rand() - 0.5) * 18);
      ctx.fillStyle = `rgba(${shade}, ${shade - 11}, ${shade - 25}, 0.35)`;
      ctx.fillRect(x, 0, 1.5, size);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

// ---------------------------------------------------------------------------
// Architectural Wide-Plank Teak Deck, Cable Railing, Furniture & Planters
// ---------------------------------------------------------------------------

function buildTeakDeckAndRailing(
  parent: THREE.Group,
  reg: DisposableRegistry,
): void {
  const deckGroup = new THREE.Group();
  deckGroup.name = "TeakOceanDeck";

  // Main west deck: x in [-17.5, -5.4] (width 12.1), z in [-11.0, +11.0] (depth 22.0)
  const mainW = 12.1;
  const mainD = 22.0;
  const mainCenterX = -11.45;
  const deckThickness = 0.16;

  const mainTeakTex = createTeakDeckTextures(mainW, mainD, 0);
  reg.trackTex(mainTeakTex.map);
  reg.trackTex(mainTeakTex.roughnessMap);
  reg.trackTex(mainTeakTex.bumpMap);

  const mainDeckMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: mainTeakTex.map,
      roughnessMap: mainTeakTex.roughnessMap,
      bumpMap: mainTeakTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.80,
      metalness: 0.02,
    }),
  );

  const mainDeckGeo = reg.trackGeo(new THREE.BoxGeometry(mainW, deckThickness, mainD));
  const mainDeckMesh = new THREE.Mesh(mainDeckGeo, mainDeckMat);
  mainDeckMesh.position.set(mainCenterX, DECK_TOP_Y - deckThickness * 0.5, 0);
  mainDeckMesh.receiveShadow = true;
  deckGroup.add(mainDeckMesh);

  // Back/North wrap-around deck: x in [-5.4, +6.2] (width 11.6), z in [-11.0, -5.4] (depth 5.6)
  // Seamless plank alignment across x = -5.4 with identical 0.18-unit board width
  const wrapW = 11.6;
  const wrapD = 5.6;
  const wrapCenterX = 0.4;
  const wrapCenterZ = -8.2;
  const seamOffsetX = (mainW / TEAK_TILE_WORLD_X) % 1;

  const wrapTeakTex = createTeakDeckTextures(wrapW, wrapD, seamOffsetX);
  reg.trackTex(wrapTeakTex.map);
  reg.trackTex(wrapTeakTex.roughnessMap);
  reg.trackTex(wrapTeakTex.bumpMap);

  const wrapDeckMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: wrapTeakTex.map,
      roughnessMap: wrapTeakTex.roughnessMap,
      bumpMap: wrapTeakTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.80,
      metalness: 0.02,
    }),
  );

  const wrapDeckGeo = reg.trackGeo(new THREE.BoxGeometry(wrapW, deckThickness, wrapD));
  const wrapDeckMesh = new THREE.Mesh(wrapDeckGeo, wrapDeckMat);
  wrapDeckMesh.position.set(wrapCenterX, DECK_TOP_Y - deckThickness * 0.5, wrapCenterZ);
  wrapDeckMesh.receiveShadow = true;
  deckGroup.add(wrapDeckMesh);

  const darkCedarMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x452d1d,
      roughness: 0.76,
      metalness: 0.03,
    }),
  );

  const oiledTeakRailMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x94673d,
      roughness: 0.50,
      metalness: 0.04,
    }),
  );

  const darkBronzeMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c2825,
      roughness: 0.44,
      metalness: 0.72,
    }),
  );

  const stainlessCableMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8cfd6,
      roughness: 0.26,
      metalness: 0.88,
    }),
  );

  // Slim architectural dark-bronze threshold strips along studio edges
  const westThresholdGeo = reg.trackGeo(new THREE.BoxGeometry(0.08, 0.016, 16.4));
  const westThreshold = new THREE.Mesh(westThresholdGeo, darkBronzeMat);
  westThreshold.position.set(-5.42, DECK_TOP_Y + 0.004, 2.8);
  westThreshold.receiveShadow = true;
  deckGroup.add(westThreshold);

  const northThresholdGeo = reg.trackGeo(new THREE.BoxGeometry(11.6, 0.016, 0.08));
  const northThreshold = new THREE.Mesh(northThresholdGeo, darkBronzeMat);
  northThreshold.position.set(0.4, DECK_TOP_Y + 0.004, -5.42);
  northThreshold.receiveShadow = true;
  deckGroup.add(northThreshold);

  // Structural dark-cedar perimeter fascia beams
  const fasciaH = 0.38;
  const fasciaY = DECK_TOP_Y - fasciaH * 0.5 - 0.01;

  // West fascia (x = -17.56, z in [-11.1, +11.1])
  const westFasciaGeo = reg.trackGeo(new THREE.BoxGeometry(0.18, fasciaH, 22.24));
  const westFascia = new THREE.Mesh(westFasciaGeo, darkCedarMat);
  westFascia.position.set(-17.56, fasciaY, 0);
  westFascia.castShadow = true;
  westFascia.receiveShadow = true;
  deckGroup.add(westFascia);

  // South fascia (z = +11.06, x in [-17.56, -5.36])
  const southFasciaGeo = reg.trackGeo(new THREE.BoxGeometry(12.24, fasciaH, 0.18));
  const southFascia = new THREE.Mesh(southFasciaGeo, darkCedarMat);
  southFascia.position.set(-11.46, fasciaY, 11.06);
  southFascia.castShadow = true;
  southFascia.receiveShadow = true;
  deckGroup.add(southFascia);

  // North fascia running full length from x = -17.56 to x = +6.26 (span 23.84)
  const northFasciaGeo = reg.trackGeo(new THREE.BoxGeometry(23.86, fasciaH, 0.18));
  const northFascia = new THREE.Mesh(northFasciaGeo, darkCedarMat);
  northFascia.position.set(-5.65, fasciaY, -11.06);
  northFascia.castShadow = true;
  northFascia.receiveShadow = true;
  deckGroup.add(northFascia);

  // East fascia of north wrap-around (x = +6.26, z in [-11.1, -5.36])
  const eastWrapFasciaGeo = reg.trackGeo(new THREE.BoxGeometry(0.18, fasciaH, 5.76));
  const eastWrapFascia = new THREE.Mesh(eastWrapFasciaGeo, darkCedarMat);
  eastWrapFascia.position.set(6.26, fasciaY, -8.2);
  eastWrapFascia.castShadow = true;
  eastWrapFascia.receiveShadow = true;
  deckGroup.add(eastWrapFascia);

  // Under-deck structural support posts descending into the coastal bluff below
  const postHeight = 5.6;
  const supportPostGeo = reg.trackGeo(new THREE.BoxGeometry(0.26, postHeight, 0.26));
  const postBracketGeo = reg.trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.32));

  const supportCoords: ReadonlyArray<readonly [number, number]> = [
    [-17.0, -9.8],
    [-17.0, -4.9],
    [-17.0, 0.0],
    [-17.0, 4.9],
    [-17.0, 9.8],
    [-12.2, -9.8],
    [-12.2, 9.8],
    [-6.2, -9.8],
    [0.0, -9.8],
    [5.6, -9.8],
  ];

  for (const [px, pz] of supportCoords) {
    const post = new THREE.Mesh(supportPostGeo, darkCedarMat);
    post.position.set(px, DECK_TOP_Y - 0.24 - postHeight * 0.5, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    deckGroup.add(post);

    const bracket = new THREE.Mesh(postBracketGeo, darkBronzeMat);
    bracket.position.set(px, DECK_TOP_Y - 0.26, pz);
    deckGroup.add(bracket);
  }

  // Horizontal structural tie-beam linking the west cliffside posts
  const tieBeamGeo = reg.trackGeo(new THREE.BoxGeometry(0.18, 0.24, 20.0));
  const tieBeam = new THREE.Mesh(tieBeamGeo, darkCedarMat);
  tieBeam.position.set(-17.0, DECK_TOP_Y - 1.38, 0);
  deckGroup.add(tieBeam);

  // Sleek Stainless-Cable & Dark-Bronze Coastal Railing
  // Ocean-facing edges: x = -17.2, z = -10.8 (full wrap), z = +10.8, and east wrap x = +6.0
  const railH = 1.04;
  const stanchionH = railH - 0.03;
  const stanchionGeo = reg.trackGeo(new THREE.BoxGeometry(0.044, stanchionH, 0.044));
  const basePlateGeo = reg.trackGeo(new THREE.BoxGeometry(0.11, 0.014, 0.11));

  const addStanchion = (x: number, z: number): void => {
    const post = new THREE.Mesh(stanchionGeo, darkBronzeMat);
    post.position.set(x, DECK_TOP_Y + stanchionH * 0.5, z);
    post.castShadow = true;
    deckGroup.add(post);

    const plate = new THREE.Mesh(basePlateGeo, darkBronzeMat);
    plate.position.set(x, DECK_TOP_Y + 0.007, z);
    deckGroup.add(plate);
  };

  // West railing stanchions (x = -17.2, z in [-10.8, +10.8])
  const westZStops = [-10.8, -7.2, -3.6, 0, 3.6, 7.2, 10.8] as const;
  for (const z of westZStops) {
    addStanchion(-17.2, z);
  }

  // South railing stanchions (z = +10.8, x from -14.3 to -5.6)
  const southXStops = [-14.3, -11.4, -8.5, -5.6] as const;
  for (const x of southXStops) {
    addStanchion(x, 10.8);
  }

  // North railing stanchions (z = -10.8, x from -14.3 all the way to +6.0)
  const northXStops = [-14.3, -11.4, -8.5, -5.6, -2.7, 0.2, 3.1, 6.0] as const;
  for (const x of northXStops) {
    addStanchion(x, -10.8);
  }

  // East wrap-around end stanchions (x = +6.0)
  addStanchion(6.0, -8.2);
  addStanchion(6.0, -5.6);

  // Warm oiled teak top handrails
  const railTopY = DECK_TOP_Y + railH;

  const westHandrailGeo = reg.trackGeo(new THREE.BoxGeometry(0.11, 0.046, 21.72));
  const westHandrail = new THREE.Mesh(westHandrailGeo, oiledTeakRailMat);
  westHandrail.position.set(-17.2, railTopY, 0);
  westHandrail.castShadow = true;
  westHandrail.receiveShadow = true;
  deckGroup.add(westHandrail);

  const southSpanLen = 11.66; // from x = -17.2 to -5.54
  const southHandrailGeo = reg.trackGeo(new THREE.BoxGeometry(southSpanLen, 0.046, 0.11));
  const southHandrail = new THREE.Mesh(southHandrailGeo, oiledTeakRailMat);
  southHandrail.position.set(-11.37, railTopY, 10.8);
  southHandrail.castShadow = true;
  southHandrail.receiveShadow = true;
  deckGroup.add(southHandrail);

  const northSpanLen = 23.32; // from x = -17.2 to +6.12
  const northHandrailGeo = reg.trackGeo(new THREE.BoxGeometry(northSpanLen, 0.046, 0.11));
  const northHandrail = new THREE.Mesh(northHandrailGeo, oiledTeakRailMat);
  northHandrail.position.set(-5.6, railTopY, -10.8);
  northHandrail.castShadow = true;
  northHandrail.receiveShadow = true;
  deckGroup.add(northHandrail);

  const eastWrapHandrailGeo = reg.trackGeo(new THREE.BoxGeometry(0.11, 0.046, 5.32));
  const eastWrapHandrail = new THREE.Mesh(eastWrapHandrailGeo, oiledTeakRailMat);
  eastWrapHandrail.position.set(6.0, railTopY, -8.2);
  eastWrapHandrail.castShadow = true;
  eastWrapHandrail.receiveShadow = true;
  deckGroup.add(eastWrapHandrail);

  // Fine horizontal tensioned stainless steel cables (7 tiers)
  const cableCount = 7;
  const cableRadius = 0.0045;

  const westCableGeo = reg.trackGeo(
    new THREE.CylinderGeometry(cableRadius, cableRadius, 21.6, 6),
  );
  westCableGeo.rotateX(Math.PI * 0.5);

  const southCableGeo = reg.trackGeo(
    new THREE.CylinderGeometry(cableRadius, cableRadius, 11.6, 6),
  );
  southCableGeo.rotateZ(Math.PI * 0.5);

  const northCableGeo = reg.trackGeo(
    new THREE.CylinderGeometry(cableRadius, cableRadius, 23.2, 6),
  );
  northCableGeo.rotateZ(Math.PI * 0.5);

  const eastWrapCableGeo = reg.trackGeo(
    new THREE.CylinderGeometry(cableRadius, cableRadius, 5.2, 6),
  );
  eastWrapCableGeo.rotateX(Math.PI * 0.5);

  for (let i = 0; i < cableCount; i++) {
    const t = i / (cableCount - 1);
    const cy = DECK_TOP_Y + 0.14 + t * (railH - 0.25);

    const wCable = new THREE.Mesh(westCableGeo, stainlessCableMat);
    wCable.position.set(-17.2, cy, 0);
    deckGroup.add(wCable);

    const sCable = new THREE.Mesh(southCableGeo, stainlessCableMat);
    sCable.position.set(-11.4, cy, 10.8);
    deckGroup.add(sCable);

    const nCable = new THREE.Mesh(northCableGeo, stainlessCableMat);
    nCable.position.set(-5.6, cy, -10.8);
    deckGroup.add(nCable);

    const eCable = new THREE.Mesh(eastWrapCableGeo, stainlessCableMat);
    eCable.position.set(6.0, cy, -8.2);
    deckGroup.add(eCable);
  }

  parent.add(deckGroup);
}

function buildLoungeChair(
  reg: DisposableRegistry,
  teakMat: THREE.MeshStandardMaterial,
  linenMat: THREE.MeshStandardMaterial,
  pillowMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const chair = new THREE.Group();

  // Chair faces -X in local coordinates (toward the Pacific Ocean sunset)
  const legGeo = reg.trackGeo(new THREE.CylinderGeometry(0.022, 0.017, 0.42, 8));
  const rearLegGeo = reg.trackGeo(new THREE.CylinderGeometry(0.022, 0.017, 0.36, 8));

  for (const zSign of [-1, 1] as const) {
    const frontLeg = new THREE.Mesh(legGeo, teakMat);
    frontLeg.position.set(-0.34, 0.205, zSign * 0.34);
    frontLeg.rotation.z = 0.09;
    frontLeg.castShadow = true;
    chair.add(frontLeg);

    const rearLeg = new THREE.Mesh(rearLegGeo, teakMat);
    rearLeg.position.set(0.34, 0.175, zSign * 0.34);
    rearLeg.rotation.z = -0.14;
    rearLeg.castShadow = true;
    chair.add(rearLeg);
  }

  const sideRailGeo = reg.trackGeo(new THREE.BoxGeometry(0.76, 0.055, 0.042));
  const armPostGeo = reg.trackGeo(new THREE.BoxGeometry(0.036, 0.24, 0.036));
  const armRestGeo = reg.trackGeo(new THREE.BoxGeometry(0.74, 0.034, 0.074));

  for (const zSign of [-1, 1] as const) {
    const rail = new THREE.Mesh(sideRailGeo, teakMat);
    rail.position.set(0.0, 0.35, zSign * 0.34);
    rail.rotation.z = 0.07;
    rail.castShadow = true;
    chair.add(rail);

    const fArmPost = new THREE.Mesh(armPostGeo, teakMat);
    fArmPost.position.set(-0.31, 0.48, zSign * 0.34);
    fArmPost.rotation.z = 0.06;
    chair.add(fArmPost);

    const rArmPost = new THREE.Mesh(armPostGeo, teakMat);
    rArmPost.position.set(0.28, 0.45, zSign * 0.34);
    rArmPost.rotation.z = -0.16;
    chair.add(rArmPost);

    const arm = new THREE.Mesh(armRestGeo, teakMat);
    arm.position.set(-0.02, 0.59, zSign * 0.34);
    arm.rotation.z = 0.06;
    arm.castShadow = true;
    chair.add(arm);
  }

  const backStileGeo = reg.trackGeo(new THREE.BoxGeometry(0.04, 0.56, 0.04));
  for (const zSign of [-1, 1] as const) {
    const stile = new THREE.Mesh(backStileGeo, teakMat);
    stile.position.set(0.39, 0.57, zSign * 0.31);
    stile.rotation.z = -0.30;
    chair.add(stile);
  }

  const backSlatGeo = reg.trackGeo(new THREE.BoxGeometry(0.026, 0.048, 0.62));
  for (let s = 0; s < 3; s++) {
    const slat = new THREE.Mesh(backSlatGeo, teakMat);
    slat.position.set(0.35 + s * 0.048, 0.48 + s * 0.145, 0);
    slat.rotation.z = -0.30;
    chair.add(slat);
  }

  const seatCushionGeo = reg.trackGeo(new THREE.BoxGeometry(0.68, 0.125, 0.63));
  const seatCushion = new THREE.Mesh(seatCushionGeo, linenMat);
  seatCushion.position.set(-0.02, 0.435, 0);
  seatCushion.rotation.z = 0.075;
  seatCushion.castShadow = true;
  seatCushion.receiveShadow = true;
  chair.add(seatCushion);

  const backCushionGeo = reg.trackGeo(new THREE.BoxGeometry(0.135, 0.48, 0.61));
  const backCushion = new THREE.Mesh(backCushionGeo, linenMat);
  backCushion.position.set(0.285, 0.65, 0);
  backCushion.rotation.z = -0.28;
  backCushion.castShadow = true;
  backCushion.receiveShadow = true;
  chair.add(backCushion);

  const pillowGeo = reg.trackGeo(new THREE.BoxGeometry(0.085, 0.21, 0.36));
  const pillow = new THREE.Mesh(pillowGeo, pillowMat);
  pillow.position.set(0.17, 0.555, 0.04);
  pillow.rotation.set(0.04, 0.08, -0.36);
  pillow.castShadow = true;
  chair.add(pillow);

  return chair;
}

function buildCoastalPlanter(
  reg: DisposableRegistry,
  potMat: THREE.MeshStandardMaterial,
  soilMat: THREE.MeshStandardMaterial,
  agaveMat: THREE.MeshStandardMaterial,
  agaveTipMat: THREE.MeshStandardMaterial,
  grassMat: THREE.MeshStandardMaterial,
  seed: number,
): THREE.Group {
  const rand = mulberry32(seed);
  const planter = new THREE.Group();

  const potProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.34, 0.0),
    new THREE.Vector2(0.46, 0.10),
    new THREE.Vector2(0.54, 0.26),
    new THREE.Vector2(0.56, 0.40),
    new THREE.Vector2(0.53, 0.46),
    new THREE.Vector2(0.47, 0.46),
    new THREE.Vector2(0.45, 0.38),
  ];
  const potGeo = reg.trackGeo(new THREE.LatheGeometry(potProfile, 28));
  const potMesh = new THREE.Mesh(potGeo, potMat);
  potMesh.castShadow = true;
  potMesh.receiveShadow = true;
  planter.add(potMesh);

  const soilGeo = reg.trackGeo(new THREE.CylinderGeometry(0.46, 0.44, 0.06, 24));
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.position.y = 0.39;
  soilMesh.receiveShadow = true;
  planter.add(soilMesh);

  const agaveGroup = new THREE.Group();
  agaveGroup.position.set(-0.04, 0.41, 0.02);

  const leafShape = new THREE.Shape();
  leafShape.moveTo(-0.055, 0);
  leafShape.quadraticCurveTo(-0.068, 0.22, -0.022, 0.46);
  leafShape.lineTo(0, 0.56);
  leafShape.lineTo(0.022, 0.46);
  leafShape.quadraticCurveTo(0.068, 0.22, 0.055, 0);
  leafShape.closePath();

  const leafGeo = reg.trackGeo(
    new THREE.ExtrudeGeometry(leafShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.007,
      bevelSegments: 2,
      curveSegments: 8,
    }),
  );

  const leafPos = leafGeo.getAttribute("position");
  if (leafPos) {
    for (let i = 0; i < leafPos.count; i++) {
      const y = leafPos.getY(i);
      const z = leafPos.getZ(i);
      const bend = y * y * 0.42;
      leafPos.setZ(i, z + bend);
    }
    leafPos.needsUpdate = true;
    leafGeo.computeVertexNormals();
  }

  const goldenAngle = 2.3999632;
  const leafCount = 24;
  for (let i = 0; i < leafCount; i++) {
    const t = i / (leafCount - 1);
    const angle = i * goldenAngle + rand() * 0.14;
    const tilt = 0.22 + t * 0.94 + (rand() - 0.5) * 0.06;
    const scale = 0.58 + t * 0.56 + (rand() - 0.5) * 0.08;

    const leafHolder = new THREE.Group();
    leafHolder.rotation.y = angle;
    const leafMesh = new THREE.Mesh(leafGeo, i < 6 ? agaveTipMat : agaveMat);
    leafMesh.rotation.x = tilt;
    leafMesh.scale.set(scale, scale, scale);
    leafMesh.castShadow = true;
    leafMesh.receiveShadow = true;
    leafHolder.add(leafMesh);
    agaveGroup.add(leafHolder);
  }
  planter.add(agaveGroup);

  const bladeGeo = reg.trackGeo(new THREE.ConeGeometry(0.011, 0.54, 4, 4));
  bladeGeo.translate(0, 0.27, 0);
  const bladePos = bladeGeo.getAttribute("position");
  if (bladePos) {
    for (let i = 0; i < bladePos.count; i++) {
      const y = bladePos.getY(i);
      const z = bladePos.getZ(i);
      bladePos.setZ(i, z + y * y * 0.65);
    }
    bladePos.needsUpdate = true;
    bladeGeo.computeVertexNormals();
  }

  const grassClusterCenters: ReadonlyArray<readonly [number, number]> = [
    [0.24, -0.14],
    [0.20, 0.18],
    [-0.24, 0.20],
  ];

  for (const [gx, gz] of grassClusterCenters) {
    for (let b = 0; b < 9; b++) {
      const blade = new THREE.Mesh(bladeGeo, grassMat);
      blade.position.set(
        gx + (rand() - 0.5) * 0.08,
        0.41,
        gz + (rand() - 0.5) * 0.08,
      );
      blade.rotation.y = rand() * Math.PI * 2;
      blade.rotation.x = 0.18 + rand() * 0.35;
      const bScale = 0.72 + rand() * 0.52;
      blade.scale.set(1, bScale, 1);
      planter.add(blade);
    }
  }

  return planter;
}

function buildTerraceFurniture(
  parent: THREE.Group,
  reg: DisposableRegistry,
): void {
  const furnitureGroup = new THREE.Group();
  furnitureGroup.name = "TerraceFurniture";

  const linenTex = reg.trackTex(createLinenWeaveTexture());

  const furnitureTeakMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8a5e3b,
      roughness: 0.56,
      metalness: 0.03,
    }),
  );

  const oatmealLinenMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: linenTex,
      color: 0xebe3d5,
      roughness: 0.90,
      metalness: 0.0,
    }),
  );

  const terracottaPillowMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb67154,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  const sagePillowMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x7b8d80,
      roughness: 0.88,
      metalness: 0.0,
    }),
  );

  // Two sleek mid-century teak & oatmeal-linen outdoor lounge chairs facing the Pacific sunset
  const northChair = buildLoungeChair(
    reg,
    furnitureTeakMat,
    oatmealLinenMat,
    terracottaPillowMat,
  );
  northChair.position.set(-12.2, DECK_TOP_Y, -2.3);
  northChair.rotation.y = -0.22;
  furnitureGroup.add(northChair);

  const southChair = buildLoungeChair(
    reg,
    furnitureTeakMat,
    oatmealLinenMat,
    sagePillowMat,
  );
  southChair.position.set(-12.5, DECK_TOP_Y, 1.9);
  southChair.rotation.y = 0.24;
  furnitureGroup.add(southChair);

  // Low round teak side table between the two lounge chairs
  const tableGroup = new THREE.Group();
  tableGroup.position.set(-12.3, DECK_TOP_Y, -0.2);

  const tableTopGeo = reg.trackGeo(new THREE.CylinderGeometry(0.35, 0.34, 0.036, 28));
  const tableTop = new THREE.Mesh(tableTopGeo, furnitureTeakMat);
  tableTop.position.y = 0.48;
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  tableGroup.add(tableTop);

  const tableLegGeo = reg.trackGeo(new THREE.CylinderGeometry(0.018, 0.014, 0.48, 8));
  for (let i = 0; i < 3; i++) {
    const angle = (i / 3) * Math.PI * 2 + 0.4;
    const leg = new THREE.Mesh(tableLegGeo, furnitureTeakMat);
    leg.position.set(Math.cos(angle) * 0.21, 0.235, Math.sin(angle) * 0.21);
    leg.rotation.z = -Math.cos(angle) * 0.14;
    leg.rotation.x = Math.sin(angle) * 0.14;
    leg.castShadow = true;
    tableGroup.add(leg);
  }

  const mugMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd8cfc2,
      roughness: 0.45,
      metalness: 0.04,
    }),
  );
  const mugGeo = reg.trackGeo(new THREE.CylinderGeometry(0.044, 0.04, 0.095, 16));
  const mug = new THREE.Mesh(mugGeo, mugMat);
  mug.position.set(-0.08, 0.545, 0.06);
  mug.castShadow = true;
  tableGroup.add(mug);

  furnitureGroup.add(tableGroup);

  // Sculptural low concrete/terracotta coastal agave planters near railing corners
  const concretePotMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb9a38e,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const terracottaPotMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb57a5b,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const soilMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3129,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );
  const agaveMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x527a6f,
      roughness: 0.54,
      metalness: 0.04,
    }),
  );
  const agaveTipMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6c9488,
      roughness: 0.50,
      metalness: 0.04,
    }),
  );
  const coastalGrassMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8e9969,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );

  const northPlanter = buildCoastalPlanter(
    reg,
    concretePotMat,
    soilMat,
    agaveMat,
    agaveTipMat,
    coastalGrassMat,
    7011,
  );
  northPlanter.position.set(-15.9, DECK_TOP_Y, -8.2);
  furnitureGroup.add(northPlanter);

  const southPlanter = buildCoastalPlanter(
    reg,
    terracottaPotMat,
    soilMat,
    agaveMat,
    agaveTipMat,
    coastalGrassMat,
    9043,
  );
  southPlanter.position.set(-15.9, DECK_TOP_Y, 7.9);
  southPlanter.rotation.y = 1.7;
  furnitureGroup.add(southPlanter);

  const wrapPlanter = buildCoastalPlanter(
    reg,
    concretePotMat,
    soilMat,
    agaveMat,
    agaveTipMat,
    coastalGrassMat,
    5129,
  );
  wrapPlanter.position.set(-1.2, DECK_TOP_Y, -9.4);
  wrapPlanter.rotation.y = 2.8;
  wrapPlanter.scale.setScalar(0.92);
  furnitureGroup.add(wrapPlanter);

  parent.add(furnitureGroup);
}

// ---------------------------------------------------------------------------
// 4. Detailed Big Sur / Channel Islands Geography:
//    Stratified Cliff Bluff, Basalt Sea Boulders, Islands & Craggy Sea Stacks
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

// Multi-octave ridged multifractal noise for sharp coastal mountain spines & sea cliffs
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

interface IslandUniformTracker {
  readonly uTime: { value: number };
}

function buildCoastalBluffAndIslands(
  parent: THREE.Group,
  reg: DisposableRegistry,
  sunDir: THREE.Vector3,
): IslandUniformTracker[] {
  const terrainGroup = new THREE.Group();
  terrainGroup.name = "CaliforniaCoastalGeography";
  const islandUniforms: IslandUniformTracker[] = [];

  // -------------------------------------------------------------------------
  // A) High-Subdivision Stratified Sandstone/Granite Foreground Cliff Bluff
  //    x in [-15.5, -28.5], z in [-34, +34]
  // -------------------------------------------------------------------------
  const bluffW = 13.0;
  const bluffD = 68.0;
  const segX = 64;
  const segZ = 96;
  const bluffGeo = reg.trackGeo(new THREE.PlaneGeometry(bluffW, bluffD, segX, segZ));
  bluffGeo.rotateX(-Math.PI * 0.5);

  const pos = bluffGeo.getAttribute("position");
  const colorArray = new Float32Array((pos ? pos.count : 0) * 3);

  const warmSandstone = new THREE.Color(0xb49576);
  const weatheredGranite = new THREE.Color(0x74665b);
  const darkStrata = new THREE.Color(0x4b423b);
  const wetIntertidal = new THREE.Color(0x282422);
  const goldenGrass = new THREE.Color(0x9a8952);
  const coastalChaparral = new THREE.Color(0x525e42);
  const tmpColor = new THREE.Color();

  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = -22.0 + lx; // spans [-28.5, -15.5]
      const wz = lz;

      // Normalized seaward drop: 0 at deck underside (-15.5), 1 at surf toe (-28.5)
      const dropT = THREE.MathUtils.clamp((-15.5 - wx) / 12.6, 0, 1);

      // Stepped Big Sur sandstone terraces + tectonic strata ledges + erosion gullies
      const baseDrop = -2.42 - Math.pow(dropT, 1.24) * 5.25;
      const strataPhase =
        dropT * 19.0 +
        fbmRock(wx * 0.22, wz * 0.22, 4) * 3.8 +
        Math.sin(wz * 0.14) * 1.2;
      const strataLedge = Math.sin(strataPhase) * 0.28 + Math.sin(strataPhase * 2.0) * 0.08;
      const ridgeCrag = (ridgedFbm(wx * 0.28 + 3.7, wz * 0.26 - 2.1, 4) - 0.38) * 1.75;
      const fineFissure = (fbmRock(wx * 0.85, wz * 0.85, 3) - 0.5) * 0.42;
      const headlandPromontory = Math.sin(wz * 0.11 + 0.5) * 0.65 * dropT;

      let wy =
        baseDrop +
        strataLedge * (1.0 - dropT * 0.25) +
        ridgeCrag * (0.30 + dropT * 0.70) +
        fineFissure +
        headlandPromontory;

      // Keep the bluff safely tucked underneath the teak deck slab when under deck footprint
      if (wx > -17.65 && Math.abs(wz) < 11.25) {
        wy = Math.min(wy, DECK_TOP_Y - 0.36);
      }

      pos.setXYZ(i, wx, wy, wz);

      // Rich layered rock strata + golden coastal grass/chaparral cap + dark wet intertidal zone
      const rockMix = fbmRock(wx * 0.52 + 8.4, wz * 0.52 + 1.9, 4);
      const bandMask = 0.5 + 0.5 * Math.sin(wy * 4.2 + rockMix * 3.0);
      tmpColor.copy(weatheredGranite).lerp(warmSandstone, rockMix * 0.72 + bandMask * 0.28);
      tmpColor.lerp(darkStrata, (1.0 - bandMask) * 0.32);

      // Golden coastal grass & sage chaparral capping upper ledges outside deck shadow
      const outsideDeck = THREE.MathUtils.smoothstep(Math.abs(wz), 9.6, 13.5);
      const upperLedge = THREE.MathUtils.smoothstep(wy, -4.3, -2.55);
      const vegBlend = upperLedge * (0.35 + 0.65 * outsideDeck) * THREE.MathUtils.smoothstep(rockMix, 0.34, 0.72);
      const grassVsSage = THREE.MathUtils.smoothstep(fbmRock(wx * 0.4, wz * 0.4, 3), 0.38, 0.68);
      const capCol = tmpColor.clone().copy(coastalChaparral).lerp(goldenGrass, grassVsSage);
      tmpColor.lerp(capCol, vegBlend * 0.68);

      // Dark wet intertidal splash zone near ocean waterline
      const wetMask = 1.0 - THREE.MathUtils.smoothstep(wy, OCEAN_Y - 0.15, OCEAN_Y + 1.25);
      tmpColor.lerp(wetIntertidal, wetMask * 0.86);

      colorArray[i * 3] = tmpColor.r;
      colorArray[i * 3 + 1] = tmpColor.g;
      colorArray[i * 3 + 2] = tmpColor.b;
    }

    pos.needsUpdate = true;
    bluffGeo.setAttribute("color", new THREE.BufferAttribute(colorArray, 3));
    bluffGeo.computeVertexNormals();
  }

  const rockStrataTex = createRockStrataTextures();
  reg.trackTex(rockStrataTex.map);
  reg.trackTex(rockStrataTex.roughnessMap);
  reg.trackTex(rockStrataTex.bumpMap);

  const bluffMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: rockStrataTex.map,
      roughnessMap: rockStrataTex.roughnessMap,
      bumpMap: rockStrataTex.bumpMap,
      bumpScale: 0.08,
      roughness: 0.86,
      metalness: 0.05,
    }),
  );

  const bluffMesh = new THREE.Mesh(bluffGeo, bluffMat);
  bluffMesh.receiveShadow = true;
  bluffMesh.castShadow = true;
  terrainGroup.add(bluffMesh);

  // -------------------------------------------------------------------------
  // B) Dark Basalt Sea Boulders & Nearshore Wave-Carved Rock Outcrops
  // -------------------------------------------------------------------------
  const basaltBoulderMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      map: rockStrataTex.map,
      bumpMap: rockStrataTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.52, // Wet sea-spray sheen catching sunset light
      metalness: 0.08,
    }),
  );

  const boulderSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-22.2, -6.35, -14.2, 2.3, 1.45],
    [-24.0, -6.45, -7.8, 2.6, 1.65],
    [-21.8, -6.25, -1.6, 1.85, 1.15],
    [-25.4, -6.45, 3.8, 2.75, 1.60],
    [-23.2, -6.35, 10.6, 2.2, 1.35],
    [-26.2, -6.50, 17.5, 2.9, 1.75],
    [-27.8, -6.45, -4.5, 1.9, 1.15],
    [-26.6, -6.50, -19.2, 2.4, 1.40],
    // Dramatic nearshore basalt rock outcrops
    [-29.2, -6.15, -13.8, 2.6, 3.45],
    [-31.8, -6.20, 15.6, 2.9, 3.85],
  ];

  const boulderRand = mulberry32(31415);
  for (const [bx, by, bz, rx, ry] of boulderSpecs) {
    const bGeo = reg.trackGeo(new THREE.IcosahedronGeometry(1.0, 3));
    const bPos = bGeo.getAttribute("position");
    if (bPos) {
      for (let i = 0; i < bPos.count; i++) {
        const vx = bPos.getX(i);
        const vy = bPos.getY(i);
        const vz = bPos.getZ(i);
        const ridge = ridgedFbm(vx * 1.5 + bx * 0.2, vz * 1.5 + bz * 0.2, 3);
        const strataStep = Math.sin(vy * 6.5) * 0.06;
        const n = 0.72 + 0.44 * ridge + strataStep;
        // Flatten underside slightly and sharpen upper facets
        const yScale = vy > 0 ? ry * (1.0 + 0.12 * ridge) : ry * 0.75;
        bPos.setXYZ(i, vx * rx * n, vy * yScale * n, vz * rx * (0.82 + boulderRand() * 0.24) * n);
      }
      bPos.needsUpdate = true;
      bGeo.computeVertexNormals();
    }
    const boulder = new THREE.Mesh(bGeo, basaltBoulderMat);
    boulder.position.set(bx, by, bz);
    boulder.rotation.y = boulderRand() * Math.PI * 2;
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    terrainGroup.add(boulder);
  }

  // -------------------------------------------------------------------------
  // C) 4 High-Resolution Coastal Islands (Big Sur / Channel Islands)
  //    with Ridged Spines, Erosion Gullies, Steep Sea Cliffs & Sunset Shader
  // -------------------------------------------------------------------------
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

  const buildDetailedIsland = (
    centerX: number,
    centerZ: number,
    spanX: number,
    spanZ: number,
    peakHeight: number,
    hazeStrength: number,
    seedOffset: number,
    rotationY: number,
  ): THREE.Mesh => {
    const segs = 72;
    const geo = reg.trackGeo(new THREE.PlaneGeometry(spanX, spanZ, segs, segs));
    geo.rotateX(-Math.PI * 0.5);
    const iPos = geo.getAttribute("position");

    if (iPos) {
      for (let i = 0; i < iPos.count; i++) {
        const lx = iPos.getX(i);
        const lz = iPos.getZ(i);
        const nx = lx / (spanX * 0.5); // -1..1
        const nz = lz / (spanZ * 0.5); // -1..1

        // Organic curved island spine with coastal coves and headlands
        const spineCurve = Math.sin(nx * 2.1 + seedOffset) * 0.24 + Math.cos(nx * 3.4 - seedOffset) * 0.08;
        const coveWarp = (fbmRock(nx * 2.2 + seedOffset, nz * 2.2 - seedOffset, 3) - 0.5) * 0.26;
        const radial = Math.sqrt(nx * nx * 0.88 + Math.pow(nz - spineCurve, 2) * 1.18) + coveWarp;

        // Sharp coastal sea cliff step near shoreline (radial ~0.78..0.95)
        const baseMask = THREE.MathUtils.clamp(1.0 - radial, 0, 1);
        const cliffShelf = THREE.MathUtils.smoothstep(baseMask, 0.02, 0.20);
        const mountainRise = Math.pow(baseMask, 1.32);

        // Multi-octave ridged mountain spines + radial erosion gullies
        const spineRidge = ridgedFbm(
          (lx + seedOffset * 23.0) * 0.042,
          (lz - seedOffset * 17.0) * 0.042,
          5,
        );
        const angle = Math.atan2(nz - spineCurve, nx);
        const gullies =
          Math.sin(angle * 11.0 + fbmRock(nx * 3.0 + seedOffset, nz * 3.0, 3) * 4.5) * 0.5 + 0.5;
        const gullyCarve = (1.0 - gullies) * baseMask * (1.0 - baseMask) * 4.2;

        // Stratified cliff ledges
        const crags = fbmRock(lx * 0.12 + 5.3, lz * 0.12 - 3.2, 4);
        const rawElev =
          cliffShelf * (peakHeight * 0.22) +
          mountainRise * peakHeight * (0.48 + spineRidge * 0.82) +
          mountainRise * crags * 3.2 -
          gullyCarve;

        const elevation = OCEAN_Y - 1.65 + rawElev;
        iPos.setY(i, elevation);
      }
      iPos.needsUpdate = true;
      geo.computeVertexNormals();
    }

    const mesh = new THREE.Mesh(geo, createIslandMaterial(hazeStrength));
    mesh.position.set(centerX, 0, centerZ);
    mesh.rotation.y = rotationY;
    return mesh;
  };

  // 1. North-West Main Channel Island (dramatic serrated volcanic ridge framing right of sunset)
  terrainGroup.add(buildDetailedIsland(-92, -58, 66, 78, 24.5, 0.58, 1.2, 0.18));

  // 2. South-West Big Sur Headland Island (terraced coastal cliffs framing left of sunset)
  terrainGroup.add(buildDetailedIsland(-82, 52, 60, 72, 20.5, 0.54, 3.7, -0.24));

  // 3. Far Distant Misty Channel Island (golden-violet horizon silhouette)
  terrainGroup.add(buildDetailedIsland(-142, -32, 54, 62, 16.5, 0.76, 6.4, 0.35));

  // 4. Mid-Distance Craggy Coastal Island (closer detail anchor south-west)
  terrainGroup.add(buildDetailedIsland(-56, 26, 26, 30, 12.2, 0.36, 9.1, -0.12));

  // -------------------------------------------------------------------------
  // D) Craggy Offshore Sea Stack Spires (Big Sur / Morro Rock style pinnacles)
  // -------------------------------------------------------------------------
  const buildSeaStackSpire = (
    cx: number,
    cz: number,
    baseRadius: number,
    height: number,
    hazeStrength: number,
    seed: number,
  ): THREE.Mesh => {
    const geo = reg.trackGeo(
      new THREE.CylinderGeometry(baseRadius * 0.28, baseRadius, height, 24, 18, false),
    );
    geo.translate(0, height * 0.5, 0);
    const sPos = geo.getAttribute("position");

    if (sPos) {
      for (let i = 0; i < sPos.count; i++) {
        const vx = sPos.getX(i);
        const vy = sPos.getY(i);
        const vz = sPos.getZ(i);
        const hT = THREE.MathUtils.clamp(vy / height, 0, 1);
        const ang = Math.atan2(vz, vx);

        // Undercut wave-notch near waterline + angular fractured rock ribs + jagged peak
        const waveNotch = 1.0 - 0.14 * Math.exp(-Math.pow((hT - 0.16) * 7.5, 2));
        const rockRibs =
          0.68 +
          0.55 * ridgedFbm(Math.cos(ang) * 1.8 + seed, Math.sin(ang) * 1.8 + hT * 2.4, 4);
        const strataStep = 1.0 + Math.sin(hT * 16.0 + seed) * 0.07;
        const leanX = Math.sin(seed * 3.1) * hT * baseRadius * 0.25;
        const leanZ = Math.cos(seed * 2.3) * hT * baseRadius * 0.25;

        const rScale = waveNotch * rockRibs * strataStep;
        // Sharpen jagged summit ridge
        const peakJitter = hT > 0.85 ? (ridgedFbm(vx + seed, vz - seed, 3) - 0.3) * height * 0.16 : 0;

        sPos.setXYZ(i, vx * rScale + leanX, vy + peakJitter, vz * rScale + leanZ);
      }
      sPos.needsUpdate = true;
      geo.computeVertexNormals();
    }

    const mesh = new THREE.Mesh(geo, createIslandMaterial(hazeStrength));
    mesh.position.set(cx, OCEAN_Y - 1.2, cz);
    return mesh;
  };

  const seaStacks: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
    [-46, -24, 4.4, 11.8, 0.30, 1.4],
    [-53, -32, 3.2, 8.6, 0.34, 2.9],
    [-64, 17, 3.8, 10.2, 0.40, 4.7],
    [-49, 34, 3.0, 7.8, 0.32, 6.2],
    [-70, -44, 5.0, 13.5, 0.46, 8.1],
  ];

  for (const [sx, sz, radius, height, haze, seed] of seaStacks) {
    terrainGroup.add(buildSeaStackSpire(sx, sz, radius, height, haze, seed));
  }

  parent.add(terrainGroup);
  return islandUniforms;
}

// ---------------------------------------------------------------------------
// Public Entry Point
// ---------------------------------------------------------------------------

export function buildOceanDeck(sunDir: THREE.Vector3): OceanDeckAssembly {
  const reg = createRegistry();
  const group = new THREE.Group();
  group.name = "PacificOceanDeckEnvironment";

  const normalizedSunDir = sunDir.clone().normalize();

  // 1. 360° Physical Rayleigh + Mie Sunset Sky Dome & Blazing Clear Sun Disk
  const skyUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
  };
  const skyGeo = reg.trackGeo(new THREE.SphereGeometry(210, 48, 32));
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
  skyMesh.name = "CoastalSkyDome";
  skyMesh.renderOrder = -10;
  group.add(skyMesh);

  // 2. Wide-Plank Architectural Teak / Cedar Deck + Stainless-Cable & Dark-Bronze Railing
  buildTeakDeckAndRailing(group, reg);

  // 3. Mid-Century Outdoor Lounge Chairs, Side Table & Coastal Agave Planters
  buildTerraceFurniture(group, reg);

  // 4. Detailed Stratified Coastal Cliff Bluff, Basalt Boulders, Islands & Sea Stacks
  const islandUniforms = buildCoastalBluffAndIslands(group, reg, normalizedSunDir);

  // 5. Real-Time Procedural GLSL Sunset Pacific Ocean (x in [-205, -10], z in [-200, +200])
  const oceanUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: normalizedSunDir.clone() },
  };
  const oceanGeo = reg.trackGeo(new THREE.PlaneGeometry(195, 400, 1, 1));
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
  oceanMesh.name = "PacificOceanSurface";
  oceanMesh.position.set(-107.5, OCEAN_Y, 0);
  group.add(oceanMesh);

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
