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

// Right-side coastal grove & hillside footprint:
// Pavilion floor edge at x = +5.8 (y = -2.35), rising into coastal bluff x in [+5.8, +29.8], z in [-18.5, +15.5]
const PAVILION_EDGE_X = 5.8;
const PAVILION_FLOOR_Y = -2.35;
const GROVE_MIN_X = 6.25; // Keep branches & foliage cleanly outside the studio window glass

const SPRIG_HEIGHT = 0.68;
const SPRIG_WIDTH = 0.58;

// Deterministic PRNG (Mulberry32) for reproducible terrain, branching, textures & foliage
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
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

function fbm2(x: number, y: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise2(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return sum;
}

// ---------------------------------------------------------------------------
// 0. Sculpted California Coastal Hillside Elevation Field
// ---------------------------------------------------------------------------
function sampleHillsideHeight(worldX: number, worldZ: number): number {
  const dx = Math.max(0, worldX - PAVILION_EDGE_X);

  // Smooth rise from pavilion floor (-2.35 at x=5.8) up to scenic coastal bluff (+1.2..+2.4 at x=22..26)
  const riseFactor = Math.pow(clamp(dx / 18.2, 0, 1.25), 1.32);
  let y = PAVILION_FLOOR_Y + 3.85 * riseFactor;

  // Gentle inland ridge swell toward +z/+x
  const ridgeSwell =
    0.52 *
    smoothstep(3.0, 16.0, dx) *
    (0.45 + 0.55 * Math.sin(worldZ * 0.14 + 0.35));
  y += ridgeSwell;

  // Multi-octave organic hillside undulation, smoothly tapered to 0 at pavilion edge
  const edgeFade = smoothstep(0.0, 2.8, dx);
  const macroUndulation = (fbm2(worldX * 0.095 + 3.1, worldZ * 0.095 - 1.7, 4) - 0.5) * 1.35;
  const microUndulation = (fbm2(worldX * 0.24 - 5.4, worldZ * 0.24 + 4.2, 3) - 0.5) * 0.34;
  y += (macroUndulation + microUndulation) * edgeFade;

  // Slope down gracefully toward the Pacific ocean horizon at z < -10
  if (worldZ < -5.5) {
    const oceanT = smoothstep(-5.5, -17.5, worldZ);
    const bluffDrop = (1.65 + 2.35 * smoothstep(2.0, 16.0, dx)) * oceanT * oceanT;
    y -= bluffDrop * (0.35 + 0.65 * edgeFade);
  }

  return y;
}

// ---------------------------------------------------------------------------
// 1. Procedural Coastal Hillside Ground Textures (1024 x 1024)
// ---------------------------------------------------------------------------
interface SurfaceTextures {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly dispose: () => void;
}

function createHillsideTextures(): SurfaceTextures {
  const SIZE = 1024;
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

        // Multi-scale coastal chaparral & dry California grass biome blend
        const macro = fbm2(u * 5.5 + 1.4, v * 7.2 + 2.8, 3);
        const patch = fbm2(u * 13.0 + 9.2, v * 16.0 - 4.1, 3);
        const fine = valueNoise2(u * 68.0, v * 84.0);
        const micro = valueNoise2(u * 155.0 + 4.3, v * 185.0 - 7.1);

        // Winding warm sandstone earth path meandering up the coastal hillside
        const pathCenterU = 0.24 + 0.14 * Math.sin(v * Math.PI * 2.1 + 0.6) + (macro - 0.5) * 0.12;
        const pathDist = Math.abs(u - pathCenterU);
        const pathMask = 1.0 - smoothstep(0.035, 0.115, pathDist);

        // Sun-warmed dry California golden-straw grass base
        let r = 152 + (macro - 0.5) * 28 + (fine - 0.5) * 20;
        let g = 132 + (macro - 0.5) * 24 + (fine - 0.5) * 18;
        let b = 88 + (macro - 0.5) * 18 + (fine - 0.5) * 12;

        // Sage-olive chaparral patches
        const chaparralMask = smoothstep(0.46, 0.72, patch);
        r = r * (1 - chaparralMask) + (96 + fine * 18) * chaparralMask;
        g = g * (1 - chaparralMask) + (108 + fine * 20) * chaparralMask;
        b = b * (1 - chaparralMask) + (72 + fine * 14) * chaparralMask;

        // Mossy shaded humus pockets
        const mossMask = smoothstep(0.62, 0.84, 1.0 - macro * 0.7 - patch * 0.3);
        r = r * (1 - mossMask * 0.65) + 64 * (mossMask * 0.65);
        g = g * (1 - mossMask * 0.65) + 74 * (mossMask * 0.65);
        b = b * (1 - mossMask * 0.65) + 52 * (mossMask * 0.65);

        // Warm coastal sandstone earth path
        if (pathMask > 0.01) {
          const pebble = (micro - 0.5) * 26;
          const pMix = pathMask * 0.86;
          r = r * (1 - pMix) + (164 + pebble) * pMix;
          g = g * (1 - pMix) + (134 + pebble * 0.85) * pMix;
          b = b * (1 - pMix) + (98 + pebble * 0.7) * pMix;
        }

        // Subtle dry-grass blade grain
        const grain = (micro - 0.5) * 14;
        const idx = (y * SIZE + x) * 4;
        cData[idx] = Math.round(clamp(r + grain, 0, 255));
        cData[idx + 1] = Math.round(clamp(g + grain * 0.9, 0, 255));
        cData[idx + 2] = Math.round(clamp(b + grain * 0.7, 0, 255));
        cData[idx + 3] = 255;

        const bumpH = clamp(
          0.48 +
            0.22 * (patch - 0.5) +
            0.2 * (fine - 0.5) +
            0.16 * (micro - 0.5) -
            0.12 * pathMask,
          0,
          1,
        );
        const bVal = Math.round(bumpH * 255);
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
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.ClampToEdgeWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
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

function createHillsideTerrainGeometry(): THREE.BufferGeometry {
  const widthX = 24;
  const depthZ = 34;
  const centerX = PAVILION_EDGE_X + widthX * 0.5; // x in [5.8, 29.8]
  const centerZ = -1.5; // z in [-18.5, +15.5]

  const geo = new THREE.PlaneGeometry(widthX, depthZ, 48, 48);
  geo.rotateX(-Math.PI / 2);
  geo.translate(centerX, 0, centerZ);

  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wz = pos.getZ(i);
    pos.setY(i, sampleHillsideHeight(wx, wz));
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ---------------------------------------------------------------------------
// 2. Weathered Coastal Granite Boulders (Merged into 1 Draw Call)
// ---------------------------------------------------------------------------
function createCoastalBouldersGeometry(
  treeBases: readonly { readonly x: number; readonly z: number }[],
  rng: () => number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const rockPalette = [
    new THREE.Color(0x9a8d7c), // warm coastal sandstone-granite
    new THREE.Color(0x887f74), // weathered coastal granite
    new THREE.Color(0x7d766b), // shaded lichen granite
    new THREE.Color(0xa6937a), // sun-warmed buff sandstone
  ];

  // 14 weathered boulders scattered organically near tree bases & hillside outcrops
  const boulderSpecs: { x: number; z: number; sx: number; sy: number; sz: number }[] = [
    // Near foreground & hero trees
    { x: 6.9, z: 2.3, sx: 0.62, sy: 0.36, sz: 0.54 },
    { x: 8.6, z: 0.5, sx: 0.52, sy: 0.32, sz: 0.48 },
    { x: 7.4, z: -2.4, sx: 0.72, sy: 0.42, sz: 0.6 },
    { x: 9.2, z: -4.1, sx: 0.85, sy: 0.46, sz: 0.68 },
    // Mid-ground grove outcrops
    { x: 10.7, z: 1.9, sx: 0.94, sy: 0.54, sz: 0.78 },
    { x: 12.2, z: -1.4, sx: 0.76, sy: 0.44, sz: 0.66 },
    { x: 13.1, z: 3.7, sx: 1.05, sy: 0.58, sz: 0.84 },
    { x: 10.9, z: -6.3, sx: 0.88, sy: 0.5, sz: 0.74 },
    { x: 13.4, z: -5.4, sx: 1.15, sy: 0.62, sz: 0.92 },
    { x: 14.5, z: 0.9, sx: 0.98, sy: 0.52, sz: 0.82 },
    // Upper ridge boulders
    { x: 15.8, z: -2.6, sx: 1.28, sy: 0.72, sz: 1.05 },
    { x: 16.4, z: 3.8, sx: 1.18, sy: 0.64, sz: 0.94 },
    { x: 18.6, z: -0.9, sx: 1.38, sy: 0.78, sz: 1.12 },
    { x: 19.2, z: -5.8, sx: 1.22, sy: 0.66, sz: 0.98 },
  ];

  // Nudge any boulder slightly if it sits directly on a trunk center
  for (const b of boulderSpecs) {
    for (const tb of treeBases) {
      const dist = Math.hypot(b.x - tb.x, b.z - tb.z);
      if (dist < 0.75) {
        b.x += 0.65;
        b.z += 0.45;
      }
    }
  }

  const v = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const mat = new THREE.Matrix4();

  for (let bi = 0; bi < boulderSpecs.length; bi++) {
    const spec = boulderSpecs[bi]!;
    const ico = new THREE.IcosahedronGeometry(1.0, 2);
    const nonIndexed = ico.toNonIndexed();
    ico.dispose();

    const seedOffX = bi * 7.3 + 1.9;
    const seedOffZ = bi * 5.1 - 3.4;
    const pAttr = nonIndexed.attributes["position"] as THREE.BufferAttribute;

    for (let i = 0; i < pAttr.count; i++) {
      v.fromBufferAttribute(pAttr, i);
      const n1 = fbm2(v.x * 1.8 + seedOffX, v.z * 1.8 + v.y * 1.4 + seedOffZ, 3);
      const facet = 1.0 - Math.abs(n1 - 0.5) * 0.72;
      const ridge = 0.84 + 0.34 * facet;
      v.multiplyScalar(ridge);
      // Flatten underside so boulder embeds naturally into soil
      if (v.y < -0.25) {
        v.y = -0.25 + (v.y + 0.25) * 0.45;
      }
      pAttr.setXYZ(i, v.x, v.y, v.z);
    }

    const groundY = sampleHillsideHeight(spec.x, spec.z);
    euler.set(
      (rng() - 0.5) * 0.35,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 0.35,
    );
    quat.setFromEuler(euler);
    mat.compose(
      new THREE.Vector3(spec.x, groundY + spec.sy * 0.26, spec.z),
      quat,
      new THREE.Vector3(spec.sx, spec.sy, spec.sz),
    );

    nonIndexed.applyMatrix4(mat);
    nonIndexed.computeVertexNormals();

    const posArr = nonIndexed.attributes["position"] as THREE.BufferAttribute;
    const normArr = nonIndexed.attributes["normal"] as THREE.BufferAttribute;
    const baseCol = (rockPalette[bi % rockPalette.length] ?? rockPalette[0]!).clone();
    const baseVertex = positions.length / 3;

    for (let i = 0; i < posArr.count; i++) {
      const px = posArr.getX(i);
      const py = posArr.getY(i);
      const pz = posArr.getZ(i);
      const ny = normArr.getY(i);

      positions.push(px, py, pz);
      normals.push(normArr.getX(i), ny, normArr.getZ(i));

      // Subtle sun-bleached top & mossy-dark base shading
      const topShade = 0.82 + 0.24 * clamp(ny * 0.5 + 0.5, 0, 1);
      colors.push(
        clamp(baseCol.r * topShade, 0, 1),
        clamp(baseCol.g * topShade, 0, 1),
        clamp(baseCol.b * topShade, 0, 1),
      );
      indices.push(baseVertex + i);
    }

    nonIndexed.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  merged.setIndex(indices);
  merged.computeBoundingSphere();
  return merged;
}

// ---------------------------------------------------------------------------
// 3. Coastal Sagebrush & Dry Grass Tufts (1 Instanced Draw Call)
// ---------------------------------------------------------------------------
function createSageTuftTexture(): THREE.CanvasTexture {
  const SIZE = 256;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    const rng = createRng(991123);

    // 28 arching coastal grass blades & sagebrush stems fanning from bottom center
    for (let i = 0; i < 28; i++) {
      const spread = (i / 27 - 0.5) * 2.0;
      const baseX = SIZE * 0.5 + spread * 46 + (rng() - 0.5) * 14;
      const baseY = SIZE - 6;
      const tipX = baseX + spread * (58 + rng() * 44) + (rng() - 0.5) * 24;
      const tipY = 26 + Math.abs(spread) * 54 + rng() * 48;
      const ctrlX = (baseX + tipX) * 0.5 + spread * 14;
      const ctrlY = (baseY + tipY) * 0.5 - 22;

      const grad = ctx.createLinearGradient(baseX, baseY, tipX, tipY);
      const isGolden = i % 3 === 0;
      if (isGolden) {
        grad.addColorStop(0, "rgb(74, 68, 42)");
        grad.addColorStop(0.55, "rgb(142, 128, 78)");
        grad.addColorStop(1, "rgb(186, 168, 108)");
      } else {
        grad.addColorStop(0, "rgb(56, 66, 44)");
        grad.addColorStop(0.55, "rgb(104, 118, 84)");
        grad.addColorStop(1, "rgb(144, 156, 118)");
      }

      ctx.strokeStyle = grad;
      ctx.lineWidth = 4.5 + rng() * 3.5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();

      // Tiny sage leaf clusters along non-golden stems
      if (!isGolden) {
        ctx.fillStyle = "rgba(128, 142, 106, 0.9)";
        for (let k = 1; k <= 3; k++) {
          const t = k / 4;
          const omt = 1 - t;
          const lx = omt * omt * baseX + 2 * omt * t * ctrlX + t * t * tipX;
          const ly = omt * omt * baseY + 2 * omt * t * ctrlY + t * t * tipY;
          ctx.beginPath();
          ctx.ellipse(lx - 5, ly, 7, 3.2, -0.5, 0, Math.PI * 2);
          ctx.ellipse(lx + 5, ly - 2, 7, 3.2, 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createCrossedTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  const halfW = 0.42;
  const h = 0.56;

  for (const ang of angles) {
    const base = positions.length / 3;
    const c = Math.cos(ang);
    const s = Math.sin(ang);

    positions.push(
      -halfW * c, 0, -halfW * s,
      halfW * c, 0, halfW * s,
      -halfW * c, h, -halfW * s,
      halfW * c, h, halfW * s,
    );
    // Upward-biased normals so grass tufts blend smoothly with terrain lighting
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(0, 0, 1, 0, 0, 1, 1, 1);
    indices.push(base, base + 1, base + 3, base, base + 3, base + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// ---------------------------------------------------------------------------
// 4. Procedural Bark Albedo + Bump Textures (512 x 512)
// ---------------------------------------------------------------------------
function createBarkTextures(): SurfaceTextures {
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

        // Weathered California cypress / live oak charcoal-brown bark with silvery lichen notes
        const baseShade = 0.56 + 0.38 * ridge - 0.42 * deepCrack + 0.08 * fineGrain;
        let r = 88 * baseShade;
        let g = 77 * baseShade;
        let b = 65 * baseShade;

        if (lichenMask > 0 && deepCrack < 0.15) {
          const lMix = 0.22 * ridge;
          r = r * (1 - lMix) + 126 * lMix;
          g = g * (1 - lMix) + 130 * lMix;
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
// 5. Procedural 512 x 512 Botanical Coastal-Oak / Cypress Leaf Sprig Texture
// ---------------------------------------------------------------------------
function createBotanicalSprigTexture(): THREE.CanvasTexture {
  const SIZE = 512;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, SIZE, SIZE);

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

      const grad = ctx.createLinearGradient(-width * 0.45, y0, width * 0.45, yTip);
      const rBase = Math.round(clamp(72 + hueShift * 14 + lightShift * 26, 36, 152));
      const gBase = Math.round(clamp(92 + hueShift * 10 + lightShift * 30, 52, 168));
      const bBase = Math.round(clamp(56 - hueShift * 6 + lightShift * 22, 30, 128));

      const rTip = Math.round(clamp(rBase + 28, 40, 182));
      const gTip = Math.round(clamp(gBase + 32, 60, 196));
      const bTip = Math.round(clamp(bBase + 18, 34, 152));

      const rShade = Math.round(clamp(rBase - 18, 22, 120));
      const gShade = Math.round(clamp(gBase - 20, 32, 136));
      const bShade = Math.round(clamp(bBase - 12, 18, 100));

      grad.addColorStop(0.0, `rgb(${rShade}, ${gShade}, ${bShade})`);
      grad.addColorStop(0.45, `rgb(${rBase}, ${gBase}, ${bBase})`);
      grad.addColorStop(0.86, `rgb(${rTip}, ${gTip}, ${bTip})`);
      grad.addColorStop(
        1.0,
        `rgb(${Math.min(208, rTip + 14)}, ${Math.min(214, gTip + 12)}, ${Math.min(168, bTip + 10)})`,
      );

      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = `rgba(${Math.max(18, rShade - 14)}, ${Math.max(24, gShade - 14)}, ${Math.max(14, bShade - 10)}, 0.55)`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.clip();

      ctx.fillStyle = "rgba(222, 226, 168, 0.1)";
      ctx.beginPath();
      ctx.moveTo(0, y0);
      ctx.quadraticCurveTo(cX * 0.7, midY, cX * 0.6, yTip);
      ctx.lineTo(-width, yTip);
      ctx.lineTo(-width, y0);
      ctx.closePath();
      ctx.fill();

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

      ctx.strokeStyle = `rgba(${Math.min(225, rTip + 36)}, ${Math.min(228, gTip + 34)}, ${Math.min(184, bTip + 28)}, 0.62)`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(0, y0 + 2);
      ctx.quadraticCurveTo(cX * 0.65, midY, cX * 0.6, yTip + 4);
      ctx.stroke();

      ctx.restore();
    };

    ctx.strokeStyle = "#4d4334";
    ctx.lineWidth = 6.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(256, 496);
    ctx.bezierCurveTo(250, 390, 268, 250, 256, 98);
    ctx.stroke();

    ctx.strokeStyle = "#70634e";
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(254, 492);
    ctx.bezierCurveTo(248, 390, 265, 250, 254, 102);
    ctx.stroke();

    ctx.strokeStyle = "#524838";
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(255, 368);
    ctx.quadraticCurveTo(212, 336, 174, 286);
    ctx.moveTo(260, 294);
    ctx.quadraticCurveTo(306, 260, 344, 214);
    ctx.stroke();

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
      { x: 254, y: 424, angle: -1.08, len: 122, wid: 34, curve: -0.45, hue: -0.4, light: -0.35 },
      { x: 256, y: 410, angle: 1.04, len: 126, wid: 35, curve: 0.4, hue: 0.1, light: -0.2 },
      { x: 214, y: 334, angle: -1.32, len: 112, wid: 31, curve: -0.3, hue: 0.25, light: 0.15 },
      { x: 178, y: 292, angle: -0.78, len: 118, wid: 32, curve: -0.2, hue: -0.1, light: 0.35 },
      { x: 258, y: 336, angle: 0.88, len: 132, wid: 36, curve: 0.35, hue: 0.3, light: 0.05 },
      { x: 261, y: 274, angle: -0.82, len: 130, wid: 35, curve: -0.35, hue: -0.2, light: 0.2 },
      { x: 306, y: 256, angle: 1.24, len: 112, wid: 30, curve: 0.35, hue: 0.4, light: 0.25 },
      { x: 340, y: 218, angle: 0.72, len: 116, wid: 31, curve: 0.2, hue: 0.15, light: 0.45 },
      { x: 259, y: 196, angle: -0.68, len: 122, wid: 33, curve: -0.25, hue: 0.2, light: 0.4 },
      { x: 260, y: 182, angle: 0.66, len: 120, wid: 32, curve: 0.25, hue: -0.15, light: 0.5 },
      { x: 256, y: 118, angle: -0.06, len: 112, wid: 30, curve: 0.12, hue: 0.35, light: 0.62 },
    ];

    for (const lf of leafSpecs) {
      drawLeaf(lf.x, lf.y, lf.angle, lf.len, lf.wid, lf.curve, lf.hue, lf.light);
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
// 6. Lightweight Crossed / Arched 3D Sprig Geometry (2 cards = 12 triangles)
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
    const rows = 3;
    const cosY = Math.cos(rotY);
    const sinY = Math.sin(rotY);
    const cosT = Math.cos(tiltX);
    const sinT = Math.sin(tiltX);

    const halfW = SPRIG_WIDTH * 0.5 * scale;
    const h = SPRIG_HEIGHT * scale;

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const localY = v * h + offsetY;
      const archZ = -0.095 * scale * v * v;
      const dzdv = -0.19 * scale * v;
      const nLocal = new THREE.Vector3(0, -dzdv / h, 1).normalize();

      for (let c = 0; c <= 1; c++) {
        const u = c;
        const localX = (u - 0.5) * 2 * halfW;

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

  addArchedCard(0.0, 0.14, 1.0, 0.0);
  addArchedCard(1.12, -0.18, 0.92, 0.03);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// ---------------------------------------------------------------------------
// 7. Multi-Tree Coastal Grove Recursive Skeleton Builder (7 Trees -> 1 Bark Mesh)
// ---------------------------------------------------------------------------
type TreeSpecies = "live-oak" | "monterey-cypress" | "coastal-pine";

interface TreeSpec {
  readonly id: number;
  readonly species: TreeSpecies;
  readonly x: number;
  readonly z: number;
  readonly trunkHeight: number;
  readonly trunkRadius: number;
  readonly canopySpread: number;
  readonly canopyHeight: number;
  readonly leanX: number;
  readonly leanZ: number;
  readonly yawOffset: number;
  readonly sprigScale: number;
  readonly sprigMultiplier: number;
  readonly nearWindow: boolean;
}

interface BranchAnchor {
  readonly position: THREE.Vector3;
  readonly direction: THREE.Vector3;
  readonly treeOrigin: THREE.Vector3;
  readonly treeHeight: number;
  readonly species: TreeSpecies;
  readonly branchGroupId: number;
  readonly clusterRadius: number;
  readonly sprigCount: number;
  readonly sprigScale: number;
  readonly nearWindow: boolean;
}

interface CanopyCluster {
  readonly x: number;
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
  readonly barkFlex: number[];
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
  treeBaseY: number,
  treeTotalHeight: number,
  isTrunkRoot: boolean,
): void {
  const curve = new THREE.CatmullRomCurve3([...points]);
  const ringStride = radialSegments + 1;
  const baseVertex = out.positions.length / 3;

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

    const localH = center.y - treeBaseY;
    const flare =
      isTrunkRoot && i === 0
        ? 1.32
        : isTrunkRoot && i === 1
          ? 1.1
          : 1.0;
    const radius = (rStart + (rEnd - rStart) * t) * flare;
    const hNorm = clamp((localH - 0.85) / Math.max(2.5, treeTotalHeight * 0.82), 0, 1);
    const flexVal = hNorm * hNorm * 0.72;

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
      out.barkFlex.push(flexVal);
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

const GROVE_TREE_SPECS: readonly TreeSpec[] = [
  // 2 near-foreground hero trees framing the right pavilion window
  {
    id: 1,
    species: "live-oak",
    x: 7.8,
    z: 1.4,
    trunkHeight: 3.35,
    trunkRadius: 0.25,
    canopySpread: 2.35,
    canopyHeight: 3.6,
    leanX: 0.14,
    leanZ: -0.06,
    yawOffset: 0.15,
    sprigScale: 1.0,
    sprigMultiplier: 1.05,
    nearWindow: true,
  },
  {
    id: 2,
    species: "monterey-cypress",
    x: 8.4,
    z: -3.2,
    trunkHeight: 3.7,
    trunkRadius: 0.27,
    canopySpread: 2.6,
    canopyHeight: 3.5,
    leanX: 0.34,
    leanZ: 0.22,
    yawOffset: 1.25,
    sprigScale: 1.06,
    sprigMultiplier: 1.02,
    nearWindow: true,
  },
  // 3 mid-ground grove trees
  {
    id: 3,
    species: "live-oak",
    x: 11.6,
    z: -0.4,
    trunkHeight: 3.85,
    trunkRadius: 0.31,
    canopySpread: 2.95,
    canopyHeight: 4.1,
    leanX: 0.18,
    leanZ: 0.12,
    yawOffset: 2.4,
    sprigScale: 1.14,
    sprigMultiplier: 0.96,
    nearWindow: false,
  },
  {
    id: 4,
    species: "monterey-cypress",
    x: 12.4,
    z: 4.8,
    trunkHeight: 3.6,
    trunkRadius: 0.28,
    canopySpread: 2.8,
    canopyHeight: 3.7,
    leanX: 0.38,
    leanZ: -0.18,
    yawOffset: 3.55,
    sprigScale: 1.12,
    sprigMultiplier: 0.9,
    nearWindow: false,
  },
  {
    id: 5,
    species: "coastal-pine",
    x: 11.8,
    z: -7.2,
    trunkHeight: 4.8,
    trunkRadius: 0.29,
    canopySpread: 2.55,
    canopyHeight: 4.5,
    leanX: 0.32,
    leanZ: 0.28,
    yawOffset: 4.6,
    sprigScale: 1.16,
    sprigMultiplier: 0.88,
    nearWindow: false,
  },
  // 2 tall background ridge trees
  {
    id: 6,
    species: "coastal-pine",
    x: 16.8,
    z: -3.8,
    trunkHeight: 5.5,
    trunkRadius: 0.34,
    canopySpread: 3.1,
    canopyHeight: 5.1,
    leanX: 0.28,
    leanZ: 0.18,
    yawOffset: 0.85,
    sprigScale: 1.28,
    sprigMultiplier: 0.86,
    nearWindow: false,
  },
  {
    id: 7,
    species: "live-oak",
    x: 17.5,
    z: 2.8,
    trunkHeight: 4.7,
    trunkRadius: 0.35,
    canopySpread: 3.35,
    canopyHeight: 4.8,
    leanX: 0.2,
    leanZ: -0.14,
    yawOffset: 2.05,
    sprigScale: 1.26,
    sprigMultiplier: 0.88,
    nearWindow: false,
  },
];

interface GroveSkeletonResult {
  readonly barkGeometry: THREE.BufferGeometry;
  readonly anchors: readonly BranchAnchor[];
}

function buildCoastalGroveSkeleton(rng: () => number): GroveSkeletonResult {
  const tubes: TubeBuilder = {
    positions: [],
    normals: [],
    uvs: [],
    barkFlex: [],
    indices: [],
  };
  const anchors: BranchAnchor[] = [];

  for (const spec of GROVE_TREE_SPECS) {
    // Ground trunk firmly into the sculpted hillside (-0.18m root embed)
    const groundY = sampleHillsideHeight(spec.x, spec.z);
    const baseY = groundY - 0.18;
    const origin = new THREE.Vector3(spec.x, baseY, spec.z);
    const totalHeight = spec.trunkHeight + spec.canopyHeight;

    // Gnarled coastal trunk with natural wind-sculpted lean
    const trunkPts = [
      new THREE.Vector3(spec.x, baseY, spec.z),
      new THREE.Vector3(
        spec.x + spec.leanX * 0.28 + (rng() - 0.5) * 0.22,
        baseY + spec.trunkHeight * 0.34,
        spec.z + spec.leanZ * 0.28 + (rng() - 0.5) * 0.22,
      ),
      new THREE.Vector3(
        spec.x + spec.leanX * 0.68 + (rng() - 0.5) * 0.26,
        baseY + spec.trunkHeight * 0.68,
        spec.z + spec.leanZ * 0.68 + (rng() - 0.5) * 0.26,
      ),
      new THREE.Vector3(
        spec.x + spec.leanX,
        baseY + spec.trunkHeight,
        spec.z + spec.leanZ,
      ),
    ];

    const trunkEndR = spec.trunkRadius * 0.52;
    appendTaperedSplineTube(
      tubes,
      trunkPts,
      spec.trunkRadius,
      trunkEndR,
      7,
      9,
      4.5,
      baseY,
      totalHeight,
      true,
    );

    const forkOrigin = trunkPts[3]!;
    const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);

    // Species-tailored primary bough count & architecture
    const boughCount =
      spec.species === "coastal-pine" ? 5 : spec.species === "monterey-cypress" ? 5 : 5;

    for (let b = 0; b < boughCount; b++) {
      const az =
        spec.yawOffset +
        (b / boughCount) * Math.PI * 2 +
        (rng() - 0.5) * 0.42;

      // Coastal pines tier boughs up the upper trunk; oaks & cypresses fork near the crown
      const attachT =
        spec.species === "coastal-pine"
          ? 0.68 + (b / (boughCount - 1)) * 0.32
          : b === 0
            ? 0.86
            : 0.96 + (rng() - 0.5) * 0.04;
      const bStart =
        attachT >= 0.98
          ? forkOrigin.clone()
          : trunkCurve.getPoint(clamp(attachT, 0.65, 1.0));

      // Species-specific bough elevation angle
      let elevY = 0.62 + rng() * 0.32;
      if (spec.species === "monterey-cypress") {
        // Spreading, wind-sculpted horizontal coastal boughs
        elevY = b === 2 ? 0.82 : 0.36 + rng() * 0.26;
      } else if (spec.species === "coastal-pine") {
        // Ascending crown leader + wide horizontal tiers
        elevY = b === boughCount - 1 ? 1.05 : 0.32 + (b / boughCount) * 0.42;
      } else if (b === 2) {
        // Crown leader for live oak
        elevY = 0.96;
      }

      const bDir = new THREE.Vector3(
        Math.cos(az) + spec.leanX * 0.25,
        elevY,
        Math.sin(az) + spec.leanZ * 0.2,
      ).normalize();

      const bLen = spec.canopySpread * (0.78 + rng() * 0.34);
      const bMid = bStart
        .clone()
        .addScaledVector(bDir, bLen * 0.5)
        .add(
          new THREE.Vector3(
            (rng() - 0.5) * 0.28,
            0.14 + rng() * 0.22,
            (rng() - 0.5) * 0.28,
          ),
        );
      const bEnd = bStart
        .clone()
        .addScaledVector(bDir, bLen)
        .add(
          new THREE.Vector3(
            (rng() - 0.5) * 0.32,
            (spec.species === "monterey-cypress" ? 0.04 : 0.14) + rng() * 0.2,
            (rng() - 0.5) * 0.32,
          ),
        );

      // Keep near-window boughs cleanly outside the studio window plane
      bMid.x = Math.max(bMid.x, GROVE_MIN_X + 0.18);
      bEnd.x = Math.max(bEnd.x, GROVE_MIN_X + 0.15);

      const bR0 = trunkEndR * (0.78 - 0.06 * (b % 3));
      const bR1 = bR0 * 0.46;
      const bCurve = new THREE.CatmullRomCurve3([bStart, bMid, bEnd]);

      appendTaperedSplineTube(
        tubes,
        [bStart, bMid, bEnd],
        bR0,
        bR1,
        5,
        7,
        2.8,
        baseY,
        totalHeight,
        false,
      );

      // 2-3 secondary branches per primary bough
      const secCount = spec.nearWindow ? 3 : b % 2 === 0 ? 3 : 2;
      for (let s = 0; s < secCount; s++) {
        const sAttach = 0.44 + (s / Math.max(1, secCount - 1)) * 0.54;
        const sStart = bCurve.getPoint(sAttach);
        const bTang = bCurve.getTangent(sAttach).normalize();

        const spreadAz =
          (s % 2 === 0 ? 1 : -1) * (0.55 + rng() * 0.52) + (rng() - 0.5) * 0.35;
        const sDir = bTang
          .clone()
          .applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAz)
          .add(
            new THREE.Vector3(
              (rng() - 0.45) * 0.38,
              (spec.species === "monterey-cypress" ? 0.08 : 0.2) + rng() * 0.32,
              (rng() - 0.5) * 0.42,
            ),
          )
          .normalize();

        const sLen = spec.canopySpread * (0.42 + rng() * 0.26);
        const sMid = sStart
          .clone()
          .addScaledVector(sDir, sLen * 0.52)
          .add(new THREE.Vector3(0, 0.1 + rng() * 0.1, 0));
        const sEnd = sStart.clone().addScaledVector(sDir, sLen);
        sMid.x = Math.max(sMid.x, GROVE_MIN_X + 0.1);
        sEnd.x = Math.max(sEnd.x, GROVE_MIN_X + 0.08);

        const sCurve = new THREE.CatmullRomCurve3([sStart, sMid, sEnd]);
        const sR0 = bR1 * (0.94 - 0.16 * (s / secCount));
        const sR1 = sR0 * 0.42;

        appendTaperedSplineTube(
          tubes,
          [sStart, sMid, sEnd],
          sR0,
          sR1,
          4,
          5,
          2.0,
          baseY,
          totalHeight,
          false,
        );

        const groupId = spec.id * 10 + b + 1;

        // Interior crown cluster along secondary branch
        anchors.push({
          position: sCurve.getPoint(0.76),
          direction: sCurve.getTangent(0.76).normalize(),
          treeOrigin: origin,
          treeHeight: totalHeight,
          species: spec.species,
          branchGroupId: groupId,
          clusterRadius: (0.46 + rng() * 0.18) * spec.sprigScale,
          sprigCount: Math.max(
            3,
            Math.round((3 + Math.floor(rng() * 3)) * spec.sprigMultiplier),
          ),
          sprigScale: spec.sprigScale,
          nearWindow: spec.nearWindow,
        });

        // 2 tertiary twigs per secondary branch
        const twigCount = s === secCount - 1 ? 2 : 1 + (rng() > 0.4 ? 1 : 0);
        for (let tw = 0; tw < twigCount; tw++) {
          const twAttach = 0.55 + (tw / Math.max(1, twigCount - 1)) * 0.43;
          const twStart = sCurve.getPoint(twAttach);
          const sTang = sCurve.getTangent(twAttach).normalize();

          const twAz = (tw - (twigCount - 1) * 0.5) * 0.85 + (rng() - 0.5) * 0.48;
          const twDir = sTang
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), twAz)
            .add(
              new THREE.Vector3(
                (rng() - 0.48) * 0.44,
                0.08 + rng() * 0.34,
                (rng() - 0.5) * 0.46,
              ),
            )
            .normalize();

          const twLen = 0.58 + rng() * 0.48;
          const twMid = twStart
            .clone()
            .addScaledVector(twDir, twLen * 0.5)
            .add(new THREE.Vector3(0, 0.06, 0));
          const twEnd = twStart.clone().addScaledVector(twDir, twLen);
          twEnd.x = Math.max(twEnd.x, GROVE_MIN_X);

          appendTaperedSplineTube(
            tubes,
            [twStart, twMid, twEnd],
            Math.max(0.015, sR1 * 0.9),
            0.008,
            3,
            4,
            1.3,
            baseY,
            totalHeight,
            false,
          );

          anchors.push({
            position: twEnd,
            direction: twDir,
            treeOrigin: origin,
            treeHeight: totalHeight,
            species: spec.species,
            branchGroupId: groupId,
            clusterRadius: (0.56 + rng() * 0.24) * spec.sprigScale,
            sprigCount: Math.max(
              5,
              Math.round((6 + Math.floor(rng() * 4)) * spec.sprigMultiplier),
            ),
            sprigScale: spec.sprigScale,
            nearWindow: spec.nearWindow,
          });
        }
      }
    }
  }

  const barkGeometry = new THREE.BufferGeometry();
  barkGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(tubes.positions, 3),
  );
  barkGeometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(tubes.normals, 3),
  );
  barkGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(tubes.uvs, 2));
  barkGeometry.setAttribute(
    "aBarkFlex",
    new THREE.Float32BufferAttribute(tubes.barkFlex, 1),
  );
  barkGeometry.setIndex(tubes.indices);
  barkGeometry.computeBoundingSphere();

  return { barkGeometry, anchors };
}

// ---------------------------------------------------------------------------
// 8. Shared Wind Uniforms & Exact Shadow-Lockstep GLSL Injection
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

  // Travelling gust wave sweeping across the coastal hillside grove
  float waveCoord = dot(treePos.xz, uWindDir.xz) * 0.42 - uTime * 1.15 + phase;
  float gustWave = 0.65 + 0.35 * sin(waveCoord) + 0.16 * sin(waveCoord * 1.9 + groupId * 0.73);

  // Macro branch sway (stronger higher & further from each tree's trunk)
  float swayAmp = uGust * (0.28 + 0.24 * gustWave) * flex;
  vec3 windLat = vec3(-uWindDir.z, 0.0, uWindDir.x);
  float crossSway = sin(uTime * 0.92 + groupId * 1.17 + phase * 0.5) * 0.095 * flex * (0.35 + uGust);

  // Subtle vertical arc bob as boughs bend under a coastal gust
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
attribute float aBarkFlex;
uniform float uTime;
uniform vec3 uWindDir;
uniform float uGust;

vec3 computeBarkWindOffset(vec3 treePos, float flex) {
  float waveCoord = dot(treePos.xz, uWindDir.xz) * 0.42 - uTime * 1.15;
  float gustWave = 0.65 + 0.35 * sin(waveCoord);
  float swayAmp = uGust * (0.24 + 0.18 * gustWave) * flex;
  vec3 windLat = vec3(-uWindDir.z, 0.0, uWindDir.x);
  float crossSway = sin(uTime * 0.92 + treePos.x * 0.45 + treePos.z * 0.35) * 0.055 * flex * (0.35 + uGust);
  return uWindDir * swayAmp + windLat * crossSway + vec3(0.0, -abs(swayAmp) * 0.14, 0.0);
}
`;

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
  // Coastal sunset breeze sweeping onshore across the grove
  const baseAngle = -2.28;
  const drift =
    0.22 * Math.sin(t * 0.16 + 0.7) + 0.11 * Math.cos(t * 0.37 - 1.1);
  const ang = baseAngle + drift;
  return target.set(Math.cos(ang), 0.07, Math.sin(ang)).normalize();
}

// ---------------------------------------------------------------------------
// 9. Public Assembly Builder
// ---------------------------------------------------------------------------
export function buildWindTree(sunDir: THREE.Vector3): WindTreeAssembly {
  const rng = createRng(20261204);
  const group = new THREE.Group();
  group.name = "CaliforniaCoastalGrove";

  const sunUnit = sunDir.clone().normalize();
  const windUniforms: WindUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: evaluateWindDirection(0, new THREE.Vector3()) },
    uGust: { value: evaluateTargetGust(0) },
    uFlutter: { value: 0.45 },
    uSunDir: { value: sunUnit },
  };

  // ---- A. Sculpted Coastal Hillside Terrain (1024x1024 procedural ground + bump)
  const terrainGeo = createHillsideTerrainGeometry();
  const terrainTextures = createHillsideTextures();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTextures.map,
    bumpMap: terrainTextures.bumpMap,
    bumpScale: 0.085,
    roughness: 0.94,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = "CoastalHillsideTerrain";
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  group.add(terrainMesh);

  // ---- B. 14 Weathered Coastal Granite Boulders (Merged 1 Draw Call)
  const treeBases = GROVE_TREE_SPECS.map((s) => ({ x: s.x, z: s.z }));
  const boulderGeo = createCoastalBouldersGeometry(treeBases, rng);
  const boulderMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
  });
  const boulderMesh = new THREE.Mesh(boulderGeo, boulderMat);
  boulderMesh.name = "CoastalGraniteBoulders";
  boulderMesh.castShadow = true;
  boulderMesh.receiveShadow = true;
  group.add(boulderMesh);

  // ---- C. ~44 Low Coastal Sagebrush & Dry Grass Tufts (1 Instanced Draw Call)
  const tuftTex = createSageTuftTexture();
  const tuftGeo = createCrossedTuftGeometry();
  const tuftMat = new THREE.MeshStandardMaterial({
    map: tuftTex,
    alphaTest: 0.4,
    side: THREE.DoubleSide,
    roughness: 0.84,
    metalness: 0.0,
  });

  const tuftCount = 44;
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  tuftMesh.name = "CoastalSagebrushTufts";
  tuftMesh.receiveShadow = true;
  tuftMesh.castShadow = false;

  const tuftPalette = [
    new THREE.Color(0x9ea57b), // dusty California sage
    new THREE.Color(0x889468), // olive chaparral
    new THREE.Color(0xb8a370), // sun-warmed dry coastal grass
    new THREE.Color(0x768258), // shaded sagebrush
  ];

  const tuftDummy = new THREE.Object3D();
  for (let i = 0; i < tuftCount; i++) {
    let tx: number;
    let tz: number;

    if (i < 28) {
      // Cluster naturally around the 7 tree bases
      const host = GROVE_TREE_SPECS[i % GROVE_TREE_SPECS.length]!;
      const ang = rng() * Math.PI * 2;
      const dist = 0.65 + rng() * 1.9;
      tx = Math.max(GROVE_MIN_X + 0.1, host.x + Math.cos(ang) * dist);
      tz = host.z + Math.sin(ang) * dist;
    } else {
      // Scatter organically across the mid/upper coastal hillside
      tx = 7.2 + rng() * 13.5;
      tz = -9.5 + rng() * 18.0;
    }

    const ty = sampleHillsideHeight(tx, tz) - 0.04;
    const sc = 0.72 + rng() * 0.85;
    tuftDummy.position.set(tx, ty, tz);
    tuftDummy.rotation.set(
      (rng() - 0.5) * 0.18,
      rng() * Math.PI * 2,
      (rng() - 0.5) * 0.18,
    );
    tuftDummy.scale.set(sc * (0.85 + rng() * 0.35), sc * (0.75 + rng() * 0.45), sc);
    tuftDummy.updateMatrix();
    tuftMesh.setMatrixAt(i, tuftDummy.matrix);

    const col = (tuftPalette[Math.floor(rng() * tuftPalette.length)] ?? tuftPalette[0]!)
      .clone()
      .multiplyScalar(0.86 + rng() * 0.24);
    tuftMesh.setColorAt(i, col);
  }
  tuftMesh.instanceMatrix.needsUpdate = true;
  if (tuftMesh.instanceColor) {
    tuftMesh.instanceColor.needsUpdate = true;
  }
  group.add(tuftMesh);

  // ---- D. All 7 Trees' Merged Trunks & Limbs (1 Draw Call + Shadow Lockstep)
  const { barkGeometry, anchors } = buildCoastalGroveSkeleton(rng);
  const barkTextures = createBarkTextures();

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTextures.map,
    bumpMap: barkTextures.bumpMap,
    bumpScale: 0.045,
    roughness: 0.9,
    metalness: 0.0,
  });
  barkMat.customProgramCacheKey = () => "wind-grove-bark-v2";
  barkMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = windUniforms.uTime;
    shader.uniforms["uWindDir"] = windUniforms.uWindDir;
    shader.uniforms["uGust"] = windUniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${BARK_WIND_PARS_GLSL}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\ntransformed += computeBarkWindOffset(transformed, aBarkFlex);`,
      );
  };

  const barkDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
  });
  barkDepthMat.customProgramCacheKey = () => "wind-grove-bark-depth-v2";
  barkDepthMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = windUniforms.uTime;
    shader.uniforms["uWindDir"] = windUniforms.uWindDir;
    shader.uniforms["uGust"] = windUniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${BARK_WIND_PARS_GLSL}`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\ntransformed += computeBarkWindOffset(transformed, aBarkFlex);`,
      );
  };

  const barkMesh = new THREE.Mesh(barkGeometry, barkMat);
  barkMesh.name = "CoastalGroveTrunksAndLimbs";
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  barkMesh.customDepthMaterial = barkDepthMat;
  group.add(barkMesh);

  // ---- E. ~1,550 Instanced 3D Botanical Leaf Sprigs Across All 7 Trees (1 Draw Call)
  const sprigTex = createBotanicalSprigTexture();
  const sprigGeo = createCrossedArchedSprigGeometry();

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

  const speciesPalettes: Record<TreeSpecies, readonly THREE.Color[]> = {
    "live-oak": [
      new THREE.Color(0xa6b380), // warm sunset-lit sage-olive
      new THREE.Color(0x8c9d6a), // classic California live oak
      new THREE.Color(0x758858), // mid Mediterranean olive
      new THREE.Color(0x617349), // shaded interior oak
      new THREE.Color(0xb8bd8c), // golden sunlit tip
    ],
    "monterey-cypress": [
      new THREE.Color(0x889968), // coastal cypress sunlit
      new THREE.Color(0x6e8256), // deep Monterey cypress
      new THREE.Color(0x5d724a), // rich wind-sculpted cypress
      new THREE.Color(0x9ca776), // warm gilded cypress edge
      new THREE.Color(0x788a5d), // mid coastal green
    ],
    "coastal-pine": [
      new THREE.Color(0x7c9268), // coastal pine sage-green
      new THREE.Color(0x667c56), // Torrey pine needle green
      new THREE.Color(0x556b49), // deep pine canopy shadow
      new THREE.Color(0x96a678), // warm sunset-kissed pine tip
      new THREE.Color(0x85986e), // sunlit upper pine
    ],
  };

  for (const anchor of anchors) {
    const localX = anchor.position.x - anchor.treeOrigin.x;
    const localY = anchor.position.y - anchor.treeOrigin.y;
    const localZ = anchor.position.z - anchor.treeOrigin.z;
    const radialDist = Math.hypot(localX, localZ);
    const heightNorm = clamp((localY - 2.2) / Math.max(3.5, anchor.treeHeight - 2.0), 0, 1);
    const baseFlex = clamp(
      0.18 + 0.56 * heightNorm + 0.26 * clamp(radialDist / 3.4, 0, 1),
      0.15,
      1.0,
    );
    const clusterPhase =
      anchor.position.z * 0.55 + anchor.position.x * 0.45 + rng() * 0.9;

    // Record near-window canopy clusters for sun transmission when sunDir.x >= 0
    if (anchor.nearWindow) {
      canopyClusters.push({
        x: anchor.position.x,
        y: anchor.position.y,
        z: anchor.position.z,
        radius: anchor.clusterRadius * 1.15,
        density: clamp(anchor.sprigCount / 14, 0.45, 1.0),
        flexFactor: baseFlex,
        phaseOffset: clusterPhase,
      });
    }

    const palette = speciesPalettes[anchor.species];

    for (let i = 0; i < anchor.sprigCount; i++) {
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = anchor.clusterRadius * (0.28 + 0.72 * Math.cbrt(rng()));

      tmpPos.set(
        Math.max(GROVE_MIN_X, anchor.position.x + r * Math.sin(phi) * Math.cos(theta)),
        anchor.position.y + r * Math.cos(phi) * 0.76,
        anchor.position.z + r * Math.sin(phi) * Math.sin(theta),
      );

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

      const scale = (0.76 + rng() * 0.62) * anchor.sprigScale;
      dummy.position.copy(tmpPos);
      dummy.quaternion.copy(tmpQuat);
      dummy.scale.set(
        scale * (0.88 + rng() * 0.24),
        scale * (0.9 + rng() * 0.24),
        scale * (0.88 + rng() * 0.24),
      );
      dummy.updateMatrix();

      // Western sunset (-X) facing sprigs & upper crowns catch warm golden-amber sunlight
      const westFacing = clamp((-localX / 3.0) * 0.5 + 0.5, 0, 1);
      const sunExposure = clamp(westFacing * 0.55 + heightNorm * 0.45, 0, 1);
      const palIdx = Math.min(palette.length - 1, Math.floor(rng() * palette.length));
      const baseCol = (palette[palIdx] ?? palette[0]!).clone();
      baseCol.multiplyScalar(0.84 + 0.28 * sunExposure + (rng() - 0.5) * 0.1);
      // Warm golden-amber kiss on sun-facing western canopy edges
      if (sunExposure > 0.52) {
        const warmKiss = (sunExposure - 0.52) * 0.34;
        baseCol.r = clamp(baseCol.r + warmKiss * 0.38, 0, 1);
        baseCol.g = clamp(baseCol.g + warmKiss * 0.18, 0, 1);
      }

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

  // Foliage MeshStandardMaterial with wind displacement + warm golden-amber sunset rim-lighting
  const foliageMat = new THREE.MeshStandardMaterial({
    map: sprigTex,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 0.62,
    metalness: 0.0,
    emissive: new THREE.Color(0x28210f),
    emissiveIntensity: 0.18,
  });
  foliageMat.customProgramCacheKey = () => "wind-grove-foliage-v2";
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
varying float vSunsetBias;
${FOLIAGE_WIND_PARS_GLSL}`,
      )
      .replace(
        "#include <project_vertex>",
        `${FOLIAGE_PROJECT_VERTEX_GLSL}
vec3 sprigWorldNormal = normal;
#ifdef USE_INSTANCING
  sprigWorldNormal = normalize( mat3( instanceMatrix ) * sprigWorldNormal );
#endif
float canopySunExposure = clamp( aWindMeta.x * 0.82 + clamp( (windTreePos.y - 0.5) / 8.0, 0.0, 1.0 ) * 0.35, 0.0, 1.0 );
float sunSideBoost = clamp( abs( dot( sprigWorldNormal, uSunDir ) ) * 0.65 + clamp( -uSunDir.x * clamp( (16.0 - windTreePos.x) / 10.0, 0.0, 1.0 ), 0.0, 1.0 ) * 0.35, 0.0, 1.0 );
vSunRim = (0.35 + 0.65 * windTipWeight) * (0.3 + 0.42 * canopySunExposure + 0.32 * sunSideBoost);
vSunsetBias = step( uSunDir.x, 0.0 );`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying float vSunRim;
varying float vSunsetBias;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
vec3 rimTint = mix( vec3(0.21, 0.22, 0.08), vec3(0.35, 0.19, 0.06), vSunsetBias );
totalEmissiveRadiance += rimTint * vSunRim;`,
      );
  };

  // Exact shadow-lockstep customDepthMaterial sharing the same wind uniforms
  const foliageDepthMat = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: sprigTex,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
  });
  foliageDepthMat.customProgramCacheKey = () => "wind-grove-foliage-depth-v2";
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
  foliageMesh.name = "CoastalGroveCanopyFoliage";
  foliageMesh.castShadow = true;
  foliageMesh.receiveShadow = true;
  foliageMesh.customDepthMaterial = foliageDepthMat;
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

    // Second-order damped spring integrator so coastal gusts swell, lean & relax organically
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

  // ---- Live Sunlight Transmission Sampler
  const sampleSunTransmission = (
    worldPos: THREE.Vector3,
    sunDirection: THREE.Vector3,
    elapsedSec: number,
  ): number => {
    const useLive = prevElapsed >= 0 && Math.abs(elapsedSec - prevElapsed) < 0.2;
    const activeGust = useLive ? gustPos : evaluateTargetGust(elapsedSec);

    // Low western sunset over the ocean (-X): gentle atmospheric coastal shimmer
    if (sunDirection.x < 0) {
      const shimmer =
        0.965 +
        0.042 * Math.sin(elapsedSec * 1.15 + worldPos.z * 0.65) +
        0.032 *
          Math.cos(elapsedSec * 1.85 - worldPos.x * 0.55) *
          (0.55 + 0.45 * activeGust);
      return clamp(shimmer, 0.88, 1.05);
    }

    if (sunDirection.x < 1e-4) {
      return 1.0;
    }

    const activeWind = useLive
      ? currentWindDir
      : evaluateWindDirection(elapsedSec, sampleWindDir);

    // Ray intersection against near-window coastal canopy plane (x ~= 8.0)
    const canopyPlaneX = 8.0;
    const tHit = (canopyPlaneX - worldPos.x) / sunDirection.x;
    if (tHit <= 0) {
      return 1.0;
    }

    const hitY = worldPos.y + sunDirection.y * tHit;
    const hitZ = worldPos.z + sunDirection.z * tHit;

    let occlusion = 0;
    for (const c of canopyClusters) {
      const waveCoord =
        (c.x * activeWind.x + c.z * activeWind.z) * 0.42 -
        elapsedSec * 1.15 +
        c.phaseOffset;
      const gustWave = 0.65 + 0.35 * Math.sin(waveCoord);
      const swayAmp = activeGust * (0.28 + 0.24 * gustWave) * c.flexFactor;

      const displacedZ = c.z + activeWind.z * swayAmp;
      const displacedY =
        c.y +
        activeWind.y * swayAmp -
        Math.abs(swayAmp) * 0.18 +
        Math.sin(elapsedSec * 1.35 + c.phaseOffset) *
          0.032 *
          c.flexFactor *
          activeGust;

      const dy = hitY - displacedY;
      const dz = hitZ - displacedZ;
      const rSq = c.radius * c.radius;
      const dSq = dy * dy + dz * dz;
      if (dSq < rSq * 2.6) {
        occlusion += c.density * Math.exp(-dSq / (rSq * 0.85));
      }
    }

    const flutterRipple =
      0.045 *
      Math.sin(elapsedSec * 2.4 + hitZ * 2.1) *
      Math.cos(elapsedSec * 1.7 - hitY * 1.8) *
      (0.4 + 0.6 * activeGust);

    const transmission =
      1.1 - 0.48 * clamp(occlusion * 0.62, 0, 1) + flutterRipple;
    return clamp(transmission, 0.62, 1.12);
  };

  const dispose = (): void => {
    terrainGeo.dispose();
    terrainMat.dispose();
    terrainTextures.dispose();
    boulderGeo.dispose();
    boulderMat.dispose();
    tuftGeo.dispose();
    tuftMat.dispose();
    tuftTex.dispose();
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
