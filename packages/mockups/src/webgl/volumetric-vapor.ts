import * as THREE from "three";

export interface VolumetricVaporAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

// ===========================================================================
// Volume Bounds (World Coordinates)
// ===========================================================================

// Volume A — Prominent, Rolling Pacific Marine-Layer Vapor Banks
// Spans the Pacific Ocean (-72..-10), cliff edge, wide-plank teak deck (y ≈ -2.35),
// open stone pavilion, and right-side coastal grove (+16).
// Split cleanly into two depth-safe BackSide meshes so hardware depth testing
// lets fog render over BOTH the ocean (y = -6.4) and teak deck (y = -2.36)
// while cleanly protecting the MacBook Air, walnut desk, and water glass.
const COASTAL_MIN = new THREE.Vector3(-72.0, -6.6, -52.0);
const COASTAL_MAX = new THREE.Vector3(16.0, 3.6, 52.0);

// A1 mesh bottom sits just above OCEAN_Y (-6.4) so it passes depthTest over the entire Pacific.
const COASTAL_OCEAN_MESH_MIN = new THREE.Vector3(-72.0, -6.25, -52.0);
const COASTAL_OCEAN_MESH_MAX = new THREE.Vector3(16.0, 3.6, 52.0);

// A2 mesh bottom sits just above DECK_TOP_Y (-2.36) so drifting wisps pass depthTest
// right across the wide-plank teak deck, stone terrace, and right-side coastal grove.
const COASTAL_TERRACE_MESH_MIN = new THREE.Vector3(-13.5, -2.28, -18.0);
const COASTAL_TERRACE_MESH_MAX = new THREE.Vector3(16.0, 3.6, 18.0);

// Volume B — Visible Golden Sunset Volumetric Light Shafts
// Streams horizontally/diagonally from the low Pacific sunset on the left (-X)
// across the open terrace and into the wooded right-side grove.
const SHAFTS_MIN = new THREE.Vector3(-18.0, -2.4, -9.0);
const SHAFTS_MAX = new THREE.Vector3(12.0, 5.2, 9.0);

// Volume B mesh bottom sits just above DECK_TOP_Y (-2.36) so sunset god-rays
// pass depthTest over the teak deck and ocean while depth-protecting foreground props.
const SHAFTS_MESH_MIN = new THREE.Vector3(-18.0, -2.26, -9.0);
const SHAFTS_MESH_MAX = new THREE.Vector3(12.0, 5.2, 9.0);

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
// - 3D Gaussian readability clearing pocket for MacBook Air screen & water glass
const VOLUMETRIC_COMMON_GLSL = /* glsl */ `
const float PI = 3.14159265359;

// Smart Readability Pocket centers & radii
const vec3 SCREEN_POCKET_CENTER = vec3(0.32, 1.02, 0.10);
const float SCREEN_POCKET_RADIUS = 2.1;
const vec3 GLASS_POCKET_CENTER = vec3(-2.05, 0.42, 0.44);
const float GLASS_POCKET_RADIUS = 1.1;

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

// Gentle, invisible 3D Gaussian clearing pocket keeping MacBook screen & water glass razor sharp
float computeReadabilityPocket(vec3 p) {
  vec3 dScreen = p - SCREEN_POCKET_CENTER;
  float gScreen = exp(-dot(dScreen, dScreen) / (SCREEN_POCKET_RADIUS * SCREEN_POCKET_RADIUS));
  float clearScreen = pow(max(1.0 - gScreen, 0.0), 1.35);

  vec3 dGlass = p - GLASS_POCKET_CENTER;
  float gGlass = exp(-dot(dGlass, dGlass) / (GLASS_POCKET_RADIUS * GLASS_POCKET_RADIUS));
  float clearGlass = pow(max(1.0 - gGlass, 0.0), 1.35);

  return clearScreen * clearGlass;
}
`;

// ===========================================================================
// Volume A — Prominent Rolling Pacific Marine-Layer Vapor Fragment Shader
// ===========================================================================
// uLayerMode = 0.0 -> A1 (Ocean & Cliffside Marine-Layer Banks, opacity up to 0.68)
// uLayerMode = 1.0 -> A2 (Teak Deck, Pavilion & Coastal Grove Drifting Wisps, opacity 0.24..0.34)
const COASTAL_FRAGMENT_SHADER = /* glsl */ `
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

const int VAPOR_STEPS = 24;
const float OCEAN_MAX_ALPHA = 0.68;
const float TERRACE_MAX_ALPHA = 0.34;

// Partition weight separating A1 (ocean/cliff/far banks) from A2 (deck/terrace/grove wisps)
// without any double-blending seam.
float terraceRegionMask(vec3 p) {
  float mx = smoothstep(-13.2, -9.8, p.x);
  float my = smoothstep(-2.45, -1.95, p.y);
  float mz = smoothstep(-17.8, -14.2, p.z) * smoothstep(17.8, 14.2, p.z);
  return mx * my * mz;
}

// Physically sculpted coastal marine layer with 2-octave curl-like domain warp
float sampleCoastalDensity(vec3 p, float t) {
  // Smooth outer boundary envelope of the full coastal volume so box edges never show
  float edgeX = smoothstep(uFullMin.x, uFullMin.x + 11.0, p.x)
              * smoothstep(uFullMax.x, uFullMax.x - 4.0, p.x);
  float edgeZ = smoothstep(uFullMin.z, uFullMin.z + 10.0, p.z)
              * smoothstep(uFullMax.z, uFullMax.z - 10.0, p.z);
  float edgeY = smoothstep(uFullMin.y, uFullMin.y + 0.55, p.y)
              * smoothstep(uFullMax.y, uFullMax.y - 1.25, p.y);

  float macroEnv = edgeX * edgeZ * edgeY;
  if (macroEnv < 0.002) {
    return 0.0;
  }

  // Seamless partition between A1 (ocean/cliff) and A2 (deck/terrace/grove)
  float inTerrace = terraceRegionMask(p);
  float layerWeight = mix(1.0 - inTerrace, inTerrace, uLayerMode);
  if (layerWeight < 0.002) {
    return 0.0;
  }

  // Readability pocket keeps MacBook Air screen & water glass crystal clear
  float pocket = computeReadabilityPocket(p);
  if (pocket < 0.002) {
    return 0.0;
  }

  // Smooth onshore breeze advection from Pacific (-X) toward deck & grove (+X, +Z)
  // with slow upward billowing curls (+Y)
  vec3 wind = vec3(-t * 0.34, -t * 0.048, -t * 0.14);

  // Two-octave curl-like velocity domain warp for fluid rolling & eddying mist
  vec3 wp1 = p * 0.072 + wind * 0.52;
  vec3 warp1 = vec3(
    noise3D(wp1 + vec3(0.0, 11.3, 4.7)) - 0.5,
    noise3D(wp1 + vec3(17.1, 0.0, 9.2)) - 0.5,
    noise3D(wp1 + vec3(6.4, 23.8, 0.0)) - 0.5
  );

  vec3 wp2 = p * 0.175 + warp1 * 1.25 + wind * 0.92;
  vec3 warp2 = vec3(
    noise3D(wp2 + vec3(3.1, 19.4, 13.7)) - 0.5,
    noise3D(wp2 + vec3(14.9, 5.2, 21.1)) - 0.5,
    noise3D(wp2 + vec3(27.3, 8.6, 2.9)) - 0.5
  );

  // Vertical curl lift gives billowing tops over the ocean and cliff edge
  vec3 curlOffset = warp1 * vec3(1.65, 1.35, 1.65) + warp2 * vec3(0.65, 0.58, 0.65);
  vec3 advected = p * 0.105 + wind + curlOffset;
  float macroNoise = fbm3(advected);
  float fineNoise = fbm3(p * 0.24 + wind * 1.38 + warp2 * 0.95);

  // 1) Rolling Pacific marine-layer banks & cliffside billows (x ∈ [-72, -7])
  float heightNorm = clamp((p.y - uFullMin.y) / (uFullMax.y - uFullMin.y), 0.0, 1.0);
  float oceanStrata = smoothstep(0.0, 0.10, heightNorm) * (1.0 - smoothstep(0.46, 0.96, heightNorm));
  float cliffBillow = exp(-pow((p.y + 1.35) / 2.45, 2.0)) * smoothstep(-36.0, -9.5, p.x);
  float oceanZone = 1.0 - smoothstep(-13.5, -5.5, p.x);

  float bankShape = smoothstep(0.30, 0.74, macroNoise);
  float bankDetail = mix(0.62, 1.18, smoothstep(0.28, 0.78, fineNoise));
  float oceanBank = bankShape * bankDetail * (oceanStrata * 1.05 + cliffBillow * 0.85) * oceanZone;

  // 2) Drifting deck, terrace & pavilion wisps (x ∈ [-13, +16], y ≈ -2.35..+2.8)
  // Creeps right across the wide-plank teak deck and sends delicate tendrils into the grove
  float deckFloorBand = exp(-pow((p.y + 1.75) / 1.35, 2.0));
  float pavilionTendrilBand = exp(-pow((p.y - 0.55) / 2.15, 2.0)) * 0.62;
  float groveDrift = smoothstep(2.0, 12.0, p.x) * exp(-pow((p.y - 0.2) / 2.6, 2.0)) * 0.78;
  float terraceZone = smoothstep(-16.0, -9.5, p.x);

  float wispShape = smoothstep(0.34, 0.76, macroNoise * 0.55 + fineNoise * 0.45);
  float terraceWisps = wispShape * (deckFloorBand * 0.95 + pavilionTendrilBand + groveDrift) * terraceZone;

  // Combine with calibrated extinction for lush ocean banks (up to 0.68 alpha)
  // and unmistakable, silky drifting deck/terrace tendrils (0.24..0.34 alpha)
  float combined = oceanBank * 0.095 + terraceWisps * 0.044;

  return macroEnv * layerWeight * pocket * combined;
}

// Fast macro density for 2-tap directional sun self-shadowing
float sampleCoastalMacroShadow(vec3 p, float t) {
  vec3 wind = vec3(-t * 0.34, -t * 0.048, -t * 0.14);
  float n = noise3D(p * 0.105 + wind);
  float heightNorm = clamp((p.y - uFullMin.y) / (uFullMax.y - uFullMin.y), 0.0, 1.0);
  float strata = 1.0 - smoothstep(0.42, 0.94, heightNorm);
  float oceanWeight = mix(0.48, 1.0, 1.0 - smoothstep(-14.0, 4.0, p.x));
  return smoothstep(0.30, 0.76, n) * strata * oceanWeight * 0.092;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorldPos - cameraPosition);

  vec2 hit = intersectBox(ro, rd, uBoxMin, uBoxMax);
  float tStart = max(0.0, hit.x);
  float tEnd = hit.y;
  if (tEnd <= tStart) {
    discard;
  }

  // Cap march span to keep step resolution crisp even at grazing horizon angles
  float maxSpan = mix(76.0, 34.0, uLayerMode);
  float marchLen = min(tEnd - tStart, maxSpan);
  float stepLen = marchLen / float(VAPOR_STEPS);
  float jitter = ign(gl_FragCoord.xy);

  // Strong Mie forward scattering (g1 = 0.78) + wide golden halo + twilight back-scatter
  float cosTheta = dot(rd, uSunDir);
  float phaseFwdStrong = hgPhaseNorm(cosTheta, 0.78);
  float phaseFwdWide = hgPhaseNorm(cosTheta, 0.28);
  float phaseBack = hgPhaseNorm(cosTheta, -0.26);

  // California Pacific sunset linear lighting palette:
  // - Molten-gold & warm apricot sunlit rims toward the setting sun (-X)
  // - Cool twilight slate-lavender undersides & shadowed billows
  // - Soft Pacific horizon twilight bounce
  vec3 moltenGoldSun = vec3(1.68, 0.96, 0.44);
  vec3 apricotSilverRim = vec3(1.95, 1.18, 0.58);
  vec3 twilightSkyTop = vec3(0.56, 0.48, 0.66);
  vec3 slateLavenderUnder = vec3(0.24, 0.25, 0.38);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < VAPOR_STEPS; ++i) {
    float t = tStart + (float(i) + jitter) * stepLen;
    vec3 p = ro + rd * t;

    float density = sampleCoastalDensity(p, uTime);
    if (density > 0.0002) {
      // 2-tap directional sun self-shadowing (near crest + deep billow occlusion)
      float occNear = sampleCoastalMacroShadow(p + uSunDir * 2.2, uTime);
      float occFar = sampleCoastalMacroShadow(p + uSunDir * 6.8, uTime);
      float sunOptDepth = occNear * 3.8 + occFar * 5.4;

      // Dual-octave Beer-Lambert sun transmission (preserves luminous multi-scatter depth)
      float sunDirectTrans = exp(-sunOptDepth);
      float sunMultiTrans = exp(-sunOptDepth * 0.28);

      // Multi-scattering beer-powder term: 1.0 - exp(-2.2 * density) scaled to optical thickness
      float localOptical = density * 18.0;
      float powder = 1.0 - exp(-2.2 * localOptical);
      float heightFactor = clamp((p.y - uFullMin.y) / (uFullMax.y - uFullMin.y), 0.0, 1.0);

      // Silver-lining forward scatter ignites sunlit billow edges looking toward the left sunset
      float silverLining = clamp(phaseFwdStrong * 0.22, 0.0, 2.4) * mix(0.45, 1.25, powder);
      float warmPhase = 0.30 + 0.42 * phaseFwdWide;

      vec3 directGold = moltenGoldSun * (sunDirectTrans * 0.72 + sunMultiTrans * 0.38) * warmPhase;
      vec3 rimGlow = apricotSilverRim * (sunDirectTrans * 0.55 + sunMultiTrans * 0.45) * silverLining;
      vec3 directSun = (directGold + rimGlow) * mix(0.68, 1.18, powder) * mix(0.76, 1.14, heightFactor);

      // Sculpted twilight slate-lavender undersides vs. dusky lavender-peach upper sky fill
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

  float maxAlpha = mix(OCEAN_MAX_ALPHA, TERRACE_MAX_ALPHA, uLayerMode);
  float finalAlpha = min(rawAlpha, maxAlpha);
  vec3 finalColor = accumLight / max(rawAlpha, 1e-4);
  fragColor = vec4(finalColor, finalAlpha);
}
`;

// ===========================================================================
// Volume B — Visible Golden Sunset Volumetric Light Shafts Fragment Shader
// ===========================================================================
const SHAFTS_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

in vec3 vWorldPos;
out vec4 fragColor;

uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uSunDir;
uniform float uTime;

${VOLUMETRIC_COMMON_GLSL}

const int SHAFT_STEPS = 24;
const float SHAFT_MAX_ALPHA = 0.32;

// Virtual sunset aperture plane on the Pacific/left side (x = -18.0)
// Projecting back along uSunDir (toward -X, +Y, -Z) creates physically parallel
// sunset god-rays streaming horizontally/diagonally across the terrace into the grove.
const float SUN_APERTURE_X = -18.0;

float sampleSunsetShaftVisibility(vec3 p, float t) {
  // uSunDir points toward the low setting sun on the left (-X)
  float negSunX = max(-uSunDir.x, 0.14);
  float distToAperture = (p.x - SUN_APERTURE_X) / negSunX;
  if (distToAperture < -0.5) {
    return 0.0;
  }

  // Exact ray-plane intersection coordinate on the left-side sunset aperture
  float ay = p.y + uSunDir.y * distToAperture;
  float az = p.z + uSunDir.z * distToAperture;

  // Gentle wind drift of distant marine cloud breaks & coastal foliage silhouettes
  vec2 drift = vec2(t * 0.065, -t * 0.028);
  vec2 ap = vec2(az, ay) + drift;

  // Broad sweeping sunset cloud-break / pavilion-eave corridors (3-5 distinct beams)
  float bandCoord = ap.x * 0.42 + ap.y * 0.26;
  float macroBands = 0.5 + 0.5 * sin(bandCoord * 1.35 + noise3D(vec3(ap * 0.22, t * 0.02)) * 2.4);
  float cloudBreaks = noise3D(vec3(ap * 0.34, t * 0.025));
  float fineStreaks = noise3D(vec3(ap * 0.88 + vec2(4.7, 9.1), t * 0.04));

  float broadShaft = smoothstep(0.28, 0.80, macroBands * 0.52 + cloudBreaks * 0.48);
  float silkyRay = smoothstep(0.32, 0.82, fineStreaks);

  // Soft vertical horizon envelope: strongest skimming across the terrace & into the grove
  float verticalWindow = smoothstep(-2.3, -0.4, p.y) * smoothstep(5.2, 1.4, p.y);

  // Subtle distance attenuation as shafts travel from left (-18) into the right grove (+12)
  float reachFade = mix(1.0, 0.62, clamp((p.x - SUN_APERTURE_X) / 30.0, 0.0, 1.0));

  return verticalWindow * reachFade * broadShaft * mix(0.48, 1.0, silkyRay);
}

// Floating coastal mist illuminated by the sunset god-rays
float sampleShaftDensity(vec3 p, float t, out float shaftVis) {
  shaftVis = sampleSunsetShaftVisibility(p, t);
  if (shaftVis < 0.003) {
    return 0.0;
  }

  // Smooth bounding-box feather so edges never appear
  float edgeX = smoothstep(uBoxMin.x, uBoxMin.x + 2.8, p.x)
              * smoothstep(uBoxMax.x, uBoxMax.x - 2.6, p.x);
  float edgeY = smoothstep(uBoxMin.y, uBoxMin.y + 0.75, p.y)
              * smoothstep(uBoxMax.y, uBoxMax.y - 1.15, p.y);
  float edgeZ = smoothstep(uBoxMin.z, uBoxMin.z + 1.8, p.z)
              * smoothstep(uBoxMax.z, uBoxMax.z - 1.8, p.z);
  float boxEnv = edgeX * edgeY * edgeZ;
  if (boxEnv < 0.002) {
    return 0.0;
  }

  // Smart Readability Pocket keeps MacBook Air screen & water glass crisp
  float pocket = computeReadabilityPocket(p);
  if (pocket < 0.002) {
    return 0.0;
  }

  // Slow onshore mist drift catching the horizontal sunset beams
  vec3 wind = vec3(-t * 0.22, -t * 0.032, -t * 0.09);
  vec3 wp = p * 0.24 + wind * 0.65;
  vec3 warp = vec3(
    noise3D(wp + vec3(1.7, 9.2, 4.1)) - 0.5,
    noise3D(wp + vec3(12.3, 2.5, 8.7)) - 0.5,
    noise3D(wp + vec3(5.9, 14.1, 1.3)) - 0.5
  );
  float mistWisp = fbm3(p * 0.28 + wind + warp * 0.75);
  float mistMod = mix(0.46, 1.12, smoothstep(0.22, 0.78, mistWisp));

  return boxEnv * pocket * shaftVis * mistMod * 0.036;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorldPos - cameraPosition);

  vec2 hit = intersectBox(ro, rd, uBoxMin, uBoxMax);
  float tStart = max(0.0, hit.x);
  float tEnd = hit.y;
  if (tEnd <= tStart) {
    discard;
  }

  float marchLen = min(tEnd - tStart, 36.0);
  float stepLen = marchLen / float(SHAFT_STEPS);
  float jitter = ign(gl_FragCoord.xy);

  // Strong Mie forward scattering (g1 = 0.78) for luminous golden sunset shafts
  float cosTheta = dot(rd, uSunDir);
  float phaseFwd = hgPhaseNorm(cosTheta, 0.78);
  float phaseWide = hgPhaseNorm(cosTheta, 0.25);
  float phaseBack = hgPhaseNorm(cosTheta, -0.22);
  float shaftPhase = 0.44 + 0.34 * phaseWide + 0.14 * phaseBack + clamp(phaseFwd * 0.16, 0.0, 1.65);

  vec3 moltenBeamColor = vec3(1.62, 0.92, 0.42);
  vec3 apricotFillColor = vec3(1.12, 0.66, 0.44);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < SHAFT_STEPS; ++i) {
    float t = tStart + (float(i) + jitter) * stepLen;
    vec3 p = ro + rd * t;

    float shaftVis = 0.0;
    float density = sampleShaftDensity(p, uTime, shaftVis);
    if (density > 0.00015) {
      float heightFactor = clamp((p.y - uBoxMin.y) / (uBoxMax.y - uBoxMin.y), 0.0, 1.0);
      float powder = 1.0 - exp(-2.2 * density * 20.0);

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
  fragColor = vec4(finalColor, finalAlpha);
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
): VolumeMeshHandle {
  const size = new THREE.Vector3().subVectors(meshMax, meshMin);
  const center = new THREE.Vector3().addVectors(meshMin, meshMax).multiplyScalar(0.5);

  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const timeUniform = { value: 0.0 };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VOLUME_VERTEX_SHADER,
    fragmentShader: COASTAL_FRAGMENT_SHADER,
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
    depthTest: true,
    blending: THREE.NormalBlending,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(center);
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;

  return { mesh, timeUniform };
}

function createShaftsVolumeMesh(
  name: string,
  meshMin: THREE.Vector3,
  meshMax: THREE.Vector3,
  logicalMin: THREE.Vector3,
  logicalMax: THREE.Vector3,
  sunDirNormalized: THREE.Vector3,
): VolumeMeshHandle {
  const size = new THREE.Vector3().subVectors(meshMax, meshMin);
  const center = new THREE.Vector3().addVectors(meshMin, meshMax).multiplyScalar(0.5);

  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const timeUniform = { value: 0.0 };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VOLUME_VERTEX_SHADER,
    fragmentShader: SHAFTS_FRAGMENT_SHADER,
    uniforms: {
      uBoxMin: { value: logicalMin.clone() },
      uBoxMax: { value: logicalMax.clone() },
      uSunDir: { value: sunDirNormalized.clone() },
      uTime: timeUniform,
    },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.position.copy(center);
  mesh.renderOrder = 6;
  mesh.frustumCulled = false;

  return { mesh, timeUniform };
}

/**
 * Builds the real-time ray-marched volumetric coastal vapor & sunset god-ray shaft system:
 * - Volume A: Prominent rolling Pacific marine-layer vapor banks (ocean/cliff + teak deck/terrace/grove)
 * - Volume B: Visible golden sunset volumetric light shafts streaming from the left Pacific sunset (-X)
 */
export function buildVolumetricVapor(sunDir: THREE.Vector3): VolumetricVaporAssembly {
  const group = new THREE.Group();
  group.name = "VolumetricVaporAssembly";

  const sunDirNormalized = sunDir.clone();
  if (sunDirNormalized.lengthSq() < 1e-6) {
    sunDirNormalized.set(-28.0, 7.2, -4.5).normalize();
  } else {
    sunDirNormalized.normalize();
  }

  const coastalOcean = createCoastalVolumeMesh(
    "CoastalMarineVaporOceanVolume",
    COASTAL_OCEAN_MESH_MIN,
    COASTAL_OCEAN_MESH_MAX,
    COASTAL_MIN,
    COASTAL_MAX,
    sunDirNormalized,
    0.0,
  );

  const coastalTerrace = createCoastalVolumeMesh(
    "CoastalMarineVaporTerraceVolume",
    COASTAL_TERRACE_MESH_MIN,
    COASTAL_TERRACE_MESH_MAX,
    COASTAL_MIN,
    COASTAL_MAX,
    sunDirNormalized,
    1.0,
  );

  const sunsetShafts = createShaftsVolumeMesh(
    "SunsetGodRayShaftsVolume",
    SHAFTS_MESH_MIN,
    SHAFTS_MESH_MAX,
    SHAFTS_MIN,
    SHAFTS_MAX,
    sunDirNormalized,
  );

  group.add(coastalOcean.mesh, coastalTerrace.mesh, sunsetShafts.mesh);

  const update = (elapsedSec: number): void => {
    coastalOcean.timeUniform.value = elapsedSec;
    coastalTerrace.timeUniform.value = elapsedSec;
    sunsetShafts.timeUniform.value = elapsedSec;
  };

  const dispose = (): void => {
    coastalOcean.mesh.geometry.dispose();
    coastalOcean.mesh.material.dispose();
    coastalTerrace.mesh.geometry.dispose();
    coastalTerrace.mesh.material.dispose();
    sunsetShafts.mesh.geometry.dispose();
    sunsetShafts.mesh.material.dispose();
  };

  return {
    group,
    update,
    dispose,
  };
}
