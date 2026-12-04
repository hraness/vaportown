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
// 1. 360° Procedural Golden-Hour Coastal Sky Dome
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

float fbmCirrus(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.84, 0.54, -0.54, 0.84);
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 2.07 + vec2(11.3, 4.7);
    amp *= 0.5;
  }
  return value;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sunDir = normalize(uSunDir);

  float elev = clamp(dir.y, -0.25, 1.0);
  float upT = clamp(dir.y, 0.0, 1.0);

  // Warm golden-amber horizon (#f5cba0) -> coastal cerulean (#6f9cc4) -> slate-blue zenith (#3d6898)
  vec3 horizonCol = vec3(0.961, 0.796, 0.627);
  vec3 lowMistCol = vec3(0.910, 0.745, 0.612);
  vec3 ceruleanCol = vec3(0.435, 0.612, 0.769);
  vec3 zenithCol = vec3(0.239, 0.408, 0.596);
  vec3 belowHorizonCol = vec3(0.760, 0.675, 0.605);

  vec3 sky = mix(horizonCol, lowMistCol, smoothstep(0.0, 0.09, upT));
  sky = mix(sky, ceruleanCol, smoothstep(0.07, 0.36, upT));
  sky = mix(sky, zenithCol, smoothstep(0.32, 0.92, upT));

  // Smooth transition below horizon so the dome never shows a hard seam
  if (elev < 0.0) {
    sky = mix(horizonCol, belowHorizonCol, smoothstep(0.0, -0.18, elev));
  }

  // Subtle warm golden coastal glow along the western (-x) Pacific horizon
  float westBias = smoothstep(-0.35, 0.95, -dir.x);
  float horizonBand = exp(-abs(dir.y) * 8.5);
  sky += vec3(0.095, 0.052, 0.018) * westBias * horizonBand;

  // Luminous solar disk & Mie scattering halo aligned with uSunDir
  float sunCos = max(dot(dir, sunDir), 0.0);
  float mieBroad = pow(sunCos, 4.5) * 0.24;
  float mieTight = pow(sunCos, 28.0) * 0.36;
  float sunGlow = pow(sunCos, 180.0) * 0.55;
  float sunDisk = smoothstep(0.9980, 0.9994, sunCos);

  vec3 mieColor = vec3(1.0, 0.80, 0.54);
  vec3 diskColor = vec3(1.0, 0.95, 0.84);
  sky += mieColor * (mieBroad + mieTight) * smoothstep(-0.08, 0.06, dir.y);
  sky += diskColor * (sunGlow + sunDisk * 0.95) * smoothstep(-0.02, 0.03, dir.y);

  // Delicate slow-drifting high-altitude backlit cirrus clouds
  if (dir.y > 0.015) {
    vec2 cloudUV = dir.xz / (dir.y + 0.14);
    vec2 wind = vec2(uTime * 0.0055, uTime * 0.0022);
    vec2 stretched = vec2(cloudUV.x * 0.55, cloudUV.y * 1.45) + wind;

    float warp = fbmCirrus(stretched * 0.7 + vec2(3.1, 7.4));
    float wisps = fbmCirrus(stretched * 1.35 + vec2(warp * 1.15, -warp * 0.65));
    float detail = fbmCirrus(stretched * 2.8 - wind * 1.6);

    float cirrusMask = smoothstep(0.50, 0.80, wisps * 0.78 + detail * 0.28);
    float horizonFade = smoothstep(0.02, 0.18, dir.y);
    float zenithFade = 1.0 - smoothstep(0.62, 0.98, dir.y) * 0.45;
    float alpha = cirrusMask * horizonFade * zenithFade * 0.42;

    vec3 cirrusBase = vec3(0.96, 0.90, 0.84);
    vec3 cirrusBacklit = vec3(1.0, 0.84, 0.63);
    vec3 cirrusCol = mix(cirrusBase, cirrusBacklit, pow(sunCos, 2.5) * 0.75 + westBias * 0.22);
    sky = mix(sky, cirrusCol, alpha);
  }

  // Atmospheric horizon haze blending seamlessly into the Pacific horizon
  float atmHaze = exp(-abs(dir.y) * 14.5);
  vec3 hazeCol = mix(horizonCol, vec3(0.985, 0.835, 0.665), westBias * 0.35 + pow(sunCos, 3.0) * 0.25);
  sky = mix(sky, hazeCol, atmHaze * 0.58);

  // Soft shoulder roll-off so HDR sun highlights stay luminous without clipping harshly
  sky = sky / (vec3(1.0) + max(sky - vec3(0.92), vec3(0.0)) * 0.55);

  gl_FragColor = vec4(clamp(sky, 0.0, 1.0), 1.0);
}
`;

// ---------------------------------------------------------------------------
// 2. Real-Time Procedural GLSL Pacific Ocean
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

// Multi-octave Gerstner-inspired Pacific swells + domain-warped capillary ripples
float oceanWaveHeight(vec2 xz, float t, float detailAtten) {
  float h = 0.0;

  // Primary Pacific swell rolling shoreward (+x) with subtle coastal angle
  float p1 = dot(xz, vec2(0.32, 0.09)) - t * 1.15;
  float w1 = pow(0.5 + 0.5 * sin(p1 + 0.45 * sin(xz.y * 0.06)), 1.55);
  h += w1 * 0.24;

  // Secondary cross-swell
  float p2 = dot(xz, vec2(0.46, -0.22)) - t * 1.48;
  float w2 = pow(0.5 + 0.5 * sin(p2), 1.45);
  h += w2 * 0.13;

  // Mid-scale wind waves
  float p3 = dot(xz, vec2(0.88, 0.42)) - t * 2.05;
  h += (0.5 + 0.5 * sin(p3)) * 0.055;

  float p4 = dot(xz, vec2(1.35, -0.78)) - t * 2.45;
  h += (0.5 + 0.5 * sin(p4)) * 0.030 * detailAtten;

  // Domain-warped FBM wind chop & fine capillary ripples
  vec2 warpUV = xz * 0.26 + vec2(-t * 0.34, t * 0.11);
  float warp = noise2D(warpUV * 0.65);
  float chop = fbm2(warpUV + vec2(warp * 0.9, -warp * 0.7));
  h += (chop - 0.5) * 0.11 * detailAtten;

  float capillary = noise2D(xz * 1.65 + vec2(-t * 0.85, t * 0.42));
  h += (capillary - 0.5) * 0.024 * detailAtten * detailAtten;

  return h;
}

// Matches the sky dome golden-hour gradient for crisp Fresnel reflections
vec3 sampleCoastalSky(vec3 dir, vec3 sunDir) {
  float upT = clamp(dir.y, 0.0, 1.0);
  vec3 horizonCol = vec3(0.961, 0.796, 0.627);
  vec3 lowMistCol = vec3(0.910, 0.745, 0.612);
  vec3 ceruleanCol = vec3(0.435, 0.612, 0.769);
  vec3 zenithCol = vec3(0.239, 0.408, 0.596);

  vec3 col = mix(horizonCol, lowMistCol, smoothstep(0.0, 0.10, upT));
  col = mix(col, ceruleanCol, smoothstep(0.08, 0.38, upT));
  col = mix(col, zenithCol, smoothstep(0.35, 0.92, upT));

  float westBias = smoothstep(-0.3, 0.95, -dir.x);
  col += vec3(0.10, 0.055, 0.020) * westBias * exp(-abs(dir.y) * 8.0);

  float sunCos = max(dot(dir, sunDir), 0.0);
  col += vec3(1.0, 0.82, 0.56) * (pow(sunCos, 6.0) * 0.26 + pow(sunCos, 32.0) * 0.42);
  return col;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  float dist = length(cameraPosition - vWorldPos);

  // Distance attenuation prevents far-field aliasing while keeping foreground waves crisp
  float detailAtten = smoothstep(145.0, 18.0, dist);
  float eps = mix(0.08, 0.62, smoothstep(14.0, 140.0, dist));

  float hC = oceanWaveHeight(vWorldPos.xz, uTime, detailAtten);
  float hX = oceanWaveHeight(vWorldPos.xz + vec2(eps, 0.0), uTime, detailAtten);
  float hZ = oceanWaveHeight(vWorldPos.xz + vec2(0.0, eps), uTime, detailAtten);

  vec3 N = normalize(vec3(hC - hX, eps * 0.85, hC - hZ));

  // Deep Pacific blue-teal troughs (#0c2a3e) to backlit turquoise-teal crests (#1e586c)
  vec3 deepColor = vec3(0.047, 0.165, 0.243);
  vec3 crestColor = vec3(0.118, 0.345, 0.424);
  float crestFactor = smoothstep(0.10, 0.38, hC);
  float sssGlow = pow(max(dot(V, normalize(-sunDir + N * 0.45)), 0.0), 3.0) * 0.45;
  vec3 waterBody = mix(deepColor, crestColor, clamp(crestFactor * 0.78 + sssGlow, 0.0, 1.0));

  // Slightly shallower coastal turquoise tint near the rocky bluff
  float coastalShallow = smoothstep(-34.0, -18.5, vWorldPos.x);
  waterBody = mix(waterBody, vec3(0.145, 0.395, 0.455), coastalShallow * 0.38);

  // Physical Schlick Fresnel reflecting the golden-hour sky gradient
  float NdotV = max(dot(N, V), 0.001);
  float fresnel = 0.025 + 0.975 * pow(1.0 - NdotV, 5.0);
  vec3 R = reflect(-V, N);
  R.y = max(R.y, 0.004);
  vec3 skyRefl = sampleCoastalSky(normalize(R), sunDir);

  vec3 color = mix(waterBody, skyRefl, clamp(fresnel * 0.92, 0.0, 0.95));

  // Glittering late-afternoon golden sun-path shimmer across the waves
  vec3 Hsun = normalize(sunDir + V);
  float sunSpecTight = pow(max(dot(N, Hsun), 0.0), 260.0);
  float sunSpecMid = pow(max(dot(N, Hsun), 0.0), 36.0);
  vec3 sunGlitterCol = vec3(1.0, 0.86, 0.62);
  color += sunGlitterCol * (sunSpecTight * 2.1 + sunSpecMid * 0.28);

  // Secondary warm golden-hour western horizon shimmer path when sunDir is behind the viewer
  float behindBlend = smoothstep(-0.1, 0.35, sunDir.x);
  vec3 westGlowDir = normalize(vec3(-0.96, 0.15, -0.18));
  vec3 Hwest = normalize(westGlowDir + V);
  float westGlitter = pow(max(dot(N, Hwest), 0.0), 190.0) * 1.15 + pow(max(dot(N, Hwest), 0.0), 26.0) * 0.22;
  color += vec3(1.0, 0.82, 0.56) * westGlitter * behindBlend * smoothstep(10.0, 32.0, dist);

  // Animated softly-breaking white coastal surf foam bands near rocky shoreline (x in [-16, -26])
  float shoreContour = -19.2 + 1.6 * sin(vWorldPos.z * 0.15) + 0.95 * cos(vWorldPos.z * 0.34);
  float distFromShore = shoreContour - vWorldPos.x; // > 0 moving seaward (-x)

  if (distFromShore > -5.0 && distFromShore < 11.5) {
    float foamNoise = fbm2(vWorldPos.xz * 0.52 + vec2(uTime * 0.22, -uTime * 0.09));
    float fineLace = noise2D(vWorldPos.xz * 1.9 - vec2(uTime * 0.38, 0.0));

    // Rolling surf bands breaking toward the rocky bluff
    float surfPhase = distFromShore * 1.15 + uTime * 1.25 + foamNoise * 2.3;
    float waveBand = smoothstep(0.62, 0.94, 0.5 + 0.5 * sin(surfPhase));
    float shoreEnvelope = smoothstep(-2.2, 0.8, distFromShore) * (1.0 - smoothstep(3.0, 10.5, distFromShore));

    // Persistent frothy surge right against the wet rocks
    float rockWash = (1.0 - smoothstep(-1.5, 2.8, distFromShore)) * smoothstep(0.32, 0.72, foamNoise * 0.7 + fineLace * 0.45);

    float foam = clamp(waveBand * shoreEnvelope * (0.55 + 0.55 * fineLace) + rockWash * 0.92, 0.0, 1.0);
    foam *= smoothstep(0.24, 0.78, foamNoise + 0.25);

    vec3 foamCol = vec3(0.965, 0.925, 0.865);
    color = mix(color, foamCol, foam * 0.86);
  }

  // Subtle open-ocean whitecap flecks on the highest foreground wave crests
  float whitecapNoise = noise2D(vWorldPos.xz * 0.85 + vec2(-uTime * 0.28, uTime * 0.12));
  float whitecap = smoothstep(0.33, 0.46, hC) * smoothstep(0.58, 0.86, whitecapNoise) * detailAtten;
  color = mix(color, vec3(0.94, 0.91, 0.86), whitecap * 0.32);

  // Seamless distance fade into the golden-peach atmospheric horizon (zero hard edge!)
  vec3 horizonHaze = vec3(0.961, 0.796, 0.627);
  float distFade = smoothstep(58.0, 166.0, dist);
  float edgeFade = smoothstep(140.0, 174.0, max(abs(vWorldPos.z), abs(vWorldPos.x + 14.0)));
  float totalHaze = clamp(max(distFade, edgeFade), 0.0, 1.0);
  color = mix(color, horizonHaze, pow(totalHaze, 1.25));

  // Gentle highlight roll-off
  color = color / (vec3(1.0) + max(color - vec3(0.92), vec3(0.0)) * 0.6);

  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

// ---------------------------------------------------------------------------
// 3. Distant Misty Coastal Headlands Shader (Golden-Hour Aerial Perspective)
// ---------------------------------------------------------------------------

const HEADLAND_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const HEADLAND_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform float uHazeStrength;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);

  float ndotl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
  float westWarm = clamp(dot(N, normalize(vec3(-0.85, 0.35, 0.1))) * 0.5 + 0.5, 0.0, 1.0);

  // California coastal headland palette: sunlit ochre-sage slopes & cool misty violet-slate shadows
  vec3 shadowSlope = vec3(0.285, 0.345, 0.435);
  vec3 sunlitSlope = vec3(0.615, 0.505, 0.415);
  vec3 ridgeCol = mix(shadowSlope, sunlitSlope, clamp(ndotl * 0.65 + westWarm * 0.35, 0.0, 1.0));

  // Slightly darker rocky cliff base near the Pacific waterline
  float cliffBase = 1.0 - smoothstep(-6.2, -1.5, vWorldPos.y);
  ridgeCol = mix(ridgeCol, vec3(0.22, 0.25, 0.31), cliffBase * 0.45);

  // Warm golden-hour aerial perspective haze
  float dist = length(cameraPosition - vWorldPos);
  float distHaze = smoothstep(50.0, 165.0, dist);
  float lowMist = 1.0 - smoothstep(-6.4, 9.0, vWorldPos.y);
  vec3 hazeCol = mix(vec3(0.845, 0.745, 0.655), vec3(0.961, 0.796, 0.627), lowMist * 0.65);

  float hazeFactor = clamp(distHaze * uHazeStrength + lowMist * 0.24, 0.0, 0.88);
  vec3 finalCol = mix(ridgeCol, hazeCol, hazeFactor);

  gl_FragColor = vec4(finalCol, 1.0);
}
`;

// ---------------------------------------------------------------------------
// Procedural 1024x1024 Weathered Architectural Teak / Cedar Deck Textures
// ---------------------------------------------------------------------------

interface PBRTextureTriplet {
  readonly map: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
}

function createTeakDeckTextures(): PBRTextureTriplet {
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
    // Dark drainage gap base
    aCtx.fillStyle = "#1b140f";
    aCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = "#f0f0f0";
    rCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#141414";
    bCtx.fillRect(0, 0, size, size);

    const plankCount = 16;
    const plankW = size / plankCount;
    const gapW = 4;

    for (let i = 0; i < plankCount; i++) {
      const px = i * plankW + gapW * 0.5;
      const pw = plankW - gapW;

      // Subtle weathered silver-honey teak plank variation
      const silverMix = rand() * 0.24;
      const baseR = Math.round(156 + (rand() - 0.5) * 20 - silverMix * 16);
      const baseG = Math.round(122 + (rand() - 0.5) * 16 - silverMix * 6);
      const baseB = Math.round(88 + (rand() - 0.5) * 14 + silverMix * 14);

      aCtx.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      aCtx.fillRect(px, 0, pw, size);

      const baseRough = Math.round(168 + (rand() - 0.5) * 28);
      rCtx.fillStyle = `rgb(${baseRough}, ${baseRough}, ${baseRough})`;
      rCtx.fillRect(px, 0, pw, size);

      const baseBump = Math.round(196 + (rand() - 0.5) * 14);
      bCtx.fillStyle = `rgb(${baseBump}, ${baseBump}, ${baseBump})`;
      bCtx.fillRect(px, 0, pw, size);

      // Soft bevel shading along left/right plank edges
      const bevelGrad = aCtx.createLinearGradient(px, 0, px + pw, 0);
      bevelGrad.addColorStop(0.0, "rgba(25, 16, 10, 0.28)");
      bevelGrad.addColorStop(0.07, "rgba(25, 16, 10, 0.0)");
      bevelGrad.addColorStop(0.93, "rgba(25, 16, 10, 0.0)");
      bevelGrad.addColorStop(1.0, "rgba(25, 16, 10, 0.28)");
      aCtx.fillStyle = bevelGrad;
      aCtx.fillRect(px, 0, pw, size);

      // Longitudinal weathered teak wood grain fibers
      const fiberCount = 46;
      for (let f = 0; f < fiberCount; f++) {
        const fx = px + 2 + rand() * (pw - 4);
        const dark = rand() > 0.38;
        const alpha = 0.05 + rand() * 0.13;
        aCtx.strokeStyle = dark
          ? `rgba(68, 46, 28, ${alpha.toFixed(3)})`
          : `rgba(212, 194, 168, ${(alpha * 0.72).toFixed(3)})`;
        aCtx.lineWidth = 0.7 + rand() * 1.4;
        aCtx.beginPath();
        aCtx.moveTo(fx, 0);
        const sway1 = (rand() - 0.5) * 3.2;
        const sway2 = (rand() - 0.5) * 3.2;
        aCtx.bezierCurveTo(
          fx + sway1,
          size * 0.33,
          fx + sway2,
          size * 0.66,
          fx,
          size,
        );
        aCtx.stroke();

        // Matching fine bump & roughness streaks
        bCtx.strokeStyle = dark
          ? `rgba(140, 140, 140, ${(alpha * 0.9).toFixed(3)})`
          : `rgba(230, 230, 230, ${(alpha * 0.7).toFixed(3)})`;
        bCtx.lineWidth = 1.0;
        bCtx.beginPath();
        bCtx.moveTo(fx, 0);
        bCtx.lineTo(fx, size);
        bCtx.stroke();

        rCtx.strokeStyle = dark
          ? `rgba(205, 205, 205, ${(alpha * 0.85).toFixed(3)})`
          : `rgba(148, 148, 148, ${(alpha * 0.75).toFixed(3)})`;
        rCtx.lineWidth = 1.2;
        rCtx.beginPath();
        rCtx.moveTo(fx, 0);
        rCtx.lineTo(fx, size);
        rCtx.stroke();
      }

      // Staggered horizontal plank butt joint
      const jointY = Math.round(((i * 317 + 140) % (size - 120)) + 60);
      aCtx.fillStyle = "rgba(24, 16, 11, 0.72)";
      aCtx.fillRect(px, jointY, pw, 2.5);
      bCtx.fillStyle = "#222222";
      bCtx.fillRect(px, jointY, pw, 2.5);
      rCtx.fillStyle = "#e8e8e8";
      rCtx.fillRect(px, jointY, pw, 2.5);

      // Subtle teak wood-bung fastener dots near butt joint
      for (const offsetY of [-10, 12]) {
        for (const offsetX of [pw * 0.26, pw * 0.74]) {
          aCtx.fillStyle = "rgba(86, 62, 42, 0.45)";
          aCtx.beginPath();
          aCtx.arc(px + offsetX, jointY + offsetY, 2.1, 0, Math.PI * 2);
          aCtx.fill();
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(4.5, 3.0);
  map.anisotropy = 8;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(4.5, 3.0);
  roughnessMap.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(4.5, 3.0);
  bumpMap.anisotropy = 8;

  return { map, roughnessMap, bumpMap };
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
// Architectural Deck, Cable Railing, Furniture & Coastal Planters
// ---------------------------------------------------------------------------

function buildTeakDeckAndRailing(
  parent: THREE.Group,
  reg: DisposableRegistry,
): void {
  const deckGroup = new THREE.Group();
  deckGroup.name = "TeakOceanDeck";

  const teakTextures = createTeakDeckTextures();
  reg.trackTex(teakTextures.map);
  reg.trackTex(teakTextures.roughnessMap);
  reg.trackTex(teakTextures.bumpMap);

  const deckSurfaceMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      map: teakTextures.map,
      roughnessMap: teakTextures.roughnessMap,
      bumpMap: teakTextures.bumpMap,
      bumpScale: 0.014,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );

  const darkCedarMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4b3323,
      roughness: 0.78,
      metalness: 0.03,
    }),
  );

  const oiledTeakRailMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8e643e,
      roughness: 0.54,
      metalness: 0.04,
    }),
  );

  const charcoalSteelMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2a2d32,
      roughness: 0.46,
      metalness: 0.68,
    }),
  );

  const stainlessCableMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc2cad2,
      roughness: 0.28,
      metalness: 0.86,
    }),
  );

  // Main teak deck platform: x in [-5.8, -16.8] (width 11.0), z in [-8.8, +8.8] (depth 17.6)
  // Top flush at y = -2.36
  const deckThickness = 0.14;
  const deckGeo = reg.trackGeo(new THREE.BoxGeometry(11.0, deckThickness, 17.6));
  const deckMesh = new THREE.Mesh(deckGeo, deckSurfaceMat);
  deckMesh.position.set(-11.3, DECK_TOP_Y - deckThickness * 0.5, 0);
  deckMesh.receiveShadow = true;
  deckGroup.add(deckMesh);

  // Slim architectural bronze/charcoal threshold strip at studio edge (x = -5.82)
  const thresholdGeo = reg.trackGeo(new THREE.BoxGeometry(0.08, 0.016, 17.56));
  const thresholdMesh = new THREE.Mesh(thresholdGeo, charcoalSteelMat);
  thresholdMesh.position.set(-5.82, DECK_TOP_Y + 0.004, 0);
  thresholdMesh.receiveShadow = true;
  deckGroup.add(thresholdMesh);

  // Structural dark-cedar perimeter fascia beams
  const fasciaH = 0.36;
  const fasciaY = DECK_TOP_Y - fasciaH * 0.5 - 0.01;

  const westFasciaGeo = reg.trackGeo(new THREE.BoxGeometry(0.18, fasciaH, 17.84));
  const westFascia = new THREE.Mesh(westFasciaGeo, darkCedarMat);
  westFascia.position.set(-16.86, fasciaY, 0);
  westFascia.castShadow = true;
  westFascia.receiveShadow = true;
  deckGroup.add(westFascia);

  const sideFasciaGeo = reg.trackGeo(new THREE.BoxGeometry(11.12, fasciaH, 0.18));
  for (const zSign of [-1, 1] as const) {
    const sideFascia = new THREE.Mesh(sideFasciaGeo, darkCedarMat);
    sideFascia.position.set(-11.34, fasciaY, zSign * 8.86);
    sideFascia.castShadow = true;
    sideFascia.receiveShadow = true;
    deckGroup.add(sideFascia);
  }

  // Under-deck structural support posts descending into the coastal bluff below
  const postHeight = 5.4;
  const supportPostGeo = reg.trackGeo(new THREE.BoxGeometry(0.26, postHeight, 0.26));
  const postBracketGeo = reg.trackGeo(new THREE.BoxGeometry(0.32, 0.18, 0.32));

  const supportCoords: ReadonlyArray<readonly [number, number]> = [
    [-16.35, -7.8],
    [-16.35, -3.9],
    [-16.35, 0.0],
    [-16.35, 3.9],
    [-16.35, 7.8],
    [-11.8, -7.8],
    [-11.8, 7.8],
  ];

  for (const [px, pz] of supportCoords) {
    const post = new THREE.Mesh(supportPostGeo, darkCedarMat);
    post.position.set(px, DECK_TOP_Y - 0.22 - postHeight * 0.5, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    deckGroup.add(post);

    const bracket = new THREE.Mesh(postBracketGeo, charcoalSteelMat);
    bracket.position.set(px, DECK_TOP_Y - 0.24, pz);
    deckGroup.add(bracket);
  }

  // Horizontal structural tie-beam linking the west cliffside posts
  const tieBeamGeo = reg.trackGeo(new THREE.BoxGeometry(0.18, 0.24, 16.0));
  const tieBeam = new THREE.Mesh(tieBeamGeo, darkCedarMat);
  tieBeam.position.set(-16.35, DECK_TOP_Y - 1.35, 0);
  deckGroup.add(tieBeam);

  // Minimalist Coastal Cable Railing along west (x = -16.5) and north/south (z = ±8.5)
  const railH = 1.04;
  const stanchionH = railH - 0.03;
  const stanchionGeo = reg.trackGeo(new THREE.BoxGeometry(0.044, stanchionH, 0.044));
  const basePlateGeo = reg.trackGeo(new THREE.BoxGeometry(0.11, 0.014, 0.11));

  const addStanchion = (x: number, z: number): void => {
    const post = new THREE.Mesh(stanchionGeo, charcoalSteelMat);
    post.position.set(x, DECK_TOP_Y + stanchionH * 0.5, z);
    post.castShadow = true;
    deckGroup.add(post);

    const plate = new THREE.Mesh(basePlateGeo, charcoalSteelMat);
    plate.position.set(x, DECK_TOP_Y + 0.007, z);
    deckGroup.add(plate);
  };

  // West railing stanchions (x = -16.5)
  const westZStops = [-8.5, -5.667, -2.833, 0, 2.833, 5.667, 8.5] as const;
  for (const z of westZStops) {
    addStanchion(-16.5, z);
  }

  // North & South railing stanchions (z = ±8.5, x from -13.9 to -6.1)
  const sideXStops = [-13.9, -11.3, -8.7, -6.1] as const;
  for (const x of sideXStops) {
    addStanchion(x, -8.5);
    addStanchion(x, 8.5);
  }

  // Warm oiled teak top handrail
  const railTopY = DECK_TOP_Y + railH;
  const westHandrailGeo = reg.trackGeo(new THREE.BoxGeometry(0.11, 0.046, 17.12));
  const westHandrail = new THREE.Mesh(westHandrailGeo, oiledTeakRailMat);
  westHandrail.position.set(-16.5, railTopY, 0);
  westHandrail.castShadow = true;
  westHandrail.receiveShadow = true;
  deckGroup.add(westHandrail);

  const sideSpanLen = 10.46; // from x = -16.5 to x = -6.04
  const sideHandrailGeo = reg.trackGeo(new THREE.BoxGeometry(sideSpanLen, 0.046, 0.11));
  for (const zSign of [-1, 1] as const) {
    const sideHandrail = new THREE.Mesh(sideHandrailGeo, oiledTeakRailMat);
    sideHandrail.position.set(-11.27, railTopY, zSign * 8.5);
    sideHandrail.castShadow = true;
    sideHandrail.receiveShadow = true;
    deckGroup.add(sideHandrail);
  }

  // Fine horizontal tensioned stainless steel cables (7 tiers)
  const cableCount = 7;
  const cableRadius = 0.0045;
  const westCableGeo = reg.trackGeo(
    new THREE.CylinderGeometry(cableRadius, cableRadius, 17.0, 6),
  );
  westCableGeo.rotateX(Math.PI * 0.5);

  const sideCableGeo = reg.trackGeo(
    new THREE.CylinderGeometry(cableRadius, cableRadius, 10.4, 6),
  );
  sideCableGeo.rotateZ(Math.PI * 0.5);

  for (let i = 0; i < cableCount; i++) {
    const t = i / (cableCount - 1);
    const cy = DECK_TOP_Y + 0.14 + t * (railH - 0.25);

    const wCable = new THREE.Mesh(westCableGeo, stainlessCableMat);
    wCable.position.set(-16.5, cy, 0);
    deckGroup.add(wCable);

    for (const zSign of [-1, 1] as const) {
      const sCable = new THREE.Mesh(sideCableGeo, stainlessCableMat);
      sCable.position.set(-11.3, cy, zSign * 8.5);
      deckGroup.add(sCable);
    }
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

  // Chair faces -X in local coordinates (toward the Pacific Ocean)
  const legGeo = reg.trackGeo(new THREE.CylinderGeometry(0.022, 0.017, 0.42, 8));
  const rearLegGeo = reg.trackGeo(new THREE.CylinderGeometry(0.022, 0.017, 0.36, 8));

  // Front legs (x = -0.34, z = ±0.34)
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

  // Side frame rails & mid-century tapered teak armrests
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

  // Slatted teak backrest frame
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

  // Plush oatmeal-linen seat cushion
  const seatCushionGeo = reg.trackGeo(new THREE.BoxGeometry(0.68, 0.125, 0.63));
  const seatCushion = new THREE.Mesh(seatCushionGeo, linenMat);
  seatCushion.position.set(-0.02, 0.435, 0);
  seatCushion.rotation.z = 0.075;
  seatCushion.castShadow = true;
  seatCushion.receiveShadow = true;
  chair.add(seatCushion);

  // Softly reclined oatmeal-linen back cushion
  const backCushionGeo = reg.trackGeo(new THREE.BoxGeometry(0.135, 0.48, 0.61));
  const backCushion = new THREE.Mesh(backCushionGeo, linenMat);
  backCushion.position.set(0.285, 0.65, 0);
  backCushion.rotation.z = -0.28;
  backCushion.castShadow = true;
  backCushion.receiveShadow = true;
  chair.add(backCushion);

  // Small coastal accent lumbar pillow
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

  // Sculptural low architectural coastal bowl planter via LatheGeometry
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

  // Dark coastal soil + gravel surface
  const soilGeo = reg.trackGeo(new THREE.CylinderGeometry(0.46, 0.44, 0.06, 24));
  const soilMesh = new THREE.Mesh(soilGeo, soilMat);
  soilMesh.position.y = 0.39;
  soilMesh.receiveShadow = true;
  planter.add(soilMesh);

  // Architectural Agave Rosette (golden-angle phyllotaxis)
  const agaveGroup = new THREE.Group();
  agaveGroup.position.set(-0.04, 0.41, 0.02);

  // Custom tapered arched agave leaf geometry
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

  // Curve the agave leaf outward gently along its length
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
    const t = i / (leafCount - 1); // 0 = inner upright, 1 = outer spreading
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

  // Stylized coastal ornamental grass tufts tucked beside the agave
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
      roughness: 0.58,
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

  // Two sleek mid-century teak & oatmeal-linen outdoor lounge chairs facing the Pacific
  const northChair = buildLoungeChair(
    reg,
    furnitureTeakMat,
    oatmealLinenMat,
    terracottaPillowMat,
  );
  northChair.position.set(-11.4, DECK_TOP_Y, -2.2);
  northChair.rotation.y = -0.22; // gently angled toward ocean & companion chair
  furnitureGroup.add(northChair);

  const southChair = buildLoungeChair(
    reg,
    furnitureTeakMat,
    oatmealLinenMat,
    sagePillowMat,
  );
  southChair.position.set(-11.8, DECK_TOP_Y, 1.8);
  southChair.rotation.y = 0.24;
  furnitureGroup.add(southChair);

  // Low round teak side table between the two lounge chairs
  const tableGroup = new THREE.Group();
  tableGroup.position.set(-11.55, DECK_TOP_Y, -0.2);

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

  // Stationary ceramic coastal mug on the side table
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

  // Sculptural low concrete/terracotta coastal planters near railing corners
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
  northPlanter.position.set(-15.2, DECK_TOP_Y, -6.2);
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
  southPlanter.position.set(-15.2, DECK_TOP_Y, 5.8);
  southPlanter.rotation.y = 1.7;
  furnitureGroup.add(southPlanter);

  parent.add(furnitureGroup);
}

// ---------------------------------------------------------------------------
// 4. California Coastal Cliff Bluff & Distant Sea Headlands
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

function fbmRock(x: number, z: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1.0;
  for (let i = 0; i < 4; i++) {
    v += amp * smoothNoise2(x * freq, z * freq);
    freq *= 2.1;
    amp *= 0.5;
  }
  return v;
}

function buildCoastalBluffAndHeadlands(
  parent: THREE.Group,
  reg: DisposableRegistry,
  sunDir: THREE.Vector3,
): void {
  const terrainGroup = new THREE.Group();
  terrainGroup.name = "CaliforniaCoastalBluffs";

  // 1) Sculpted rocky coastal bluff below deck edge (x in [-14.5, -24.5], y from -2.4 down to -7.2)
  const bluffW = 10.5; // X span
  const bluffD = 46.0; // Z span framing the deck
  const segX = 36;
  const segZ = 64;
  const bluffGeo = reg.trackGeo(new THREE.PlaneGeometry(bluffW, bluffD, segX, segZ));
  bluffGeo.rotateX(-Math.PI * 0.5);

  const pos = bluffGeo.getAttribute("position");
  const colorArray = new Float32Array((pos ? pos.count : 0) * 3);

  const warmSandstone = new THREE.Color(0xa68d73);
  const weatheredGranite = new THREE.Color(0x7d6d5f);
  const wetTideRock = new THREE.Color(0x3a342f);
  const coastalSage = new THREE.Color(0x697455);
  const tmpColor = new THREE.Color();

  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      // Plane X is in [-bluffW/2, +bluffW/2]; map to world x in [-24.5, -14.0]
      const lx = pos.getX(i);
      const lz = pos.getZ(i);
      const wx = -19.25 + lx;
      const wz = lz;

      // Normalized cliff drop parameter: 0 at deck underside (-14.0), 1 at surf toe (-24.5)
      const dropT = THREE.MathUtils.clamp((-14.2 - wx) / 9.8, 0, 1);

      // Stepped California coastal sandstone terrace profile
      const baseDrop = -2.48 - Math.pow(dropT, 1.32) * 4.95;
      const strata = Math.sin(dropT * 14.0 + fbmRock(wx * 0.25, wz * 0.25) * 3.0) * 0.24;
      const crag = (fbmRock(wx * 0.38 + 4.1, wz * 0.34 - 2.7) - 0.5) * 1.45;
      const zCurve = Math.sin(wz * 0.13) * 0.35 * dropT;

      // Keep the bluff tucked safely underneath the deck slab when x > -16.8 & |z| < 8.9
      let wy = baseDrop + strata * (1 - dropT * 0.3) + crag * (0.35 + dropT * 0.65) + zCurve;
      if (wx > -16.95 && Math.abs(wz) < 9.1) {
        wy = Math.min(wy, DECK_TOP_Y - 0.34);
      }

      pos.setXYZ(i, wx, wy, wz);

      // Procedural vertex coloration: warm California sandstone, wet dark tide rock, sage ledges
      const rockMix = fbmRock(wx * 0.55 + 9.2, wz * 0.55 + 1.8);
      tmpColor.copy(weatheredGranite).lerp(warmSandstone, rockMix);

      const sageMask =
        THREE.MathUtils.smoothstep(wy, -4.4, -2.7) *
        THREE.MathUtils.smoothstep(rockMix, 0.42, 0.72);
      tmpColor.lerp(coastalSage, sageMask * 0.42);

      const wetMask = 1.0 - THREE.MathUtils.smoothstep(wy, OCEAN_Y - 0.1, OCEAN_Y + 0.95);
      tmpColor.lerp(wetTideRock, wetMask * 0.82);

      colorArray[i * 3] = tmpColor.r;
      colorArray[i * 3 + 1] = tmpColor.g;
      colorArray[i * 3 + 2] = tmpColor.b;
    }

    pos.needsUpdate = true;
    bluffGeo.setAttribute("color", new THREE.BufferAttribute(colorArray, 3));
    bluffGeo.computeVertexNormals();
  }

  const bluffMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.90,
      metalness: 0.04,
      flatShading: true,
    }),
  );

  const bluffMesh = new THREE.Mesh(bluffGeo, bluffMat);
  bluffMesh.receiveShadow = true;
  bluffMesh.castShadow = true;
  terrainGroup.add(bluffMesh);

  // Sculpted wet coastal boulders along the surf line (x in [-20, -25.5])
  const boulderMat = reg.trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4c443c,
      roughness: 0.68,
      metalness: 0.06,
      flatShading: true,
    }),
  );

  const boulderSpecs: ReadonlyArray<readonly [number, number, number, number, number]> = [
    [-21.2, -6.35, -11.5, 1.8, 1.15],
    [-22.6, -6.45, -5.2, 2.2, 1.35],
    [-20.8, -6.25, 2.4, 1.65, 1.05],
    [-23.4, -6.45, 7.6, 2.5, 1.45],
    [-21.6, -6.35, 13.8, 1.9, 1.2],
    [-24.2, -6.5, -1.4, 1.5, 0.95],
  ];

  const boulderRand = mulberry32(31415);
  for (const [bx, by, bz, rx, ry] of boulderSpecs) {
    const bGeo = reg.trackGeo(new THREE.IcosahedronGeometry(1.0, 2));
    const bPos = bGeo.getAttribute("position");
    if (bPos) {
      for (let i = 0; i < bPos.count; i++) {
        const vx = bPos.getX(i);
        const vy = bPos.getY(i);
        const vz = bPos.getZ(i);
        const n = 0.78 + 0.42 * fbmRock(vx * 1.4 + bx, vz * 1.4 + bz);
        bPos.setXYZ(i, vx * rx * n, vy * ry * n, vz * rx * (0.85 + boulderRand() * 0.2) * n);
      }
      bPos.needsUpdate = true;
      bGeo.computeVertexNormals();
    }
    const boulder = new THREE.Mesh(bGeo, boulderMat);
    boulder.position.set(bx, by, bz);
    boulder.rotation.y = boulderRand() * Math.PI * 2;
    terrainGroup.add(boulder);
  }

  // 2) Two layered distant misty coastal headlands curving out into the Pacific
  const buildHeadlandMesh = (
    centerX: number,
    centerZ: number,
    spanX: number,
    spanZ: number,
    peakHeight: number,
    hazeStrength: number,
    seedOffset: number,
  ): THREE.Mesh => {
    const hGeo = reg.trackGeo(new THREE.PlaneGeometry(spanX, spanZ, 34, 34));
    hGeo.rotateX(-Math.PI * 0.5);
    const hPos = hGeo.getAttribute("position");

    if (hPos) {
      for (let i = 0; i < hPos.count; i++) {
        const lx = hPos.getX(i);
        const lz = hPos.getZ(i);
        const nx = lx / (spanX * 0.5); // -1..1
        const nz = lz / (spanZ * 0.5); // -1..1

        // Curved peninsula ridge spine tapering cleanly into the ocean
        const curveOffset = Math.sin(nx * 1.8 + seedOffset) * 0.25;
        const radial = Math.sqrt(nx * nx * 0.85 + Math.pow(nz - curveOffset, 2) * 1.25);
        const silhouette = Math.max(0, 1.0 - radial);
        const ridgeProfile = Math.pow(silhouette, 1.45);

        const relief = fbmRock((lx + seedOffset * 17) * 0.045, (lz - seedOffset * 11) * 0.045);
        const crags = fbmRock(lx * 0.11 + 5.3, lz * 0.11 - 3.2);
        const elevation =
          OCEAN_Y - 1.2 + ridgeProfile * peakHeight * (0.65 + relief * 0.65) + ridgeProfile * crags * 3.4;

        hPos.setY(i, elevation);
      }
      hPos.needsUpdate = true;
      hGeo.computeVertexNormals();
    }

    const hMat = reg.trackMat(
      new THREE.ShaderMaterial({
        vertexShader: HEADLAND_VERT,
        fragmentShader: HEADLAND_FRAG,
        uniforms: {
          uSunDir: { value: sunDir.clone() },
          uHazeStrength: { value: hazeStrength },
        },
        fog: false,
        toneMapped: false,
      }),
    );

    const mesh = new THREE.Mesh(hGeo, hMat);
    mesh.position.set(centerX, 0, centerZ);
    return mesh;
  };

  // North coastal headland (x in [-65, -135], z in [-35, -120])
  terrainGroup.add(buildHeadlandMesh(-98, -76, 74, 86, 21.5, 0.72, 1.2));

  // South coastal headland (x in [-70, -130], z in [+40, +110])
  terrainGroup.add(buildHeadlandMesh(-102, 74, 68, 74, 17.0, 0.78, 3.7));

  parent.add(terrainGroup);
}

// ---------------------------------------------------------------------------
// Public Entry Point
// ---------------------------------------------------------------------------

export function buildOceanDeck(sunDir: THREE.Vector3): OceanDeckAssembly {
  const reg = createRegistry();
  const group = new THREE.Group();
  group.name = "PacificOceanDeckEnvironment";

  const normalizedSunDir = sunDir.clone().normalize();

  // 1. 360° Procedural Golden-Hour Coastal Sky Dome
  const skyUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
  };
  const skyGeo = reg.trackGeo(new THREE.SphereGeometry(185, 36, 24));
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

  // 2. Open Architectural Teak / Cedar Deck + Minimalist Cable Railing
  buildTeakDeckAndRailing(group, reg);

  // 3. Stationary Mid-Century Outdoor Lounge Chairs, Side Table & Coastal Planters
  buildTerraceFurniture(group, reg);

  // 4. California Coastal Cliff Bluff & Distant Misty Sea Headlands
  buildCoastalBluffAndHeadlands(group, reg, normalizedSunDir);

  // 5. Real-Time Procedural GLSL Pacific Ocean (single fast draw call)
  const oceanUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: normalizedSunDir.clone() },
  };
  const oceanGeo = reg.trackGeo(new THREE.PlaneGeometry(180, 350, 1, 1));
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
  // Covers x in [-194, -14] and z in [-175, +175] at y = -6.4
  oceanMesh.position.set(-104, OCEAN_Y, 0);
  group.add(oceanMesh);

  const update = (elapsedSec: number): void => {
    skyUniforms.uTime.value = elapsedSec;
    oceanUniforms.uTime.value = elapsedSec;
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
