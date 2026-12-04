import * as THREE from "three";

export interface WindTreeAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly sampleSunTransmission: (
    worldPos: THREE.Vector3,
    sunDir: THREE.Vector3,
    elapsedSec: number,
  ) => number;
  readonly dispose: () => void;
}

// World-space placement directly outside the right-side studio picture window,
// between the late-afternoon sun (~12.5, 6.2, 3.2) and window (x = 5.8).
const TREE_ORIGIN_X = 7.4;
const TREE_ORIGIN_Y = -2.35;
const TREE_ORIGIN_Z = 1.4;

// Local canopy target envelope corresponding to world:
// x in [6.2, 9.2], y in [1.0, 6.0], z in [-1.6, 4.2]
const CANOPY_MIN_X = -1.2;
const CANOPY_MAX_X = 1.8;
const CANOPY_MIN_Y = 3.35;
const CANOPY_MAX_Y = 8.35;
const CANOPY_MIN_Z = -3.0;
const CANOPY_MAX_Z = 2.8;

const SPRIG_HEIGHT = 0.68;
const SPRIG_WIDTH = 0.58;

// Deterministic PRNG (Mulberry32) for reproducible branching, textures & foliage
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    sum += amp * valueNoise2(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

// ---------------------------------------------------------------------------
// 1. Procedural Bark Albedo + Bump Textures (512 x 512)
// ---------------------------------------------------------------------------
interface BarkTextures {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly dispose: () => void;
}

function createBarkTextures(): BarkTextures {
  const SIZE = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = SIZE;
  colorCanvas.height = SIZE;
  const colorCtx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = SIZE;
  bumpCanvas.height = SIZE;
  const bumpCtx = bumpCanvas.getContext("2d");

  if (colorCtx && bumpCtx) {
    const colorImg = colorCtx.createImageData(SIZE, SIZE);
    const bumpImg = bumpCtx.createImageData(SIZE, SIZE);
    const cData = colorImg.data;
    const bData = bumpImg.data;

    for (let y = 0; y < SIZE; y++) {
      const v = y / SIZE;
      for (let x = 0; x < SIZE; x++) {
        const u = x / SIZE;
        // Seamless horizontal tiling via periodic angle sampling
        const ang = u * Math.PI * 2;
        const cx = Math.cos(ang) * 2.4;
        const cy = Math.sin(ang) * 2.4;

        const warp = fbm2(cx * 0.9 + 5.2, v * 5.0 + cy * 0.6) * 1.4;
        const ridgeRaw = Math.sin((u * 18.0 + warp * 1.65) * Math.PI * 2);
        const ridge = Math.pow(0.5 + 0.5 * ridgeRaw, 1.35);

        const crackNoise = fbm2(cx * 3.1 + 11.4, v * 16.0 + cy * 1.4);
        const deepCrack = crackNoise < 0.34 ? (0.34 - crackNoise) / 0.34 : 0;

        const fineGrain = valueNoise2(u * 64.0, v * 110.0);
        const lichenMask =
          fbm2(cx * 1.8 + 23.1, v * 9.5 + cy * 1.8) > 0.66 ? 1 : 0;

        // Weathered California olive / live oak charcoal-brown bark with silvery lichen notes
        const baseShade = 0.56 + 0.38 * ridge - 0.42 * deepCrack + 0.08 * fineGrain;
        let r = 84 * baseShade;
        let g = 75 * baseShade;
        let b = 64 * baseShade;

        if (lichenMask > 0 && deepCrack < 0.15) {
          const lMix = 0.22 * ridge;
          r = r * (1 - lMix) + 124 * lMix;
          g = g * (1 - lMix) + 128 * lMix;
          b = b * (1 - lMix) + 112 * lMix;
        }

        const height = clamp(
          0.5 + 0.36 * ridge - 0.48 * deepCrack + 0.09 * (fineGrain - 0.5),
          0,
          1,
        );
        const bVal = Math.round(height * 255);

        const idx = (y * SIZE + x) * 4;
        cData[idx] = Math.round(clamp(r, 0, 255));
        cData[idx + 1] = Math.round(clamp(g, 0, 255));
        cData[idx + 2] = Math.round(clamp(b, 0, 255));
        cData[idx + 3] = 255;

        bData[idx] = bVal;
        bData[idx + 1] = bVal;
        bData[idx + 2] = bVal;
        bData[idx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 4;
  bumpMap.needsUpdate = true;

  return {
    map,
    bumpMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
    },
  };
}

// ---------------------------------------------------------------------------
// 2. Procedural 512 x 512 Botanical Olive / Coastal-Oak Leaf Sprig Texture
// ---------------------------------------------------------------------------
function createBotanicalSprigTexture(): THREE.CanvasTexture {
  const SIZE = 512;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, SIZE, SIZE);

    // Helper to paint an elongated pointed lanceolate olive/oak leaf with midrib & veins
    const drawLeaf = (
      baseX: number,
      baseY: number,
      angleRad: number,
      length: number,
      width: number,
      curveBias: number,
      hueShift: number,
      lightShift: number,
    ): void => {
      ctx.save();
      ctx.translate(baseX, baseY);
      ctx.rotate(angleRad);

      // Short woody petiole
      ctx.strokeStyle = "#5b513e";
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -10);
      ctx.stroke();

      const y0 = -8;
      const yTip = y0 - length;
      const midY = y0 - length * 0.46;
      const cX = curveBias * width * 0.35;

      // Lanceolate pointed leaf silhouette (crisp botanical contour)
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.bezierCurveTo(
        -width * 0.68 + cX * 0.4,
        y0 - length * 0.24,
        -width * 0.56 + cX,
        y0 - length * 0.72,
        cX * 0.6,
        yTip,
      );
      ctx.bezierCurveTo(
        width * 0.56 + cX,
        y0 - length * 0.72,
        width * 0.68 + cX * 0.4,
        y0 - length * 0.24,
        0,
        y0,
      );
      ctx.closePath();

      // Rich Mediterranean olive / coastal live-oak tonal gradient
      const grad = ctx.createLinearGradient(-width * 0.45, y0, width * 0.45, yTip);
      const rBase = Math.round(clamp(68 + hueShift * 14 + lightShift * 26, 36, 148));
      const gBase = Math.round(clamp(88 + hueShift * 10 + lightShift * 30, 52, 165));
      const bBase = Math.round(clamp(54 - hueShift * 6 + lightShift * 22, 30, 128));

      const rTip = Math.round(clamp(rBase + 28, 40, 178));
      const gTip = Math.round(clamp(gBase + 32, 60, 192));
      const bTip = Math.round(clamp(bBase + 18, 34, 152));

      const rShade = Math.round(clamp(rBase - 18, 22, 120));
      const gShade = Math.round(clamp(gBase - 20, 32, 136));
      const bShade = Math.round(clamp(bBase - 12, 18, 100));

      grad.addColorStop(0.0, `rgb(${rShade}, ${gShade}, ${bShade})`);
      grad.addColorStop(0.45, `rgb(${rBase}, ${gBase}, ${bBase})`);
      grad.addColorStop(0.86, `rgb(${rTip}, ${gTip}, ${bTip})`);
      grad.addColorStop(1.0, `rgb(${Math.min(205, rTip + 14)}, ${Math.min(212, gTip + 12)}, ${Math.min(168, bTip + 10)})`);

      ctx.fillStyle = grad;
      ctx.fill();

      // Subtle darker botanical margin rim so overlapping leaves separate cleanly
      ctx.strokeStyle = `rgba(${Math.max(18, rShade - 14)}, ${Math.max(24, gShade - 14)}, ${Math.max(14, bShade - 10)}, 0.55)`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Clip interior for midrib + lateral venation + sunlit sheen
      ctx.clip();

      // Subtle sunlit half-blade contrast (left half warmer, right half slightly cooler)
      ctx.fillStyle = "rgba(215, 224, 168, 0.09)";
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.quadraticCurveTo(cX * 0.7, midY, cX * 0.6, yTip);
      ctx.lineTo(-width, yTip);
      ctx.lineTo(-width, y0);
      ctx.closePath();
      ctx.fill();

      // Delicate lateral veins
      ctx.strokeStyle = `rgba(${Math.min(215, rTip + 24)}, ${Math.min(220, gTip + 22)}, ${Math.min(180, bTip + 18)}, 0.24)`;
      ctx.lineWidth = 1.05;
      for (let i = 1; i <= 5; i++) {
        const f = i / 6.2;
        const vy = y0 - length * f;
        const vx = cX * f * 0.7;
        const vSpan = width * (0.44 * Math.sin(f * Math.PI));
        ctx.beginPath();
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx - vSpan * 0.5, vy - 5, vx - vSpan, vy - 14);
        ctx.moveTo(vx, vy);
        ctx.quadraticCurveTo(vx + vSpan * 0.5, vy - 5, vx + vSpan, vy - 14);
        ctx.stroke();
      }

      // Crisp pale-sage central midrib
      ctx.strokeStyle = `rgba(${Math.min(225, rTip + 36)}, ${Math.min(228, gTip + 34)}, ${Math.min(184, bTip + 28)}, 0.62)`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, y0 + 2);
      ctx.quadraticCurveTo(cX * 0.65, midY, cX * 0.6, yTip + 4);
      ctx.stroke();

      ctx.restore();
    };

    // Main curved woody olive twig stem (from bottom-center upward)
    ctx.strokeStyle = "#4d4334";
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(256, 496);
    ctx.bezierCurveTo(250, 390, 268, 250, 256, 98);
    ctx.stroke();

    // Subtle bark highlight along stem
    ctx.strokeStyle = "#70634e";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(254, 492);
    ctx.bezierCurveTo(248, 390, 265, 250, 254, 102);
    ctx.stroke();

    // Two slender side shoots for rich airy silhouette
    ctx.strokeStyle = "#524838";
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(255, 368);
    ctx.quadraticCurveTo(212, 336, 174, 286);
    ctx.moveTo(260, 294);
    ctx.quadraticCurveTo(306, 260, 344, 214);
    ctx.stroke();

    // 11 crisp elongated olive leaves arranged in botanical opposite/sub-opposite pairs
    const leafSpecs: readonly {
      readonly x: number;
      readonly y: number;
      readonly angle: number;
      readonly len: number;
      readonly wid: number;
      readonly curve: number;
      readonly hue: number;
      readonly light: number;
    }[] = [
      // Lower pair (deeper olive)
      { x: 254, y: 424, angle: -1.08, len: 122, wid: 34, curve: -0.45, hue: -0.4, light: -0.35 },
      { x: 256, y: 410, angle: 1.04, len: 126, wid: 35, curve: 0.4, hue: 0.1, light: -0.2 },
      // Left side-shoot leaves
      { x: 214, y: 334, angle: -1.32, len: 112, wid: 31, curve: -0.3, hue: 0.25, light: 0.15 },
      { x: 178, y: 292, angle: -0.78, len: 118, wid: 32, curve: -0.2, hue: -0.1, light: 0.35 },
      // Mid-lower pair
      { x: 258, y: 336, angle: 0.88, len: 132, wid: 36, curve: 0.35, hue: 0.3, light: 0.05 },
      { x: 261, y: 274, angle: -0.82, len: 130, wid: 35, curve: -0.35, hue: -0.2, light: 0.2 },
      // Right side-shoot leaves
      { x: 306, y: 256, angle: 1.24, len: 112, wid: 30, curve: 0.35, hue: 0.4, light: 0.25 },
      { x: 340, y: 218, angle: 0.72, len: 116, wid: 31, curve: 0.2, hue: 0.15, light: 0.45 },
      // Upper pair (sunlit sage-olive)
      { x: 259, y: 196, angle: -0.68, len: 122, wid: 33, curve: -0.25, hue: 0.2, light: 0.4 },
      { x: 260, y: 182, angle: 0.66, len: 120, wid: 32, curve: 0.25, hue: -0.15, light: 0.5 },
      // Terminal apical leaf
      { x: 256, y: 118, angle: -0.06, len: 112, wid: 30, curve: 0.12, hue: 0.35, light: 0.62 },
    ];

    for (const lf of leafSpecs) {
      drawLeaf(
        lf.x,
        lf.y,
        lf.angle,
        lf.len,
        lf.wid,
        lf.curve,
        lf.hue,
        lf.light,
      );
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 3. Lightweight Crossed / Arched 3D Sprig Geometry (2 cards = 12 triangles)
// ---------------------------------------------------------------------------
function createCrossedArchedSprigGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const addArchedCard = (
    rotY: number,
    tiltX: number,
    scale: number,
    offsetY: number,
  ): void => {
    const baseVertex = positions.length / 3;
    const rows = 3; // 3 quads vertically -> 6 triangles per card -> 12 triangles total
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosT = Math.cos(tiltX);
    const sinT = Math.sin(tiltX);

    const halfW = SPRIG_WIDTH * 0.5 * scale;
    const h = SPRIG_HEIGHT * scale;

    for (let r = 0; r <= rows; r++) {
      const v = r / rows; // 0 at stem base -> 1 at sprig apex
      const localY = v * h + offsetY;
      // Gentle natural downward botanical arch toward sprig tip
      const archZ = -0.095 * scale * v * v;
      // Tangent along arch for accurate lighting normals
      const dzdv = -0.19 * scale * v;
      const nLocal = new THREE.Vector3(0, -dzdv / h, 1).normalize();

      for (let c = 0; c <= 1; c++) {
        const u = c;
        const localX = (u - 0.5) * 2 * halfW;

        // Tilt forward/back around X, then rotate around Y
        const ty = localY * cosT - archZ * sinT;
        const tz = localY * sinT + archZ * cosT;

        const wx = localX * cosY + tz * sinY;
        const wy = ty;
        const wz = -localX * sinY + tz * cosY;

        const nty = nLocal.y * cosT - nLocal.z * sinT;
        const ntz = nLocal.y * sinT + nLocal.z * cosT;
        const nwx = nLocal.x * cosY + ntz * sinY;
        const nwy = nty;
        const nwz = -nLocal.x * sinY + ntz * cosY;

        positions.push(wx, wy, wz);
        normals.push(nwx, nwy, nwz);
        uvs.push(u, v);
      }
    }

    for (let r = 0; r < rows; r++) {
      const a = baseVertex + r * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, d, a, d, c);
    }
  };

  // Card A: primary arched botanical frond
  addArchedCard(0.0, 0.14, 1.0, 0.0);
  // Card B: angled cross-card so sprig has 3D fullness from every viewing & shadow angle
  addArchedCard(1.12, -0.18, 0.92, 0.03);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// ---------------------------------------------------------------------------
// 4. Deterministic Recursive Branching Skeleton + Tapered Tube Mesh Builder
// ---------------------------------------------------------------------------
interface BranchAnchor {
  readonly position: THREE.Vector3;
  readonly direction: THREE.Vector3;
  readonly branchGroupId: number;
  readonly clusterRadius: number;
  readonly sprigCount: number;
}

interface CanopyCluster {
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly density: number;
  readonly flexFactor: number;
  readonly phaseOffset: number;
}

interface TubeBuilder {
  readonly positions: number[];
  readonly normals: number[];
  readonly uvs: number[];
  readonly indices: number[];
}

function appendTaperedSplineTube(
  out: TubeBuilder,
  points: readonly THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegments: number,
  radialSegments: number,
  uvVScale: number,
): void {
  const curve = new THREE.CatmullRomCurve3([...points]);
  const ringStride = radialSegments + 1;
  const baseVertex = out.positions.length / 3;

  // Parallel-transport (Bishop) frame avoids gimbal-lock twist along steep limbs
  const prevTangent = curve.getTangent(0).normalize();
  const ref =
    Math.abs(prevTangent.y) < 0.92
      ? new THREE.Vector3(0, 1, 0)
      : new THREE.Vector3(1, 0, 0);
  const frameN = new THREE.Vector3().crossVectors(prevTangent, ref).normalize();
  const frameB = new THREE.Vector3().crossVectors(prevTangent, frameN).normalize();
  const rotAxis = new THREE.Vector3();
  const q = new THREE.Quaternion();

  const center = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const radial = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const t = i / tubularSegments;
    curve.getPoint(t, center);
    curve.getTangent(t, tangent).normalize();

    if (i > 0) {
      const dot = clamp(prevTangent.dot(tangent), -1, 1);
      if (dot < 0.99995) {
        rotAxis.crossVectors(prevTangent, tangent);
        const axisLen = rotAxis.length();
        if (axisLen > 1e-6) {
          rotAxis.divideScalar(axisLen);
          q.setFromAxisAngle(rotAxis, Math.acos(dot));
          frameN.applyQuaternion(q).normalize();
          frameB.crossVectors(tangent, frameN).normalize();
        }
      }
      prevTangent.copy(tangent);
    }

    // Subtle root flare near base when starting at y = 0
    const flare =
      i === 0 && center.y < 0.08 ? 1.26 : i === 1 && center.y < 0.6 ? 1.07 : 1.0;
    const radius = (rStart + (rEnd - rStart) * t) * flare;

    for (let j = 0; j <= radialSegments; j++) {
      const u = j / radialSegments;
      const theta = u * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      radial
        .set(0, 0, 0)
        .addScaledVector(frameN, cosT)
        .addScaledVector(frameB, sinT)
        .normalize();

      out.positions.push(
        center.x + radial.x * radius,
        center.y + radial.y * radius,
        center.z + radial.z * radius,
      );
      out.normals.push(radial.x, radial.y, radial.z);
      out.uvs.push(u * 2.0, t * uvVScale);
    }
  }

  for (let i = 0; i < tubularSegments; i++) {
    for (let j = 0; j < radialSegments; j++) {
      const a = baseVertex + i * ringStride + j;
      const b = a + 1;
      const c = a + ringStride;
      const d = c + 1;
      out.indices.push(a, c, b, b, c, d);
    }
  }
}

interface SkeletonResult {
  readonly barkGeometry: THREE.BufferGeometry;
  readonly anchors: readonly BranchAnchor[];
}

function buildTreeSkeleton(rng: () => number): SkeletonResult {
  const tubes: TubeBuilder = {
    positions: [],
    normals: [],
    uvs: [],
    indices: [],
  };
  const anchors: BranchAnchor[] = [];

  // Main gnarled olive trunk: local y = 0 -> 3.55 (world y = -2.35 -> 1.2)
  const trunkPts = [
    new THREE.Vector3(0.0, 0.0, 0.0),
    new THREE.Vector3(-0.08, 1.05, 0.06),
    new THREE.Vector3(0.05, 2.25, -0.07),
    new THREE.Vector3(-0.04, 3.55, 0.04),
  ];
  appendTaperedSplineTube(tubes, trunkPts, 0.25, 0.135, 8, 10, 4.5);

  const forkOrigin = trunkPts[3]!;

  // 5 primary boughs fanning out naturally across the picture window view & sun path
  const primarySpecs: readonly {
    readonly dir: readonly [number, number, number];
    readonly length: number;
    readonly rStart: number;
    readonly rEnd: number;
    readonly secCount: number;
  }[] = [
    // Bough 0: reaching toward studio window & left-back (-z, -x)
    { dir: [-0.42, 0.62, -0.78], length: 2.35, rStart: 0.112, rEnd: 0.054, secCount: 4 },
    // Bough 1: sweeping up & across center-back (-z, +x)
    { dir: [0.36, 0.78, -0.58], length: 2.45, rStart: 0.108, rEnd: 0.052, secCount: 3 },
    // Bough 2: crown leader reaching high into upper sunlight
    { dir: [0.16, 0.94, 0.12], length: 2.55, rStart: 0.115, rEnd: 0.055, secCount: 3 },
    // Bough 3: sweeping forward-right (+z, +x)
    { dir: [0.46, 0.66, 0.68], length: 2.3, rStart: 0.105, rEnd: 0.05, secCount: 3 },
    // Bough 4: reaching toward window-front (+z, -x)
    { dir: [-0.36, 0.56, 0.82], length: 2.2, rStart: 0.1, rEnd: 0.048, secCount: 3 },
  ];

  primarySpecs.forEach((pSpec, boughIdx) => {
    const pDir = new THREE.Vector3(
      pSpec.dir[0],
      pSpec.dir[1],
      pSpec.dir[2],
    ).normalize();

    const pMid1 = forkOrigin
      .clone()
      .addScaledVector(pDir, pSpec.length * 0.48)
      .add(
        new THREE.Vector3(
          (rng() - 0.5) * 0.22,
          0.16 + rng() * 0.14,
          (rng() - 0.5) * 0.22,
        ),
      );
    const pEnd = forkOrigin
      .clone()
      .addScaledVector(pDir, pSpec.length)
      .add(
        new THREE.Vector3(
          (rng() - 0.5) * 0.28,
          0.08 + rng() * 0.18,
          (rng() - 0.5) * 0.28,
        ),
      );
    pEnd.x = clamp(pEnd.x, CANOPY_MIN_X + 0.35, CANOPY_MAX_X - 0.35);
    pEnd.y = clamp(pEnd.y, CANOPY_MIN_Y + 0.7, CANOPY_MAX_Y - 1.4);
    pEnd.z = clamp(pEnd.z, CANOPY_MIN_Z + 0.55, CANOPY_MAX_Z - 0.55);

    const pCurve = new THREE.CatmullRomCurve3([forkOrigin, pMid1, pEnd]);
    appendTaperedSplineTube(
      tubes,
      [forkOrigin, pMid1, pEnd],
      pSpec.rStart,
      pSpec.rEnd,
      6,
      8,
      3.0,
    );

    // 16 secondary branches total across the 5 primary boughs
    for (let s = 0; s < pSpec.secCount; s++) {
      const attachT = 0.42 + (s / Math.max(1, pSpec.secCount - 1)) * 0.56;
      const sStart = pCurve.getPoint(attachT);
      const pTang = pCurve.getTangent(attachT).normalize();

      const spreadAz =
        ((s % 2 === 0 ? 1 : -1) * (0.55 + rng() * 0.55)) +
        (rng() - 0.5) * 0.35;
      const sDir = pTang
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAz)
        .add(
          new THREE.Vector3(
            (rng() - 0.45) * 0.38,
            0.18 + rng() * 0.34,
            (rng() - 0.5) * 0.42,
          ),
        )
        .normalize();

      const sLen = 1.15 + rng() * 0.75;
      const sMid = sStart
        .clone()
        .addScaledVector(sDir, sLen * 0.52)
        .add(new THREE.Vector3(0, 0.12 + rng() * 0.1, 0));
      const sEnd = sStart.clone().addScaledVector(sDir, sLen);
      sEnd.x = clamp(sEnd.x, CANOPY_MIN_X + 0.15, CANOPY_MAX_X - 0.15);
      sEnd.y = clamp(sEnd.y, CANOPY_MIN_Y + 0.35, CANOPY_MAX_Y - 0.55);
      sEnd.z = clamp(sEnd.z, CANOPY_MIN_Z + 0.25, CANOPY_MAX_Z - 0.25);

      const sCurve = new THREE.CatmullRomCurve3([sStart, sMid, sEnd]);
      const sR0 = pSpec.rEnd * (0.95 - 0.18 * (s / pSpec.secCount));
      const sR1 = sR0 * 0.44;
      appendTaperedSplineTube(tubes, [sStart, sMid, sEnd], sR0, sR1, 5, 6, 2.2);

      // Anchor a lighter mid-branch cluster for organic crown interior depth
      anchors.push({
        position: sCurve.getPoint(0.74),
        direction: sCurve.getTangent(0.74).normalize(),
        branchGroupId: boughIdx + 1,
        clusterRadius: 0.42 + rng() * 0.16,
        sprigCount: 7 + Math.floor(rng() * 4),
      });

      // 2-3 tertiary twigs per secondary branch (~38 twigs total)
      const twigCount = s === pSpec.secCount - 1 ? 3 : 2 + (rng() > 0.55 ? 1 : 0);
      for (let tw = 0; tw < twigCount; tw++) {
        const twAttach = 0.5 + (tw / Math.max(1, twigCount - 1)) * 0.48;
        const twStart = sCurve.getPoint(twAttach);
        const sTang = sCurve.getTangent(twAttach).normalize();

        const twAz = (tw - (twigCount - 1) * 0.5) * 0.82 + (rng() - 0.5) * 0.45;
        const twDir = sTang
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), twAz)
          .add(
            new THREE.Vector3(
              (rng() - 0.48) * 0.45,
              0.08 + rng() * 0.36,
              (rng() - 0.5) * 0.48,
            ),
          )
          .normalize();

        const twLen = 0.62 + rng() * 0.52;
        const twMid = twStart
          .clone()
          .addScaledVector(twDir, twLen * 0.5)
          .add(new THREE.Vector3(0, 0.06, 0));
        const twEnd = twStart.clone().addScaledVector(twDir, twLen);
        twEnd.x = clamp(twEnd.x, CANOPY_MIN_X, CANOPY_MAX_X);
        twEnd.y = clamp(twEnd.y, CANOPY_MIN_Y, CANOPY_MAX_Y);
        twEnd.z = clamp(twEnd.z, CANOPY_MIN_Z, CANOPY_MAX_Z);

        appendTaperedSplineTube(
          tubes,
          [twStart, twMid, twEnd],
          Math.max(0.016, sR1 * 0.92),
          0.0085,
          4,
          5,
          1.4,
        );

        anchors.push({
          position: twEnd,
          direction: twDir,
          branchGroupId: boughIdx + 1,
          clusterRadius: 0.48 + rng() * 0.24,
          sprigCount: 13 + Math.floor(rng() * 5),
        });
      }
    }
  });

  const barkGeometry = new THREE.BufferGeometry();
  barkGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(tubes.positions, 3),
  );
  barkGeometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(tubes.normals, 3),
  );
  barkGeometry.setAttribute(
    "uv",
    new THREE.Float32BufferAttribute(tubes.uvs, 2),
  );
  barkGeometry.setIndex(tubes.indices);
  barkGeometry.computeBoundingSphere();

  return { barkGeometry, anchors };
}

// ---------------------------------------------------------------------------
// 5. Shared Wind Uniforms & Exact Shadow-Lockstep GLSL Injection
// ---------------------------------------------------------------------------
interface WindUniforms {
  readonly uTime: { value: number };
  readonly uWindDir: { value: THREE.Vector3 };
  readonly uGust: { value: number };
  readonly uFlutter: { value: number };
  readonly uSunDir: { value: THREE.Vector3 };
}

const FOLIAGE_WIND_PARS_GLSL = /* glsl */ `
attribute vec4 aWindMeta;
uniform float uTime;
uniform vec3 uWindDir;
uniform float uGust;
uniform float uFlutter;

vec3 computeFoliageWindOffset(vec3 treePos, vec4 meta, float tipWeight) {
  float flex = meta.x;
  float phase = meta.y;
  float freq = meta.z;
  float groupId = meta.w;

  // Travelling gust wave across the canopy (wind direction dot tree position)
  float waveCoord = dot(treePos.xz, uWindDir.xz) * 0.62 - uTime * 1.15 + phase;
  float gustWave = 0.65 + 0.35 * sin(waveCoord) + 0.16 * sin(waveCoord * 1.9 + groupId * 1.3);

  // Macro branch sway (anchored in tree space, stronger higher & further from trunk)
  float swayAmp = uGust * (0.28 + 0.24 * gustWave) * flex;
  vec3 windLat = vec3(-uWindDir.z, 0.0, uWindDir.x);
  float crossSway = sin(uTime * 0.92 + groupId * 1.7 + phase * 0.5) * 0.095 * flex * (0.35 + uGust);

  // Subtle vertical arc bob as boughs bend under a gust
  float verticalDip = -abs(swayAmp) * 0.18 + sin(uTime * 1.35 + phase) * 0.032 * flex * uGust;

  // Higher-frequency twig & leaf-tip flutter (zero at stem attachment, full at sprig apex)
  float fPhase = uTime * freq * 2.1 + phase * 2.3 + treePos.y * 1.4;
  float fAmp = uFlutter * 0.058 * tipWeight * (0.35 + 0.65 * flex);
  vec3 flutter = (
    uWindDir * sin(fPhase) +
    windLat * cos(fPhase * 1.27 + 0.8) * 0.85 +
    vec3(0.0, sin(fPhase * 1.65 + 1.4) * 0.45, 0.0)
  ) * fAmp;

  return uWindDir * swayAmp + windLat * crossSway + vec3(0.0, verticalDip, 0.0) + flutter;
}
`;

const FOLIAGE_PROJECT_VERTEX_GLSL = /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
float windTipWeight = clamp( position.y / ${SPRIG_HEIGHT.toFixed(4)}, 0.0, 1.0 );
mvPosition.xyz += computeFoliageWindOffset( mvPosition.xyz, aWindMeta, windTipWeight );
vec3 windTreePos = mvPosition.xyz;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;

const BARK_WIND_PARS_GLSL = /* glsl */ `
uniform float uTime;
uniform vec3 uWindDir;
uniform float uGust;

vec3 computeBarkWindOffset(vec3 treePos) {
  float hNorm = clamp((treePos.y - 1.8) / 5.8, 0.0, 1.0);
  float flex = hNorm * hNorm * 0.72;
  float waveCoord = dot(treePos.xz, uWindDir.xz) * 0.62 - uTime * 1.15;
  float gustWave = 0.65 + 0.35 * sin(waveCoord);
  float swayAmp = uGust * (0.24 + 0.18 * gustWave) * flex;
  vec3 windLat = vec3(-uWindDir.z, 0.0, uWindDir.x);
  float crossSway = sin(uTime * 0.92 + treePos.x * 0.6) * 0.055 * flex * (0.35 + uGust);
  return uWindDir * swayAmp + windLat * crossSway + vec3(0.0, -abs(swayAmp) * 0.14, 0.0);
}
`;

// Smooth deterministic gust envelope used both by the spring integrator target
// and fallback sampling if sampleSunTransmission is called at an arbitrary time.
function evaluateTargetGust(t: number): number {
  const baseBreeze = 0.22;
  const swellRaw = Math.max(
    0,
    Math.sin(t * 0.27) * 0.65 + Math.sin(t * 0.43 + 1.4) * 0.35,
  );
  const slowSwell = 0.4 * Math.pow(swellRaw, 1.55);
  const mediumWave =
    0.24 * (0.5 + 0.5 * Math.sin(t * 0.71 + 2.3) * Math.cos(t * 0.31 - 0.8));
  const pulseRaw =
    0.5 + 0.5 * Math.sin(t * 0.19 + 0.5) * Math.sin(t * 0.53 + 3.1);
  const gustPulse = 0.26 * Math.pow(pulseRaw, 2.8);
  return clamp(baseBreeze + slowSwell + mediumWave + gustPulse, 0.12, 1.15);
}

function evaluateWindDirection(t: number, target: THREE.Vector3): THREE.Vector3 {
  // Predominantly coastal afternoon breeze angled across the window (-z, -x)
  const baseAngle = -2.28;
  const drift =
    0.22 * Math.sin(t * 0.16 + 0.7) + 0.11 * Math.cos(t * 0.37 - 1.1);
  const ang = baseAngle + drift;
  return target.set(Math.cos(ang), 0.07, Math.sin(ang)).normalize();
}

// ---------------------------------------------------------------------------
// 6. Public Assembly Builder
// ---------------------------------------------------------------------------
export function buildWindTree(sunDir: THREE.Vector3): WindTreeAssembly {
  const rng = createRng(20261204);
  const group = new THREE.Group();
  group.name = "CoastalOliveWindTree";
  group.position.set(TREE_ORIGIN_X, TREE_ORIGIN_Y, TREE_ORIGIN_Z);

  const sunUnit = sunDir.clone().normalize();
  const windUniforms: WindUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: evaluateWindDirection(0, new THREE.Vector3()) },
    uGust: { value: evaluateTargetGust(0) },
    uFlutter: { value: 0.45 },
    uSunDir: { value: sunUnit },
  };

  // ---- Trunk & Branches
  const { barkGeometry, anchors } = buildTreeSkeleton(rng);
  const barkTextures = createBarkTextures();

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTextures.map,
    bumpMap: barkTextures.bumpMap,
    bumpScale: 0.045,
    roughness: 0.9,
    metalness: 0.0,
  });
  barkMat.customProgramCacheKey = () => "wind-tree-bark-v1";
  barkMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = windUniforms.uTime;
    shader.uniforms["uWindDir"] = windUniforms.uWindDir;
    shader.uniforms["uGust"] = windUniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${BARK_WIND_PARS_GLSL}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\ntransformed += computeBarkWindOffset(transformed);`,
      );
  };

  const barkDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  barkDepthMat.customProgramCacheKey = () => "wind-tree-bark-depth-v1";
  barkDepthMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = windUniforms.uTime;
    shader.uniforms["uWindDir"] = windUniforms.uWindDir;
    shader.uniforms["uGust"] = windUniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${BARK_WIND_PARS_GLSL}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\ntransformed += computeBarkWindOffset(transformed);`,
      );
  };

  const barkMesh = new THREE.Mesh(barkGeometry, barkMat);
  barkMesh.name = "OliveTrunkAndBranches";
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  barkMesh.customDepthMaterial = barkDepthMat;
  group.add(barkMesh);

  // ---- 650+ Instanced 3D Botanical Leaf Sprigs
  const sprigTex = createBotanicalSprigTexture();
  const sprigGeo = createCrossedArchedSprigGeometry();

  // Gather instance transforms & per-instance wind metadata around branch tips
  interface SprigPlacement {
    readonly matrix: THREE.Matrix4;
    readonly color: THREE.Color;
    readonly flex: number;
    readonly phase: number;
    readonly freq: number;
    readonly groupId: number;
  }

  const placements: SprigPlacement[] = [];
  const canopyClusters: CanopyCluster[] = [];

  const dummy = new THREE.Object3D();
  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const rollQuat = new THREE.Quaternion();

  const olivePalette: readonly THREE.Color[] = [
    new THREE.Color(0x9fb085), // sunlit silvery-sage
    new THREE.Color(0x889b6e), // classic olive green
    new THREE.Color(0x74885b), // mid Mediterranean olive
    new THREE.Color(0x63764c), // shaded interior olive
    new THREE.Color(0xb0bc92), // warm sunlit tip highlight
  ];

  for (const anchor of anchors) {
    const radialDist = Math.hypot(anchor.position.x, anchor.position.z);
    const heightNorm = clamp((anchor.position.y - 2.6) / 5.4, 0, 1);
    const baseFlex = clamp(0.18 + 0.56 * heightNorm + 0.26 * clamp(radialDist / 3.2, 0, 1), 0.15, 1.0);
    const clusterPhase =
      anchor.position.z * 0.85 + anchor.position.x * 0.65 + rng() * 0.9;

    // Record physical canopy cluster for live sun-transmission sampling
    canopyClusters.push({
      y: anchor.position.y,
      z: anchor.position.z,
      radius: anchor.clusterRadius * 1.15,
      density: clamp(anchor.sprigCount / 16, 0.45, 1.0),
      flexFactor: baseFlex,
      phaseOffset: clusterPhase,
    });

    for (let i = 0; i < anchor.sprigCount; i++) {
      // Spherical-shell biased offset keeps cluster airy with real sunlight gaps
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = anchor.clusterRadius * (0.28 + 0.72 * Math.cbrt(rng()));

      tmpPos.set(
        anchor.position.x + r * Math.sin(phi) * Math.cos(theta),
        anchor.position.y + r * Math.cos(phi) * 0.78,
        anchor.position.z + r * Math.sin(phi) * Math.sin(theta),
      );

      // Keep foliage within the intended airy window-framing canopy envelope
      tmpPos.x = clamp(tmpPos.x, CANOPY_MIN_X, CANOPY_MAX_X);
      tmpPos.y = clamp(tmpPos.y, CANOPY_MIN_Y, CANOPY_MAX_Y);
      tmpPos.z = clamp(tmpPos.z, CANOPY_MIN_Z, CANOPY_MAX_Z);

      // Orient sprig outward from cluster center & branch direction with natural droop
      tmpDir
        .copy(tmpPos)
        .sub(anchor.position)
        .addScaledVector(anchor.direction, 0.55)
        .add(new THREE.Vector3(0, 0.22 + (rng() - 0.5) * 0.45, 0));
      if (tmpDir.lengthSq() < 1e-4) {
        tmpDir.set(0, 1, 0);
      } else {
        tmpDir.normalize();
      }

      tmpQuat.setFromUnitVectors(upVec, tmpDir);
      rollQuat.setFromAxisAngle(tmpDir, rng() * Math.PI * 2);
      tmpQuat.premultiply(rollQuat);

      const scale = 0.74 + rng() * 0.62;
      dummy.position.copy(tmpPos);
      dummy.quaternion.copy(tmpQuat);
      dummy.scale.set(
        scale * (0.88 + rng() * 0.24),
        scale * (0.9 + rng() * 0.24),
        scale * (0.88 + rng() * 0.24),
      );
      dummy.updateMatrix();

      // Sunlit outer/upper sprigs get warmer, brighter olive-sage tones
      const sunExposure = clamp(
        (tmpPos.x - CANOPY_MIN_X) / (CANOPY_MAX_X - CANOPY_MIN_X) * 0.5 +
          heightNorm * 0.5,
        0,
        1,
      );
      const palIdx = Math.min(
        olivePalette.length - 1,
        Math.floor(rng() * olivePalette.length),
      );
      const baseCol = (olivePalette[palIdx] ?? olivePalette[0]!).clone();
      baseCol.multiplyScalar(0.84 + 0.28 * sunExposure + (rng() - 0.5) * 0.1);

      const flex = clamp(baseFlex * (0.86 + rng() * 0.26), 0.15, 1.0);
      const phase = clusterPhase + (rng() - 0.5) * 1.1;
      const freq = 1.65 + rng() * 1.55;

      placements.push({
        matrix: dummy.matrix.clone(),
        color: baseCol,
        flex,
        phase,
        freq,
        groupId: anchor.branchGroupId,
      });
    }
  }

  const instanceCount = placements.length;
  const windMetaArray = new Float32Array(instanceCount * 4);
  for (let i = 0; i < instanceCount; i++) {
    const p = placements[i]!;
    windMetaArray[i * 4] = p.flex;
    windMetaArray[i * 4 + 1] = p.phase;
    windMetaArray[i * 4 + 2] = p.freq;
    windMetaArray[i * 4 + 3] = p.groupId;
  }
  sprigGeo.setAttribute(
    "aWindMeta",
    new THREE.InstancedBufferAttribute(windMetaArray, 4),
  );

  // Foliage MeshStandardMaterial with wind vertex displacement + warm backlit sun-rim tint
  const foliageMat = new THREE.MeshStandardMaterial({
    map: sprigTex,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.62,
    metalness: 0.0,
    emissive: new THREE.Color(0x1f2812),
    emissiveIntensity: 0.16,
  });
  foliageMat.customProgramCacheKey = () => "wind-tree-foliage-v1";
  foliageMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = windUniforms.uTime;
    shader.uniforms["uWindDir"] = windUniforms.uWindDir;
    shader.uniforms["uGust"] = windUniforms.uGust;
    shader.uniforms["uFlutter"] = windUniforms.uFlutter;
    shader.uniforms["uSunDir"] = windUniforms.uSunDir;

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform vec3 uSunDir;
varying float vSunRim;
${FOLIAGE_WIND_PARS_GLSL}`,
      )
      .replace(
        "#include <project_vertex>",
        `${FOLIAGE_PROJECT_VERTEX_GLSL}
float canopySunExposure = clamp( (windTreePos.y - 3.55) / 4.8, 0.0, 1.0 );
float sunSideBoost = clamp( dot( normalize( windTreePos - vec3(0.0, 4.5, 0.0) ), uSunDir ) * 0.5 + 0.5, 0.0, 1.0 );
vSunRim = (0.35 + 0.65 * windTipWeight) * (0.35 + 0.4 * canopySunExposure + 0.25 * sunSideBoost);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vSunRim;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
totalEmissiveRadiance += vec3(0.19, 0.21, 0.075) * vSunRim;`,
      );
  };

  // Matching customDepthMaterial sharing the EXACT same uniforms & wind displacement
  // so real DirectionalLight shadow maps move in 1:1 lockstep with the 3D leaves!
  const foliageDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: sprigTex,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  foliageDepthMat.customProgramCacheKey = () => "wind-tree-foliage-depth-v1";
  foliageDepthMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = windUniforms.uTime;
    shader.uniforms["uWindDir"] = windUniforms.uWindDir;
    shader.uniforms["uGust"] = windUniforms.uGust;
    shader.uniforms["uFlutter"] = windUniforms.uFlutter;

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FOLIAGE_WIND_PARS_GLSL}`)
      .replace("#include <project_vertex>", FOLIAGE_PROJECT_VERTEX_GLSL);
  };

  const foliageMesh = new THREE.InstancedMesh(
    sprigGeo,
    foliageMat,
    instanceCount,
  );
  foliageMesh.name = "OliveCanopyFoliage";
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;
  foliageMesh.customDepthMaterial = foliageDepthMat;
  // Prevent frustum clipping as wind displaces peripheral sprigs
  foliageMesh.frustumCulled = false;

  for (let i = 0; i < instanceCount; i++) {
    const p = placements[i]!;
    foliageMesh.setMatrixAt(i, p.matrix);
    foliageMesh.setColorAt(i, p.color);
  }
  foliageMesh.instanceMatrix.needsUpdate = true;
  if (foliageMesh.instanceColor) {
    foliageMesh.instanceColor.needsUpdate = true;
  }
  group.add(foliageMesh);

  // ---- Coupled Damped-Spring Wind Gust Physics State
  let prevElapsed = -1;
  let gustPos = evaluateTargetGust(0);
  let gustVel = 0;
  let flutterVal = 0.45;
  const currentWindDir = evaluateWindDirection(0, new THREE.Vector3());
  const sampleWindDir = new THREE.Vector3();

  const update = (elapsedSec: number): void => {
    const dt =
      prevElapsed < 0 || elapsedSec < prevElapsed
        ? 1 / 60
        : clamp(elapsedSec - prevElapsed, 0.001, 0.05);
    prevElapsed = elapsedSec;

    const targetGust = evaluateTargetGust(elapsedSec);

    // Second-order damped spring integrator so gusts swell, lean & relax organically
    const stiffness = 2.6;
    const damping = 2.25;
    const accel = stiffness * (targetGust - gustPos) - damping * gustVel;
    gustVel += accel * dt;
    gustPos = clamp(gustPos + gustVel * dt, 0.08, 1.3);

    const targetFlutter = 0.34 + 0.86 * gustPos;
    flutterVal += (targetFlutter - flutterVal) * clamp(dt * 4.5, 0, 1);

    evaluateWindDirection(elapsedSec, currentWindDir);

    windUniforms.uTime.value = elapsedSec;
    windUniforms.uWindDir.value.copy(currentWindDir);
    windUniforms.uGust.value = gustPos;
    windUniforms.uFlutter.value = flutterVal;
  };

  // ---- Live Sunlight Transmission Sampler for Water Glass Caustics
  const sampleSunTransmission = (
    worldPos: THREE.Vector3,
    sunDirection: THREE.Vector3,
    elapsedSec: number,
  ): number => {
    if (Math.abs(sunDirection.x) < 1e-4) {
      return 1.0;
    }

    const tHit = (TREE_ORIGIN_X - worldPos.x) / sunDirection.x;
    if (tHit <= 0) {
      return 1.0;
    }

    // Ray intersection in tree-local YZ canopy plane (x = TREE_ORIGIN_X)
    const hitY = worldPos.y + sunDirection.y * tHit - TREE_ORIGIN_Y;
    const hitZ = worldPos.z + sunDirection.z * tHit - TREE_ORIGIN_Z;

    // Use live spring-integrated gust when synced with update(), else smooth envelope
    const useLive = prevElapsed >= 0 && Math.abs(elapsedSec - prevElapsed) < 0.2;
    const activeGust = useLive ? gustPos : evaluateTargetGust(elapsedSec);
    const activeWind = useLive
      ? currentWindDir
      : evaluateWindDirection(elapsedSec, sampleWindDir);

    let occlusion = 0;
    for (const c of canopyClusters) {
      const waveCoord = c.z * activeWind.z * 0.62 - elapsedSec * 1.15 + c.phaseOffset;
      const gustWave = 0.65 + 0.35 * Math.sin(waveCoord);
      const swayAmp = activeGust * (0.28 + 0.24 * gustWave) * c.flexFactor;

      const displacedZ = c.z + activeWind.z * swayAmp;
      const displacedY =
        c.y +
        activeWind.y * swayAmp -
        Math.abs(swayAmp) * 0.18 +
        Math.sin(elapsedSec * 1.35 + c.phaseOffset) * 0.032 * c.flexFactor * activeGust;

      const dy = hitY - displacedY;
      const dz = hitZ - displacedZ;
      const rSq = c.radius * c.radius;
      const dSq = dy * dy + dz * dz;
      if (dSq < rSq * 2.6) {
        occlusion += c.density * Math.exp(-dSq / (rSq * 0.85));
      }
    }

    // Subtle high-frequency leaf-flutter shimmer as leaves graze the sunbeam
    const flutterRipple =
      0.045 *
      Math.sin(elapsedSec * 2.4 + hitZ * 2.1) *
      Math.cos(elapsedSec * 1.7 - hitY * 1.8) *
      (0.4 + 0.6 * activeGust);

    // Map organic canopy gaps -> bright [~1.08], leaf clusters -> shaded [~0.64]
    const transmission = 1.1 - 0.48 * clamp(occlusion * 0.62, 0, 1) + flutterRipple;
    return clamp(transmission, 0.62, 1.12);
  };

  const dispose = (): void => {
    barkGeometry.dispose();
    barkMat.dispose();
    barkDepthMat.dispose();
    barkTextures.dispose();
    sprigGeo.dispose();
    foliageMat.dispose();
    foliageDepthMat.dispose();
    sprigTex.dispose();
  };

  return {
    group,
    update,
    sampleSunTransmission,
    dispose,
  };
}
