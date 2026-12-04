import * as THREE from "three";

export interface VolumetricVaporAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly renderPass: (
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
  ) => void;
  readonly dispose: () => void;
}

export type VaporQualityTier = "low" | "high";

// ===========================================================================
// Volume Bounds (World Coordinates, 1 Three.js unit = 10 cm = 0.1 m)
//   OCEAN_Y = -28.0 | COVE_DOCK_Y = -24.8 (x in [-52, -86])
//   PLATFORM_Y = -7.4 (x in [-23, +23], z in [-20, +16]) | DESK_Y = 0.0
// ===========================================================================

// Volume A — Rolling Pacific Marine-Layer Fog Banks
// Spans the Pacific Ocean (-280..+160), rocky cove & wooden dock, cliff stairs,
// timber platform, and surrounding Monterey cypress grove.
const COASTAL_MIN = new THREE.Vector3(-280.0, -27.6, -240.0);
const COASTAL_MAX = new THREE.Vector3(160.0, 8.0, 240.0);

// A1 mesh bottom sits just above OCEAN_Y (-28.0) so marine fog banks pass depthTest
// over the 360° Pacific Ocean, cove water, and dock pilings.
const COASTAL_OCEAN_MESH_MIN = new THREE.Vector3(-280.0, -27.6, -240.0);
const COASTAL_OCEAN_MESH_MAX = new THREE.Vector3(160.0, 8.0, 240.0);

// A2 mesh bottom sits just above PLATFORM_Y (-7.4) so luminous golden wisps pass
// depthTest right over the timber platform and through the Monterey cypress trees
// while cleanly depth-protecting the MacBook Air, desk, and water glass.
const COASTAL_PLATFORM_MESH_MIN = new THREE.Vector3(-34.0, -7.25, -36.0);
const COASTAL_PLATFORM_MESH_MAX = new THREE.Vector3(44.0, 8.0, 36.0);

// Volume B — Golden Sunset Atmospheric Light Shafts
// Streams from the western Pacific sunset (-X) across the misty island crest
// and through the coastal Monterey cypress silhouettes.
const SHAFTS_MIN = new THREE.Vector3(-90.0, -26.0, -60.0);
const SHAFTS_MAX = new THREE.Vector3(70.0, 28.0, 60.0);

// Shared vertex shader for world-space volumetric bounding boxes.
// Rendered with side: THREE.BackSide so the camera can safely sit inside
// or outside the volume without clipping or popping.
const VOLUME_VERTEX_SHADER = /* glsl */ `
out vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

// Shared GLSL 300 es volumetric building blocks:
// - Analytical ray-AABB slab intersection
// - Interleaved Gradient Noise (IGN) for band-free ray-start jitter
// - Fast, artifact-free 3D hash-based value noise & 3-octave FBM
// - Normalized Henyey-Greenstein phase function
// - 3D Gaussian readability clearing pockets for MacBook Air & water glass
const VOLUMETRIC_COMMON_GLSL = /* glsl */ `
const float PI = 3.14159265359;

// 3D Gaussian Readability Pockets (1 unit = 10 cm)
const vec3 SCREEN_POCKET_CENTER = vec3(0.75, 1.0, 0.15);
const float SCREEN_POCKET_RADIUS = 7.5;
const vec3 GLASS_POCKET_CENTER = vec3(-3.25, 0.42, 0.65);
const float GLASS_POCKET_RADIUS = 4.5;

vec2 intersectBox(vec3 ro, vec3 rd, vec3 bMin, vec3 bMax) {
  vec3 safeRd = vec3(
    abs(rd.x) < 1e-6 ? 1e-6 : rd.x,
    abs(rd.y) < 1e-6 ? 1e-6 : rd.y,
    abs(rd.z) < 1e-6 ? 1e-6 : rd.z
  );
  vec3 invRd = 1.0 / safeRd;
  vec3 t0 = (bMin - ro) * invRd;
  vec3 t1 = (bMax - ro) * invRd;
  vec3 tSmall = min(t0, t1);
  vec3 tBig = max(t0, t1);
  float tNear = max(max(tSmall.x, tSmall.y), tSmall.z);
  float tFar = min(min(tBig.x, tBig.y), tBig.z);
  return vec2(tNear, tFar);
}

// Interleaved Gradient Noise (Jimenez) for band-free ray-march jitter
float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

// Fast 3D hash without trig precision drift across GPUs
float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

// Smooth 3D value noise
float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);

  float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));

  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);

  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);

  return mix(nxy0, nxy1, u.z);
}

// 3-octave 3D FBM normalized to [0, 1] with domain rotation between octaves
float fbm3(vec3 p) {
  float v = 0.0;
  float amp = 0.54;
  v += amp * noise3D(p);
  p = vec3(
    p.x * 1.62 - p.z * 1.21,
    p.y * 2.03 + 11.7,
    p.x * 1.21 + p.z * 1.62
  );
  amp = 0.28;
  v += amp * noise3D(p);
  p = vec3(
    p.x * 1.58 + p.y * 1.24,
    p.y * 1.61 - p.x * 1.19,
    p.z * 2.05 + 5.3
  );
  amp = 0.18;
  v += amp * noise3D(p);
  return v;
}

// Normalized Henyey-Greenstein phase function (isotropic = 1.0)
float hgPhaseNorm(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 1e-4);
  return (1.0 - g2) / pow(denom, 1.5);
}

// Clean 3D Gaussian clearing pockets keeping MacBook Air & water glass razor sharp
float computeReadabilityPocket(vec3 p) {
  vec3 dScreen = p - SCREEN_POCKET_CENTER;
  float gScreen = exp(-dot(dScreen, dScreen) / (SCREEN_POCKET_RADIUS * SCREEN_POCKET_RADIUS));
  float clearScreen = pow(max(1.0 - gScreen, 0.0), 1.35);

  vec3 dGlass = p - GLASS_POCKET_CENTER;
  float gGlass = exp(-dot(dGlass, dGlass) / (GLASS_POCKET_RADIUS * GLASS_POCKET_RADIUS));
  float clearGlass = pow(max(1.0 - gGlass, 0.0), 1.35);

  return clearScreen * clearGlass;
}

// Analytical scene occlusion clamping for offscreen half-res volumetric ray-marching:
// - Ocean plane (y = -28.0)
// - Hero island silhouette / timber platform crest (y = -7.4 inside x in [-23, 23], z in [-20, 16])
// - Walnut desk tabletop (y = 0.0 inside x in [-7.4, 7.4], z in [-3.6, 3.6])
const float OCCLUDE_OCEAN_Y = -28.0;
const vec3 OCCLUDE_PLATFORM_MIN = vec3(-23.0, -28.0, -20.0);
const vec3 OCCLUDE_PLATFORM_MAX = vec3(23.0, -7.4, 16.0);
const vec3 OCCLUDE_DESK_MIN = vec3(-7.4, -0.8, -3.6);
const vec3 OCCLUDE_DESK_MAX = vec3(7.4, 0.0, 3.6);

float clampAnalyticalOcclusion(vec3 ro, vec3 rd, float tFar) {
  if (rd.y < -1e-5 && ro.y > OCCLUDE_OCEAN_Y) {
    float tOcean = (OCCLUDE_OCEAN_Y - ro.y) / rd.y;
    if (tOcean > 0.0) {
      tFar = min(tFar, tOcean);
    }
  }

  vec2 hitPlatform = intersectBox(ro, rd, OCCLUDE_PLATFORM_MIN, OCCLUDE_PLATFORM_MAX);
  if (hitPlatform.y > max(0.0, hitPlatform.x) && hitPlatform.x > 0.0) {
    tFar = min(tFar, hitPlatform.x);
  }

  vec2 hitDesk = intersectBox(ro, rd, OCCLUDE_DESK_MIN, OCCLUDE_DESK_MAX);
  if (hitDesk.y > max(0.0, hitDesk.x) && hitDesk.x > 0.0) {
    tFar = min(tFar, hitDesk.x);
  }

  return tFar;
}
`;

// ===========================================================================
// Volume A — Rolling Pacific Marine-Layer Fog Banks Fragment Shader
// ===========================================================================
// uLayerMode = 0.0 -> A1 (Ocean, Cove, Dock & Cliffside Banks, maxOpacity = 0.66)
// uLayerMode = 1.0 -> A2 (Timber Platform & Cypress Tree Wisps, maxOpacity = 0.28)
function createCoastalFragmentShader(steps: number): string {
  return /* glsl */ `
precision highp float;

in vec3 vWorldPos;
out vec4 fragColor;

uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uFullMin;
uniform vec3 uFullMax;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uLayerMode;

${VOLUMETRIC_COMMON_GLSL}

const int VAPOR_STEPS = ${steps};
const float OCEAN_MAX_ALPHA = 0.66;
const float PLATFORM_MAX_ALPHA = 0.28;

// Partition weight separating A1 (ocean/cove/dock/cliffs) from A2 (platform/cypress wisps)
// without any double-blending seam.
float platformRegionMask(vec3 p) {
  float mx = smoothstep(-33.5, -24.5, p.x) * smoothstep(43.5, 32.0, p.x);
  float my = smoothstep(-7.5, -5.6, p.y);
  float mz = smoothstep(-35.5, -26.0, p.z) * smoothstep(35.5, 26.0, p.z);
  return mx * my * mz;
}

// Physically sculpted coastal marine layer with 2-octave curl-like domain warp
float sampleCoastalDensity(vec3 p, float t) {
  // Smooth outer boundary envelope of the full coastal volume so box edges never show
  float edgeX = smoothstep(uFullMin.x, uFullMin.x + 36.0, p.x)
              * smoothstep(uFullMax.x, uFullMax.x - 28.0, p.x);
  float edgeZ = smoothstep(uFullMin.z, uFullMin.z + 36.0, p.z)
              * smoothstep(uFullMax.z, uFullMax.z - 36.0, p.z);
  float edgeY = smoothstep(uFullMin.y, uFullMin.y + 1.8, p.y)
              * smoothstep(uFullMax.y, uFullMax.y - 3.6, p.y);

  float macroEnv = edgeX * edgeZ * edgeY;
  if (macroEnv < 0.002) {
    return 0.0;
  }

  // Seamless partition between A1 (ocean/cove/dock) and A2 (timber platform/trees)
  float inPlatform = platformRegionMask(p);
  float layerWeight = mix(1.0 - inPlatform, inPlatform, uLayerMode);
  if (layerWeight < 0.002) {
    return 0.0;
  }

  // Readability pockets keep MacBook Air & water glass razor sharp
  float pocket = computeReadabilityPocket(p);
  if (pocket < 0.002) {
    return 0.0;
  }

  // Lazy onshore breeze advection from Pacific (-X) across cove, dock & island (+X, +Z)
  vec3 wind = vec3(-t * 1.05, -t * 0.14, -t * 0.42);

  // Two-octave curl-like velocity domain warp for sculptural rolling & eddying fog banks
  vec3 wp1 = p * 0.021 + wind * 0.48;
  vec3 warp1 = vec3(
    noise3D(wp1 + vec3(0.0, 11.3, 4.7)) - 0.5,
    noise3D(wp1 + vec3(17.1, 0.0, 9.2)) - 0.5,
    noise3D(wp1 + vec3(6.4, 23.8, 0.0)) - 0.5
  );

  vec3 wp2 = p * 0.052 + warp1 * 1.25 + wind * 0.88;
  vec3 warp2 = vec3(
    noise3D(wp2 + vec3(3.1, 19.4, 13.7)) - 0.5,
    noise3D(wp2 + vec3(14.9, 5.2, 21.1)) - 0.5,
    noise3D(wp2 + vec3(27.3, 8.6, 2.9)) - 0.5
  );

  // Vertical curl lift creates billowing fog tops over the Pacific and rocky cove
  vec3 curlOffset = warp1 * vec3(1.65, 1.35, 1.65) + warp2 * vec3(0.65, 0.58, 0.65);
  vec3 advected = p * 0.031 + wind * 0.85 + curlOffset;
  float macroNoise = fbm3(advected);
  float fineNoise = fbm3(p * 0.072 + wind * 1.25 + warp2 * 0.92);

  float heightNorm = clamp((p.y - uFullMin.y) / (uFullMax.y - uFullMin.y), 0.0, 1.0);

  // 1) Rolling Pacific marine-layer fog banks hugging the ocean & curling into the cove/dock
  float oceanStrata = smoothstep(0.0, 0.08, heightNorm) * (1.0 - smoothstep(0.38, 0.90, heightNorm));
  // Rich curling billow rising around the cove dock (x in [-86, -52], y ~ -24.8) and cliff stairs
  float coveBillow = exp(-pow((p.y + 18.0) / 8.5, 2.0))
                   * smoothstep(-120.0, -52.0, p.x)
                   * (1.0 - smoothstep(-26.0, 10.0, p.x));
  // Outer Pacific & flanking island marine-layer coverage
  float oceanZone = 1.0 - smoothstep(-36.0, -14.0, p.x) * smoothstep(-34.0, -14.0, p.z) * smoothstep(34.0, 14.0, p.z);

  float bankShape = smoothstep(0.30, 0.74, macroNoise);
  float bankDetail = mix(0.62, 1.18, smoothstep(0.28, 0.78, fineNoise));
  float oceanBank = bankShape * bankDetail * (oceanStrata * 1.05 + coveBillow * 0.92) * oceanZone;

  // 2) Luminous golden wisps drifting past the timber platform (y = -7.4) & Monterey cypress trees
  float platformFloorBand = exp(-pow((p.y + 5.2) / 3.8, 2.0));
  float treeCanopyBand = exp(-pow((p.y - 1.5) / 5.4, 2.0)) * 0.68;
  float cypressDrift = smoothstep(-28.0, 22.0, p.x) * exp(-pow((p.y + 1.0) / 6.2, 2.0)) * 0.74;
  float platformZone = smoothstep(-44.0, -24.0, p.x);

  float wispShape = smoothstep(0.34, 0.76, macroNoise * 0.55 + fineNoise * 0.45);
  float platformWisps = wispShape * (platformFloorBand * 0.95 + treeCanopyBand + cypressDrift) * platformZone;

  // Calibrated extinction for 10cm world scale:
  // lush ocean/cove banks (up to 0.66 opacity) & silky golden platform/tree wisps (up to 0.28 opacity)
  float combined = oceanBank * 0.028 + platformWisps * 0.014;

  return macroEnv * layerWeight * pocket * combined;
}

// Fast macro density for 2-tap directional sun self-shadowing
float sampleCoastalMacroShadow(vec3 p, float t) {
  vec3 wind = vec3(-t * 1.05, -t * 0.14, -t * 0.42);
  float n = noise3D(p * 0.031 + wind * 0.85);
  float heightNorm = clamp((p.y - uFullMin.y) / (uFullMax.y - uFullMin.y), 0.0, 1.0);
  float strata = 1.0 - smoothstep(0.38, 0.92, heightNorm);
  float oceanWeight = mix(0.45, 1.0, 1.0 - smoothstep(-36.0, 18.0, p.x));
  return smoothstep(0.30, 0.76, n) * strata * oceanWeight * 0.028;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorldPos - cameraPosition);

  vec2 hit = intersectBox(ro, rd, uBoxMin, uBoxMax);
  float tStart = max(0.0, hit.x);
  float tEnd = clampAnalyticalOcclusion(ro, rd, hit.y);
  if (tEnd <= tStart) {
    discard;
  }

  // Cap march span to keep step resolution crisp even at grazing horizon angles
  float maxSpan = mix(240.0, 74.0, uLayerMode);
  float marchLen = min(tEnd - tStart, maxSpan);
  float stepLen = marchLen / float(VAPOR_STEPS);
  float jitter = ign(gl_FragCoord.xy);

  // Strong Henyey-Greenstein Mie forward scattering (g1 = 0.78) + wide golden halo + twilight back-scatter
  float cosTheta = dot(rd, uSunDir);
  float phaseFwdStrong = hgPhaseNorm(cosTheta, 0.78);
  float phaseFwdWide = hgPhaseNorm(cosTheta, 0.28);
  float phaseBack = hgPhaseNorm(cosTheta, -0.26);

  // Blazing golden-apricot California Pacific sunset lighting palette
  vec3 moltenGoldSun = vec3(1.72, 0.96, 0.44);
  vec3 apricotSilverRim = vec3(2.02, 1.20, 0.58);
  vec3 twilightSkyTop = vec3(0.56, 0.48, 0.66);
  vec3 slateLavenderUnder = vec3(0.24, 0.25, 0.38);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < VAPOR_STEPS; ++i) {
    float t = tStart + (float(i) + jitter) * stepLen;
    vec3 p = ro + rd * t;

    float density = sampleCoastalDensity(p, uTime);
    if (density > 0.00008) {
      // 2-tap directional sun self-shadowing (scaled to 10cm world)
      float occNear = sampleCoastalMacroShadow(p + uSunDir * 7.5, uTime);
      float occFar = sampleCoastalMacroShadow(p + uSunDir * 22.0, uTime);
      float sunOptDepth = occNear * 12.0 + occFar * 18.0;

      // Dual-octave Beer-Lambert sun transmission
      float sunDirectTrans = exp(-sunOptDepth);
      float sunMultiTrans = exp(-sunOptDepth * 0.28);

      // Beer-powder multi-scattering term for luminous sunlit billow edges
      float localOptical = density * 56.0;
      float powder = 1.0 - exp(-2.2 * localOptical);
      float heightFactor = clamp((p.y - uFullMin.y) / (uFullMax.y - uFullMin.y), 0.0, 1.0);

      float silverLining = clamp(phaseFwdStrong * 0.22, 0.0, 2.45) * mix(0.45, 1.25, powder);
      float warmPhase = 0.30 + 0.42 * phaseFwdWide;

      vec3 directGold = moltenGoldSun * (sunDirectTrans * 0.72 + sunMultiTrans * 0.38) * warmPhase;
      vec3 rimGlow = apricotSilverRim * (sunDirectTrans * 0.55 + sunMultiTrans * 0.45) * silverLining;
      vec3 directSun = (directGold + rimGlow) * mix(0.68, 1.18, powder) * mix(0.76, 1.14, heightFactor);

      vec3 ambientFill = mix(slateLavenderUnder, twilightSkyTop, 0.24 + 0.76 * heightFactor)
                       * (0.52 + 0.26 * phaseBack)
                       * mix(0.78, 1.10, 1.0 - sunDirectTrans * 0.35);

      vec3 inScatterLight = directSun + ambientFill;

      // Beer-Lambert transmittance + energy-conserving step integration
      float stepTrans = exp(-density * stepLen);
      float stepAlpha = 1.0 - stepTrans;
      accumLight += transmittance * inScatterLight * stepAlpha;
      transmittance *= stepTrans;

      if (transmittance < 0.04) {
        break;
      }
    }
  }

  float rawAlpha = 1.0 - transmittance;
  if (rawAlpha < 0.001) {
    discard;
  }

  float maxAlpha = mix(OCEAN_MAX_ALPHA, PLATFORM_MAX_ALPHA, uLayerMode);
  float finalAlpha = min(rawAlpha, maxAlpha);
  vec3 finalColor = accumLight / max(rawAlpha, 1e-4);
  // Gentle filmic shoulder so peak sunset glow stays rich inside 8-bit UNORM premultiplied RGBA
  finalColor = finalColor / (1.0 + max(finalColor - 0.85, 0.0) * 0.45);
  fragColor = vec4(min(finalColor * finalAlpha, vec3(1.0)), finalAlpha);
}
`;
}

// ===========================================================================
// Volume B — Golden Sunset Atmospheric Light Shafts Fragment Shader
// ===========================================================================
function createShaftsFragmentShader(steps: number): string {
  return /* glsl */ `
precision highp float;

in vec3 vWorldPos;
out vec4 fragColor;

uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uSunDir;
uniform float uTime;

${VOLUMETRIC_COMMON_GLSL}

const int SHAFT_STEPS = ${steps};
const float SHAFT_MAX_ALPHA = 0.30;

// Virtual sunset aperture plane on the western Pacific side (x = -90.0)
// Projecting back along uSunDir creates physically parallel golden sunset beams
// streaming across the misty island crest and through the coastal tree silhouettes.
const float SUN_APERTURE_X = -90.0;

float sampleSunsetShaftVisibility(vec3 p, float t) {
  float negSunX = max(-uSunDir.x, 0.14);
  float distToAperture = (p.x - SUN_APERTURE_X) / negSunX;
  if (distToAperture < -1.5) {
    return 0.0;
  }

  float ay = p.y + uSunDir.y * distToAperture;
  float az = p.z + uSunDir.z * distToAperture;

  // Gentle wind drift of marine cloud breaks & coastal Monterey cypress silhouettes
  vec2 drift = vec2(t * 0.22, -t * 0.09);
  vec2 ap = vec2(az, ay) + drift;

  // Broad sweeping sunset cloud-break & cypress-canopy corridors
  float bandCoord = ap.x * 0.115 + ap.y * 0.072;
  float macroBands = 0.5 + 0.5 * sin(bandCoord * 1.35 + noise3D(vec3(ap * 0.062, t * 0.02)) * 2.4);
  float cloudBreaks = noise3D(vec3(ap * 0.095, t * 0.025));
  float fineStreaks = noise3D(vec3(ap * 0.24 + vec2(4.7, 9.1), t * 0.04));

  float broadShaft = smoothstep(0.28, 0.80, macroBands * 0.52 + cloudBreaks * 0.48);
  float silkyRay = smoothstep(0.32, 0.82, fineStreaks);

  // Soft vertical window strongest across the island crest, timber platform, and tree crowns
  float verticalWindow = smoothstep(-25.0, -8.0, p.y) * smoothstep(28.0, 8.0, p.y);

  // Gentle attenuation as beams travel from western cliff (-90) across the island (+70)
  float reachFade = mix(1.0, 0.58, clamp((p.x - SUN_APERTURE_X) / 160.0, 0.0, 1.0));

  return verticalWindow * reachFade * broadShaft * mix(0.48, 1.0, silkyRay);
}

// Floating coastal mist illuminated by the golden sunset shafts
float sampleShaftDensity(vec3 p, float t, out float shaftVis) {
  shaftVis = sampleSunsetShaftVisibility(p, t);
  if (shaftVis < 0.003) {
    return 0.0;
  }

  // Smooth bounding-box feather so edges never appear
  float edgeX = smoothstep(uBoxMin.x, uBoxMin.x + 14.0, p.x)
              * smoothstep(uBoxMax.x, uBoxMax.x - 14.0, p.x);
  float edgeY = smoothstep(uBoxMin.y, uBoxMin.y + 4.5, p.y)
              * smoothstep(uBoxMax.y, uBoxMax.y - 6.0, p.y);
  float edgeZ = smoothstep(uBoxMin.z, uBoxMin.z + 10.0, p.z)
              * smoothstep(uBoxMax.z, uBoxMax.z - 10.0, p.z);
  float boxEnv = edgeX * edgeY * edgeZ;
  if (boxEnv < 0.002) {
    return 0.0;
  }

  // Readability pockets keep MacBook Air & water glass razor sharp
  float pocket = computeReadabilityPocket(p);
  if (pocket < 0.002) {
    return 0.0;
  }

  // Slow onshore mist drift catching the horizontal sunset beams
  vec3 wind = vec3(-t * 0.68, -t * 0.10, -t * 0.28);
  vec3 wp = p * 0.068 + wind * 0.62;
  vec3 warp = vec3(
    noise3D(wp + vec3(1.7, 9.2, 4.1)) - 0.5,
    noise3D(wp + vec3(12.3, 2.5, 8.7)) - 0.5,
    noise3D(wp + vec3(5.9, 14.1, 1.3)) - 0.5
  );
  float mistWisp = fbm3(p * 0.082 + wind + warp * 0.75);
  float mistMod = mix(0.46, 1.12, smoothstep(0.22, 0.78, mistWisp));

  return boxEnv * pocket * shaftVis * mistMod * 0.0095;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorldPos - cameraPosition);

  vec2 hit = intersectBox(ro, rd, uBoxMin, uBoxMax);
  float tStart = max(0.0, hit.x);
  float tEnd = clampAnalyticalOcclusion(ro, rd, hit.y);
  if (tEnd <= tStart) {
    discard;
  }

  float marchLen = min(tEnd - tStart, 165.0);
  float stepLen = marchLen / float(SHAFT_STEPS);
  float jitter = ign(gl_FragCoord.xy);

  // Strong Mie forward scattering (g1 = 0.78) for luminous golden sunset shafts
  float cosTheta = dot(rd, uSunDir);
  float phaseFwd = hgPhaseNorm(cosTheta, 0.78);
  float phaseWide = hgPhaseNorm(cosTheta, 0.25);
  float phaseBack = hgPhaseNorm(cosTheta, -0.22);
  float shaftPhase = 0.44 + 0.34 * phaseWide + 0.14 * phaseBack + clamp(phaseFwd * 0.16, 0.0, 1.65);

  vec3 moltenBeamColor = vec3(1.66, 0.94, 0.42);
  vec3 apricotFillColor = vec3(1.14, 0.66, 0.44);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < SHAFT_STEPS; ++i) {
    float t = tStart + (float(i) + jitter) * stepLen;
    vec3 p = ro + rd * t;

    float shaftVis = 0.0;
    float density = sampleShaftDensity(p, uTime, shaftVis);
    if (density > 0.00005) {
      float heightFactor = clamp((p.y - uBoxMin.y) / (uBoxMax.y - uBoxMin.y), 0.0, 1.0);
      float powder = 1.0 - exp(-2.2 * density * 64.0);

      vec3 inScatterLight = mix(apricotFillColor, moltenBeamColor, 0.55 + 0.45 * shaftVis)
                          * shaftPhase
                          * mix(0.76, 1.18, powder * (0.55 + 0.45 * heightFactor));

      float stepTrans = exp(-density * stepLen);
      float stepAlpha = 1.0 - stepTrans;
      accumLight += transmittance * inScatterLight * stepAlpha;
      transmittance *= stepTrans;

      if (transmittance < 0.04) {
        break;
      }
    }
  }

  float rawAlpha = 1.0 - transmittance;
  if (rawAlpha < 0.0008) {
    discard;
  }

  float finalAlpha = min(rawAlpha, SHAFT_MAX_ALPHA);
  vec3 finalColor = accumLight / max(rawAlpha, 1e-4);
  finalColor = finalColor / (1.0 + max(finalColor - 0.85, 0.0) * 0.45);
  fragColor = vec4(min(finalColor * finalAlpha, vec3(1.0)), finalAlpha);
}
`;
}

// ===========================================================================
// Fullscreen Linear Upsample Composite Quad Shaders (Main Pass)
// ===========================================================================
const COMPOSITE_VERTEX_SHADER = /* glsl */ `
out vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const COMPOSITE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

uniform sampler2D uVaporTex;
in vec2 vUv;
out vec4 fragColor;

void main() {
  vec4 vapor = texture(uVaporTex, vUv);
  if (vapor.a < 0.001) discard;
  fragColor = vapor;
}
`;

interface VolumeMeshHandle {
  readonly mesh: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  readonly timeUniform: { value: number };
}

function createCoastalVolumeMesh(
  name: string,
  meshMin: THREE.Vector3,
  meshMax: THREE.Vector3,
  fullMin: THREE.Vector3,
  fullMax: THREE.Vector3,
  sunDirNormalized: THREE.Vector3,
  layerMode: number,
  renderOrder: number,
  fragmentShader: string,
): VolumeMeshHandle {
  const size = new THREE.Vector3().subVectors(meshMax, meshMin);
  const center = new THREE.Vector3().addVectors(meshMin, meshMax).multiplyScalar(0.5);

  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const timeUniform = { value: 0.0 };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VOLUME_VERTEX_SHADER,
    fragmentShader,
    uniforms: {
      uBoxMin: { value: meshMin.clone() },
      uBoxMax: { value: meshMax.clone() },
      uFullMin: { value: fullMin.clone() },
      uFullMax: { value: fullMax.clone() },
      uSunDir: { value: sunDirNormalized.clone() },
      uTime: timeUniform,
      uLayerMode: { value: layerMode },
    },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(center);
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();

  return { mesh, timeUniform };
}

function createShaftsVolumeMesh(
  name: string,
  boxMin: THREE.Vector3,
  boxMax: THREE.Vector3,
  sunDirNormalized: THREE.Vector3,
  renderOrder: number,
  fragmentShader: string,
): VolumeMeshHandle {
  const size = new THREE.Vector3().subVectors(boxMax, boxMin);
  const center = new THREE.Vector3().addVectors(boxMin, boxMax).multiplyScalar(0.5);

  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const timeUniform = { value: 0.0 };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VOLUME_VERTEX_SHADER,
    fragmentShader,
    uniforms: {
      uBoxMin: { value: boxMin.clone() },
      uBoxMax: { value: boxMax.clone() },
      uSunDir: { value: sunDirNormalized.clone() },
      uTime: timeUniform,
    },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(center);
  mesh.renderOrder = renderOrder;
  mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();

  return { mesh, timeUniform };
}

/**
 * Builds the real-time half-resolution ray-marched volumetric coastal vapor &
 * sunset light-shaft system scaled cleanly to the true 1 unit = 10 cm world:
 * - Offscreen half-res WebGLRenderTarget (0.45x on "high", 0.33x on "low")
 * - Volume A: Rolling Pacific marine-layer fog banks (ocean/cove/dock + platform/cypress wisps)
 * - Volume B: Golden sunset atmospheric light shafts streaming across the island crest
 * - Single lightweight fullscreen composite quad in `group` with LinearFilter upsampling
 */
export function buildVolumetricVapor(
  sunDir: THREE.Vector3,
  qualityTier: VaporQualityTier = "high",
): VolumetricVaporAssembly {
  const group = new THREE.Group();
  group.name = "VolumetricVaporAssembly";

  const sunDirNormalized = sunDir.clone();
  if (sunDirNormalized.lengthSq() < 1e-6) {
    sunDirNormalized.set(-180.0, 42.0, -32.0).normalize();
  } else {
    sunDirNormalized.normalize();
  }

  // Dedicated offscreen half-resolution render target (premultiplied 8-bit RGBA, LinearFilter)
  const rtScale = qualityTier === "high" ? 0.45 : 0.33;
  const vaporRT = new THREE.WebGLRenderTarget(320, 180, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: false,
    stencilBuffer: false,
  });
  vaporRT.texture.generateMipmaps = false;

  // Half-resolution IGN-jittered ray-march steps: 11 on "low", 16 on "high"
  const marchSteps = qualityTier === "low" ? 11 : 16;
  const coastalFragmentShader = createCoastalFragmentShader(marchSteps);
  const shaftsFragmentShader = createShaftsFragmentShader(marchSteps);

  const coastalOcean = createCoastalVolumeMesh(
    "CoastalMarineVaporOceanVolume",
    COASTAL_OCEAN_MESH_MIN,
    COASTAL_OCEAN_MESH_MAX,
    COASTAL_MIN,
    COASTAL_MAX,
    sunDirNormalized,
    0.0,
    1,
    coastalFragmentShader,
  );

  const coastalPlatform = createCoastalVolumeMesh(
    "CoastalMarineVaporPlatformVolume",
    COASTAL_PLATFORM_MESH_MIN,
    COASTAL_PLATFORM_MESH_MAX,
    COASTAL_MIN,
    COASTAL_MAX,
    sunDirNormalized,
    1.0,
    2,
    coastalFragmentShader,
  );

  const sunsetShafts = createShaftsVolumeMesh(
    "SunsetGodRayShaftsVolume",
    SHAFTS_MIN,
    SHAFTS_MAX,
    sunDirNormalized,
    3,
    shaftsFragmentShader,
  );

  // Offscreen scene holding the ray-marched volumes (rendered into vaporRT in renderPass)
  const vaporScene = new THREE.Scene();
  vaporScene.add(coastalOcean.mesh, coastalPlatform.mesh, sunsetShafts.mesh);

  // Single lightweight fullscreen composite quad in `group` (< 0.05 ms main-pass cost)
  const compositeGeo = new THREE.PlaneGeometry(2, 2);
  const compositeMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: COMPOSITE_VERTEX_SHADER,
    fragmentShader: COMPOSITE_FRAGMENT_SHADER,
    uniforms: {
      uVaporTex: { value: vaporRT.texture },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    toneMapped: false,
  });

  const compositeQuad = new THREE.Mesh(compositeGeo, compositeMat);
  compositeQuad.name = "VolumetricVaporCompositeQuad";
  compositeQuad.frustumCulled = false;
  compositeQuad.renderOrder = 10;
  compositeQuad.matrixAutoUpdate = false;
  compositeQuad.updateMatrix();
  group.add(compositeQuad);

  // Pre-allocated scratch objects for zero-GC per-frame renderPass
  const drawingBufSize = new THREE.Vector2();
  const savedClearColor = new THREE.Color();
  const clearBlack = new THREE.Color(0x000000);

  const update = (elapsedSec: number): void => {
    coastalOcean.timeUniform.value = elapsedSec;
    coastalPlatform.timeUniform.value = elapsedSec;
    sunsetShafts.timeUniform.value = elapsedSec;
  };

  const renderPass = (
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
  ): void => {
    renderer.getDrawingBufferSize(drawingBufSize);
    const targetW = Math.max(160, Math.round(drawingBufSize.x * rtScale));
    const targetH = Math.max(90, Math.round(drawingBufSize.y * rtScale));
    if (vaporRT.width !== targetW || vaporRT.height !== targetH) {
      vaporRT.setSize(targetW, targetH);
    }

    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.getClearColor(savedClearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    renderer.setRenderTarget(vaporRT);
    renderer.autoClear = false;
    renderer.setClearColor(clearBlack, 0);
    renderer.clear(true, false, false);
    renderer.render(vaporScene, camera);

    renderer.setClearColor(savedClearColor, prevClearAlpha);
    renderer.autoClear = prevAutoClear;
    renderer.setRenderTarget(prevTarget);
  };

  const dispose = (): void => {
    coastalOcean.mesh.geometry.dispose();
    coastalOcean.mesh.material.dispose();
    coastalPlatform.mesh.geometry.dispose();
    coastalPlatform.mesh.material.dispose();
    sunsetShafts.mesh.geometry.dispose();
    sunsetShafts.mesh.material.dispose();
    compositeGeo.dispose();
    compositeMat.dispose();
    vaporRT.dispose();
  };

  return {
    group,
    update,
    renderPass,
    dispose,
  };
}
