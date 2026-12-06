import * as THREE from "three";
import type { SeascapeState } from "./seascape-sim.js";

export interface VolumetricVaporAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape?: SeascapeState) => void;
  readonly renderPass: (
    renderer: THREE.WebGLRenderer,
    camera: THREE.PerspectiveCamera,
  ) => void;
  readonly dispose: () => void;
}

export type VaporQualityTier = "low" | "high";

const BAY_VAPOR_MIN = new THREE.Vector3(-280.0, -29.2, -360.0);
const BAY_VAPOR_MAX = new THREE.Vector3(160.0, 12.0, -18.0);

const VOLUME_VERTEX_SHADER = /* glsl */ `
out vec3 vWorldPos;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

function createBayVaporFragmentShader(steps: number): string {
  return /* glsl */ `
precision highp float;

in vec3 vWorldPos;
out vec4 fragColor;

uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform vec3 uKeyDir;
uniform vec2 uWindDir;
uniform float uWindSpeed;
uniform vec3 uDrift; // how far the wind has carried the mist, summed on the CPU
uniform float uVaporScale;
uniform float uFog;
uniform float uTideOffset;
uniform float uDaylight;
uniform float uGolden;
uniform float uNight;
uniform float uTime;

const int VAPOR_STEPS = ${steps};
const float BASE_OCEAN_Y = -28.0;
// Mist gathers in the lee of the two near islands.
const vec3 PINE_ISLAND_COLLAR = vec3(150.0, -300.0, 78.0);
const vec3 WEST_ISLET_COLLAR = vec3(-150.0, -128.0, 38.0);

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

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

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

  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

float fbm2(vec3 p) {
  float v = 0.65 * noise3D(p);
  p = vec3(p.x * 1.62 - p.z * 1.21, p.y * 2.03 + 11.7, p.x * 1.21 + p.z * 1.62);
  v += 0.35 * noise3D(p);
  return v;
}

float fbm3(vec3 p) {
  float v = 0.0;
  v += 0.54 * noise3D(p);
  p = vec3(p.x * 1.62 - p.z * 1.21, p.y * 2.03 + 11.7, p.x * 1.21 + p.z * 1.62);
  v += 0.28 * noise3D(p);
  p = vec3(p.x * 1.58 + p.y * 1.24, p.y * 1.61 - p.x * 1.19, p.z * 2.05 + 5.3);
  v += 0.18 * noise3D(p);
  return v;
}

float hgPhaseNorm(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 1e-4);
  return (1.0 - g2) / pow(denom, 1.5);
}


float sq(float x) {
  return x * x;
}

float collarAt(vec3 p, vec3 collar, float seaY) {
  float d = length(p.xz - collar.xy);
  float ring = exp(-sq((d - collar.z * 0.8) / (collar.z * 0.55)));
  // A low skirt of mist at the waterline; the shore above it stays clear.
  return ring * smoothstep(seaY + 0.2, seaY + 2.5, p.y) * (1.0 - smoothstep(seaY + 3.0, seaY + 10.0, p.y));
}

float sampleBayDensity(vec3 p, vec3 wind, float seaY) {
  float edgeX = smoothstep(uBoxMin.x, uBoxMin.x + 36.0, p.x)
              * (1.0 - smoothstep(uBoxMax.x - 32.0, uBoxMax.x, p.x));
  float edgeZ = smoothstep(uBoxMin.z, uBoxMin.z + 40.0, p.z)
              * (1.0 - smoothstep(uBoxMax.z - 14.0, uBoxMax.z, p.z));
  float edgeY = smoothstep(seaY + 0.3, seaY + 2.8, p.y)
              * (1.0 - smoothstep(uBoxMax.y - 4.0, uBoxMax.y, p.y));

  float boxEnv = edgeX * edgeZ * edgeY;
  if (boxEnv < 0.002) return 0.0;

  float bayStrata = smoothstep(seaY + 0.2, seaY + 3.2, p.y) * (1.0 - smoothstep(-11.0, -3.2, p.y));
  float collarRaw = collarAt(p, PINE_ISLAND_COLLAR, seaY) + collarAt(p, WEST_ISLET_COLLAR, seaY);
  float upperMistBand = smoothstep(-14.0, -4.0, p.y) * (1.0 - smoothstep(2.0, 11.0, p.y));
  if (bayStrata + collarRaw + upperMistBand < 0.001) return 0.0;

  vec3 q = p + wind;
  vec3 wp1 = q * 0.032;
  vec3 warp1 = vec3(
    sin(wp1.z * 1.35 + wp1.y * 0.92 + 1.7) * cos(wp1.x * 0.88 - wp1.z * 0.64),
    sin(wp1.x * 1.18 - wp1.z * 1.06 + 3.1) * cos(wp1.y * 1.12 + wp1.x * 0.57),
    cos(wp1.x * 1.27 + wp1.y * 0.84 + 0.9) * sin(wp1.z * 0.95 - wp1.y * 0.71)
  ) * 0.42;

  vec3 curlOffset = warp1 * vec3(1.85, 1.35, 1.85);
  // The fine detail drifts a little faster than the banks, so they shear slowly.
  float macroNoise = fbm3(q * 0.028 + curlOffset);
  float fineNoise = fbm2((q + wind * 0.35) * 0.068 + warp1 * 0.95);

  float bankShape = smoothstep(0.30, 0.75, macroNoise);
  float bankDetail = mix(0.60, 1.20, smoothstep(0.28, 0.78, fineNoise));
  float bayBanks = bankShape * bankDetail * bayStrata;

  float islandCollar = collarRaw * smoothstep(0.26, 0.74, macroNoise * 0.65 + fineNoise * 0.35);

  float upperWisps = upperMistBand * smoothstep(0.42, 0.82, macroNoise * 0.52 + fineNoise * 0.48) * 0.36;

  // Fog weather fills the whole layer; fair weather leaves only banks and collars.
  float fogFill = uFog * bayStrata * (0.55 + 0.45 * macroNoise) * 0.020;
  float combined = (bayBanks * 0.022 + islandCollar * 0.015 + upperWisps * 0.011) * uVaporScale + fogFill;
  return boxEnv * combined;
}

float sampleBayMacroShadow(vec3 p, vec3 wind) {
  float n = noise3D((p + wind) * 0.028);
  float strata = 1.0 - smoothstep(-10.0, 4.0, p.y);
  return smoothstep(0.30, 0.76, n) * strata * 0.024 * uVaporScale;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorldPos - cameraPosition);

  if (ro.y > 0.0 && rd.y > 0.08) discard;

  vec2 hit = intersectBox(ro, rd, uBoxMin, uBoxMax);
  float tStart = max(0.0, hit.x);
  float tEnd = hit.y;

  float seaY = BASE_OCEAN_Y + uTideOffset;
  if (rd.y < -1e-5 && ro.y > seaY) {
    float tOcean = (seaY - ro.y) / rd.y;
    if (tOcean > 0.0) {
      tEnd = min(tEnd, tOcean);
    }
  }

  if (tEnd <= tStart) discard;

  float marchLen = min(tEnd - tStart, 260.0);
  float stepLen = marchLen / float(VAPOR_STEPS);
  float jitter = ign(gl_FragCoord.xy);
  vec3 wind = uDrift;

  vec3 keyDir = normalize(uKeyDir);
  float cosTheta = dot(rd, keyDir);
  float phaseFwdStrong = hgPhaseNorm(cosTheta, 0.78);
  float phaseFwdWide = hgPhaseNorm(cosTheta, 0.28);
  float phaseBack = hgPhaseNorm(cosTheta, -0.26);

  // Coherent diurnal fog scattering palette:
  // Day pearl-cerulean <-> Golden Hour molten apricot <-> Night silver-indigo moonlight
  float sunUp = smoothstep(-0.10, 0.06, keyDir.y) * (1.0 - uNight);
  vec3 directPalette = mix(
    mix(vec3(0.10, 0.15, 0.27), vec3(0.98, 0.52, 0.27), sunUp),
    vec3(0.86, 0.89, 0.93),
    uDaylight
  );
  vec3 rimPalette = mix(
    mix(vec3(0.16, 0.23, 0.40), vec3(1.25, 0.72, 0.36), sunUp),
    vec3(1.0, 1.0, 1.02),
    uDaylight
  );
  vec3 skyTopPalette = mix(
    mix(vec3(0.020, 0.032, 0.066), vec3(0.42, 0.36, 0.48), sunUp),
    vec3(0.52, 0.66, 0.82),
    uDaylight
  );
  vec3 underPalette = mix(
    mix(vec3(0.008, 0.013, 0.030), vec3(0.20, 0.20, 0.30), sunUp),
    vec3(0.34, 0.44, 0.58),
    uDaylight
  );

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < VAPOR_STEPS; ++i) {
    float t = tStart + (float(i) + jitter) * stepLen;
    vec3 p = ro + rd * t;

    float density = sampleBayDensity(p, wind, seaY);
    if (density > 0.00008) {
      float occNear = sampleBayMacroShadow(p + keyDir * 10.0, wind);
      float optDepth = occNear * 28.0;

      float directTrans = exp(-optDepth);
      float multiTrans = exp(-optDepth * 0.28);

      float localOptical = density * 56.0;
      float powder = 1.0 - exp(-2.2 * localOptical);
      float heightFactor = clamp((p.y - seaY) / (uBoxMax.y - seaY), 0.0, 1.0);

      float silverLining = clamp(phaseFwdStrong * 0.10, 0.0, 0.9) * mix(0.45, 1.0, powder);
      float warmPhase = 0.30 + 0.42 * phaseFwdWide;

      vec3 directGlow = directPalette * (directTrans * 0.72 + multiTrans * 0.38) * warmPhase;
      vec3 rimGlow = rimPalette * (directTrans * 0.55 + multiTrans * 0.45) * silverLining;
      vec3 inScatterDirect = (directGlow + rimGlow) * mix(0.68, 1.18, powder) * mix(0.76, 1.14, heightFactor);

      vec3 ambientFill = mix(underPalette, skyTopPalette, 0.24 + 0.76 * heightFactor)
                       * (0.52 + 0.26 * phaseBack)
                       * mix(0.78, 1.10, 1.0 - directTrans * 0.35);

      vec3 inScatterLight = inScatterDirect + ambientFill;

      float stepTrans = exp(-density * stepLen);
      float stepAlpha = 1.0 - stepTrans;
      accumLight += transmittance * inScatterLight * stepAlpha;
      transmittance *= stepTrans;

      if (transmittance < 0.04) break;
    }
  }

  float rawAlpha = 1.0 - transmittance;
  if (rawAlpha < 0.001) discard;

  float finalAlpha = min(rawAlpha, mix(0.46, 0.93, uFog));
  vec3 finalColor = accumLight / max(rawAlpha, 1e-4);
  finalColor = finalColor / (1.0 + max(finalColor - 0.85, 0.0) * 0.45);
  fragColor = vec4(min(finalColor * finalAlpha, vec3(1.0)), finalAlpha);
}
`;
}

export function buildVolumetricVapor(
  sunDir: THREE.Vector3,
  qualityTier: VaporQualityTier = "high",
): VolumetricVaporAssembly {
  const group = new THREE.Group();
  group.name = "VolumetricVaporAssembly";

  const sunDirNormalized = sunDir.clone();
  if (sunDirNormalized.lengthSq() < 1e-6) {
    sunDirNormalized.set(-135.0, 24.0, -145.0).normalize();
  } else {
    sunDirNormalized.normalize();
  }

  const marchSteps = qualityTier === "low" ? 7 : 10;
  const fragmentShader = createBayVaporFragmentShader(marchSteps);

  const size = new THREE.Vector3().subVectors(BAY_VAPOR_MAX, BAY_VAPOR_MIN);
  const center = new THREE.Vector3()
    .addVectors(BAY_VAPOR_MIN, BAY_VAPOR_MAX)
    .multiplyScalar(0.5);

  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const uniforms = {
    uBoxMin: { value: BAY_VAPOR_MIN.clone() },
    uBoxMax: { value: BAY_VAPOR_MAX.clone() },
    uKeyDir: { value: sunDirNormalized.clone() },
    uWindDir: { value: new THREE.Vector2(0.94, 0.34) },
    uWindSpeed: { value: 5.5 },
    uDrift: { value: new THREE.Vector3() },
    uVaporScale: { value: 1.0 },
    uFog: { value: 0.0 },
    uTideOffset: { value: 0.0 },
    uDaylight: { value: 0.35 },
    uGolden: { value: 0.85 },
    uNight: { value: 0.0 },
    uTime: { value: 0.0 },
  };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VOLUME_VERTEX_SHADER,
    fragmentShader,
    uniforms,
    side: THREE.FrontSide,
    transparent: true,
    depthTest: true,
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

  const vaporMesh = new THREE.Mesh(geometry, material);
  vaporMesh.name = "CoastalBayVolumetricVapor";
  vaporMesh.position.copy(center);
  vaporMesh.renderOrder = 2;
  vaporMesh.frustumCulled = false;
  vaporMesh.matrixAutoUpdate = false;
  vaporMesh.updateMatrix();
  group.add(vaporMesh);

  let lastDriftSec = 0;
  const update = (elapsedSec: number, seascape?: SeascapeState): void => {
    uniforms.uTime.value = elapsedSec;
    if (!seascape) return;
    uniforms.uKeyDir.value.set(
      seascape.keyLightDir[0],
      seascape.keyLightDir[1],
      seascape.keyLightDir[2],
    );
    uniforms.uWindDir.value.set(seascape.windDirXZ[0], seascape.windDirXZ[1]);
    uniforms.uWindSpeed.value = seascape.windSpeedMps;
    // Sea mist drifts with the wind at about a unit a second and settles very
    // slowly. Each frame adds its own step, so a gust changes how fast the
    // banks move from now on and never where they already are.
    const step = Math.min(1, Math.max(0, elapsedSec - lastDriftSec));
    lastDriftSec = elapsedSec;
    const wx = seascape.windDirXZ[0];
    const wz = seascape.windDirXZ[1];
    const wl = Math.hypot(wx, wz) || 1;
    const spd = 0.55 + seascape.windSpeedMps * 0.09;
    uniforms.uDrift.value.x -= (wx / wl) * spd * step;
    uniforms.uDrift.value.y -= 0.035 * step;
    uniforms.uDrift.value.z -= (wz / wl) * spd * step;
    uniforms.uVaporScale.value = seascape.vaporDensityScale;
    uniforms.uFog.value = seascape.fogAmount;
    uniforms.uTideOffset.value = seascape.tideOffsetUnits;
    uniforms.uDaylight.value = seascape.daylightFactor;
    uniforms.uGolden.value = seascape.goldenHourFactor;
    uniforms.uNight.value = seascape.nightFactor;
  };

  const renderPass = (
    _renderer: THREE.WebGLRenderer,
    _camera: THREE.PerspectiveCamera,
  ): void => {
    // Rendered directly in main pass with hardware depth testing
  };

  const dispose = (): void => {
    geometry.dispose();
    material.dispose();
  };

  return {
    group,
    update,
    renderPass,
    dispose,
  };
}
