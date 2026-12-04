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

// ============================================================================
// CRITICAL SCALE CONTRACT: 1 Three.js unit = 10 cm = 0.1 m
// - Desk surface:     y = 0.0
// - Timber Platform:  y = -7.4,  x in [-23, +23], z in [-20, +16]
// - Cove Dock:        y = -24.8, x in [-52, -86], z in [-8.5, +4.5]
// - Timber Stairs:    descending from (-23, -7.4, -4) to (-52, -24.8, -2)
// - Ocean Surface:    y = -28.0
// ============================================================================

const ISLAND_CENTER_X = 6.0;
const ISLAND_CENTER_Z = -2.0;
const ISLAND_MESH_RADIUS = 84.0;
const SEABED_Y = -34.5;
const PLATFORM_CREST_Y = -8.6;

// Sprig geometry base sizes (10 cm units -> ~48–56 cm wide/tall botanical sprays)
const CONIFER_SPRIG_W = 5.6;
const CONIFER_SPRIG_H = 4.6;
const OAK_SPRIG_W = 4.8;
const OAK_SPRIG_H = 5.4;

// Deterministic PRNG (Mulberry32)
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

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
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

function isInsidePlatformFootprint(x: number, z: number, pad = 0): boolean {
  return (
    x >= -23.0 - pad &&
    x <= 23.0 + pad &&
    z >= -20.0 - pad &&
    z <= 16.0 + pad
  );
}

function isInsideDockFootprint(x: number, z: number, pad = 0): boolean {
  return (
    x >= -86.0 - pad &&
    x <= -51.5 + pad &&
    z >= -8.5 - pad &&
    z <= 4.5 + pad
  );
}

function sampleStairCenterZ(x: number): number {
  const t = clamp((-23.0 - x) / 29.0, 0, 1);
  return lerp(-4.0, -2.0, t);
}

function sampleStairDeckY(x: number): number {
  const t = clamp((-23.0 - x) / 29.0, 0, 1);
  return lerp(-7.4, -24.8, t);
}

function isOnStairWalkway(x: number, z: number, halfWidth = 4.6): boolean {
  if (x < -53.0 || x > -22.0) return false;
  return Math.abs(z - sampleStairCenterZ(x)) < halfWidth;
}

// ============================================================================
// 1. Sculpted 360° Tiny Rocky California Island Elevation Field
// ============================================================================
function sampleIslandHeight(x: number, z: number): number {
  const dx = x - ISLAND_CENTER_X;
  const dz = z - ISLAND_CENTER_Z;
  const dist = Math.hypot(dx, dz);
  const ang = Math.atan2(dz, dx);

  // Organic rocky coastline radius (~62..74 units from center (6, -2))
  const coastHarmonics =
    5.4 * Math.cos(ang * 2.0 - 0.55) +
    3.8 * Math.sin(ang * 3.0 + 0.9) +
    2.4 * Math.cos(ang * 5.0 - 1.3) +
    (fbm2(x * 0.028 + 4.1, z * 0.028 - 2.3, 3) - 0.5) * 11.0;

  // Gentle cove indentation on the west/left (ang near +/-PI)
  const westAlignment = Math.pow(clamp(-Math.cos(ang), 0, 1), 2.4);
  const coveIndent = 7.5 * westAlignment * Math.exp(-Math.pow((z + 2.0) / 16.0, 2));

  const coastR = clamp(66.0 + coastHarmonics - coveIndent, 50.0, 76.0);
  const rNorm = dist / coastR;

  // Dramatic steep sea cliffs on north, east, south; gentler slope on west cove
  const cliffSharpness = lerp(0.58, 0.78, 1.0 - westAlignment * 0.72);
  const islandMask = 1.0 - smoothstep(cliffSharpness, 1.04, rNorm);
  const shelfMask = 1.0 - smoothstep(0.86, 1.18, rNorm);

  // Base island mesa elevation rising from seabed (-34.5) to coastal bluff (-8.8)
  let y = SEABED_Y + (PLATFORM_CREST_Y - SEABED_Y) * Math.pow(islandMask, 0.82);

  // Subtle submerged intertidal rocky shelf around perimeter
  y += 2.6 * shelfMask * (1.0 - islandMask);

  // Scenic mossy rocky knoll on east/back-right (x in [+26, +58], y ~ -6..-2)
  const knollMain = Math.exp(
    -(Math.pow((x - 41.0) / 18.5, 2) + Math.pow((z + 2.5) / 21.0, 2)),
  );
  const knollNE = Math.exp(
    -(Math.pow((x - 35.0) / 15.0, 2) + Math.pow((z + 19.0) / 13.5, 2)),
  );
  const knollSE = Math.exp(
    -(Math.pow((x - 36.0) / 15.5, 2) + Math.pow((z - 15.0) / 14.0, 2)),
  );
  const knollLift = (6.6 * knollMain + 3.4 * knollNE + 3.1 * knollSE) * islandMask;
  y += knollLift;

  // Rocky headlands flanking the north & south sides of the cove
  const northHeadland =
    3.2 *
    Math.exp(-(Math.pow((x + 18.0) / 18.0, 2) + Math.pow((z + 26.0) / 12.0, 2))) *
    islandMask;
  const southHeadland =
    2.8 *
    Math.exp(-(Math.pow((x + 16.0) / 17.0, 2) + Math.pow((z - 22.0) / 12.0, 2))) *
    islandMask;
  y += northHeadland + southHeadland;

  // Multi-octave geological crags & stratified cliff ledges
  const macroRock = (fbm2(x * 0.042 + 1.7, z * 0.042 - 3.2, 4) - 0.5) * 4.8;
  const detailRock = (fbm2(x * 0.11 - 6.1, z * 0.11 + 5.4, 3) - 0.5) * 1.45;
  const strataStep =
    Math.sin(y * 0.72 + fbm2(x * 0.06, z * 0.06, 2) * 2.8) *
    0.55 *
    smoothstep(0.45, 0.92, rNorm) *
    (1.0 - westAlignment * 0.65);
  y += (macroRock + detailRock) * (0.25 + 0.75 * islandMask) + strataStep;

  // Rocky pebble beach cove on west/left (x in [-56, -30], z in [-14, +12])
  const coveXMask = smoothstep(-25.0, -34.0, x) * (1.0 - smoothstep(-56.0, -64.0, x));
  const coveZMask = 1.0 - smoothstep(8.5, 20.0, Math.abs(z + 1.5));
  const coveBlend = coveXMask * coveZMask;
  if (coveBlend > 0.001) {
    // Gentle pebble beach sloping from y=-24.3 at x=-32 down to y=-28.3 at x=-56
    const beachT = clamp((-32.0 - x) / 24.0, 0, 1);
    const beachUndul = (fbm2(x * 0.09 + 8.3, z * 0.09 - 4.1, 3) - 0.5) * 0.95;
    const beachY = lerp(-24.2, -28.6, Math.pow(beachT, 0.92)) + beachUndul;
    y = lerp(y, beachY, coveBlend * 0.94);
  }

  // Timber stairs corridor: smooth rocky slope descending from (-23, -7.4, -4) to (-52, -24.8, -2)
  if (x >= -55.0 && x <= -20.0) {
    const sCenterZ = sampleStairCenterZ(x);
    const sDistZ = Math.abs(z - sCenterZ);
    const sBlendZ = 1.0 - smoothstep(3.8, 10.5, sDistZ);
    const sBlendX = smoothstep(-55.0, -49.0, x) * (1.0 - smoothstep(-25.0, -20.0, x));
    const sBlend = sBlendZ * sBlendX;
    if (sBlend > 0.001) {
      const targetSlopeY = sampleStairDeckY(x) - 1.55;
      y = lerp(y, Math.min(y, targetSlopeY), sBlend * 0.92);
    }
  }

  // Cove Dock water clearance (x in [-86, -51], z in [-8.5, +4.5], dock at y = -24.8)
  if (x < -49.0) {
    const dockZ = 1.0 - smoothstep(5.5, 12.5, Math.abs(z + 2.0));
    const dockX = smoothstep(-49.0, -55.5, x);
    const dockMask = dockX * dockZ;
    if (dockMask > 0.001) {
      const seabedTarget = lerp(-26.4, -31.8, clamp((-51.0 - x) / 14.0, 0, 1));
      y = lerp(y, Math.min(y, seabedTarget), dockMask);
    }
  }

  // Flat-topped rocky crest beneath the Timber Platform (x in [-22, +22], z in [-19, +15])
  const platDx = Math.max(0, Math.abs(x) - 21.8);
  const platDz = Math.max(0, Math.abs(z + 2.0) - 16.8);
  const platDist = Math.hypot(platDx, platDz);
  if (platDist < 10.0) {
    const platMask = 1.0 - smoothstep(0.0, 9.5, platDist);
    const microBedrock = (fbm2(x * 0.14 + 2.2, z * 0.14 - 7.1, 3) - 0.5) * 0.34;
    const flatTarget = PLATFORM_CREST_Y + microBedrock;
    y = lerp(y, flatTarget, platMask);
  }

  // Hard safety clamp under the timber platform so bedrock NEVER pokes through y = -7.4
  if (isInsidePlatformFootprint(x, z, 0.8)) {
    y = Math.min(y, -8.15);
  }

  // Smooth fade to seabed at outer mesh rim so there is never an abrupt edge
  const outerRimFade = smoothstep(ISLAND_MESH_RADIUS * 0.84, ISLAND_MESH_RADIUS, dist);
  y = lerp(y, SEABED_Y, outerRimFade);

  return y;
}

// ============================================================================
// 2. Procedural Multi-Biome Island Ground Textures (1024 x 1024) + Terrain Mesh
// ============================================================================
interface SurfaceTextures {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly dispose: () => void;
}

function createIslandDetailTextures(): SurfaceTextures {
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

    // Seamless periodic detail map (neutral luminance ~0.82 so vertex biome colors shine cleanly)
    for (let y = 0; y < SIZE; y++) {
      const v = y / SIZE;
      const av = v * Math.PI * 2;
      const sv = Math.sin(av);
      const cv = Math.cos(av);
      for (let x = 0; x < SIZE; x++) {
        const u = x / SIZE;
        const au = u * Math.PI * 2;
        const su = Math.sin(au);
        const cu = Math.cos(au);

        // Tileable multi-scale rock/moss/soil micro-detail
        const macro = fbm2(cu * 2.2 + 5.1, cv * 2.2 + sv * 0.9 + su * 0.9, 3);
        const strata = 0.5 + 0.5 * Math.sin(av * 6.0 + macro * 5.2 + cu * 1.4);
        const grain = valueNoise2(u * 64.0 + 3.1, v * 64.0 - 1.7);
        const pebble = valueNoise2(u * 140.0 - 9.4, v * 140.0 + 6.2);
        const crack = smoothstep(0.28, 0.42, fbm2(cu * 5.4 - 2.3, cv * 5.4 + su * 1.8, 3));

        const lum = clamp(
          0.74 +
            (macro - 0.5) * 0.24 +
            (strata - 0.5) * 0.1 +
            (grain - 0.5) * 0.16 +
            (pebble - 0.5) * 0.14 -
            (1.0 - crack) * 0.18,
          0.38,
          1.0,
        );

        // Slight warm-cool stone/moss mineral variation
        const r = Math.round(clamp(lum * (248 + (strata - 0.5) * 14), 0, 255));
        const g = Math.round(clamp(lum * (246 + (macro - 0.5) * 12), 0, 255));
        const b = Math.round(clamp(lum * (238 + (pebble - 0.5) * 14), 0, 255));

        const idx = (y * SIZE + x) * 4;
        cData[idx] = r;
        cData[idx + 1] = g;
        cData[idx + 2] = b;
        cData[idx + 3] = 255;

        const bumpH = clamp(
          0.5 +
            0.24 * (macro - 0.5) +
            0.16 * (strata - 0.5) +
            0.22 * (grain - 0.5) +
            0.18 * (pebble - 0.5) -
            0.24 * (1.0 - crack),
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
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(9, 9);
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

function createIslandTerrainGeometry(
  treePositions: readonly { readonly x: number; readonly z: number }[],
): THREE.BufferGeometry {
  // 96 x 96 elliptical-disk mapped grid: 100% of vertices sculpt the circular island cleanly
  const SEGMENTS = 96;
  const geo = new THREE.PlaneGeometry(2.0, 2.0, SEGMENTS, SEGMENTS);
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const uv = geo.attributes["uv"] as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i); // [-1, 1]
    const v = pos.getY(i); // [-1, 1]

    // Elliptical square-to-disk mapping (pole-free, uniform quad density)
    const diskX = u * Math.sqrt(Math.max(0, 1.0 - 0.5 * v * v));
    const diskZ = v * Math.sqrt(Math.max(0, 1.0 - 0.5 * u * u));

    const wx = ISLAND_CENTER_X + diskX * ISLAND_MESH_RADIUS;
    const wz = ISLAND_CENTER_Z - diskZ * ISLAND_MESH_RADIUS;
    const wy = sampleIslandHeight(wx, wz);

    pos.setXYZ(i, wx, wy, wz);
    uv.setXY(i, (wx + 80.0) / 160.0, (wz + 80.0) / 160.0);
  }

  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();

  // Compute rich multi-biome vertex colors using exact height + slope + location
  const norm = geo.attributes["normal"] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const wetBasalt = new THREE.Color(0x1f2428);
  const dryBasalt = new THREE.Color(0x3b3d3e);
  const coastalSandstone = new THREE.Color(0x7c6e5c);
  const covePebbleSand = new THREE.Color(0x9a8c76);
  const coveWetSand = new THREE.Color(0x5b5347);
  const velvetyMoss = new THREE.Color(0x355c2b);
  const brightMoss = new THREE.Color(0x4d7837);
  const meadowGrass = new THREE.Color(0x8a8c4e);
  const pineLoam = new THREE.Color(0x3e3326);
  const tmpCol = new THREE.Color();
  const cliffCol = new THREE.Color();
  const topCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i);
    const wy = pos.getY(i);
    const wz = pos.getZ(i);
    const ny = clamp(norm.getY(i), 0, 1);

    const nMacro = fbm2(wx * 0.045 + 3.2, wz * 0.045 - 1.9, 3);
    const nPatch = fbm2(wx * 0.11 - 5.1, wz * 0.11 + 4.3, 3);
    const strataBand = 0.5 + 0.5 * Math.sin(wy * 0.95 + nMacro * 3.8);

    // 1) Stratified cliff rock color (dark basalt + coastal sandstone bands)
    cliffCol.copy(dryBasalt).lerp(coastalSandstone, strataBand * 0.65 + nPatch * 0.25);

    // 2) Upper flat-ledge biome: velvety emerald moss + meadow grass + pine-needle loam
    const grassMix = smoothstep(0.46, 0.78, nMacro * 0.65 + nPatch * 0.35);
    topCol
      .copy(velvetyMoss)
      .lerp(brightMoss, smoothstep(0.35, 0.72, nPatch))
      .lerp(meadowGrass, grassMix * 0.58);

    // Dark loamy pine-needle earth beneath trees & under platform
    let loamWeight = 0;
    for (const tp of treePositions) {
      const td = Math.hypot(wx - tp.x, wz - tp.z);
      if (td < 13.0) {
        loamWeight = Math.max(loamWeight, 1.0 - smoothstep(3.5, 13.0, td));
      }
    }
    if (isInsidePlatformFootprint(wx, wz, 2.0)) {
      loamWeight = Math.max(loamWeight, 0.45);
    }
    topCol.lerp(pineLoam, loamWeight * 0.72);

    // Blend cliff rock vs upper mossy meadow by slope & elevation
    const flatMask = smoothstep(0.64, 0.86, ny) * smoothstep(-23.5, -16.0, wy);
    tmpCol.copy(cliffCol).lerp(topCol, flatMask);

    // 3) West pebble/sand/gravel cove beach
    const inCoveX = smoothstep(-26.0, -35.0, wx);
    const inCoveZ = 1.0 - smoothstep(9.5, 21.0, Math.abs(wz + 1.5));
    const coveElev = 1.0 - smoothstep(-23.5, -19.5, wy);
    const beachMask = inCoveX * inCoveZ * coveElev * smoothstep(0.55, 0.85, ny);
    if (beachMask > 0.001) {
      const wetT = 1.0 - smoothstep(-27.8, -25.2, wy);
      const sandCol = covePebbleSand.clone().lerp(coveWetSand, wetT);
      tmpCol.lerp(sandCol, beachMask * 0.9);
    }

    // 4) Wet dark basalt intertidal zone below y = -25.5
    const wetRockMask = 1.0 - smoothstep(-27.8, -24.8, wy);
    tmpCol.lerp(wetBasalt, wetRockMask * (1.0 - beachMask * 0.45));

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeBoundingSphere();
  return geo;
}

// ============================================================================
// 3. AAA Micro-Detail Ground Dressing Geometries & Textures
// ============================================================================
function createSculptedBoulderGeometry(): THREE.BufferGeometry {
  const ico = new THREE.IcosahedronGeometry(1.0, 2);
  const geo = ico.toNonIndexed();
  ico.dispose();

  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n1 = fbm2(v.x * 1.9 + 2.7, v.z * 1.9 + v.y * 1.5 - 1.8, 3);
    const n2 = valueNoise2(v.x * 4.2 - 3.1, v.y * 4.2 + v.z * 3.7);
    const angular = 0.78 + 0.36 * (1.0 - Math.abs(n1 - 0.5) * 1.4) + (n2 - 0.5) * 0.14;
    v.multiplyScalar(angular);
    // Flatten underside slightly so boulders embed solidly into rock & moss
    if (v.y < -0.28) {
      v.y = -0.28 + (v.y + 0.28) * 0.42;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createSmoothPebbleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.5, 1);
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Smooth water-worn river/beach cobble proportions
    const asym = 1.0 + 0.12 * Math.sin(v.x * 3.1 + v.z * 2.4);
    v.set(v.x * 1.18 * asym, v.y * 0.48, v.z * 0.92);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function createDuneGrassTexture(): THREE.CanvasTexture {
  const SIZE = 256;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    const rng = createRng(884217);

    // 32 arching coastal dune grass blades & golden pampas plumes
    for (let i = 0; i < 32; i++) {
      const spread = (i / 31 - 0.5) * 2.0;
      const baseX = SIZE * 0.5 + spread * 42 + (rng() - 0.5) * 12;
      const baseY = SIZE - 4;
      const tipX = baseX + spread * (66 + rng() * 42) + (rng() - 0.5) * 20;
      const tipY = 18 + Math.abs(spread) * 58 + rng() * 44;
      const ctrlX = (baseX + tipX) * 0.5 + spread * 18;
      const ctrlY = (baseY + tipY) * 0.5 - 28;

      const grad = ctx.createLinearGradient(baseX, baseY, tipX, tipY);
      const isGolden = i % 3 === 0;
      if (isGolden) {
        grad.addColorStop(0.0, "rgb(72, 66, 38)");
        grad.addColorStop(0.5, "rgb(148, 134, 76)");
        grad.addColorStop(1.0, "rgb(206, 188, 122)");
      } else {
        grad.addColorStop(0.0, "rgb(44, 64, 34)");
        grad.addColorStop(0.55, "rgb(88, 114, 62)");
        grad.addColorStop(1.0, "rgb(142, 160, 96)");
      }

      ctx.strokeStyle = grad;
      ctx.lineWidth = 3.8 + rng() * 3.0;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(baseX, baseY);
      ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
      ctx.stroke();

      // Feathery golden pampas plume at tips of tall golden stalks
      if (isGolden && tipY < 72) {
        ctx.fillStyle = "rgba(222, 206, 152, 0.88)";
        for (let p = 0; p < 5; p++) {
          const px = tipX + (rng() - 0.5) * 14;
          const py = tipY + p * 7 + (rng() - 0.5) * 4;
          ctx.beginPath();
          ctx.ellipse(px, py, 8 + rng() * 4, 3.2, spread * 0.45, 0, Math.PI * 2);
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

function createDuneGrassGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const angles = [0, Math.PI / 3, (2 * Math.PI) / 3];
  const halfW = 2.4;
  const h = 4.2;

  for (const ang of angles) {
    const base = positions.length / 3;
    const c = Math.cos(ang);
    const s = Math.sin(ang);

    positions.push(
      -halfW * c, 0, -halfW * s,
      halfW * c, 0, halfW * s,
      -halfW * c, h * 0.5, -halfW * s,
      halfW * c, h * 0.5, halfW * s,
      -halfW * 1.12 * c, h, -halfW * 1.12 * s,
      halfW * 1.12 * c, h, halfW * 1.12 * s,
    );
    normals.push(
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
    );
    uvs.push(0, 0, 1, 0, 0, 0.5, 1, 0.5, 0, 1, 1, 1);
    indices.push(
      base, base + 1, base + 3,
      base, base + 3, base + 2,
      base + 2, base + 3, base + 5,
      base + 2, base + 5, base + 4,
    );
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function createSwordFernTexture(): THREE.CanvasTexture {
  const SIZE = 256;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, SIZE, SIZE);

    // Central dark olive rachis (stem)
    ctx.strokeStyle = "#3f5228";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(SIZE * 0.5, SIZE - 4);
    ctx.quadraticCurveTo(SIZE * 0.49, SIZE * 0.5, SIZE * 0.5, 14);
    ctx.stroke();

    // 18 pairs of bright-olive California sword-fern pinnae (leaflets)
    const pairs = 18;
    for (let i = 0; i < pairs; i++) {
      const t = (i + 0.6) / (pairs + 0.8);
      const y = lerp(SIZE - 22, 18, t);
      const span = Math.sin(Math.pow(t, 0.72) * Math.PI) * 94 + 10;
      const wid = lerp(11.5, 5.2, t);

      const gBase = Math.round(lerp(96, 142, t));
      const rBase = Math.round(lerp(66, 108, t));
      const bBase = Math.round(lerp(34, 48, t));

      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(SIZE * 0.5, y);
        ctx.rotate(side * (1.28 - t * 0.34));

        const grad = ctx.createLinearGradient(0, 0, 0, -span);
        grad.addColorStop(0, `rgb(${rBase - 14}, ${gBase - 16}, ${bBase - 8})`);
        grad.addColorStop(0.65, `rgb(${rBase}, ${gBase}, ${bBase})`);
        grad.addColorStop(1, `rgb(${rBase + 26}, ${gBase + 28}, ${bBase + 14})`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-wid, -span * 0.36, 0, -span);
        ctx.quadraticCurveTo(wid * 0.72, -span * 0.32, 0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function createSwordFernGeometry(): THREE.BufferGeometry {
  // 7 arching radiating fern fronds forming a lush 3D rosette
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const frondCount = 7;
  const rows = 4;
  for (let f = 0; f < frondCount; f++) {
    const az = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.14;
    const len = 3.2 + (f % 3) * 0.45;
    const halfW = 0.85;
    const pitch = 0.52 + (f % 2) * 0.24;
    const cosA = Math.cos(az);
    const sinA = Math.sin(az);
    const baseVertex = positions.length / 3;

    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      // Graceful outward arch and slight downward droop at the tip
      const radial = t * len;
      const elev = Math.sin(t * Math.PI * 0.78) * len * pitch - t * t * 0.48;

      for (let c = 0; c <= 1; c++) {
        const u = c;
        const side = (u - 0.5) * 2.0 * halfW * (0.45 + 0.55 * Math.sin(t * Math.PI * 0.85 + 0.2));
        const px = radial * cosA - side * sinA;
        const pz = radial * sinA + side * cosA;
        const py = Math.max(0.05, elev);

        positions.push(px, py, pz);
        normals.push(cosA * 0.2, 0.96, sinA * 0.2);
        uvs.push(u, t);
      }
    }

    for (let r = 0; r < rows; r++) {
      const a = baseVertex + r * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

function createCoastalSucculentSageGeometry(): THREE.BufferGeometry {
  // Sculptural 3D coastal agave / dudleya rosette + fleshy radiating leaves (vertex-colored)
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  const tiers = [
    { count: 8, len: 2.35, width: 0.62, pitch: 0.34, yOff: 0.12, shade: 0.82 },
    { count: 7, len: 1.85, width: 0.54, pitch: 0.76, yOff: 0.24, shade: 0.96 },
    { count: 5, len: 1.25, width: 0.42, pitch: 1.18, yOff: 0.34, shade: 1.08 },
  ];

  const vA = new THREE.Vector3();
  const vB = new THREE.Vector3();
  const vC = new THREE.Vector3();
  const nTmp = new THREE.Vector3();

  const pushTri = (
    p0: THREE.Vector3,
    p1: THREE.Vector3,
    p2: THREE.Vector3,
    s0: number,
    s1: number,
    s2: number,
  ): void => {
    const base = positions.length / 3;
    vA.subVectors(p1, p0);
    vB.subVectors(p2, p0);
    nTmp.crossVectors(vA, vB).normalize();
    positions.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z);
    normals.push(nTmp.x, nTmp.y, nTmp.z, nTmp.x, nTmp.y, nTmp.z, nTmp.x, nTmp.y, nTmp.z);
    colors.push(s0, s0, s0, s1, s1, s1, s2, s2, s2);
    indices.push(base, base + 1, base + 2);
  };

  for (let ti = 0; ti < tiers.length; ti++) {
    const tier = tiers[ti]!;
    for (let i = 0; i < tier.count; i++) {
      const az = (i / tier.count) * Math.PI * 2 + ti * 0.47;
      const c = Math.cos(az);
      const s = Math.sin(az);
      const cosP = Math.cos(tier.pitch);
      const sinP = Math.sin(tier.pitch);

      const pBase = new THREE.Vector3(c * 0.18, tier.yOff, s * 0.18);
      const midR = tier.len * 0.52 * cosP;
      const midY = tier.yOff + tier.len * 0.52 * sinP;
      const tipR = tier.len * cosP;
      const tipY = tier.yOff + tier.len * sinP + 0.14;

      const pLeft = new THREE.Vector3(
        midR * c - tier.width * 0.5 * s,
        midY,
        midR * s + tier.width * 0.5 * c,
      );
      const pRight = new THREE.Vector3(
        midR * c + tier.width * 0.5 * s,
        midY,
        midR * s - tier.width * 0.5 * c,
      );
      const pSpine = new THREE.Vector3(midR * c, midY - 0.16, midR * s);
      const pTip = new THREE.Vector3(tipR * c, tipY, tipR * s);

      const sh = tier.shade;
      vC.copy(pTip);
      pushTri(pBase, pLeft, pSpine, sh * 0.72, sh * 0.95, sh * 0.85);
      pushTri(pBase, pSpine, pRight, sh * 0.72, sh * 0.85, sh * 0.95);
      pushTri(pLeft, vC, pSpine, sh * 0.95, sh * 1.12, sh * 0.85);
      pushTri(pSpine, vC, pRight, sh * 0.85, sh * 1.12, sh * 0.95);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

// ============================================================================
// 4. Procedural Bark Albedo + Bump Textures (512 x 512)
// ============================================================================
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
          fbm2(cx * 1.8 + 23.1, v * 9.5 + cy * 1.8) > 0.65 ? 1 : 0;

        // Weathered coastal bark (charcoal-redwood-brown with silvery fog-coast lichen)
        const baseShade = 0.54 + 0.4 * ridge - 0.44 * deepCrack + 0.08 * fineGrain;
        let r = 92 * baseShade;
        let g = 76 * baseShade;
        let b = 62 * baseShade;

        if (lichenMask > 0 && deepCrack < 0.15) {
          const lMix = 0.26 * ridge;
          r = lerp(r, 122, lMix);
          g = lerp(g, 134, lMix);
          b = lerp(b, 108, lMix);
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

// ============================================================================
// 5. Two Distinct 512 x 512 Botanical Foliage Textures
//    A) Feathery Monterey Cypress & Shore Pine / Redwood Needle Spray
//    B) Pointed Silvery-Olive California Coastal Live Oak Leaf Sprig
// ============================================================================
function createConiferNeedleSprayTexture(): THREE.CanvasTexture {
  const SIZE = 512;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, SIZE, SIZE);
    const rng = createRng(417293);

    const drawNeedleFan = (
      cx: number,
      cy: number,
      dirAngle: number,
      length: number,
      spreadRad: number,
      needleCount: number,
      lightShift: number,
    ): void => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(dirAngle);

      // Woody shoot core
      ctx.strokeStyle = "#4c3e2e";
      ctx.lineWidth = 4.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(0, 8);
      ctx.lineTo(0, -length * 0.72);
      ctx.stroke();

      // Layered feathery needle clusters along the shoot
      for (let i = 0; i < needleCount; i++) {
        const t = i / Math.max(1, needleCount - 1);
        const y0 = -t * length * 0.78;
        const side = i % 2 === 0 ? -1 : 1;
        const nAngle = side * (0.34 + (1.0 - t * 0.55) * spreadRad) + (rng() - 0.5) * 0.18;
        const nLen = length * (0.28 + 0.32 * Math.sin(t * Math.PI * 0.85 + 0.25)) * (0.85 + rng() * 0.3);

        const r = Math.round(clamp(46 + lightShift * 26 + t * 22 + (rng() - 0.5) * 14, 24, 145));
        const g = Math.round(clamp(82 + lightShift * 34 + t * 28 + (rng() - 0.5) * 16, 46, 178));
        const b = Math.round(clamp(48 + lightShift * 16 + t * 14 + (rng() - 0.5) * 10, 26, 120));

        ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.lineWidth = 4.2 + (1.0 - t) * 2.2;
        ctx.beginPath();
        ctx.moveTo(0, y0);
        ctx.lineTo(Math.sin(nAngle) * nLen, y0 - Math.cos(nAngle) * nLen);
        ctx.stroke();

        // Fine secondary needle barbs for feathery silhouette
        const bx = Math.sin(nAngle) * nLen * 0.62;
        const by = y0 - Math.cos(nAngle) * nLen * 0.62;
        ctx.strokeStyle = `rgb(${Math.min(185, r + 18)}, ${Math.min(205, g + 22)}, ${Math.min(140, b + 12)})`;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(
          bx + Math.sin(nAngle + side * 0.36) * nLen * 0.42,
          by - Math.cos(nAngle + side * 0.36) * nLen * 0.42,
        );
        ctx.stroke();
      }

      ctx.restore();
    };

    // Main central woody branch
    ctx.strokeStyle = "#46392a";
    ctx.lineWidth = 7.0;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(256, 496);
    ctx.quadraticCurveTo(252, 340, 256, 120);
    ctx.stroke();

    // Rich fan of cypress/pine needle sprays creating dense windswept foliage pads
    const fans = [
      { x: 256, y: 428, ang: -1.12, len: 168, sp: 0.72, cnt: 24, lt: -0.35 },
      { x: 256, y: 416, ang: 1.1, len: 172, sp: 0.72, cnt: 24, lt: -0.25 },
      { x: 254, y: 344, ang: -0.92, len: 185, sp: 0.68, cnt: 26, lt: -0.05 },
      { x: 258, y: 334, ang: 0.9, len: 185, sp: 0.68, cnt: 26, lt: 0.05 },
      { x: 254, y: 256, ang: -0.68, len: 176, sp: 0.62, cnt: 24, lt: 0.2 },
      { x: 258, y: 248, ang: 0.66, len: 176, sp: 0.62, cnt: 24, lt: 0.25 },
      { x: 255, y: 186, ang: -0.36, len: 152, sp: 0.54, cnt: 22, lt: 0.4 },
      { x: 257, y: 182, ang: 0.34, len: 152, sp: 0.54, cnt: 22, lt: 0.45 },
      { x: 256, y: 146, ang: 0.0, len: 136, sp: 0.48, cnt: 20, lt: 0.58 },
    ];

    for (const f of fans) {
      drawNeedleFan(f.x, f.y, f.ang, f.len, f.sp, f.cnt, f.lt);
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

function createLiveOakSprigTexture(): THREE.CanvasTexture {
  const SIZE = 512;
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, SIZE, SIZE);

    const drawOakLeaf = (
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
      const rBase = Math.round(clamp(76 + hueShift * 14 + lightShift * 26, 38, 158));
      const gBase = Math.round(clamp(96 + hueShift * 10 + lightShift * 30, 54, 174));
      const bBase = Math.round(clamp(62 - hueShift * 6 + lightShift * 24, 34, 134));

      const rTip = Math.round(clamp(rBase + 28, 42, 188));
      const gTip = Math.round(clamp(gBase + 32, 62, 202));
      const bTip = Math.round(clamp(bBase + 20, 38, 158));

      const rShade = Math.round(clamp(rBase - 18, 22, 120));
      const gShade = Math.round(clamp(gBase - 20, 32, 136));
      const bShade = Math.round(clamp(bBase - 12, 18, 100));

      grad.addColorStop(0.0, `rgb(${rShade}, ${gShade}, ${bShade})`);
      grad.addColorStop(0.45, `rgb(${rBase}, ${gBase}, ${bBase})`);
      grad.addColorStop(0.86, `rgb(${rTip}, ${gTip}, ${bTip})`);
      grad.addColorStop(
        1.0,
        `rgb(${Math.min(214, rTip + 14)}, ${Math.min(220, gTip + 12)}, ${Math.min(176, bTip + 10)})`,
      );

      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = `rgba(${Math.max(18, rShade - 14)}, ${Math.max(24, gShade - 14)}, ${Math.max(14, bShade - 10)}, 0.55)`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.clip();

      ctx.strokeStyle = `rgba(${Math.min(225, rTip + 36)}, ${Math.min(228, gTip + 34)}, ${Math.min(184, bTip + 28)}, 0.55)`;
      ctx.lineWidth = 1.8;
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

    ctx.strokeStyle = "#524838";
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(255, 368);
    ctx.quadraticCurveTo(212, 336, 174, 286);
    ctx.moveTo(260, 294);
    ctx.quadraticCurveTo(306, 260, 344, 214);
    ctx.stroke();

    const leafSpecs = [
      { x: 254, y: 424, angle: -1.08, len: 122, wid: 36, curve: -0.45, hue: -0.4, light: -0.35 },
      { x: 256, y: 410, angle: 1.04, len: 126, wid: 37, curve: 0.4, hue: 0.1, light: -0.2 },
      { x: 214, y: 334, angle: -1.32, len: 112, wid: 33, curve: -0.3, hue: 0.25, light: 0.15 },
      { x: 178, y: 292, angle: -0.78, len: 118, wid: 34, curve: -0.2, hue: -0.1, light: 0.35 },
      { x: 258, y: 336, angle: 0.88, len: 132, wid: 38, curve: 0.35, hue: 0.3, light: 0.05 },
      { x: 261, y: 274, angle: -0.82, len: 130, wid: 37, curve: -0.35, hue: -0.2, light: 0.2 },
      { x: 306, y: 256, angle: 1.24, len: 112, wid: 32, curve: 0.35, hue: 0.4, light: 0.25 },
      { x: 340, y: 218, angle: 0.72, len: 116, wid: 33, curve: 0.2, hue: 0.15, light: 0.45 },
      { x: 259, y: 196, angle: -0.68, len: 122, wid: 35, curve: -0.25, hue: 0.2, light: 0.4 },
      { x: 260, y: 182, angle: 0.66, len: 120, wid: 34, curve: 0.25, hue: -0.15, light: 0.5 },
      { x: 256, y: 118, angle: -0.06, len: 112, wid: 32, curve: 0.12, hue: 0.35, light: 0.62 },
    ];

    for (const lf of leafSpecs) {
      drawOakLeaf(lf.x, lf.y, lf.angle, lf.len, lf.wid, lf.curve, lf.hue, lf.light);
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

function createCrossedArchedSprigGeometry(
  width: number,
  height: number,
  flatBias = 0,
): THREE.BufferGeometry {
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

    const halfW = width * 0.5 * scale;
    const h = height * scale;

    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const localY = v * h + offsetY;
      const archZ = -0.14 * h * v * v;
      const dzdv = -0.28 * h * v;
      const nLocal = new THREE.Vector3(0, -dzdv / Math.max(0.1, h), 1).normalize();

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

  addArchedCard(0.0, 0.16 + flatBias, 1.0, 0.0);
  addArchedCard(1.16, -0.2 - flatBias * 0.7, 0.92, 0.25);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// ============================================================================
// 6. 9 Carefully Composed California Fog-Coast Trees (3 Varieties -> 1 Bark Mesh)
//    True scale: 32–74 units (3.2 m – 7.4 m tall!)
//    - ALWAYS keeps x < -12 west-facing sunset corridor OPEN
//    - NEVER intersects Timber Platform footprint x in [-24, +24], z in [-21, +17]
// ============================================================================
type TreeSpecies = "monterey-cypress" | "live-oak" | "shore-pine";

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
}

const ISLAND_TREE_SPECS: readonly TreeSpec[] = [
  // ---- 3 Wind-Sculpted Monterey Cypresses (38–55 units tall)
  {
    id: 1,
    species: "monterey-cypress",
    x: 34.0,
    z: -15.0,
    trunkHeight: 27.0,
    trunkRadius: 2.35,
    canopySpread: 22.0,
    canopyHeight: 19.0, // total ~46 units
    leanX: 7.5,
    leanZ: 3.2,
    yawOffset: 0.4,
    sprigScale: 1.08,
    sprigMultiplier: 1.05,
  },
  {
    id: 2,
    species: "monterey-cypress",
    x: 32.0,
    z: 22.0,
    trunkHeight: 24.5,
    trunkRadius: 2.15,
    canopySpread: 20.5,
    canopyHeight: 17.5, // total ~42 units
    leanX: 6.4,
    leanZ: -2.8,
    yawOffset: 2.1,
    sprigScale: 1.04,
    sprigMultiplier: 1.0,
  },
  {
    id: 3,
    species: "monterey-cypress",
    x: 8.5,
    z: -31.5,
    trunkHeight: 29.0,
    trunkRadius: 2.5,
    canopySpread: 23.0,
    canopyHeight: 21.0, // total ~50 units
    leanX: 8.2,
    leanZ: 2.4,
    yawOffset: 4.1,
    sprigScale: 1.1,
    sprigMultiplier: 1.05,
  },

  // ---- 3 California Coastal Live Oaks (36–48 units tall)
  {
    id: 4,
    species: "live-oak",
    x: 38.0,
    z: 4.0,
    trunkHeight: 21.0,
    trunkRadius: 2.45,
    canopySpread: 23.5,
    canopyHeight: 21.0, // total ~42 units
    leanX: 3.2,
    leanZ: -1.4,
    yawOffset: 1.15,
    sprigScale: 1.08,
    sprigMultiplier: 1.1,
  },
  {
    id: 5,
    species: "live-oak",
    x: 10.5,
    z: 27.5,
    trunkHeight: 19.5,
    trunkRadius: 2.2,
    canopySpread: 21.5,
    canopyHeight: 18.5, // total ~38 units
    leanX: 2.8,
    leanZ: 1.6,
    yawOffset: 3.0,
    sprigScale: 1.04,
    sprigMultiplier: 1.02,
  },
  {
    id: 6,
    species: "live-oak",
    x: 26.5,
    z: -27.0,
    trunkHeight: 23.5,
    trunkRadius: 2.55,
    canopySpread: 24.0,
    canopyHeight: 22.5, // total ~46 units
    leanX: 3.6,
    leanZ: -1.8,
    yawOffset: 5.05,
    sprigScale: 1.12,
    sprigMultiplier: 1.08,
  },

  // ---- 3 Shore Pines / Coastal Redwoods (52–74 units tall)
  {
    id: 7,
    species: "shore-pine",
    x: 48.0,
    z: -5.0,
    trunkHeight: 54.0,
    trunkRadius: 2.75,
    canopySpread: 21.0,
    canopyHeight: 16.0, // total ~70 units
    leanX: 3.4,
    leanZ: 1.2,
    yawOffset: 0.75,
    sprigScale: 1.16,
    sprigMultiplier: 0.96,
  },
  {
    id: 8,
    species: "shore-pine",
    x: 42.5,
    z: -22.5,
    trunkHeight: 47.0,
    trunkRadius: 2.45,
    canopySpread: 19.0,
    canopyHeight: 15.0, // total ~62 units
    leanX: 2.9,
    leanZ: 1.6,
    yawOffset: 2.65,
    sprigScale: 1.12,
    sprigMultiplier: 0.92,
  },
  {
    id: 9,
    species: "shore-pine",
    x: 45.0,
    z: 16.0,
    trunkHeight: 42.0,
    trunkRadius: 2.35,
    canopySpread: 18.5,
    canopyHeight: 14.0, // total ~56 units
    leanX: 3.1,
    leanZ: -1.5,
    yawOffset: 4.4,
    sprigScale: 1.1,
    sprigMultiplier: 0.9,
  },
];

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
  readonly flatPad: boolean;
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

function keepBranchClearOfPlatformAndSunset(p: THREE.Vector3): void {
  // Keep west sunset corridor strictly open (x > -10)
  if (p.x < -10.0) {
    p.x = -10.0;
  }
  // Keep low/mid branches outside the timber platform exclusion prism
  if (p.y < 18.0 && p.x > -24.5 && p.x < 24.5 && p.z > -21.5 && p.z < 17.5) {
    const dxEast = 24.5 - p.x;
    const dzNorth = p.z - -21.5;
    const dzSouth = 17.5 - p.z;
    const minPush = Math.min(dxEast, dzNorth, dzSouth);
    if (minPush === dxEast) {
      p.x = 24.5;
    } else if (minPush === dzNorth) {
      p.z = -21.5;
    } else {
      p.z = 17.5;
    }
  }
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
        ? 1.42
        : isTrunkRoot && i === 1
          ? 1.15
          : 1.0;
    const radius = (rStart + (rEnd - rStart) * t) * flare;
    const hNorm = clamp((localH - 6.0) / Math.max(20.0, treeTotalHeight * 0.84), 0, 1);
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

interface GroveSkeletonResult {
  readonly barkGeometry: THREE.BufferGeometry;
  readonly anchors: readonly BranchAnchor[];
}

function buildIslandTreesSkeleton(rng: () => number): GroveSkeletonResult {
  const tubes: TubeBuilder = {
    positions: [],
    normals: [],
    uvs: [],
    barkFlex: [],
    indices: [],
  };
  const anchors: BranchAnchor[] = [];

  for (const spec of ISLAND_TREE_SPECS) {
    const groundY = sampleIslandHeight(spec.x, spec.z);
    // Embed trunk roots firmly into the island bedrock (-2.2 units = -22 cm)
    const baseY = groundY - 2.2;
    const origin = new THREE.Vector3(spec.x, baseY, spec.z);
    const totalHeight = spec.trunkHeight + spec.canopyHeight;

    // Species-tailored trunk curve
    const gnarl =
      spec.species === "monterey-cypress"
        ? 3.2
        : spec.species === "live-oak"
          ? 2.2
          : 0.7;

    const trunkPts = [
      new THREE.Vector3(spec.x, baseY, spec.z),
      new THREE.Vector3(
        spec.x + spec.leanX * 0.28 + (rng() - 0.5) * gnarl,
        baseY + spec.trunkHeight * 0.34,
        spec.z + spec.leanZ * 0.28 + (rng() - 0.5) * gnarl,
      ),
      new THREE.Vector3(
        spec.x + spec.leanX * 0.72 + (rng() - 0.5) * gnarl * 1.15,
        baseY + spec.trunkHeight * 0.68,
        spec.z + spec.leanZ * 0.72 + (rng() - 0.5) * gnarl * 1.15,
      ),
      new THREE.Vector3(
        spec.x + spec.leanX,
        baseY + spec.trunkHeight,
        spec.z + spec.leanZ,
      ),
    ];

    const trunkEndR =
      spec.species === "shore-pine"
        ? spec.trunkRadius * 0.22
        : spec.trunkRadius * 0.52;

    appendTaperedSplineTube(
      tubes,
      trunkPts,
      spec.trunkRadius,
      trunkEndR,
      8,
      9,
      6.0,
      baseY,
      totalHeight,
      true,
    );

    const trunkCurve = new THREE.CatmullRomCurve3(trunkPts);
    const forkOrigin = trunkPts[3]!;

    // Species-specific bough architecture
    if (spec.species === "shore-pine") {
      // Tall tapering conifer with 8 tiered horizontal feathery pine-needle boughs + crown spire
      const boughCount = 8;
      for (let b = 0; b < boughCount; b++) {
        const tierFrac = b / (boughCount - 1);
        const attachT = 0.42 + tierFrac * 0.56;
        const bStart = trunkCurve.getPoint(attachT);
        const az = spec.yawOffset + b * 2.39996 + (rng() - 0.5) * 0.35; // golden angle whorls
        const tierReach = spec.canopySpread * lerp(1.08, 0.36, tierFrac) * (0.85 + rng() * 0.28);
        const elevY = lerp(-0.08, 0.35, tierFrac);

        const bDir = new THREE.Vector3(
          Math.cos(az) + spec.leanX * 0.03,
          elevY,
          Math.sin(az) + spec.leanZ * 0.03,
        ).normalize();

        const bMid = bStart
          .clone()
          .addScaledVector(bDir, tierReach * 0.55)
          .add(new THREE.Vector3(0, -0.6 + tierFrac * 1.2, 0));
        const bEnd = bStart
          .clone()
          .addScaledVector(bDir, tierReach)
          .add(new THREE.Vector3(0, 0.8 + tierFrac * 1.0, 0));

        keepBranchClearOfPlatformAndSunset(bMid);
        keepBranchClearOfPlatformAndSunset(bEnd);

        const bR0 = spec.trunkRadius * lerp(0.36, 0.16, tierFrac);
        const bR1 = Math.max(0.14, bR0 * 0.38);

        appendTaperedSplineTube(
          tubes,
          [bStart, bMid, bEnd],
          bR0,
          bR1,
          4,
          6,
          3.2,
          baseY,
          totalHeight,
          false,
        );

        const groupId = spec.id * 10 + (b % 5) + 1;
        const bCurve = new THREE.CatmullRomCurve3([bStart, bMid, bEnd]);

        // Mid-bough & tip feathery conifer pads
        anchors.push({
          position: bCurve.getPoint(0.62),
          direction: bDir,
          treeOrigin: origin,
          treeHeight: totalHeight,
          species: spec.species,
          branchGroupId: groupId,
          clusterRadius: (4.4 + rng() * 1.6) * spec.sprigScale * lerp(1.1, 0.65, tierFrac),
          sprigCount: Math.max(4, Math.round(6 * spec.sprigMultiplier * lerp(1.1, 0.7, tierFrac))),
          sprigScale: spec.sprigScale * lerp(1.05, 0.78, tierFrac),
          flatPad: true,
        });
        anchors.push({
          position: bEnd,
          direction: bDir,
          treeOrigin: origin,
          treeHeight: totalHeight,
          species: spec.species,
          branchGroupId: groupId,
          clusterRadius: (5.2 + rng() * 1.8) * spec.sprigScale * lerp(1.1, 0.65, tierFrac),
          sprigCount: Math.max(5, Math.round(9 * spec.sprigMultiplier * lerp(1.15, 0.72, tierFrac))),
          sprigScale: spec.sprigScale * lerp(1.05, 0.76, tierFrac),
          flatPad: true,
        });
      }

      // Conifer apex spire tuft
      const spireTop = forkOrigin.clone().add(new THREE.Vector3(spec.leanX * 0.12, spec.canopyHeight * 0.72, spec.leanZ * 0.12));
      appendTaperedSplineTube(
        tubes,
        [forkOrigin, forkOrigin.clone().lerp(spireTop, 0.5), spireTop],
        trunkEndR,
        0.16,
        4,
        5,
        2.5,
        baseY,
        totalHeight,
        false,
      );
      anchors.push({
        position: spireTop,
        direction: new THREE.Vector3(0, 1, 0),
        treeOrigin: origin,
        treeHeight: totalHeight,
        species: spec.species,
        branchGroupId: spec.id * 10 + 9,
        clusterRadius: 4.8 * spec.sprigScale,
        sprigCount: Math.round(9 * spec.sprigMultiplier),
        sprigScale: spec.sprigScale * 0.9,
        flatPad: false,
      });
    } else {
      // Monterey Cypress (spreading flat-topped windswept pads) & Live Oak (broad rounded multi-forked crown)
      const isCypress = spec.species === "monterey-cypress";
      const boughCount = isCypress ? 5 : 6;

      for (let b = 0; b < boughCount; b++) {
        const az =
          spec.yawOffset +
          (b / boughCount) * Math.PI * 2 +
          (rng() - 0.5) * 0.38;

        const attachT = b === 0 ? 0.84 : 0.94 + (rng() - 0.5) * 0.05;
        const bStart =
          attachT >= 0.97
            ? forkOrigin.clone()
            : trunkCurve.getPoint(clamp(attachT, 0.75, 1.0));

        const elevY = isCypress
          ? b === 2
            ? 0.52
            : 0.16 + rng() * 0.24
          : b === 2
            ? 0.88
            : 0.48 + rng() * 0.34;

        // Wind-sculpted eastward sweep for Monterey Cypress
        const windBiasX = isCypress ? 0.42 : 0.12;
        const bDir = new THREE.Vector3(
          Math.cos(az) + windBiasX,
          elevY,
          Math.sin(az) + spec.leanZ * 0.04,
        ).normalize();

        const bLen = spec.canopySpread * (0.76 + rng() * 0.32);
        const bMid = bStart
          .clone()
          .addScaledVector(bDir, bLen * 0.52)
          .add(
            new THREE.Vector3(
              (rng() - 0.5) * 2.6,
              (isCypress ? 1.0 : 2.2) + rng() * 1.8,
              (rng() - 0.5) * 2.6,
            ),
          );
        const bEnd = bStart
          .clone()
          .addScaledVector(bDir, bLen)
          .add(
            new THREE.Vector3(
              (rng() - 0.5) * 3.0,
              (isCypress ? 0.6 : 2.0) + rng() * 1.8,
              (rng() - 0.5) * 3.0,
            ),
          );

        keepBranchClearOfPlatformAndSunset(bMid);
        keepBranchClearOfPlatformAndSunset(bEnd);

        const bR0 = trunkEndR * (0.78 - 0.05 * (b % 3));
        const bR1 = bR0 * 0.44;
        const bCurve = new THREE.CatmullRomCurve3([bStart, bMid, bEnd]);

        appendTaperedSplineTube(
          tubes,
          [bStart, bMid, bEnd],
          bR0,
          bR1,
          5,
          7,
          3.5,
          baseY,
          totalHeight,
          false,
        );

        const groupId = spec.id * 10 + b + 1;
        const secCount = b % 2 === 0 ? 3 : 2;

        for (let s = 0; s < secCount; s++) {
          const sAttach = 0.46 + (s / Math.max(1, secCount - 1)) * 0.52;
          const sStart = bCurve.getPoint(sAttach);
          const bTang = bCurve.getTangent(sAttach).normalize();

          const spreadAz =
            (s % 2 === 0 ? 1 : -1) * (0.55 + rng() * 0.48) + (rng() - 0.5) * 0.3;
          const sDir = bTang
            .clone()
            .applyAxisAngle(new THREE.Vector3(0, 1, 0), spreadAz)
            .add(
              new THREE.Vector3(
                isCypress ? 0.25 : (rng() - 0.5) * 0.32,
                (isCypress ? 0.08 : 0.26) + rng() * 0.24,
                (rng() - 0.5) * 0.36,
              ),
            )
            .normalize();

          const sLen = spec.canopySpread * (0.4 + rng() * 0.24);
          const sMid = sStart
            .clone()
            .addScaledVector(sDir, sLen * 0.52)
            .add(new THREE.Vector3(0, isCypress ? 0.6 : 1.2, 0));
          const sEnd = sStart.clone().addScaledVector(sDir, sLen);

          keepBranchClearOfPlatformAndSunset(sMid);
          keepBranchClearOfPlatformAndSunset(sEnd);

          const sR0 = bR1 * (0.92 - 0.14 * (s / secCount));
          const sR1 = Math.max(0.14, sR0 * 0.42);
          const sCurve = new THREE.CatmullRomCurve3([sStart, sMid, sEnd]);

          appendTaperedSplineTube(
            tubes,
            [sStart, sMid, sEnd],
            sR0,
            sR1,
            4,
            5,
            2.4,
            baseY,
            totalHeight,
            false,
          );

          // Interior crown cluster
          anchors.push({
            position: sCurve.getPoint(0.75),
            direction: sCurve.getTangent(0.75).normalize(),
            treeOrigin: origin,
            treeHeight: totalHeight,
            species: spec.species,
            branchGroupId: groupId,
            clusterRadius: (4.6 + rng() * 1.6) * spec.sprigScale,
            sprigCount: Math.max(4, Math.round((5 + Math.floor(rng() * 3)) * spec.sprigMultiplier)),
            sprigScale: spec.sprigScale,
            flatPad: isCypress,
          });

          // Outer canopy tip cluster
          anchors.push({
            position: sEnd,
            direction: sDir,
            treeOrigin: origin,
            treeHeight: totalHeight,
            species: spec.species,
            branchGroupId: groupId,
            clusterRadius: (5.6 + rng() * 2.0) * spec.sprigScale,
            sprigCount: Math.max(7, Math.round((9 + Math.floor(rng() * 4)) * spec.sprigMultiplier)),
            sprigScale: spec.sprigScale * 1.05,
            flatPad: isCypress,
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

// ============================================================================
// 7. Shared Wind Uniforms & Exact Shadow-Lockstep GLSL (10cm Scale!)
// ============================================================================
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

  // Travelling coastal gust wave sweeping across the rocky island (10cm units)
  float waveCoord = dot(treePos.xz, uWindDir.xz) * 0.048 - uTime * 1.15 + phase;
  float gustWave = 0.65 + 0.35 * sin(waveCoord) + 0.16 * sin(waveCoord * 1.9 + groupId * 0.73);

  float swayAmp = uGust * (2.1 + 1.8 * gustWave) * flex;
  vec3 windLat = vec3(-uWindDir.z, 0.0, uWindDir.x);
  float crossSway = sin(uTime * 0.92 + groupId * 1.17 + phase * 0.5) * 0.72 * flex * (0.35 + uGust);
  float verticalDip = -abs(swayAmp) * 0.16 + sin(uTime * 1.35 + phase) * 0.24 * flex * uGust;

  // Higher-frequency twig & needle/leaf-tip flutter
  float fPhase = uTime * freq * 2.1 + phase * 2.3 + treePos.y * 0.16;
  float fAmp = uFlutter * 0.44 * tipWeight * (0.35 + 0.65 * flex);
  vec3 flutter = (
    uWindDir * sin(fPhase) +
    windLat * cos(fPhase * 1.27 + 0.8) * 0.85 +
    vec3(0.0, sin(fPhase * 1.65 + 1.4) * 0.45, 0.0)
  ) * fAmp;

  return uWindDir * swayAmp + windLat * crossSway + vec3(0.0, verticalDip, 0.0) + flutter;
}
`;

function createFoliageProjectVertexGlsl(sprigHeight: number): string {
  return /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
float windTipWeight = clamp( position.y / ${sprigHeight.toFixed(4)}, 0.0, 1.0 );
mvPosition.xyz += computeFoliageWindOffset( mvPosition.xyz, aWindMeta, windTipWeight );
vec3 windTreePos = mvPosition.xyz;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
}

const BARK_WIND_PARS_GLSL = /* glsl */ `
attribute float aBarkFlex;
uniform float uTime;
uniform vec3 uWindDir;
uniform float uGust;

vec3 computeBarkWindOffset(vec3 treePos, float flex) {
  float waveCoord = dot(treePos.xz, uWindDir.xz) * 0.048 - uTime * 1.15;
  float gustWave = 0.65 + 0.35 * sin(waveCoord);
  float swayAmp = uGust * (1.8 + 1.4 * gustWave) * flex;
  vec3 windLat = vec3(-uWindDir.z, 0.0, uWindDir.x);
  float crossSway = sin(uTime * 0.92 + treePos.x * 0.05 + treePos.z * 0.04) * 0.42 * flex * (0.35 + uGust);
  return uWindDir * swayAmp + windLat * crossSway + vec3(0.0, -abs(swayAmp) * 0.14, 0.0);
}
`;

const FLORA_WIND_PARS_GLSL = /* glsl */ `
uniform float uTime;
uniform vec3 uWindDir;
uniform float uGust;
`;

function createFloraWindProjectVertexGlsl(maxLocalY: number, swayStrength: number): string {
  return /* glsl */ `
vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
float bladeTip = clamp( position.y / ${maxLocalY.toFixed(4)}, 0.0, 1.0 );
float bladeFlex = bladeTip * bladeTip;
float grassWave = sin( dot( mvPosition.xz, uWindDir.xz ) * 0.09 - uTime * 2.15 + mvPosition.x * 0.13 );
float grassSway = (0.45 + 0.55 * grassWave) * (0.35 + uGust) * ${swayStrength.toFixed(4)} * bladeFlex;
mvPosition.xyz += uWindDir * grassSway;
mvPosition.y -= abs( grassSway ) * 0.18;
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;
}

function evaluateTargetGust(t: number): number {
  const baseBreeze = 0.24;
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
  return clamp(baseBreeze + slowSwell + mediumWave + gustPulse, 0.14, 1.15);
}

function evaluateWindDirection(t: number, target: THREE.Vector3): THREE.Vector3 {
  // Onshore Pacific breeze blowing from WNW toward ESE across the island
  const baseAngle = 0.28;
  const drift =
    0.22 * Math.sin(t * 0.16 + 0.7) + 0.11 * Math.cos(t * 0.37 - 1.1);
  const ang = baseAngle + drift;
  return target.set(Math.cos(ang), 0.06, Math.sin(ang)).normalize();
}

// ============================================================================
// 8. Public Hero Tiny California Coastal Island Assembly Builder
// ============================================================================
export function buildWindTree(
  sunDir: THREE.Vector3,
  qualityTier: "low" | "high" = "high",
): WindTreeAssembly {
  const isHigh = qualityTier !== "low";
  const rng = createRng(20261204);
  const group = new THREE.Group();
  group.name = "HeroCaliforniaCoastalIsland";

  const sunUnit = sunDir.clone().normalize();
  const windUniforms: WindUniforms = {
    uTime: { value: 0 },
    uWindDir: { value: evaluateWindDirection(0, new THREE.Vector3()) },
    uGust: { value: evaluateTargetGust(0) },
    uFlutter: { value: 0.45 },
    uSunDir: { value: sunUnit },
  };

  const treeBases = ISLAND_TREE_SPECS.map((s) => ({ x: s.x, z: s.z }));

  // ---- A. Sculpted 360° Tiny Rocky California Island Terrain (96x96 + Multi-Biome Shader)
  const terrainGeo = createIslandTerrainGeometry(treeBases);
  const terrainTextures = createIslandDetailTextures();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTextures.map,
    bumpMap: terrainTextures.bumpMap,
    bumpScale: 0.42,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });
  terrainMat.customProgramCacheKey = () => "island-terrain-biome-v1";
  terrainMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vIslandWorldPos;
varying vec3 vIslandWorldNormal;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
vIslandWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
vIslandWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vIslandWorldPos;
varying vec3 vIslandWorldNormal;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
// Crisp world-space geological cliff stratification + velvety moss micro-boost
float cliffSteep = 1.0 - smoothstep(0.55, 0.85, clamp(vIslandWorldNormal.y, 0.0, 1.0));
float strataWave = sin(vIslandWorldPos.y * 1.45 + sin(vIslandWorldPos.x * 0.14 + vIslandWorldPos.z * 0.11) * 2.2);
diffuseColor.rgb *= 1.0 + strataWave * 0.11 * cliffSteep;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
// Wet glossy intertidal dark basalt below y = -25.5
float wetShore = 1.0 - smoothstep(-27.6, -25.0, vIslandWorldPos.y);
roughnessFactor = mix(roughnessFactor, 0.28, wetShore * 0.88);`,
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = "CaliforniaIslandTerrain";
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  group.add(terrainMesh);

  // ---- B. Mossy Granite & Basalt Boulders (1 InstancedMesh Draw Call: ~56 high / ~28 low)
  const boulderGeo = createSculptedBoulderGeometry();
  const boulderMat = new THREE.MeshStandardMaterial({
    bumpMap: terrainTextures.bumpMap,
    bumpScale: 0.25,
    roughness: 0.88,
    metalness: 0.03,
  });
  boulderMat.customProgramCacheKey = () => "island-mossy-boulder-v1";
  boulderMat.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vRockWorldPos;
varying vec3 vRockWorldNormal;`,
      )
      .replace(
        "#include <project_vertex>",
        `#include <project_vertex>
vec4 rockLocal = vec4(transformed, 1.0);
vec3 rockN = objectNormal;
#ifdef USE_INSTANCING
  rockLocal = instanceMatrix * rockLocal;
  rockN = normalize(mat3(instanceMatrix) * rockN);
#endif
vRockWorldPos = (modelMatrix * rockLocal).xyz;
vRockWorldNormal = normalize(mat3(modelMatrix) * rockN);`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vRockWorldPos;
varying vec3 vRockWorldNormal;`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
// Procedural velvety coastal green moss on upward-facing normals above the intertidal zone
float mossNoise = 0.5 + 0.5 * sin(vRockWorldPos.x * 0.45 + sin(vRockWorldPos.z * 0.52) * 1.9);
float upFace = smoothstep(0.42, 0.82, vRockWorldNormal.y + (mossNoise - 0.5) * 0.28);
float aboveSplash = smoothstep(-25.8, -21.5, vRockWorldPos.y);
float mossMask = upFace * aboveSplash * 0.84;
vec3 mossTint = mix(vec3(0.16, 0.31, 0.12), vec3(0.27, 0.45, 0.18), mossNoise);
diffuseColor.rgb = mix(diffuseColor.rgb, mossTint, mossMask);
// Wet dark basalt sheen near ocean waterline
float wetRock = 1.0 - smoothstep(-27.8, -25.0, vRockWorldPos.y);
diffuseColor.rgb *= mix(1.0, 0.48, wetRock);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
float wetRockR = 1.0 - smoothstep(-27.8, -25.0, vRockWorldPos.y);
roughnessFactor = mix(roughnessFactor, 0.26, wetRockR * 0.85);`,
      );
  };

  const boulderTargetCount = isHigh ? 56 : 28;
  const boulderPalette = [
    new THREE.Color(0x525558), // dark coastal basalt
    new THREE.Color(0x6d6860), // weathered California granite
    new THREE.Color(0x827665), // warm coastal sandstone
    new THREE.Color(0x474b4e), // deep intertidal basalt
    new THREE.Color(0x767268), // lichen-gray granite
  ];

  interface InstanceTransform {
    readonly matrix: THREE.Matrix4;
    readonly color: THREE.Color;
  }

  const boulderPlacements: InstanceTransform[] = [];
  const dummy = new THREE.Object3D();

  // Hand-placed hero boulders around platform pilings, stair edges, cliff rim & cove shoreline
  const heroBoulders: readonly {
    readonly x: number;
    readonly z: number;
    readonly sx: number;
    readonly sy: number;
    readonly sz: number;
  }[] = [
    // Cove shoreline & headlands
    { x: -46.0, z: -13.5, sx: 6.4, sy: 4.2, sz: 5.2 },
    { x: -42.5, z: 11.2, sx: 5.8, sy: 3.8, sz: 4.8 },
    { x: -35.0, z: -15.5, sx: 4.8, sy: 3.2, sz: 4.2 },
    { x: -36.5, z: 9.8, sx: 4.2, sy: 2.8, sz: 3.6 },
    { x: -51.5, z: -12.0, sx: 3.4, sy: 2.2, sz: 3.0 },
    { x: -49.5, z: 8.8, sx: 3.6, sy: 2.3, sz: 3.2 },
    // Stair borders (flanking the timber stairs without blocking walkway)
    { x: -27.5, z: -10.8, sx: 3.2, sy: 2.2, sz: 2.8 },
    { x: -33.0, z: 3.4, sx: 2.9, sy: 2.0, sz: 2.5 },
    { x: -41.0, z: -9.8, sx: 2.6, sy: 1.8, sz: 2.2 },
    { x: -45.0, z: 4.4, sx: 2.4, sy: 1.6, sz: 2.1 },
    // Platform perimeter & piling bases
    { x: -24.8, z: -18.5, sx: 3.6, sy: 2.4, sz: 3.0 },
    { x: -24.5, z: 14.5, sx: 3.8, sy: 2.6, sz: 3.2 },
    { x: 24.8, z: -18.0, sx: 4.2, sy: 2.9, sz: 3.6 },
    { x: 25.2, z: 14.8, sx: 4.4, sy: 3.0, sz: 3.8 },
    { x: 25.8, z: -2.0, sx: 3.5, sy: 2.4, sz: 3.2 },
    { x: 2.0, z: -22.2, sx: 4.8, sy: 3.2, sz: 3.9 },
    { x: -12.0, z: -22.5, sx: 4.2, sy: 2.8, sz: 3.5 },
    { x: 4.5, z: 18.8, sx: 4.6, sy: 3.1, sz: 3.8 },
    // East knoll & dramatic sea cliff rim outcrops
    { x: 42.0, z: -9.0, sx: 7.8, sy: 5.2, sz: 6.4 },
    { x: 49.0, z: 6.5, sx: 8.6, sy: 5.8, sz: 7.0 },
    { x: 36.5, z: -25.0, sx: 7.2, sy: 4.8, sz: 6.0 },
    { x: 38.0, z: 24.5, sx: 6.8, sy: 4.4, sz: 5.6 },
    { x: 18.0, z: -36.5, sx: 8.2, sy: 5.4, sz: 6.5 },
    { x: 18.5, z: 32.0, sx: 7.4, sy: 4.8, sz: 6.0 },
  ];

  for (let i = 0; i < Math.min(heroBoulders.length, boulderTargetCount); i++) {
    const hb = heroBoulders[i]!;
    const gy = sampleIslandHeight(hb.x, hb.z);
    dummy.position.set(hb.x, gy + hb.sy * 0.22, hb.z);
    dummy.rotation.set((rng() - 0.5) * 0.4, rng() * Math.PI * 2, (rng() - 0.5) * 0.4);
    dummy.scale.set(hb.sx, hb.sy, hb.sz);
    dummy.updateMatrix();
    const col = (boulderPalette[i % boulderPalette.length] ?? boulderPalette[0]!)
      .clone()
      .multiplyScalar(0.86 + rng() * 0.28);
    boulderPlacements.push({ matrix: dummy.matrix.clone(), color: col });
  }

  // Procedural medium & small boulders scattered around cliff rims, trees & cove
  let attempts = 0;
  while (boulderPlacements.length < boulderTargetCount && attempts < 500) {
    attempts++;
    const ang = rng() * Math.PI * 2;
    const rad = 22.0 + rng() * 44.0;
    const bx = ISLAND_CENTER_X + Math.cos(ang) * rad;
    const bz = ISLAND_CENTER_Z + Math.sin(ang) * rad;

    if (
      isInsidePlatformFootprint(bx, bz, 1.5) ||
      isInsideDockFootprint(bx, bz, 2.5) ||
      isOnStairWalkway(bx, bz, 4.8)
    ) {
      continue;
    }

    const gy = sampleIslandHeight(bx, bz);
    if (gy < -29.2) continue;

    // Avoid direct trunk centers
    let nearTrunk = false;
    for (const tb of treeBases) {
      if (Math.hypot(bx - tb.x, bz - tb.z) < 4.5) {
        nearTrunk = true;
        break;
      }
    }
    if (nearTrunk) continue;

    const tierRoll = rng();
    const baseSize =
      tierRoll < 0.22
        ? 4.2 + rng() * 4.8 // large
        : tierRoll < 0.62
          ? 2.0 + rng() * 2.1 // medium
          : 0.85 + rng() * 1.15; // small

    const sx = baseSize * (0.85 + rng() * 0.35);
    const sy = baseSize * (0.55 + rng() * 0.32);
    const sz = baseSize * (0.82 + rng() * 0.35);

    dummy.position.set(bx, gy + sy * 0.2, bz);
    dummy.rotation.set((rng() - 0.5) * 0.45, rng() * Math.PI * 2, (rng() - 0.5) * 0.45);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    const col = (boulderPalette[Math.floor(rng() * boulderPalette.length)] ?? boulderPalette[0]!)
      .clone()
      .multiplyScalar(0.84 + rng() * 0.3);
    boulderPlacements.push({ matrix: dummy.matrix.clone(), color: col });
  }

  const boulderMesh = new THREE.InstancedMesh(
    boulderGeo,
    boulderMat,
    boulderPlacements.length,
  );
  boulderMesh.name = "IslandMossyBoulders";
  boulderMesh.castShadow = true;
  boulderMesh.receiveShadow = true;
  for (let i = 0; i < boulderPlacements.length; i++) {
    const bp = boulderPlacements[i]!;
    boulderMesh.setMatrixAt(i, bp.matrix);
    boulderMesh.setColorAt(i, bp.color);
  }
  boulderMesh.instanceMatrix.needsUpdate = true;
  if (boulderMesh.instanceColor) boulderMesh.instanceColor.needsUpdate = true;
  group.add(boulderMesh);

  // ---- C. Smooth Coastal Pebbles & Beach Cobbles (1 InstancedMesh: ~420 high / ~140 low)
  const pebbleGeo = createSmoothPebbleGeometry();
  const pebbleMat = new THREE.MeshStandardMaterial({
    roughness: 0.52,
    metalness: 0.04,
  });

  const pebbleTargetCount = isHigh ? 420 : 140;
  const pebblePalette = [
    new THREE.Color(0x3a3e42), // wet slate cobble
    new THREE.Color(0x5b5852), // smooth gray granite
    new THREE.Color(0x8c7f6c), // warm sandstone pebble
    new THREE.Color(0xb4aa98), // pale beach quartz
    new THREE.Color(0x6e6255), // weathered river cobble
    new THREE.Color(0x2d3236), // dark wet basalt pebble
  ];

  const pebblePlacements: InstanceTransform[] = [];
  attempts = 0;
  while (pebblePlacements.length < pebbleTargetCount && attempts < 2200) {
    attempts++;
    let px: number;
    let pz: number;
    const zoneRoll = rng();

    if (zoneRoll < 0.66) {
      // Dense cove shoreline cluster (y in [-28.2, -23.5])
      px = -56.0 + rng() * 25.0;
      pz = -14.0 + rng() * 25.0;
    } else if (zoneRoll < 0.86) {
      // Flanking the wooden stairs
      px = -51.0 + rng() * 28.0;
      const side = rng() < 0.5 ? -1 : 1;
      pz = sampleStairCenterZ(px) + side * (3.6 + rng() * 5.2);
    } else {
      // Rock crevices & upper ledges
      const ang = rng() * Math.PI * 2;
      const rad = 24.0 + rng() * 38.0;
      px = ISLAND_CENTER_X + Math.cos(ang) * rad;
      pz = ISLAND_CENTER_Z + Math.sin(ang) * rad;
    }

    if (isInsidePlatformFootprint(px, pz, 0.5) || isInsideDockFootprint(px, pz, 0.4)) {
      continue;
    }

    const gy = sampleIslandHeight(px, pz);
    if (zoneRoll < 0.66 && (gy < -28.3 || gy > -23.2)) continue;
    if (gy < -28.4) continue;

    const sc = 0.25 + rng() * 0.65; // 0.25 - 0.90 units
    dummy.position.set(px, gy + sc * 0.16, pz);
    dummy.rotation.set((rng() - 0.5) * 0.35, rng() * Math.PI * 2, (rng() - 0.5) * 0.35);
    dummy.scale.set(sc * (0.85 + rng() * 0.45), sc * (0.75 + rng() * 0.35), sc * (0.85 + rng() * 0.4));
    dummy.updateMatrix();

    const wetDark = gy < -26.0 ? 0.68 : 1.0;
    const col = (pebblePalette[Math.floor(rng() * pebblePalette.length)] ?? pebblePalette[0]!)
      .clone()
      .multiplyScalar((0.84 + rng() * 0.28) * wetDark);
    pebblePlacements.push({ matrix: dummy.matrix.clone(), color: col });
  }

  const pebbleMesh = new THREE.InstancedMesh(
    pebbleGeo,
    pebbleMat,
    pebblePlacements.length,
  );
  pebbleMesh.name = "CoveCoastalPebbles";
  pebbleMesh.castShadow = false;
  pebbleMesh.receiveShadow = true;
  for (let i = 0; i < pebblePlacements.length; i++) {
    const pp = pebblePlacements[i]!;
    pebbleMesh.setMatrixAt(i, pp.matrix);
    pebbleMesh.setColorAt(i, pp.color);
  }
  pebbleMesh.instanceMatrix.needsUpdate = true;
  if (pebbleMesh.instanceColor) pebbleMesh.instanceColor.needsUpdate = true;
  group.add(pebbleMesh);

  // ---- D. 3 Instanced Coastal Flora Draw Calls (with Ocean Wind Vertex Shaders!)

  // D1. Coastal Dune Grass & Golden Pampas Tufts (~380 high / ~140 low)
  const grassTex = createDuneGrassTexture();
  const grassGeo = createDuneGrassGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    map: grassTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.82,
    metalness: 0.0,
  });
  grassMat.customProgramCacheKey = () => "island-dune-grass-v1";
  grassMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = windUniforms.uTime;
    shader.uniforms["uWindDir"] = windUniforms.uWindDir;
    shader.uniforms["uGust"] = windUniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FLORA_WIND_PARS_GLSL}`)
      .replace("#include <project_vertex>", createFloraWindProjectVertexGlsl(4.2, 0.95));
  };

  const grassTargetCount = isHigh ? 380 : 140;
  const grassPalette = [
    new THREE.Color(0x9ea86a), // coastal olive-green grass
    new THREE.Color(0xc4b072), // golden California pampas
    new THREE.Color(0x7e9454), // lush dune grass
    new THREE.Color(0xb2a068), // sun-warmed straw grass
    new THREE.Color(0x6e854c), // shaded coastal sedge
  ];

  const grassPlacements: InstanceTransform[] = [];
  attempts = 0;
  while (grassPlacements.length < grassTargetCount && attempts < 2500) {
    attempts++;
    const ang = rng() * Math.PI * 2;
    const rad = 18.0 + rng() * 44.0;
    const gx = ISLAND_CENTER_X + Math.cos(ang) * rad;
    const gz = ISLAND_CENTER_Z + Math.sin(ang) * rad;

    if (
      isInsidePlatformFootprint(gx, gz, 0.8) ||
      isInsideDockFootprint(gx, gz, 2.0) ||
      isOnStairWalkway(gx, gz, 4.2)
    ) {
      continue;
    }

    const gy = sampleIslandHeight(gx, gz);
    if (gy < -22.5) continue;

    // Check slope via finite difference so grass grows on ledges & slopes, not vertical cliffs
    const slopeX = Math.abs(sampleIslandHeight(gx + 1.5, gz) - gy) / 1.5;
    const slopeZ = Math.abs(sampleIslandHeight(gx, gz + 1.5) - gy) / 1.5;
    if (Math.hypot(slopeX, slopeZ) > 0.95) continue;

    const sc = (0.72 + rng() * 0.82) * (isHigh ? 1.0 : 1.25);
    dummy.position.set(gx, gy - 0.15, gz);
    dummy.rotation.set((rng() - 0.5) * 0.22, rng() * Math.PI * 2, (rng() - 0.5) * 0.22);
    dummy.scale.set(sc * (0.85 + rng() * 0.3), sc * (0.8 + rng() * 0.45), sc * (0.85 + rng() * 0.3));
    dummy.updateMatrix();

    const col = (grassPalette[Math.floor(rng() * grassPalette.length)] ?? grassPalette[0]!)
      .clone()
      .multiplyScalar(0.84 + rng() * 0.28);
    grassPlacements.push({ matrix: dummy.matrix.clone(), color: col });
  }

  const grassMesh = new THREE.InstancedMesh(grassGeo, grassMat, grassPlacements.length);
  grassMesh.name = "CoastalDuneGrassTufts";
  grassMesh.receiveShadow = true;
  grassMesh.castShadow = false;
  grassMesh.frustumCulled = false;
  for (let i = 0; i < grassPlacements.length; i++) {
    const gp = grassPlacements[i]!;
    grassMesh.setMatrixAt(i, gp.matrix);
    grassMesh.setColorAt(i, gp.color);
  }
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  group.add(grassMesh);

  // D2. Wild California Sword Ferns (~110 high / ~45 low)
  const fernTex = createSwordFernTexture();
  const fernGeo = createSwordFernGeometry();
  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
    roughness: 0.7,
    metalness: 0.0,
  });
  fernMat.customProgramCacheKey = () => "island-sword-fern-v1";
  fernMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTime"] = windUniforms.uTime;
    shader.uniforms["uWindDir"] = windUniforms.uWindDir;
    shader.uniforms["uGust"] = windUniforms.uGust;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\n${FLORA_WIND_PARS_GLSL}`)
      .replace("#include <project_vertex>", createFloraWindProjectVertexGlsl(2.8, 0.52));
  };

  const fernTargetCount = isHigh ? 110 : 45;
  const fernPalette = [
    new THREE.Color(0x6d913e), // bright olive sword fern
    new THREE.Color(0x587c32), // lush coastal redwood fern
    new THREE.Color(0x7ca146), // sunlit frond tips
    new THREE.Color(0x4b6e2c), // deep mossy crevice fern
  ];

  const fernPlacements: InstanceTransform[] = [];
  attempts = 0;
  while (fernPlacements.length < fernTargetCount && attempts < 1400) {
    attempts++;
    let fx: number;
    let fz: number;

    if (rng() < 0.65) {
      // Clustered beneath the 9 coastal trees
      const host = ISLAND_TREE_SPECS[Math.floor(rng() * ISLAND_TREE_SPECS.length)]!;
      const ang = rng() * Math.PI * 2;
      const dist = 3.2 + rng() * 11.5;
      fx = host.x + Math.cos(ang) * dist;
      fz = host.z + Math.sin(ang) * dist;
    } else {
      // Shaded mossy ledges & platform perimeter crevices
      const ang = rng() * Math.PI * 2;
      const rad = 22.0 + rng() * 32.0;
      fx = ISLAND_CENTER_X + Math.cos(ang) * rad;
      fz = ISLAND_CENTER_Z + Math.sin(ang) * rad;
    }

    if (
      isInsidePlatformFootprint(fx, fz, 0.6) ||
      isInsideDockFootprint(fx, fz, 2.0) ||
      isOnStairWalkway(fx, fz, 4.2)
    ) {
      continue;
    }

    const fy = sampleIslandHeight(fx, fz);
    if (fy < -20.0) continue;

    const sc = (0.78 + rng() * 0.74) * (isHigh ? 1.0 : 1.2);
    dummy.position.set(fx, fy - 0.1, fz);
    dummy.rotation.set((rng() - 0.5) * 0.25, rng() * Math.PI * 2, (rng() - 0.5) * 0.25);
    dummy.scale.set(sc, sc * (0.85 + rng() * 0.3), sc);
    dummy.updateMatrix();

    const col = (fernPalette[Math.floor(rng() * fernPalette.length)] ?? fernPalette[0]!)
      .clone()
      .multiplyScalar(0.86 + rng() * 0.26);
    fernPlacements.push({ matrix: dummy.matrix.clone(), color: col });
  }

  const fernMesh = new THREE.InstancedMesh(fernGeo, fernMat, fernPlacements.length);
  fernMesh.name = "CaliforniaSwordFerns";
  fernMesh.receiveShadow = true;
  fernMesh.castShadow = false;
  fernMesh.frustumCulled = false;
  for (let i = 0; i < fernPlacements.length; i++) {
    const fp = fernPlacements[i]!;
    fernMesh.setMatrixAt(i, fp.matrix);
    fernMesh.setColorAt(i, fp.color);
  }
  fernMesh.instanceMatrix.needsUpdate = true;
  if (fernMesh.instanceColor) fernMesh.instanceColor.needsUpdate = true;
  group.add(fernMesh);

  // D3. Coastal Sagebrush & Sculptural Agave / Succulents (~70 high / ~30 low)
  const sageGeo = createCoastalSucculentSageGeometry();
  const sageMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });

  const sageTargetCount = isHigh ? 70 : 30;
  const sagePalette = [
    new THREE.Color(0x7c9c88), // silvery-blue coastal agave / dudleya
    new THREE.Color(0x90a894), // pale coastal sagebrush
    new THREE.Color(0x6b8a76), // deep sea-cliff succulent
    new THREE.Color(0x889b7e), // dusty California sage
  ];

  const sagePlacements: InstanceTransform[] = [];
  attempts = 0;
  while (sagePlacements.length < sageTargetCount && attempts < 1200) {
    attempts++;
    const ang = rng() * Math.PI * 2;
    const rad = 22.0 + rng() * 40.0;
    const sx = ISLAND_CENTER_X + Math.cos(ang) * rad;
    const sz = ISLAND_CENTER_Z + Math.sin(ang) * rad;

    if (
      isInsidePlatformFootprint(sx, sz, 0.8) ||
      isInsideDockFootprint(sx, sz, 2.0) ||
      isOnStairWalkway(sx, sz, 4.2)
    ) {
      continue;
    }

    const sy = sampleIslandHeight(sx, sz);
    if (sy < -24.0) continue;

    const sc = (0.72 + rng() * 0.92) * (isHigh ? 1.0 : 1.18);
    dummy.position.set(sx, sy - 0.12, sz);
    dummy.rotation.set((rng() - 0.5) * 0.32, rng() * Math.PI * 2, (rng() - 0.5) * 0.32);
    dummy.scale.set(sc, sc * (0.85 + rng() * 0.3), sc);
    dummy.updateMatrix();

    const col = (sagePalette[Math.floor(rng() * sagePalette.length)] ?? sagePalette[0]!)
      .clone()
      .multiplyScalar(0.86 + rng() * 0.26);
    sagePlacements.push({ matrix: dummy.matrix.clone(), color: col });
  }

  const sageMesh = new THREE.InstancedMesh(sageGeo, sageMat, sagePlacements.length);
  sageMesh.name = "CoastalSagebrushAndSucculents";
  sageMesh.castShadow = true;
  sageMesh.receiveShadow = true;
  for (let i = 0; i < sagePlacements.length; i++) {
    const sp = sagePlacements[i]!;
    sageMesh.setMatrixAt(i, sp.matrix);
    sageMesh.setColorAt(i, sp.color);
  }
  sageMesh.instanceMatrix.needsUpdate = true;
  if (sageMesh.instanceColor) sageMesh.instanceColor.needsUpdate = true;
  group.add(sageMesh);

  // ---- E. All 9 Coastal Trees' Merged Trunks & Limbs (1 Draw Call + Shadow Lockstep)
  const { barkGeometry, anchors } = buildIslandTreesSkeleton(rng);
  const barkTextures = createBarkTextures();

  const barkMat = new THREE.MeshStandardMaterial({
    map: barkTextures.map,
    bumpMap: barkTextures.bumpMap,
    bumpScale: 0.28,
    roughness: 0.9,
    metalness: 0.0,
  });
  barkMat.customProgramCacheKey = () => "island-grove-bark-v3";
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
  barkDepthMat.customProgramCacheKey = () => "island-grove-bark-depth-v3";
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
  barkMesh.name = "CoastalIslandTrunksAndLimbs";
  barkMesh.castShadow = true;
  barkMesh.receiveShadow = true;
  barkMesh.customDepthMaterial = barkDepthMat;
  group.add(barkMesh);

  // ---- F. Species-Specific Instanced Botanical Foliage (~1,800 high / ~750 low across 2 Draw Calls)
  const coniferTex = createConiferNeedleSprayTexture();
  const oakTex = createLiveOakSprigTexture();
  const coniferGeo = createCrossedArchedSprigGeometry(CONIFER_SPRIG_W, CONIFER_SPRIG_H, 0.28);
  const oakGeo = createCrossedArchedSprigGeometry(OAK_SPRIG_W, OAK_SPRIG_H, 0.04);

  interface SprigPlacement {
    readonly matrix: THREE.Matrix4;
    readonly color: THREE.Color;
    readonly flex: number;
    readonly phase: number;
    readonly freq: number;
    readonly groupId: number;
  }

  const coniferPlacements: SprigPlacement[] = [];
  const oakPlacements: SprigPlacement[] = [];
  const canopyClusters: CanopyCluster[] = [];

  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpPos = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const rollQuat = new THREE.Quaternion();

  const speciesPalettes: Record<TreeSpecies, readonly THREE.Color[]> = {
    "monterey-cypress": [
      new THREE.Color(0x527343), // rich Big Sur dark-emerald cypress
      new THREE.Color(0x416036), // deep windswept cypress pad
      new THREE.Color(0x63824d), // sunlit cypress crest
      new THREE.Color(0x36522e), // shaded interior cypress
      new THREE.Color(0x748f58), // gilded coastal cypress edge
    ],
    "live-oak": [
      new THREE.Color(0x92a173), // silvery-olive California live oak
      new THREE.Color(0x7b8d60), // classic Mediterranean coastal oak
      new THREE.Color(0x687a50), // mid oak foliage
      new THREE.Color(0xa6b082), // airy sunlit silvery-olive tip
      new THREE.Color(0x586944), // shaded interior oak
    ],
    "shore-pine": [
      new THREE.Color(0x4b6e44), // shore pine / coastal redwood needle green
      new THREE.Color(0x3d5d38), // deep conifer shadow
      new THREE.Color(0x5c7e50), // sunlit upper redwood bough
      new THREE.Color(0x6c8b5a), // warm sunset-kissed pine tip
      new THREE.Color(0x45653e), // mid coastal conifer
    ],
  };

  // Adaptive density factor so high ~= 1,800 sprigs and low ~= 750 larger sprigs
  const densityScale = isHigh ? 1.08 : 0.45;
  const qualitySprigScaleBoost = isHigh ? 1.0 : 1.44;

  for (const anchor of anchors) {
    const localX = anchor.position.x - anchor.treeOrigin.x;
    const localY = anchor.position.y - anchor.treeOrigin.y;
    const localZ = anchor.position.z - anchor.treeOrigin.z;
    const radialDist = Math.hypot(localX, localZ);
    const heightNorm = clamp(
      (localY - 14.0) / Math.max(24.0, anchor.treeHeight - 14.0),
      0,
      1,
    );
    const baseFlex = clamp(
      0.18 + 0.56 * heightNorm + 0.26 * clamp(radialDist / 22.0, 0, 1),
      0.15,
      1.0,
    );
    const clusterPhase =
      anchor.position.z * 0.065 + anchor.position.x * 0.055 + rng() * 0.9;

    // Record canopy clusters for live sun-transmission sampling
    canopyClusters.push({
      x: anchor.position.x,
      y: anchor.position.y,
      z: anchor.position.z,
      radius: anchor.clusterRadius * 1.15,
      density: clamp(anchor.sprigCount / 14, 0.45, 1.0),
      flexFactor: baseFlex,
      phaseOffset: clusterPhase,
    });

    const palette = speciesPalettes[anchor.species];
    const targetSprigs = Math.max(2, Math.round(anchor.sprigCount * densityScale));
    const targetList = anchor.species === "live-oak" ? oakPlacements : coniferPlacements;

    for (let i = 0; i < targetSprigs; i++) {
      const u = rng();
      const v = rng();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = anchor.clusterRadius * (0.26 + 0.74 * Math.cbrt(rng()));
      const yFlatten = anchor.flatPad ? 0.44 : 0.78;

      tmpPos.set(
        anchor.position.x + r * Math.sin(phi) * Math.cos(theta),
        anchor.position.y + r * Math.cos(phi) * yFlatten,
        anchor.position.z + r * Math.sin(phi) * Math.sin(theta),
      );
      keepBranchClearOfPlatformAndSunset(tmpPos);

      tmpDir
        .copy(tmpPos)
        .sub(anchor.position)
        .addScaledVector(anchor.direction, 0.55)
        .add(new THREE.Vector3(0, anchor.flatPad ? 0.42 : 0.22 + (rng() - 0.5) * 0.45, 0));
      if (tmpDir.lengthSq() < 1e-4) {
        tmpDir.set(0, 1, 0);
      } else {
        tmpDir.normalize();
      }

      tmpQuat.setFromUnitVectors(upVec, tmpDir);
      rollQuat.setFromAxisAngle(tmpDir, rng() * Math.PI * 2);
      tmpQuat.premultiply(rollQuat);

      const scale =
        (0.82 + rng() * 0.56) * anchor.sprigScale * qualitySprigScaleBoost;
      dummy.position.copy(tmpPos);
      dummy.quaternion.copy(tmpQuat);
      dummy.scale.set(
        scale * (0.88 + rng() * 0.24),
        scale * (anchor.flatPad ? 0.8 : 0.92 + rng() * 0.22),
        scale * (0.88 + rng() * 0.24),
      );
      dummy.updateMatrix();

      // Western sunset (-X) facing sprigs & upper crowns catch warm golden-amber sunlight
      const westFacing = clamp((-localX / 20.0) * 0.5 + 0.5, 0, 1);
      const sunExposure = clamp(westFacing * 0.55 + heightNorm * 0.45, 0, 1);
      const palIdx = Math.min(palette.length - 1, Math.floor(rng() * palette.length));
      const baseCol = (palette[palIdx] ?? palette[0]!).clone();
      baseCol.multiplyScalar(0.82 + 0.3 * sunExposure + (rng() - 0.5) * 0.1);
      if (sunExposure > 0.52) {
        const warmKiss = (sunExposure - 0.52) * 0.36;
        baseCol.r = clamp(baseCol.r + warmKiss * 0.38, 0, 1);
        baseCol.g = clamp(baseCol.g + warmKiss * 0.18, 0, 1);
      }

      const flex = clamp(baseFlex * (0.86 + rng() * 0.26), 0.15, 1.0);
      const phase = clusterPhase + (rng() - 0.5) * 1.1;
      const freq = 1.65 + rng() * 1.55;

      targetList.push({
        matrix: dummy.matrix.clone(),
        color: baseCol,
        flex,
        phase,
        freq,
        groupId: anchor.branchGroupId,
      });
    }
  }

  const createFoliageLayer = (
    name: string,
    cacheKey: string,
    geo: THREE.BufferGeometry,
    tex: THREE.CanvasTexture,
    sprigHeight: number,
    list: readonly SprigPlacement[],
  ): {
    readonly mesh: THREE.InstancedMesh;
    readonly mat: THREE.MeshStandardMaterial;
    readonly depthMat: THREE.MeshDepthMaterial;
  } => {
    const count = list.length;
    const windMetaArray = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const p = list[i]!;
      windMetaArray[i * 4] = p.flex;
      windMetaArray[i * 4 + 1] = p.phase;
      windMetaArray[i * 4 + 2] = p.freq;
      windMetaArray[i * 4 + 3] = p.groupId;
    }
    geo.setAttribute("aWindMeta", new THREE.InstancedBufferAttribute(windMetaArray, 4));

    const projectGlsl = createFoliageProjectVertexGlsl(sprigHeight);

    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.64,
      metalness: 0.0,
      emissive: new THREE.Color(0x28210f),
      emissiveIntensity: 0.16,
    });
    mat.customProgramCacheKey = () => `${cacheKey}-mat-v3`;
    mat.onBeforeCompile = (shader) => {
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
          `${projectGlsl}
vec3 sprigWorldNormal = normal;
#ifdef USE_INSTANCING
  sprigWorldNormal = normalize( mat3( instanceMatrix ) * sprigWorldNormal );
#endif
float canopySunExposure = clamp( aWindMeta.x * 0.82 + clamp( (windTreePos.y - 4.0) / 52.0, 0.0, 1.0 ) * 0.35, 0.0, 1.0 );
float sunSideBoost = clamp( abs( dot( sprigWorldNormal, uSunDir ) ) * 0.65 + clamp( -uSunDir.x * clamp( (55.0 - windTreePos.x) / 40.0, 0.0, 1.0 ), 0.0, 1.0 ) * 0.35, 0.0, 1.0 );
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
vec3 rimTint = mix( vec3(0.21, 0.22, 0.08), vec3(0.36, 0.19, 0.06), vSunsetBias );
totalEmissiveRadiance += rimTint * vSunRim;`,
        );
    };

    const depthMat = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
    });
    depthMat.customProgramCacheKey = () => `${cacheKey}-depth-v3`;
    depthMat.onBeforeCompile = (shader) => {
      shader.uniforms["uTime"] = windUniforms.uTime;
      shader.uniforms["uWindDir"] = windUniforms.uWindDir;
      shader.uniforms["uGust"] = windUniforms.uGust;
      shader.uniforms["uFlutter"] = windUniforms.uFlutter;

      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${FOLIAGE_WIND_PARS_GLSL}`)
        .replace("#include <project_vertex>", projectGlsl);
    };

    const mesh = new THREE.InstancedMesh(geo, mat, count);
    mesh.name = name;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.customDepthMaterial = depthMat;
    mesh.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      const p = list[i]!;
      mesh.setMatrixAt(i, p.matrix);
      mesh.setColorAt(i, p.color);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);

    return { mesh, mat, depthMat };
  };

  const coniferLayer = createFoliageLayer(
    "CypressAndShorePineFoliage",
    "island-conifer-foliage",
    coniferGeo,
    coniferTex,
    CONIFER_SPRIG_H,
    coniferPlacements,
  );
  const oakLayer = createFoliageLayer(
    "CoastalLiveOakFoliage",
    "island-oak-foliage",
    oakGeo,
    oakTex,
    OAK_SPRIG_H,
    oakPlacements,
  );

  // ---- Coupled Second-Order Damped-Spring Wind Gust Physics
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

    // Low western sunset over the Pacific (-X): clear open corridor with coastal shimmer
    if (sunDirection.x < 0) {
      const shimmer =
        0.965 +
        0.042 * Math.sin(elapsedSec * 1.15 + worldPos.z * 0.08) +
        0.032 *
          Math.cos(elapsedSec * 1.85 - worldPos.x * 0.07) *
          (0.55 + 0.45 * activeGust);
      return clamp(shimmer, 0.88, 1.05);
    }

    if (sunDirection.x < 1e-4) {
      return 1.0;
    }

    const activeWind = useLive
      ? currentWindDir
      : evaluateWindDirection(elapsedSec, sampleWindDir);

    // Ray intersection against east coastal grove plane (x ~= 36)
    const canopyPlaneX = 36.0;
    const tHit = (canopyPlaneX - worldPos.x) / sunDirection.x;
    if (tHit <= 0) {
      return 1.0;
    }

    const hitY = worldPos.y + sunDirection.y * tHit;
    const hitZ = worldPos.z + sunDirection.z * tHit;

    let occlusion = 0;
    for (const c of canopyClusters) {
      const waveCoord =
        (c.x * activeWind.x + c.z * activeWind.z) * 0.048 -
        elapsedSec * 1.15 +
        c.phaseOffset;
      const gustWave = 0.65 + 0.35 * Math.sin(waveCoord);
      const swayAmp = activeGust * (2.1 + 1.8 * gustWave) * c.flexFactor;

      const displacedZ = c.z + activeWind.z * swayAmp;
      const displacedY =
        c.y +
        activeWind.y * swayAmp -
        Math.abs(swayAmp) * 0.16 +
        Math.sin(elapsedSec * 1.35 + c.phaseOffset) *
          0.24 *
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
      Math.sin(elapsedSec * 2.4 + hitZ * 0.25) *
      Math.cos(elapsedSec * 1.7 - hitY * 0.22) *
      (0.4 + 0.6 * activeGust);

    const transmission =
      1.1 - 0.48 * clamp(occlusion * 0.58, 0, 1) + flutterRipple;
    return clamp(transmission, 0.62, 1.12);
  };

  const dispose = (): void => {
    terrainGeo.dispose();
    terrainMat.dispose();
    terrainTextures.dispose();

    boulderGeo.dispose();
    boulderMat.dispose();

    pebbleGeo.dispose();
    pebbleMat.dispose();

    grassGeo.dispose();
    grassMat.dispose();
    grassTex.dispose();

    fernGeo.dispose();
    fernMat.dispose();
    fernTex.dispose();

    sageGeo.dispose();
    sageMat.dispose();

    barkGeometry.dispose();
    barkMat.dispose();
    barkDepthMat.dispose();
    barkTextures.dispose();

    coniferGeo.dispose();
    coniferLayer.mat.dispose();
    coniferLayer.depthMat.dispose();
    coniferTex.dispose();

    oakGeo.dispose();
    oakLayer.mat.dispose();
    oakLayer.depthMat.dispose();
    oakTex.dispose();
  };

  return {
    group,
    update,
    sampleSunTransmission,
    dispose,
  };
}
