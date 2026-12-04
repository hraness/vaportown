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
//   OCEAN_Y = -28.0 | DESK_Y = 0.0 (z in [-3.6, +3.6])
//   MacBook Air sits near z ≈ +0.15; water glass at (-1.65, 0, 0.35).
//   Volume strictly occupies z in [-360, -18] behind the desk & MacBook Air,
//   so hardware depthTest: true guarantees 100% crisp foreground occlusion.
// ===========================================================================
const BAY_VAPOR_MIN = new THREE.Vector3(-280.0, -27.6, -360.0);
const BAY_VAPOR_MAX = new THREE.Vector3(160.0, 12.0, -18.0);

// Front-face world-space bounding box vertex shader.
// With side: THREE.FrontSide and depthTest: true (depthWrite: false), the box
// front face at z = -18 is strictly behind the MacBook Air, bezel, desk, and
// water glass (so hardware depth test rejects every foreground pixel) while
// sitting strictly in front of the Pacific bay and distant pine-forested island.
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
uniform vec3 uSunDir;
uniform float uTime;

const int VAPOR_STEPS = ${steps};
const float BAY_MAX_ALPHA = 0.68;
const float OCEAN_Y = -28.0;

// Pine-forested island directly in front of the curated vista
const vec3 HERO_ISLAND_BASE = vec3(-42.0, -28.0, -165.0);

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

// 3D curl-warped drifting coastal marine fog banks hugging the Pacific bay
// (y in [-27.6, -4]) and wrapping poetically around the pine-forested island base
float sampleBayDensity(vec3 p, float t) {
  // Smooth bounding-box feather so edges never appear
  float edgeX = smoothstep(uBoxMin.x, uBoxMin.x + 36.0, p.x)
              * smoothstep(uBoxMax.x, uBoxMax.x - 32.0, p.x);
  float edgeZ = smoothstep(uBoxMin.z, uBoxMin.z + 40.0, p.z)
              * smoothstep(uBoxMax.z, uBoxMax.z - 14.0, p.z);
  float edgeY = smoothstep(uBoxMin.y, uBoxMin.y + 1.4, p.y)
              * smoothstep(uBoxMax.y, uBoxMax.y - 4.0, p.y);

  float boxEnv = edgeX * edgeZ * edgeY;
  if (boxEnv < 0.002) {
    return 0.0;
  }

  // Lazy onshore breeze advection from the western Pacific (-X) across the bay
  vec3 wind = vec3(-t * 1.05, -t * 0.12, -t * 0.36);

  // Two-octave 3D curl-like domain warp for rolling & eddying marine fog banks
  vec3 wp1 = p * 0.019 + wind * 0.45;
  vec3 warp1 = vec3(
    noise3D(wp1 + vec3(0.0, 11.3, 4.7)) - 0.5,
    noise3D(wp1 + vec3(17.1, 0.0, 9.2)) - 0.5,
    noise3D(wp1 + vec3(6.4, 23.8, 0.0)) - 0.5
  );

  vec3 wp2 = p * 0.048 + warp1 * 1.2 + wind * 0.82;
  vec3 warp2 = vec3(
    noise3D(wp2 + vec3(3.1, 19.4, 13.7)) - 0.5,
    noise3D(wp2 + vec3(14.9, 5.2, 21.1)) - 0.5,
    noise3D(wp2 + vec3(27.3, 8.6, 2.9)) - 0.5
  );

  vec3 curlOffset = warp1 * vec3(1.65, 1.25, 1.65) + warp2 * vec3(0.62, 0.52, 0.62);
  float macroNoise = fbm3(p * 0.028 + wind * 0.80 + curlOffset);
  float fineNoise = fbm3(p * 0.068 + wind * 1.18 + warp2 * 0.88);

  // 1) Marine fog banks hugging the Pacific bay water (y in [-27.6, -4])
  float bayStrata = smoothstep(-27.6, -24.8, p.y) * (1.0 - smoothstep(-11.0, -3.2, p.y));
  float bankShape = smoothstep(0.30, 0.75, macroNoise);
  float bankDetail = mix(0.60, 1.20, smoothstep(0.28, 0.78, fineNoise));
  float bayBanks = bankShape * bankDetail * bayStrata;

  // 2) Poetic fog collar wrapping around the base of the pine-forested island (-42, -28, -165)
  vec2 islandDelta = p.xz - HERO_ISLAND_BASE.xz;
  float islandDist = length(islandDelta);
  float islandRing = exp(-pow((islandDist - 24.0) / 34.0, 2.0));
  float islandHeight = smoothstep(-27.6, -24.5, p.y) * (1.0 - smoothstep(-7.5, 4.5, p.y));
  float islandCollar = islandRing * islandHeight * smoothstep(0.26, 0.74, macroNoise * 0.65 + fineNoise * 0.35);

  // 3) Delicate golden sunset mist tendrils drifting slightly higher over the bay
  float upperMistBand = smoothstep(-14.0, -4.0, p.y) * (1.0 - smoothstep(2.0, 11.0, p.y));
  float upperWisps = upperMistBand * smoothstep(0.42, 0.82, macroNoise * 0.52 + fineNoise * 0.48) * 0.36;

  float combined = bayBanks * 0.022 + islandCollar * 0.026 + upperWisps * 0.011;
  return boxEnv * combined;
}

// Fast macro density for 2-tap directional sun self-shadowing
float sampleBayMacroShadow(vec3 p, float t) {
  vec3 wind = vec3(-t * 1.05, -t * 0.12, -t * 0.36);
  float n = noise3D(p * 0.028 + wind * 0.80);
  float strata = 1.0 - smoothstep(-10.0, 4.0, p.y);
  return smoothstep(0.30, 0.76, n) * strata * 0.024;
}

void main() {
  vec3 ro = cameraPosition;
  vec3 rd = normalize(vWorldPos - cameraPosition);

  vec2 hit = intersectBox(ro, rd, uBoxMin, uBoxMax);
  float tStart = max(0.0, hit.x);
  float tEnd = hit.y;

  // Analytically clamp against the Pacific ocean surface plane (y = -28.0)
  if (rd.y < -1e-5 && ro.y > OCEAN_Y) {
    float tOcean = (OCEAN_Y - ro.y) / rd.y;
    if (tOcean > 0.0) {
      tEnd = min(tEnd, tOcean);
    }
  }

  if (tEnd <= tStart) {
    discard;
  }

  float marchLen = min(tEnd - tStart, 260.0);
  float stepLen = marchLen / float(VAPOR_STEPS);
  float jitter = ign(gl_FragCoord.xy);

  // Strong Henyey-Greenstein golden Mie forward scattering (g1 = 0.78) aligned with uSunDir
  float cosTheta = dot(rd, uSunDir);
  float phaseFwdStrong = hgPhaseNorm(cosTheta, 0.78);
  float phaseFwdWide = hgPhaseNorm(cosTheta, 0.28);
  float phaseBack = hgPhaseNorm(cosTheta, -0.26);

  // Blazing golden-apricot California Pacific sunset lighting palette
  vec3 moltenGoldSun = vec3(1.75, 0.96, 0.44);
  vec3 apricotSilverRim = vec3(2.05, 1.22, 0.58);
  vec3 twilightSkyTop = vec3(0.56, 0.48, 0.66);
  vec3 slateLavenderUnder = vec3(0.24, 0.25, 0.38);

  vec3 accumLight = vec3(0.0);
  float transmittance = 1.0;

  for (int i = 0; i < VAPOR_STEPS; ++i) {
    float t = tStart + (float(i) + jitter) * stepLen;
    vec3 p = ro + rd * t;

    float density = sampleBayDensity(p, uTime);
    if (density > 0.00008) {
      // 2-tap directional sun self-shadowing
      float occNear = sampleBayMacroShadow(p + uSunDir * 8.0, uTime);
      float occFar = sampleBayMacroShadow(p + uSunDir * 24.0, uTime);
      float sunOptDepth = occNear * 12.0 + occFar * 18.0;

      float sunDirectTrans = exp(-sunOptDepth);
      float sunMultiTrans = exp(-sunOptDepth * 0.28);

      float localOptical = density * 56.0;
      float powder = 1.0 - exp(-2.2 * localOptical);
      float heightFactor = clamp((p.y - uBoxMin.y) / (uBoxMax.y - uBoxMin.y), 0.0, 1.0);

      float silverLining = clamp(phaseFwdStrong * 0.22, 0.0, 2.45) * mix(0.45, 1.25, powder);
      float warmPhase = 0.30 + 0.42 * phaseFwdWide;

      vec3 directGold = moltenGoldSun * (sunDirectTrans * 0.72 + sunMultiTrans * 0.38) * warmPhase;
      vec3 rimGlow = apricotSilverRim * (sunDirectTrans * 0.55 + sunMultiTrans * 0.45) * silverLining;
      vec3 directSun = (directGold + rimGlow) * mix(0.68, 1.18, powder) * mix(0.76, 1.14, heightFactor);

      vec3 ambientFill = mix(slateLavenderUnder, twilightSkyTop, 0.24 + 0.76 * heightFactor)
                       * (0.52 + 0.26 * phaseBack)
                       * mix(0.78, 1.10, 1.0 - sunDirectTrans * 0.35);

      vec3 inScatterLight = directSun + ambientFill;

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

  float finalAlpha = min(rawAlpha, BAY_MAX_ALPHA);
  vec3 finalColor = accumLight / max(rawAlpha, 1e-4);
  // Gentle filmic shoulder to keep sunset glow rich and smooth
  finalColor = finalColor / (1.0 + max(finalColor - 0.85, 0.0) * 0.45);
  fragColor = vec4(min(finalColor * finalAlpha, vec3(1.0)), finalAlpha);
}
`;
}

/**
 * Builds the depth-tested world-space ray-marched coastal volumetric vapor
 * strictly over the Pacific bay & distant pine-forested islands (z in [-360, -18]).
 * Hardware depthTest: true guarantees the MacBook Air screen, bezel, desk, and
 * water glass are 100% opaque and never touched by fog, with zero offscreen RT overhead.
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

  const marchSteps = qualityTier === "low" ? 8 : 12;
  const fragmentShader = createBayVaporFragmentShader(marchSteps);

  const size = new THREE.Vector3().subVectors(BAY_VAPOR_MAX, BAY_VAPOR_MIN);
  const center = new THREE.Vector3()
    .addVectors(BAY_VAPOR_MIN, BAY_VAPOR_MAX)
    .multiplyScalar(0.5);

  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const timeUniform = { value: 0.0 };

  const material = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VOLUME_VERTEX_SHADER,
    fragmentShader,
    uniforms: {
      uBoxMin: { value: BAY_VAPOR_MIN.clone() },
      uBoxMax: { value: BAY_VAPOR_MAX.clone() },
      uSunDir: { value: sunDirNormalized.clone() },
      uTime: timeUniform,
    },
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

  const update = (elapsedSec: number): void => {
    timeUniform.value = elapsedSec;
  };

  // Rendered directly in the main pass with hardware depth testing (zero offscreen RT overhead)
  const renderPass = (
    _renderer: THREE.WebGLRenderer,
    _camera: THREE.PerspectiveCamera,
  ): void => {
    // intentional no-op for API compatibility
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
