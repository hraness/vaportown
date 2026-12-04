import * as THREE from "three";

export interface VolumetricVaporAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

// ===========================================================================
// Volume Bounds (World Coordinates)
// ===========================================================================

// Volume A — Coastal Marine-Layer Vapor drifting off the Pacific, curling over
// the rocky bluff and creeping gently along the teak deck edge (y ≈ -2.35).
const COASTAL_MIN = new THREE.Vector3(-58.0, -6.6, -45.0);
const COASTAL_MAX = new THREE.Vector3(-4.2, 2.6, 45.0);

// Volume B — Sunlit Studio Atmospheric Vapor / God-Ray Shafts streaming
// through the right-side picture window (x = +5.8) along -sunDir.
const STUDIO_MIN = new THREE.Vector3(-3.5, -2.3, -4.1);
const STUDIO_MAX = new THREE.Vector3(5.9, 4.4, 3.8);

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
// - Dual-lobe Henyey-Greenstein phase function (Mie forward + sky back scatter)
const VOLUMETRIC_COMMON_GLSL = /* glsl */ `
const float PI = 3.14159265359;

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
`;

// ===========================================================================
// Volume A — Coastal Marine-Layer Vapor Fragment Shader
// ===========================================================================
const COASTAL_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

in vec3 vWorldPos;
out vec4 fragColor;

uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uSunDir;
uniform float uTime;

${VOLUMETRIC_COMMON_GLSL}

const int COASTAL_STEPS = 20;
const float COASTAL_MAX_ALPHA = 0.42;

// Physically sculpted coastal marine layer with 2-octave curl-like domain warp
float sampleCoastalDensity(vec3 p, float t) {
  // Smooth outer boundary envelope so bounding box edges never show
  float edgeX = smoothstep(uBoxMin.x, uBoxMin.x + 12.0, p.x);
  float edgeZ = smoothstep(uBoxMin.z, uBoxMin.z + 11.0, p.z)
              * smoothstep(uBoxMax.z, uBoxMax.z - 11.0, p.z);
  float edgeY = smoothstep(uBoxMin.y, uBoxMin.y + 0.65, p.y)
              * smoothstep(uBoxMax.y, uBoxMax.y - 1.35, p.y);

  // Natural onshore thinning as cool marine mist approaches the warm studio (x > -7.5)
  float studioFade = 1.0 - smoothstep(-9.2, uBoxMax.x, p.x);
  // Delicate low-lying wisps creeping gently over the teak deck edge (y ≈ -2.35)
  float deckZone = smoothstep(-10.5, -6.2, p.x) * (1.0 - smoothstep(-6.0, uBoxMax.x, p.x));
  float deckHeightMask = exp(-pow((p.y + 2.05) / 1.05, 2.0));

  float macroEnv = edgeX * edgeZ * edgeY;
  if (macroEnv < 0.002) {
    return 0.0;
  }

  // Marine layer vertical stratification: richest over the Pacific (-6.0..-2.2),
  // rolling lazily over the rocky bluff and thinning toward upper air
  float heightNorm = clamp((p.y - uBoxMin.y) / (uBoxMax.y - uBoxMin.y), 0.0, 1.0);
  float marineStrata = smoothstep(0.0, 0.14, heightNorm) * (1.0 - smoothstep(0.32, 0.88, heightNorm));
  float bluffCurl = exp(-pow((p.y + 2.45) / 1.85, 2.0)) * smoothstep(-28.0, -9.0, p.x);

  // Onshore breeze advection (drifting from Pacific -x toward bluff/deck +x with gentle +z cross-flow)
  vec3 wind = vec3(-t * 0.24, -t * 0.022, -t * 0.10);

  // Two-octave curl-like velocity domain warp for organic rolling & eddying wisps
  vec3 wp1 = p * 0.085 + wind * 0.55;
  vec3 warp1 = vec3(
    noise3D(wp1 + vec3(0.0, 11.3, 4.7)) - 0.5,
    noise3D(wp1 + vec3(17.1, 0.0, 9.2)) - 0.5,
    noise3D(wp1 + vec3(6.4, 23.8, 0.0)) - 0.5
  );

  vec3 wp2 = p * 0.19 + warp1 * 1.15 + wind * 0.95;
  vec3 warp2 = vec3(
    noise3D(wp2 + vec3(3.1, 19.4, 13.7)) - 0.5,
    noise3D(wp2 + vec3(14.9, 5.2, 21.1)) - 0.5,
    noise3D(wp2 + vec3(27.3, 8.6, 2.9)) - 0.5
  );

  vec3 advected = p * 0.125 + wind + warp1 * 1.45 + warp2 * 0.55;
  float n = fbm3(advected);

  // Sculpt billowing banks with wispy negative space so ocean & cliff remain readable
  float bankShape = smoothstep(0.37, 0.78, n);
  float fineWisp = smoothstep(0.44, 0.82, fbm3(p * 0.27 + wind * 1.35 + warp2 * 0.85));

  float oceanBank = bankShape * (marineStrata * 0.85 + bluffCurl * 0.55) * studioFade;
  float deckWisps = fineWisp * deckZone * deckHeightMask * 0.34;

  return macroEnv * (oceanBank + deckWisps) * 0.052;
}

// Cheap single-octave macro density for 1-tap directional self-shadowing
float sampleCoastalMacroShadow(vec3 p, float t) {
  vec3 wind = vec3(-t * 0.24, -t * 0.022, -t * 0.10);
  float n = noise3D(p * 0.125 + wind);
  float heightNorm = clamp((p.y - uBoxMin.y) / (uBoxMax.y - uBoxMin.y), 0.0, 1.0);
  float strata = 1.0 - smoothstep(0.32, 0.88, heightNorm);
  return smoothstep(0.38, 0.78, n) * strata * 0.05;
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

  // Cap march span to keep step density crisp even at grazing horizon angles
  float marchLen = min(tEnd - tStart, 64.0);
  float stepLen = marchLen / float(COASTAL_STEPS);
  float jitter = ign(gl_FragCoord.xy);

  // Dual-lobe Henyey-Greenstein phase function
  float cosTheta = dot(rd, uSunDir);
  float phaseFwd = hgPhaseNorm(cosTheta, 0.72);
  float phaseBack = hgPhaseNorm(cosTheta, -0.25);

  // Physical coastal lighting palette (linear space)
  vec3 sunWarmColor = vec3(1.18, 0.94, 0.68);
  vec3 skyCoolColor = vec3(0.44, 0.60, 0.78);
  vec3 oceanBounceColor = vec3(0.22, 0.36, 0.46);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < COASTAL_STEPS; ++i) {
    float t = tStart + (float(i) + jitter) * stepLen;
    vec3 p = ro + rd * t;

    float density = sampleCoastalDensity(p, uTime);
    if (density > 0.00025) {
      // 1-tap directional self-shadowing toward sun for sculptural lit tops & cool undersides
      float sunOcc = sampleCoastalMacroShadow(p + uSunDir * 2.4, uTime);
      float sunTrans = exp(-sunOcc * 4.2);

      // Multi-scattering powder approximation (bright silver edges & soft internal glow)
      float heightFactor = clamp((p.y - uBoxMin.y) / (uBoxMax.y - uBoxMin.y), 0.0, 1.0);
      float powder = 1.0 - exp(-2.0 * density * 14.0);
      float multiScatter = mix(0.55, 1.0, powder) * mix(0.72, 1.15, heightFactor);

      // Combine forward Mie golden scatter + cool sky back-scatter + ocean bounce
      vec3 directSun = sunWarmColor * sunTrans * (0.28 + 0.38 * phaseFwd) * multiScatter;
      vec3 skyAmbient = mix(oceanBounceColor, skyCoolColor, 0.32 + 0.68 * heightFactor)
                      * (0.58 + 0.24 * phaseBack);
      vec3 inScatterLight = directSun + skyAmbient;

      // Beer-Lambert transmittance + energy-conserving step integration
      float stepTrans = exp(-density * stepLen);
      float stepAlpha = 1.0 - stepTrans;
      accumLight += transmittance * inScatterLight * stepAlpha;
      transmittance *= stepTrans;

      if (transmittance < 0.05) {
        break;
      }
    }
  }

  float rawAlpha = 1.0 - transmittance;
  if (rawAlpha < 0.001) {
    discard;
  }

  float finalAlpha = min(rawAlpha, COASTAL_MAX_ALPHA);
  vec3 finalColor = accumLight / max(rawAlpha, 1e-4);
  fragColor = vec4(finalColor, finalAlpha);
}
`;

// ===========================================================================
// Volume B — Sunlit Studio Atmospheric Vapor / God-Ray Shafts Fragment Shader
// ===========================================================================
const STUDIO_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

in vec3 vWorldPos;
out vec4 fragColor;

uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uSunDir;
uniform float uTime;

${VOLUMETRIC_COMMON_GLSL}

const int STUDIO_STEPS = 20;
const float STUDIO_MAX_ALPHA = 0.13;

// Right-side MCM picture window geometry (x = +5.8, matching dappled-light.ts)
const float WIN_X = 5.8;
const float WIN_Y_MIN = -1.5;
const float WIN_Y_MAX = 4.4;
const float WIN_Z_MIN = -3.5;
const float WIN_Z_MAX = 3.5;
const float TRANSOM_Y = 3.25;
const float MULLION_Z_1 = -1.16;
const float MULLION_Z_2 = 1.16;

// MacBook Air readability guard center & radius
const vec3 SCREEN_CENTER = vec3(-0.32, 1.0, 0.10);

// Analytical window-frame mask + gently wind-swaying outdoor canopy gap field
float sampleSunShaftVisibility(vec3 p, float t) {
  float sunX = max(uSunDir.x, 0.12);
  float tWin = (WIN_X - p.x) / sunX;
  if (tWin < -0.15) {
    return 0.0;
  }

  float wy = p.y + uSunDir.y * tWin;
  float wz = p.z + uSunDir.z * tWin;

  // Distance-softened penumbra from solar angular diameter
  float penumbra = 0.09 + 0.022 * max(tWin, 0.0);

  float insideY = smoothstep(WIN_Y_MIN - penumbra, WIN_Y_MIN + penumbra, wy)
                * smoothstep(WIN_Y_MAX + penumbra, WIN_Y_MAX - penumbra, wy);
  float insideZ = smoothstep(WIN_Z_MIN - penumbra, WIN_Z_MIN + penumbra, wz)
                * smoothstep(WIN_Z_MAX + penumbra, WIN_Z_MAX - penumbra, wz);
  float windowMask = insideY * insideZ;
  if (windowMask < 0.002) {
    return 0.0;
  }

  // Mullion & transom bars carve architectural light ribbons through the air
  float barSoft = 0.045 + 0.016 * max(tWin, 0.0);
  float m1 = smoothstep(0.035, 0.035 + barSoft, abs(wz - MULLION_Z_1));
  float m2 = smoothstep(0.035, 0.035 + barSoft, abs(wz - MULLION_Z_2));
  float tr = smoothstep(0.035, 0.035 + barSoft, abs(wy - TRANSOM_Y));
  float frameMask = windowMask * m1 * m2 * tr;

  // Gently wind-swaying coastal tree canopy gap field outside the window (x ≈ 9.6)
  float tCanopy = (9.6 - p.x) / sunX;
  vec2 cp = vec2(
    p.z + uSunDir.z * tCanopy,
    p.y + uSunDir.y * tCanopy
  );
  vec2 sway = vec2(
    sin(t * 0.42 + cp.y * 0.55) * 0.18 + sin(t * 0.91 + cp.x * 0.8) * 0.06,
    cos(t * 0.36 + cp.x * 0.48) * 0.12
  );
  vec3 canopySample = vec3((cp + sway) * 0.48, t * 0.035);
  float leavesA = noise3D(canopySample);
  float leavesB = noise3D(canopySample * 2.15 + vec3(7.4, 3.1, -t * 0.02));
  float canopyGaps = smoothstep(0.32, 0.74, leavesA * 0.68 + leavesB * 0.32);

  // Keep shafts rich and legible without over-darkening
  return frameMask * mix(0.32, 1.0, canopyGaps);
}

// Delicate indoor airborne vapor / sunlit mist density with strict MacBook readability guard
float sampleStudioDensity(vec3 p, float t, out float shaftVis) {
  shaftVis = sampleSunShaftVisibility(p, t);
  if (shaftVis < 0.002) {
    return 0.0;
  }

  // Soft box-edge envelope so the indoor volume blends seamlessly into the room
  float edgeX = smoothstep(uBoxMin.x, uBoxMin.x + 1.6, p.x)
              * smoothstep(uBoxMax.x, uBoxMax.x - 0.35, p.x);
  float edgeY = smoothstep(uBoxMin.y, uBoxMin.y + 0.85, p.y)
              * smoothstep(uBoxMax.y, uBoxMax.y - 0.75, p.y);
  float edgeZ = smoothstep(uBoxMin.z, uBoxMin.z + 0.65, p.z)
              * smoothstep(uBoxMax.z, uBoxMax.z - 1.15, p.z);
  float boxEnv = edgeX * edgeY * edgeZ;
  if (boxEnv < 0.002) {
    return 0.0;
  }

  // Strict Readability Guard: clear spherical zone around the MacBook Air screen
  // (-0.32, 1.0, 0.10) with radius ~1.6 so the screen and glass caustics stay razor crisp
  float distScreen = length(p - SCREEN_CENTER);
  float screenGuard = smoothstep(0.95, 1.85, distScreen);

  // Subtle slow convective air drift in the warm sunlit studio
  vec3 drift = vec3(-t * 0.055, -t * 0.035, t * 0.028);
  vec3 wp = p * 0.38 + drift * 0.6;
  vec3 warp = vec3(
    noise3D(wp + vec3(1.7, 9.2, 4.1)) - 0.5,
    noise3D(wp + vec3(12.3, 2.5, 8.7)) - 0.5,
    noise3D(wp + vec3(5.9, 14.1, 1.3)) - 0.5
  );
  float wisp = fbm3(p * 0.42 + drift + warp * 0.65);

  // Gently stronger near the sunlit window, softening across the desk
  float windowProximity = mix(0.45, 1.0, smoothstep(uBoxMin.x, WIN_X, p.x));
  float mistMod = mix(0.42, 1.0, smoothstep(0.24, 0.80, wisp));

  return boxEnv * screenGuard * shaftVis * windowProximity * mistMod * 0.024;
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

  float marchLen = tEnd - tStart;
  float stepLen = marchLen / float(STUDIO_STEPS);
  float jitter = ign(gl_FragCoord.xy);

  // Dual-lobe Henyey-Greenstein phase function tuned for warm indoor sunbeams
  float cosTheta = dot(rd, uSunDir);
  float phaseFwd = hgPhaseNorm(cosTheta, 0.72);
  float phaseBack = hgPhaseNorm(cosTheta, -0.25);
  float shaftPhase = 0.52 + 0.34 * phaseFwd + 0.14 * phaseBack;

  vec3 goldenBeamColor = vec3(1.22, 0.96, 0.66);
  vec3 warmAmbientFill = vec3(0.86, 0.80, 0.72);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < STUDIO_STEPS; ++i) {
    float t = tStart + (float(i) + jitter) * stepLen;
    vec3 p = ro + rd * t;

    float shaftVis = 0.0;
    float density = sampleStudioDensity(p, uTime, shaftVis);
    if (density > 0.00015) {
      float heightFactor = clamp((p.y - uBoxMin.y) / (uBoxMax.y - uBoxMin.y), 0.0, 1.0);
      float powder = 1.0 - exp(-2.0 * density * 24.0);
      vec3 inScatterLight = mix(warmAmbientFill, goldenBeamColor, 0.65 + 0.35 * shaftVis)
                          * shaftPhase
                          * mix(0.78, 1.12, powder * (0.6 + 0.4 * heightFactor));

      float stepTrans = exp(-density * stepLen);
      float stepAlpha = 1.0 - stepTrans;
      accumLight += transmittance * inScatterLight * stepAlpha;
      transmittance *= stepTrans;

      if (transmittance < 0.05) {
        break;
      }
    }
  }

  float rawAlpha = 1.0 - transmittance;
  if (rawAlpha < 0.0008) {
    discard;
  }

  float finalAlpha = min(rawAlpha, STUDIO_MAX_ALPHA);
  vec3 finalColor = accumLight / max(rawAlpha, 1e-4);
  fragColor = vec4(finalColor, finalAlpha);
}
`;

function createVolumeMesh(
  name: string,
  boxMin: THREE.Vector3,
  boxMax: THREE.Vector3,
  fragmentShader: string,
  sunDirNormalized: THREE.Vector3,
): {
  readonly mesh: THREE.Mesh<THREE.BoxGeometry, THREE.ShaderMaterial>;
  readonly timeUniform: { value: number };
} {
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
 * Builds the real-time ray-marched volumetric vapor & god-ray shaft system:
 * - Volume A: Coastal Pacific marine-layer mist drifting over the bluff & teak deck edge
 * - Volume B: Poetic sunlit atmospheric shafts streaming through the right picture window
 */
export function buildVolumetricVapor(sunDir: THREE.Vector3): VolumetricVaporAssembly {
  const group = new THREE.Group();
  group.name = "VolumetricVaporAssembly";

  const sunDirNormalized = sunDir.clone();
  if (sunDirNormalized.lengthSq() < 1e-6) {
    sunDirNormalized.set(0.75, 0.52, -0.41).normalize();
  } else {
    sunDirNormalized.normalize();
  }

  const coastal = createVolumeMesh(
    "CoastalMarineVaporVolume",
    COASTAL_MIN,
    COASTAL_MAX,
    COASTAL_FRAGMENT_SHADER,
    sunDirNormalized,
  );

  const studio = createVolumeMesh(
    "StudioSunShaftVaporVolume",
    STUDIO_MIN,
    STUDIO_MAX,
    STUDIO_FRAGMENT_SHADER,
    sunDirNormalized,
  );

  group.add(coastal.mesh, studio.mesh);

  const update = (elapsedSec: number): void => {
    coastal.timeUniform.value = elapsedSec;
    studio.timeUniform.value = elapsedSec;
  };

  const dispose = (): void => {
    coastal.mesh.geometry.dispose();
    coastal.mesh.material.dispose();
    studio.mesh.geometry.dispose();
    studio.mesh.material.dispose();
  };

  return {
    group,
    update,
    dispose,
  };
}
