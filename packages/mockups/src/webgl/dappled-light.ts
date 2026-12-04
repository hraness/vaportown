import * as THREE from "three";

export interface DappledStudioEnvironment {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

// Architectural room & window coordinates
const BACK_WALL_Z = -2.45;
const RIGHT_WALL_X = 4.65;
const WALL_THICKNESS = 0.24;
const WALL_HEIGHT = 8.4;

// Window opening in the right wall (x = RIGHT_WALL_X)
const WIN_Z_MIN = -1.65;
const WIN_Z_MAX = 2.35;
const WIN_Y_MIN = 0.85;
const WIN_Y_MAX = 4.65;
const WIN_Z_CENTER = (WIN_Z_MIN + WIN_Z_MAX) * 0.5;
const WIN_Y_CENTER = (WIN_Y_MIN + WIN_Y_MAX) * 0.5;
const WIN_WIDTH = WIN_Z_MAX - WIN_Z_MIN;
const WIN_HEIGHT = WIN_Y_MAX - WIN_Y_MIN;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PlasterTextures {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
}

function createLimewashPlasterTextures(): PlasterTextures {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  const rand = mulberry32(42197);

  if (aCtx && bCtx) {
    // Warm matte limewash base (#ebe4d8)
    aCtx.fillStyle = "#ebe4d8";
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    // Broad soft limewash clouding / trowel sweeps
    for (let i = 0; i < 64; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const rx = 55 + rand() * 130;
      const ry = 35 + rand() * 90;
      const warm = rand() > 0.5;
      const alpha = 0.025 + rand() * 0.04;

      const drawSweep = (ox: number, oy: number): void => {
        const grad = aCtx.createRadialGradient(
          cx + ox,
          cy + oy,
          4,
          cx + ox,
          cy + oy,
          rx,
        );
        grad.addColorStop(
          0,
          warm
            ? `rgba(248, 241, 228, ${alpha.toFixed(4)})`
            : `rgba(216, 206, 191, ${alpha.toFixed(4)})`,
        );
        grad.addColorStop(1, "rgba(235, 228, 216, 0)");
        aCtx.save();
        aCtx.translate(cx + ox, cy + oy);
        aCtx.scale(1, ry / rx);
        aCtx.translate(-(cx + ox), -(cy + oy));
        aCtx.fillStyle = grad;
        aCtx.fillRect(cx + ox - rx, cy + oy - rx, rx * 2, rx * 2);
        aCtx.restore();

        const bVal = warm ? 148 : 110;
        const bGrad = bCtx.createRadialGradient(
          cx + ox,
          cy + oy,
          4,
          cx + ox,
          cy + oy,
          rx,
        );
        bGrad.addColorStop(0, `rgba(${bVal}, ${bVal}, ${bVal}, 0.08)`);
        bGrad.addColorStop(1, "rgba(128, 128, 128, 0)");
        bCtx.fillStyle = bGrad;
        bCtx.fillRect(cx + ox - rx, cy + oy - rx, rx * 2, rx * 2);
      };

      // Wrap across edges for seamless tiling
      for (const ox of [-size, 0, size]) {
        for (const oy of [-size, 0, size]) {
          if (
            cx + ox + rx >= 0 &&
            cx + ox - rx <= size &&
            cy + oy + rx >= 0 &&
            cy + oy - rx <= size
          ) {
            drawSweep(ox, oy);
          }
        }
      }
    }

    // Fine mineral plaster micro-grain
    const aImg = aCtx.getImageData(0, 0, size, size);
    const bImg = bCtx.getImageData(0, 0, size, size);
    const aData = aImg.data;
    const bData = bImg.data;

    for (let i = 0; i < aData.length; i += 4) {
      const n = (rand() - 0.5) * 9.5;
      const fine = (rand() - 0.5) * 26.0;
      const r0 = aData[i] ?? 235;
      const g0 = aData[i + 1] ?? 228;
      const b0 = aData[i + 2] ?? 216;
      aData[i] = Math.max(0, Math.min(255, r0 + n));
      aData[i + 1] = Math.max(0, Math.min(255, g0 + n * 0.96));
      aData[i + 2] = Math.max(0, Math.min(255, b0 + n * 0.9));

      const bv = Math.max(0, Math.min(255, (bData[i] ?? 128) + fine));
      bData[i] = bv;
      bData[i + 1] = bv;
      bData[i + 2] = bv;
    }

    aCtx.putImageData(aImg, 0, 0);
    bCtx.putImageData(bImg, 0, 0);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.2, 2.0);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.2, 2.0);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createTimberTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(99103);

  if (ctx) {
    ctx.fillStyle = "#b58e63";
    ctx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y++) {
      const wave = Math.sin(y * 0.14) * 5 + Math.sin(y * 0.43) * 2.5;
      const shade = Math.round(wave + (rand() - 0.5) * 8);
      const r = Math.max(0, Math.min(255, 181 + shade));
      const g = Math.max(0, Math.min(255, 142 + Math.round(shade * 0.82)));
      const b = Math.max(0, Math.min(255, 99 + Math.round(shade * 0.65)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, y, w, 1);
    }

    // Subtle pore streaks
    ctx.fillStyle = "rgba(92, 62, 36, 0.12)";
    for (let i = 0; i < 180; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 14 + rand() * 48;
      ctx.fillRect(x, y, len, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Shared GLSL procedural noise & canopy functions inspired by tunebuild/web/world/gl.js
const GLSL_NOISE_AND_CANOPY = /* glsl */ `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(13.7, 7.3);
    a *= 0.5;
  }
  return v;
}

// Procedural overlapping elliptical tree-leaf cluster layer (returns 0..1 leaf coverage)
float leafClusterLayer(vec2 uv, float scale, float time, float seed, float densityBias) {
  vec2 p = uv * scale;
  vec2 cell = floor(p);
  vec2 f = fract(p);

  float coverage = 0.0;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 nb = vec2(float(dx), float(dy));
      vec2 cid = cell + nb;
      vec2 rnd = hash22(cid + seed);
      float presence = hash12(cid * 1.37 + seed * 3.1);

      // Skip sparse cells so gaps form authentic sunlit dapples
      if (presence < densityBias) continue;

      // Calm afternoon breeze sway per leaf cluster
      float phase = rnd.x * 6.28318 + cid.x * 0.45 + cid.y * 0.3;
      vec2 sway = vec2(
        sin(time * 0.68 + phase) * 0.075 + sin(time * 1.42 + phase * 1.7) * 0.022,
        cos(time * 0.52 + phase * 1.1) * 0.045
      );

      vec2 center = nb + 0.18 + rnd * 0.64 + sway;
      vec2 d = f - center;

      // Rotate each elliptical leaf slightly with wind flutter
      float ang = (rnd.y - 0.5) * 3.14159 + sin(time * 0.85 + phase) * 0.09;
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 rd = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y);

      // Organic tapered leaf oval (elongated along X, pointed tips)
      float leafLen = 0.38 + rnd.x * 0.24;
      float leafWid = 0.17 + rnd.y * 0.11;
      vec2 q = vec2(rd.x / leafLen, rd.y / (leafWid * (1.0 - 0.28 * abs(rd.x / leafLen))));
      float dist = length(q);
      float leaf = 1.0 - smoothstep(0.62, 1.05, dist);

      coverage = max(coverage, leaf);
    }
  }

  return coverage;
}

// Evaluates architectural window light beam + 3-layer swaying tree canopy transmission (0 = full shade, 1 = full sun)
float evaluateDappledSun(vec3 worldPos, vec3 sunDir, float time, float surfaceKind) {
  float sx = max(sunDir.x, 0.28);
  float tWin = (4.65 - worldPos.x) / sx;
  vec3 winHit = worldPos + sunDir * tWin;

  // Soft distance-dependent penumbra width
  float penumbra = clamp(0.085 + max(tWin, 0.0) * 0.024, 0.08, 0.28);

  // Window opening bounds: z in [-1.65, 2.35], y in [0.85, 4.65]
  float inZ = smoothstep(-1.65 - penumbra, -1.65 + penumbra, winHit.z)
            * (1.0 - smoothstep(2.35 - penumbra, 2.35 + penumbra, winHit.z));
  float inY = smoothstep(0.85 - penumbra, 0.85 + penumbra, winHit.y)
            * (1.0 - smoothstep(4.65 - penumbra, 4.65 + penumbra, winHit.y));
  float windowBeam = inZ * inY;

  // Soft window mullion bars (vertical center at z = 0.35, horizontal transom at y = 3.25)
  float mullionPen = penumbra * 0.65;
  float vMullion = smoothstep(0.035, 0.035 + mullionPen, abs(winHit.z - 0.35));
  float hMullion = smoothstep(0.032, 0.032 + mullionPen, abs(winHit.y - 3.25));
  float mullions = mix(0.42, 1.0, vMullion * hMullion);

  // Project onto 3 parallax canopy planes outside the window
  vec3 hitNear = worldPos + sunDir * ((6.05 - worldPos.x) / sx);
  vec3 hitMid  = worldPos + sunDir * ((7.15 - worldPos.x) / sx);
  vec3 hitFar  = worldPos + sunDir * ((8.40 - worldPos.x) / sx);

  // Domain-warped branch silhouette + organic canopy drift
  vec2 warp = vec2(
    fbm(hitMid.zy * 0.65 + vec2(time * 0.045, 0.0)),
    fbm(hitMid.zy * 0.65 + vec2(5.2, time * 0.035))
  ) - 0.5;

  float branchNoise = fbm(hitMid.zy * 0.72 + warp * 0.55 + vec2(1.4, -0.8));
  float branches = smoothstep(0.56, 0.74, branchNoise) * 0.62;

  // 3 layers of overlapping swaying leaves
  float leavesNear = leafClusterLayer(hitNear.zy + warp * 0.16, 1.55, time * 0.95, 1.3, 0.38);
  float leavesMid  = leafClusterLayer(hitMid.zy  + warp * 0.22, 1.15, time * 0.72, 7.9, 0.32);
  float leavesFar  = leafClusterLayer(hitFar.zy  + warp * 0.28, 0.85, time * 0.54, 15.4, 0.44);

  // Combine canopy occlusion smoothly
  float canopyDensity = clamp(
    leavesNear * 0.68 + leavesMid * 0.52 + leavesFar * 0.35 + branches * 0.48,
    0.0,
    1.0
  );

  // Keep a calm, luminous sunlit clearing over the right side of the desk (water glass + caustic zone)
  // while letting richer dappled foliage play across the back wall, left plant area, and front edges.
  if (surfaceKind < 0.5) {
    // Desk surface clearing centered around glass & caustics (x ~ 1.78, z ~ 0.32)
    vec2 glassDelta = (worldPos.xz - vec2(1.78, 0.32)) / vec2(1.35, 1.05);
    float glassClear = 1.0 - smoothstep(0.45, 1.35, length(glassDelta));
    canopyDensity *= (1.0 - glassClear * 0.82);

    // Keep the center desk gently illuminated so the scene reads airy and sunlit
    vec2 heroDelta = (worldPos.xz - vec2(0.15, 0.15)) / vec2(2.6, 1.8);
    float heroSoft = 1.0 - smoothstep(0.55, 1.4, length(heroDelta));
    canopyDensity *= (1.0 - heroSoft * 0.24);
  } else {
    // Back plaster wall: poetic dappled canopy diagonal from upper-right toward lower-left
    float wallBias = smoothstep(1.2, 4.4, worldPos.y);
    canopyDensity = clamp(canopyDensity * (0.85 + wallBias * 0.28), 0.0, 1.0);
  }

  float canopyLight = 1.0 - canopyDensity * 0.82;
  // Soften outside-window falloff so ambient room bounce stays warm and natural
  float roomLight = mix(0.28, 1.0, windowBeam * mullions);
  return clamp(roomLight * canopyLight, 0.0, 1.0);
}
`;

const DAPPLE_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const DAPPLE_MULTIPLY_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uSurfaceKind; // 0.0 = desk, 1.0 = back wall
uniform float uShadowStrength;

varying vec3 vWorldPos;
varying vec2 vUv;

${GLSL_NOISE_AND_CANOPY}

void main() {
  float sunLight = evaluateDappledSun(vWorldPos, normalize(uSunDir), uTime, uSurfaceKind);

  // Smooth feather at plane borders so there is never a visible seam
  float fx = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
  float fy = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
  float feather = fx * fy;

  // Soft cool-neutral studio leaf shadow tint
  vec3 shadowTint = uSurfaceKind < 0.5
    ? vec3(0.75, 0.77, 0.82)
    : vec3(0.79, 0.80, 0.85);

  float shade = (1.0 - sunLight) * uShadowStrength * feather;
  vec3 multColor = mix(vec3(1.0), shadowTint, clamp(shade, 0.0, 1.0));
  gl_FragColor = vec4(multColor, 1.0);
}
`;

const DAPPLE_ADDITIVE_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uSurfaceKind;
uniform float uWarmthStrength;

varying vec3 vWorldPos;
varying vec2 vUv;

${GLSL_NOISE_AND_CANOPY}

void main() {
  float sunLight = evaluateDappledSun(vWorldPos, normalize(uSunDir), uTime, uSurfaceKind);

  float fx = smoothstep(0.0, 0.16, vUv.x) * (1.0 - smoothstep(0.84, 1.0, vUv.x));
  float fy = smoothstep(0.0, 0.16, vUv.y) * (1.0 - smoothstep(0.84, 1.0, vUv.y));
  float feather = fx * fy;

  // Only the brightest sun-dapple pools emit warm golden afternoon shimmer
  float sunPool = smoothstep(0.54, 0.96, sunLight);
  vec3 golden = vec3(1.0, 0.89, 0.68) * sunPool * uWarmthStrength * feather;
  gl_FragColor = vec4(golden, 1.0);
}
`;

const SKY_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const SKY_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uTime;

varying vec2 vUv;
varying vec3 vWorldPos;

${GLSL_NOISE_AND_CANOPY}

void main() {
  // Warm late-afternoon sky gradient
  vec3 horizon = vec3(1.0, 0.90, 0.74);
  vec3 midSky  = vec3(0.97, 0.92, 0.84);
  vec3 highSky = vec3(0.76, 0.85, 0.93);

  float h = clamp(vUv.y, 0.0, 1.0);
  vec3 col = mix(horizon, midSky, smoothstep(0.08, 0.52, h));
  col = mix(col, highSky, smoothstep(0.45, 0.95, h));

  // Soft sunlit cirrus wisps
  float cloud = fbm(vec2(vUv.x * 3.8 + uTime * 0.012, vUv.y * 2.4));
  col = mix(col, vec3(1.0, 0.96, 0.89), smoothstep(0.52, 0.82, cloud) * 0.25);

  // Soft golden afternoon solar glow aligned with sun direction
  vec3 viewToSky = normalize(vWorldPos - vec3(0.0, 1.2, 0.0));
  float sunAlign = max(dot(viewToSky, normalize(uSunDir)), 0.0);
  col += vec3(1.0, 0.91, 0.72) * pow(sunAlign, 10.0) * 0.42;
  col += vec3(1.0, 0.97, 0.88) * pow(sunAlign, 48.0) * 0.55;

  gl_FragColor = vec4(col, 1.0);
}
`;

const FOLIAGE_OUTSIDE_VERT = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FOLIAGE_OUTSIDE_FRAG = /* glsl */ `
precision highp float;

uniform float uTime;
uniform float uLayerSeed;
uniform float uScale;
uniform vec3 uLeafDark;
uniform vec3 uLeafSunlit;
uniform float uOpacity;

varying vec2 vUv;

${GLSL_NOISE_AND_CANOPY}

void main() {
  // Gently swayed UV coordinates for outside foliage silhouette
  float breeze = sin(uTime * 0.7 + vUv.y * 2.5 + uLayerSeed) * 0.025;
  vec2 uv = vec2(vUv.x + breeze * (0.4 + vUv.y * 0.6), vUv.y);

  // Cluster leaves primarily around upper & side canopy of the window view
  float canopyArc = smoothstep(0.05, 0.48, vUv.y) * 0.85
                  + smoothstep(0.55, 0.95, abs(vUv.x - 0.5) * 2.0) * 0.35;

  float l1 = leafClusterLayer(uv * vec2(1.4, 1.2), uScale, uTime * 0.9, uLayerSeed, 0.34);
  float l2 = leafClusterLayer(uv * vec2(1.4, 1.2) + vec2(0.37, 0.21), uScale * 1.45, uTime * 1.15, uLayerSeed + 5.2, 0.44);
  float leaves = clamp(max(l1, l2 * 0.88) * clamp(canopyArc, 0.22, 1.0), 0.0, 1.0);

  // Subtle branch structure behind leaves
  float branchVal = fbm(uv * vec2(3.2, 2.8) + vec2(uLayerSeed, 0.0));
  float branch = smoothstep(0.66, 0.78, branchVal) * smoothstep(0.25, 0.75, vUv.y) * 0.65;

  float alpha = clamp(max(leaves, branch), 0.0, 1.0) * uOpacity;
  if (alpha < 0.02) discard;

  // Backlit golden-green subsurface translucency near leaf edges & top
  float translucency = clamp((1.0 - l1 * 0.55) * 0.5 + vUv.y * 0.45, 0.0, 1.0);
  vec3 col = mix(uLeafDark, uLeafSunlit, translucency);
  col = mix(col, vec3(0.32, 0.27, 0.20), branch * (1.0 - leaves));

  gl_FragColor = vec4(col, alpha);
}
`;

export function buildDappledStudioEnvironment(
  sunDir: THREE.Vector3,
): DappledStudioEnvironment {
  const group = new THREE.Group();
  group.name = "DappledStudioEnvironment";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const animatedUniforms: Array<{ uTime: { value: number } }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const normalizedSunDir = sunDir.clone().normalize();

  // 1. Procedural Limewash Plaster Material & Timber Material
  const plaster = createLimewashPlasterTextures();
  trackTex(plaster.map);
  trackTex(plaster.bumpMap);

  const plasterMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: plaster.map,
      bumpMap: plaster.bumpMap,
      bumpScale: 0.014,
      color: 0xffffff,
      roughness: 0.93,
      metalness: 0.0,
    }),
  );

  const timberTex = trackTex(createTimberTexture());
  const timberMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: timberTex,
      color: 0xeadbc8,
      roughness: 0.62,
      metalness: 0.02,
    }),
  );

  const baseboardMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: timberTex,
      color: 0xc9b091,
      roughness: 0.56,
      metalness: 0.02,
    }),
  );

  // 2. Back Architectural Plaster Wall (z = -2.45)
  const backWallWidth = 17.5;
  const backWallGeo = trackGeo(new THREE.PlaneGeometry(backWallWidth, WALL_HEIGHT));
  const backWallMesh = new THREE.Mesh(backWallGeo, plasterMat);
  backWallMesh.position.set(RIGHT_WALL_X - backWallWidth * 0.5 + 0.1, WALL_HEIGHT * 0.5, BACK_WALL_Z);
  backWallMesh.receiveShadow = true;
  backWallMesh.castShadow = false;
  group.add(backWallMesh);

  // Subtle wood desk back-edge trim / architectural molding where desk meets back wall
  const backTrimGeo = trackGeo(new THREE.BoxGeometry(backWallWidth, 0.085, 0.048));
  const backTrim = new THREE.Mesh(backTrimGeo, baseboardMat);
  backTrim.position.set(RIGHT_WALL_X - backWallWidth * 0.5 + 0.1, 0.0425, BACK_WALL_Z + 0.024);
  backTrim.receiveShadow = true;
  backTrim.castShadow = true;
  group.add(backTrim);

  // Slender chamfered top lip on back trim
  const backTrimLipGeo = trackGeo(new THREE.BoxGeometry(backWallWidth, 0.016, 0.056));
  const backTrimLip = new THREE.Mesh(backTrimLipGeo, baseboardMat);
  backTrimLip.position.set(RIGHT_WALL_X - backWallWidth * 0.5 + 0.1, 0.088, BACK_WALL_Z + 0.026);
  backTrimLip.receiveShadow = true;
  group.add(backTrimLip);

  // 3. Right Architectural Window Wall (x = +4.65) with recessed window opening
  // Built from 4 segments surrounding [WIN_Z_MIN..WIN_Z_MAX] x [WIN_Y_MIN..WIN_Y_MAX]
  const wallZMin = BACK_WALL_Z - 0.1;
  const wallZMax = 8.4;
  const wallTotalZ = wallZMax - wallZMin;
  const wallCenterZ = (wallZMin + wallZMax) * 0.5;
  const wallCenterX = RIGHT_WALL_X + WALL_THICKNESS * 0.5;

  const addRightWallBlock = (
    yMin: number,
    yMax: number,
    zMin: number,
    zMax: number,
  ): void => {
    const h = yMax - yMin;
    const d = zMax - zMin;
    const geo = trackGeo(new THREE.BoxGeometry(WALL_THICKNESS, h, d));
    const mesh = new THREE.Mesh(geo, plasterMat);
    mesh.position.set(wallCenterX, (yMin + yMax) * 0.5, (zMin + zMax) * 0.5);
    mesh.receiveShadow = true;
    // Keep castShadow off so our custom GLSL window-penumbra & dappled canopy shader controls sunlight cleanly
    mesh.castShadow = false;
    group.add(mesh);
  };

  // Below sill
  addRightWallBlock(0, WIN_Y_MIN, wallZMin, wallZMax);
  // Above lintel
  addRightWallBlock(WIN_Y_MAX, WALL_HEIGHT, wallZMin, wallZMax);
  // Rear pier (between back wall and window)
  addRightWallBlock(WIN_Y_MIN, WIN_Y_MAX, wallZMin, WIN_Z_MIN);
  // Front pier (in front of window)
  addRightWallBlock(WIN_Y_MIN, WIN_Y_MAX, WIN_Z_MAX, wallZMax);

  // Right wall baseboard trim
  const rightTrimGeo = trackGeo(new THREE.BoxGeometry(0.048, 0.085, wallTotalZ));
  const rightTrim = new THREE.Mesh(rightTrimGeo, baseboardMat);
  rightTrim.position.set(RIGHT_WALL_X - 0.024, 0.0425, wallCenterZ);
  rightTrim.receiveShadow = true;
  group.add(rightTrim);

  // 4. Recessed Timber Window Frame, Sill & Architectural Mullions
  const frameDepth = WALL_THICKNESS + 0.04;
  const frameThick = 0.068;

  // Interior protruding timber window sill
  const sillGeo = trackGeo(
    new THREE.BoxGeometry(WALL_THICKNESS + 0.16, 0.055, WIN_WIDTH + 0.22),
  );
  const sillMesh = new THREE.Mesh(sillGeo, timberMat);
  sillMesh.position.set(RIGHT_WALL_X + WALL_THICKNESS * 0.5 - 0.045, WIN_Y_MIN + 0.022, WIN_Z_CENTER);
  sillMesh.receiveShadow = true;
  group.add(sillMesh);

  // Top head jamb
  const headGeo = trackGeo(new THREE.BoxGeometry(frameDepth, frameThick, WIN_WIDTH + 0.02));
  const headMesh = new THREE.Mesh(headGeo, timberMat);
  headMesh.position.set(wallCenterX, WIN_Y_MAX - frameThick * 0.5, WIN_Z_CENTER);
  headMesh.receiveShadow = true;
  group.add(headMesh);

  // Rear & front side jambs
  const jambGeo = trackGeo(new THREE.BoxGeometry(frameDepth, WIN_HEIGHT, frameThick));
  const rearJamb = new THREE.Mesh(jambGeo, timberMat);
  rearJamb.position.set(wallCenterX, WIN_Y_CENTER, WIN_Z_MIN + frameThick * 0.5);
  rearJamb.receiveShadow = true;
  group.add(rearJamb);

  const frontJamb = new THREE.Mesh(jambGeo, timberMat);
  frontJamb.position.set(wallCenterX, WIN_Y_CENTER, WIN_Z_MAX - frameThick * 0.5);
  frontJamb.receiveShadow = true;
  group.add(frontJamb);

  // Slender architectural mullions (vertical center + upper horizontal transom)
  const vMullionGeo = trackGeo(new THREE.BoxGeometry(0.052, WIN_HEIGHT - frameThick, 0.046));
  const vMullion = new THREE.Mesh(vMullionGeo, timberMat);
  vMullion.position.set(RIGHT_WALL_X + WALL_THICKNESS * 0.62, WIN_Y_CENTER, WIN_Z_CENTER);
  vMullion.receiveShadow = true;
  group.add(vMullion);

  const hMullionGeo = trackGeo(new THREE.BoxGeometry(0.052, 0.044, WIN_WIDTH - frameThick * 2));
  const hMullion = new THREE.Mesh(hMullionGeo, timberMat);
  hMullion.position.set(RIGHT_WALL_X + WALL_THICKNESS * 0.62, 3.25, WIN_Z_CENTER);
  hMullion.receiveShadow = true;
  group.add(hMullion);

  // Subtle architectural glass pane in the window frame
  const paneGeo = trackGeo(new THREE.PlaneGeometry(WIN_WIDTH - 0.1, WIN_HEIGHT - 0.1));
  paneGeo.rotateY(-Math.PI / 2);
  const paneMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff8eb,
      transparent: true,
      opacity: 0.07,
      roughness: 0.06,
      metalness: 0.0,
      reflectivity: 0.55,
      depthWrite: false,
    }),
  );
  const paneMesh = new THREE.Mesh(paneGeo, paneMat);
  paneMesh.position.set(RIGHT_WALL_X + WALL_THICKNESS * 0.72, WIN_Y_CENTER, WIN_Z_CENTER);
  group.add(paneMesh);

  // 5. Outside the Window: Luminous Late-Afternoon Sky + Swaying Sunlit Foliage Layers
  const skyUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
  };
  animatedUniforms.push(skyUniforms);

  const skyGeo = trackGeo(new THREE.PlaneGeometry(14.5, 11.0));
  skyGeo.rotateY(-Math.PI / 2);
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      uniforms: skyUniforms,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(RIGHT_WALL_X + 4.4, WIN_Y_CENTER + 0.6, WIN_Z_CENTER + 0.3);
  group.add(skyMesh);

  // 2 parallax layers of backlit sunlit tree foliage swaying outside the window
  const foliageConfigs = [
    {
      xOffset: 1.45,
      scale: 2.35,
      seed: 3.1,
      dark: new THREE.Color(0x364a2d),
      sunlit: new THREE.Color(0x8fa65a),
      opacity: 0.84,
      renderOrder: 0,
    },
    {
      xOffset: 2.65,
      scale: 1.85,
      seed: 11.7,
      dark: new THREE.Color(0x526542),
      sunlit: new THREE.Color(0xb8c27d),
      opacity: 0.64,
      renderOrder: 0,
    },
  ] as const;

  for (const cfg of foliageConfigs) {
    const fUniforms = {
      uTime: { value: 0 },
      uLayerSeed: { value: cfg.seed },
      uScale: { value: cfg.scale },
      uLeafDark: { value: cfg.dark },
      uLeafSunlit: { value: cfg.sunlit },
      uOpacity: { value: cfg.opacity },
    };
    animatedUniforms.push(fUniforms);

    const fGeo = trackGeo(new THREE.PlaneGeometry(7.2, 5.8));
    fGeo.rotateY(-Math.PI / 2);
    const fMat = trackMat(
      new THREE.ShaderMaterial({
        vertexShader: FOLIAGE_OUTSIDE_VERT,
        fragmentShader: FOLIAGE_OUTSIDE_FRAG,
        uniforms: fUniforms,
        transparent: true,
        depthWrite: false,
      }),
    );
    const fMesh = new THREE.Mesh(fGeo, fMat);
    fMesh.position.set(RIGHT_WALL_X + cfg.xOffset, WIN_Y_CENTER + 0.25, WIN_Z_CENTER + 0.15);
    fMesh.renderOrder = cfg.renderOrder;
    group.add(fMesh);
  }

  // 6. Real-Time Animated Dappled Sunlight Projection Overlays
  // (a) Desk surface overlays at y = 0.0012 (Multiply shadows + Additive golden sun pools)
  const deskOverlayGeo = trackGeo(new THREE.PlaneGeometry(11.6, 7.6));
  deskOverlayGeo.rotateX(-Math.PI / 2);

  const deskMultUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
    uSurfaceKind: { value: 0.0 },
    uShadowStrength: { value: 0.72 },
  };
  animatedUniforms.push(deskMultUniforms);

  const deskMultMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERT,
      fragmentShader: DAPPLE_MULTIPLY_FRAG,
      uniforms: deskMultUniforms,
      transparent: true,
      blending: THREE.MultiplyBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false,
    }),
  );

  const deskMultMesh = new THREE.Mesh(deskOverlayGeo, deskMultMat);
  deskMultMesh.position.set(-0.35, 0.0012, 0.15);
  deskMultMesh.renderOrder = 1;
  group.add(deskMultMesh);

  const deskAddUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
    uSurfaceKind: { value: 0.0 },
    uWarmthStrength: { value: 0.075 },
  };
  animatedUniforms.push(deskAddUniforms);

  const deskAddMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERT,
      fragmentShader: DAPPLE_ADDITIVE_FRAG,
      uniforms: deskAddUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: false,
    }),
  );

  const deskAddMesh = new THREE.Mesh(deskOverlayGeo, deskAddMat);
  deskAddMesh.position.set(-0.35, 0.0016, 0.15);
  deskAddMesh.renderOrder = 2;
  group.add(deskAddMesh);

  // (b) Back plaster wall overlays at z = -2.43 (Multiply shadows + Additive golden shimmer)
  const wallOverlayGeo = trackGeo(new THREE.PlaneGeometry(12.2, 6.4));

  const wallMultUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
    uSurfaceKind: { value: 1.0 },
    uShadowStrength: { value: 0.68 },
  };
  animatedUniforms.push(wallMultUniforms);

  const wallMultMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERT,
      fragmentShader: DAPPLE_MULTIPLY_FRAG,
      uniforms: wallMultUniforms,
      transparent: true,
      blending: THREE.MultiplyBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false,
    }),
  );

  const wallMultMesh = new THREE.Mesh(wallOverlayGeo, wallMultMat);
  wallMultMesh.position.set(-0.4, 3.15, BACK_WALL_Z + 0.02);
  wallMultMesh.renderOrder = 1;
  group.add(wallMultMesh);

  const wallAddUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
    uSurfaceKind: { value: 1.0 },
    uWarmthStrength: { value: 0.068 },
  };
  animatedUniforms.push(wallAddUniforms);

  const wallAddMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERT,
      fragmentShader: DAPPLE_ADDITIVE_FRAG,
      uniforms: wallAddUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: false,
    }),
  );

  const wallAddMesh = new THREE.Mesh(wallOverlayGeo, wallAddMat);
  wallAddMesh.position.set(-0.4, 3.15, BACK_WALL_Z + 0.024);
  wallAddMesh.renderOrder = 2;
  group.add(wallAddMesh);

  return {
    group,
    update(elapsedSec: number): void {
      for (let i = 0; i < animatedUniforms.length; i++) {
        const entry = animatedUniforms[i];
        if (entry) {
          entry.uTime.value = elapsedSec;
        }
      }
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
