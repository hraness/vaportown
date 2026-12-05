import * as THREE from "three";
import type { SeascapeState } from "./seascape-sim.js";

export interface WindTreeAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape?: SeascapeState) => void;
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
const PLATFORM_CREST_Y = -9.6;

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

function hash3(x: number, y: number, z: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = n000 + (n100 - n000) * ux;
  const nx10 = n010 + (n110 - n010) * ux;
  const nx01 = n001 + (n101 - n001) * ux;
  const nx11 = n011 + (n111 - n011) * ux;

  const nxy0 = nx00 + (nx10 - nx00) * uy;
  const nxy1 = nx01 + (nx11 - nx01) * uy;

  return nxy0 + (nxy1 - nxy0) * uz;
}

function fbm3(x: number, y: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise3(x * freq, y * freq, z * freq);
    freq *= 2.03;
    amp *= 0.5;
  }
  return sum;
}

function isInsidePlatformClampZone(x: number, z: number): boolean {
  return x >= -24.0 && x <= 24.0 && z >= -21.0 && z <= 17.0;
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

function isOnStairWalkway(x: number, z: number, halfWidth = 5.5): boolean {
  if (x < -55.0 || x > -20.0) return false;
  return Math.abs(z - sampleStairCenterZ(x)) < halfWidth;
}

/**
 * Enforces strict clearance around the timber platform (|x| > 27.5 || |z| > 24.5,
 * expanded by object radius), the timber stairs (+3.5u beyond stair edges),
 * and the cove dock so NO rock or pebble ever touches or overlaps the deck.
 */
function isStrictlyClearOfStructures(
  x: number,
  z: number,
  objectRadius = 0,
): boolean {
  if (
    Math.abs(x) <= 27.5 + objectRadius &&
    Math.abs(z) <= 24.5 + objectRadius
  ) {
    return false;
  }
  // Stair deck half-width is ~2.0u -> 2.0 + 3.5 = 5.5u clearance from center
  if (isOnStairWalkway(x, z, 5.5 + objectRadius)) {
    return false;
  }
  if (isInsideDockFootprint(x, z, 2.0 + objectRadius)) {
    return false;
  }
  return true;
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

  // Steep sea cliffs on north, east, south; gentler slope on west cove
  const cliffSharpness = lerp(0.58, 0.78, 1.0 - westAlignment * 0.72);
  const islandMask = 1.0 - smoothstep(cliffSharpness, 1.04, rNorm);
  const shelfMask = 1.0 - smoothstep(0.86, 1.18, rNorm);

  // Base island mesa elevation rising from seabed (-34.5) to coastal bluff (-9.6)
  let y = SEABED_Y + (PLATFORM_CREST_Y - SEABED_Y) * Math.pow(islandMask, 0.82);

  // Subtle submerged intertidal rocky shelf around perimeter
  y += 2.6 * shelfMask * (1.0 - islandMask);

  // Scenic rocky granite knoll on east/back-right (x in [+30, +58])
  const knollMain = Math.exp(
    -(Math.pow((x - 43.0) / 17.5, 2) + Math.pow((z + 2.5) / 20.0, 2)),
  );
  const knollNE = Math.exp(
    -(Math.pow((x - 37.0) / 14.0, 2) + Math.pow((z + 21.0) / 13.0, 2)),
  );
  const knollSE = Math.exp(
    -(Math.pow((x - 38.0) / 14.5, 2) + Math.pow((z - 17.0) / 13.5, 2)),
  );
  const knollLift = (5.8 * knollMain + 3.0 * knollNE + 2.8 * knollSE) * islandMask;
  y += knollLift;

  // Rocky headlands flanking the north & south sides of the cove
  const northHeadland =
    2.8 *
    Math.exp(-(Math.pow((x + 18.0) / 17.0, 2) + Math.pow((z + 28.0) / 11.5, 2))) *
    islandMask;
  const southHeadland =
    2.5 *
    Math.exp(-(Math.pow((x + 16.0) / 16.5, 2) + Math.pow((z - 25.0) / 11.5, 2))) *
    islandMask;
  y += northHeadland + southHeadland;

  // Organic multi-octave geological crags (no artificial horizontal banding)
  const macroRock = (fbm2(x * 0.044 + 1.7, z * 0.044 - 3.2, 4) - 0.5) * 4.6;
  const detailRock = (fbm2(x * 0.115 - 6.1, z * 0.115 + 5.4, 3) - 0.5) * 1.5;
  y += (macroRock + detailRock) * (0.25 + 0.75 * islandMask);

  // Rocky pebble beach cove on west/left (x in [-56, -30], z in [-14, +12])
  const coveXMask = smoothstep(-25.0, -34.0, x) * (1.0 - smoothstep(-56.0, -64.0, x));
  const coveZMask = 1.0 - smoothstep(8.5, 20.0, Math.abs(z + 1.5));
  const coveBlend = coveXMask * coveZMask;
  if (coveBlend > 0.001) {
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
      const targetSlopeY = sampleStairDeckY(x) - 1.85;
      y = lerp(y, Math.min(y, targetSlopeY), sBlend * 0.94);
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

  // Flat-topped rocky crest strictly beneath the Timber Platform (x in [-24, +24], z in [-21, +17])
  const platDx = Math.max(0, Math.abs(x) - 24.0);
  const platDz = Math.max(0, Math.abs(z + 2.0) - 19.0);
  const platDist = Math.hypot(platDx, platDz);
  if (platDist < 10.0) {
    const platMask = 1.0 - smoothstep(0.0, 9.5, platDist);
    const microBedrock = (fbm2(x * 0.14 + 2.2, z * 0.14 - 7.1, 3) - 0.5) * 0.34;
    const flatTarget = PLATFORM_CREST_Y + microBedrock;
    y = lerp(y, flatTarget, platMask);
  }

  // Hard safety clamp under the timber platform so bedrock NEVER touches or overlaps y = -7.4
  if (isInsidePlatformClampZone(x, z)) {
    y = Math.min(y, -9.2);
  }

  // Smooth fade to seabed at outer mesh rim so there is never an abrupt edge
  const outerRimFade = smoothstep(ISLAND_MESH_RADIUS * 0.84, ISLAND_MESH_RADIUS, dist);
  y = lerp(y, SEABED_Y, outerRimFade);

  return y;
}

// ============================================================================
// 2. Fast Procedural Island Rock Detail Textures (512 x 512) + Terrain Mesh
// ============================================================================
interface SurfaceTextures {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly dispose: () => void;
}

function createIslandDetailTextures(): SurfaceTextures {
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

    // Seamless periodic organic granite/basalt micro-detail (no horizontal stripes)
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

        const macro = fbm2(cu * 2.2 + 5.1, cv * 2.2 + sv * 0.9 + su * 0.9, 3);
        const crag = fbm2(su * 3.4 - 1.7 + macro * 1.4, sv * 3.4 + 2.9 - macro * 1.1, 3);
        const grain = valueNoise2(u * 64.0 + 3.1, v * 64.0 - 1.7);
        const pebble = valueNoise2(u * 128.0 - 9.4, v * 128.0 + 6.2);
        const crack = smoothstep(
          0.26,
          0.42,
          fbm2(cu * 5.2 - 2.3 + sv * 1.2, cv * 5.2 + su * 1.8, 3),
        );

        const lum = clamp(
          0.74 +
            (macro - 0.5) * 0.24 +
            (crag - 0.5) * 0.16 +
            (grain - 0.5) * 0.16 +
            (pebble - 0.5) * 0.14 -
            (1.0 - crack) * 0.2,
          0.36,
          1.0,
        );

        const r = Math.round(clamp(lum * (248 + (crag - 0.5) * 16), 0, 255));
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
            0.2 * (crag - 0.5) +
            0.22 * (grain - 0.5) +
            0.18 * (pebble - 0.5) -
            0.26 * (1.0 - crack),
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

function createIslandTerrainGeometry(): THREE.BufferGeometry {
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

  // Organic coastal granite, basalt, sandstone, and subtle rocky lichen/moss vertex colors
  const norm = geo.attributes["normal"] as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const wetBasalt = new THREE.Color(0x1f2428);
  const dryBasalt = new THREE.Color(0x3a3c3e);
  const weatheredGranite = new THREE.Color(0x645e56);
  const coastalSandstone = new THREE.Color(0x7c6e5c);
  const covePebbleSand = new THREE.Color(0x9a8c76);
  const coveWetSand = new THREE.Color(0x5b5347);
  const lichenStone = new THREE.Color(0x5d6452);
  const subtleMoss = new THREE.Color(0x3f5234);
  const shadowBedrock = new THREE.Color(0x35322e);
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
    const nWarp = fbm2(wx * 0.07 + nMacro * 2.1, wz * 0.07 - nPatch * 1.9, 3);

    // 1) Organic fractured cliff rock (dark basalt + granite + weathered sandstone outcrops)
    cliffCol
      .copy(dryBasalt)
      .lerp(weatheredGranite, smoothstep(0.25, 0.78, nWarp))
      .lerp(coastalSandstone, smoothstep(0.5, 0.88, nMacro * 0.6 + nPatch * 0.4) * 0.55);

    // 2) Upper coastal bedrock ledges: weathered granite + pale lichen + sparse dark rock moss
    topCol
      .copy(weatheredGranite)
      .lerp(lichenStone, smoothstep(0.38, 0.74, nPatch) * 0.65)
      .lerp(subtleMoss, smoothstep(0.56, 0.86, nMacro) * 0.42);

    if (isInsidePlatformClampZone(wx, wz)) {
      topCol.lerp(shadowBedrock, 0.52);
    }

    // Blend cliff rock vs upper rocky crest by slope & elevation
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
// 3. Smooth Triplanar-Micro-Detailed Coastal Boulders & Shoreline Pebbles
// ============================================================================
function createSculptedBoulderGeometry(): THREE.BufferGeometry {
  // High-subdivision indexed SphereGeometry displaced strictly by continuous 3D unit-sphere
  // direction (dx, dy, dz): 100% seamless, smooth-shaded, zero diamonds/facets.
  const geo = new THREE.SphereGeometry(1.0, 24, 18);
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    dir.copy(v).normalize();
    const dx = Math.abs(dir.x) < 1e-6 ? 0 : dir.x;
    const dy = Math.abs(dir.y) < 1e-6 ? 0 : dir.y;
    const dz = Math.abs(dir.z) < 1e-6 ? 0 : dir.z;

    // Continuous 3D multi-octave organic coastal granite/basalt form
    const macro = fbm3(dx * 1.35 + 2.7, dy * 1.35 - 1.4, dz * 1.35 + 4.1, 3);
    const ridgeRaw = fbm3(dx * 2.5 - 3.2, dy * 2.9 + 1.8, dz * 2.5 - 2.6, 3);
    const ridge = 1.0 - Math.abs(ridgeRaw * 2.0 - 1.0);
    const fine = (valueNoise3(dx * 4.8 + 6.1, dy * 4.8 - 2.3, dz * 4.8 + 1.7) - 0.5) * 0.08;

    const radial = 0.78 + macro * 0.25 + ridge * 0.15 + fine;
    v.set(dx * radial, dy * radial, dz * radial);

    // Gently flatten underside so boulders bed naturally into pebbles & cliff rock
    if (v.y < -0.32) {
      v.y = -0.32 + (v.y + 0.32) * 0.44;
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();

  // Weld & smoothly average vertex normals across coincident seam/pole vertices
  const norm = geo.attributes["normal"] as THREE.BufferAttribute;
  const welded = new Map<string, [number, number, number]>();
  const keyFor = (idx: number): string =>
    `${Math.round(pos.getX(idx) * 2000)},${Math.round(pos.getY(idx) * 2000)},${Math.round(pos.getZ(idx) * 2000)}`;

  for (let i = 0; i < pos.count; i++) {
    const key = keyFor(i);
    const acc = welded.get(key);
    if (acc) {
      acc[0] += norm.getX(i);
      acc[1] += norm.getY(i);
      acc[2] += norm.getZ(i);
    } else {
      welded.set(key, [norm.getX(i), norm.getY(i), norm.getZ(i)]);
    }
  }
  for (let i = 0; i < pos.count; i++) {
    const acc = welded.get(keyFor(i));
    if (acc) {
      const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
      norm.setXYZ(i, acc[0] / len, acc[1] / len, acc[2] / len);
    }
  }
  norm.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}

function createSmoothPebbleGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(0.5, 1);
  const pos = geo.attributes["position"] as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const asym = 1.0 + 0.12 * Math.sin(v.x * 3.1 + v.z * 2.4);
    v.set(v.x * 1.18 * asym, v.y * 0.48, v.z * 0.92);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// ============================================================================
// 4. Public Hero Rocky Coastal Island Assembly Builder (Deck-Clear, Zero Trees/Grass)
// ============================================================================
export function buildWindTree(
  _sunDir: THREE.Vector3,
  qualityTier: "low" | "high" = "high",
): WindTreeAssembly {
  const isHigh = qualityTier !== "low";
  const rng = createRng(20261204);
  const group = new THREE.Group();
  group.name = "HeroCaliforniaCoastalIsland";

  // ---- A. Sculpted 360° Tiny Rocky California Island Terrain (96x96 + 512x512 Detail)
  const tideOffsetUniform = { value: 0.0 };
  const terrainGeo = createIslandTerrainGeometry();
  const terrainTextures = createIslandDetailTextures();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: terrainTextures.map,
    bumpMap: terrainTextures.bumpMap,
    bumpScale: 0.46,
    vertexColors: true,
    roughness: 0.9,
    metalness: 0.02,
  });
  terrainMat.customProgramCacheKey = () => "island-terrain-rocky-v3";
  terrainMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTideOffset"] = tideOffsetUniform;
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
uniform float uTideOffset;
varying vec3 vIslandWorldPos;
varying vec3 vIslandWorldNormal;`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
// Wet glossy intertidal dark basalt up to dynamic tidal swash & high-water line
float wetShore = 1.0 - smoothstep(-27.6 + uTideOffset * 0.65, -24.6, vIslandWorldPos.y);
roughnessFactor = mix(roughnessFactor, 0.22, wetShore * 0.88);`,
      );
  };

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.name = "CaliforniaIslandTerrain";
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  terrainMesh.matrixAutoUpdate = false;
  terrainMesh.updateMatrix();
  group.add(terrainMesh);

  // ---- B. Smooth Triplanar-Micro-Detailed Coastal Granite & Basalt Boulders (32 high / 16 low)
  const boulderGeo = createSculptedBoulderGeometry();
  const boulderMat = new THREE.MeshStandardMaterial({
    roughness: 0.88,
    metalness: 0.03,
  });
  boulderMat.customProgramCacheKey = () => "island-triplanar-rock-boulder-v4";
  boulderMat.onBeforeCompile = (shader) => {
    shader.uniforms["uTideOffset"] = tideOffsetUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>
uniform float uTideOffset;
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
uniform float uTideOffset;
varying vec3 vRockWorldPos;
varying vec3 vRockWorldNormal;

float rockHash3(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float rockNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = rockHash3(i + vec3(0.0, 0.0, 0.0));
  float n100 = rockHash3(i + vec3(1.0, 0.0, 0.0));
  float n010 = rockHash3(i + vec3(0.0, 1.0, 0.0));
  float n110 = rockHash3(i + vec3(1.0, 1.0, 0.0));
  float n001 = rockHash3(i + vec3(0.0, 0.0, 1.0));
  float n101 = rockHash3(i + vec3(1.0, 0.0, 1.0));
  float n011 = rockHash3(i + vec3(0.0, 1.0, 1.0));
  float n111 = rockHash3(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float rockFbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  v += a * rockNoise3(p); p *= 2.03; a *= 0.5;
  v += a * rockNoise3(p); p *= 2.07; a *= 0.5;
  v += a * rockNoise3(p);
  return v;
}

float sampleRockMicroHeight(vec3 p) {
  float macro = rockFbm3(p * 0.42);
  float crag = 1.0 - abs(rockNoise3(p * 0.85 + vec3(macro * 1.4)) * 2.0 - 1.0);
  float crack = 1.0 - smoothstep(0.0, 0.14, abs(rockNoise3(p * 1.15 + vec3(macro * 1.35)) - 0.5));
  float grain = rockNoise3(p * 4.9);
  return macro * 0.44 + crag * 0.24 - crack * 0.28 + grain * 0.22;
}`,
      )
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
// World-space 3D procedural coastal granite & basalt micro-detail (zero horizontal stripes)
vec3 wp = vRockWorldPos;
vec3 wn = normalize(vRockWorldNormal);
float rockMacro = rockFbm3(wp * 0.36);
float rockCrag = rockFbm3(wp * 0.82 + vec3(rockMacro * 1.6, -rockMacro * 1.2, rockMacro * 0.9));
float mineralGrain = rockNoise3(wp * 5.2);
float mineralSpeck = rockNoise3(wp * 11.5);
float rockCrack = 1.0 - smoothstep(0.0, 0.15, abs(rockNoise3(wp * 1.15 + vec3(rockMacro * 1.35)) - 0.5));

// Granite/basalt mineral variation + hairline fractures
vec3 mineralCol = diffuseColor.rgb * (0.80 + 0.32 * rockCrag + (mineralGrain - 0.5) * 0.24);
mineralCol += vec3(0.07, 0.065, 0.055) * smoothstep(0.76, 0.94, mineralSpeck);
mineralCol *= 1.0 - rockCrack * 0.38;

// Pale coastal crustose lichen patches on dry rock faces above splash zone
float aboveSplash = smoothstep(-25.4, -21.2, wp.y);
float lichenField = rockFbm3(wp * 0.65 + vec3(13.4, -5.2, 8.7));
float lichenPatch = smoothstep(0.60, 0.76, lichenField) * smoothstep(0.15, 0.65, wn.y) * aboveSplash;
vec3 lichenCol = mix(vec3(0.56, 0.59, 0.47), vec3(0.71, 0.72, 0.58), mineralGrain);
mineralCol = mix(mineralCol, lichenCol, lichenPatch * 0.58);

// Subtle dark rock moss on sheltered upward-facing ledges
float mossNoise = rockFbm3(wp * 0.52 + vec3(-4.1, 2.3, 6.8));
float upMoss = smoothstep(0.58, 0.84, wn.y + (mossNoise - 0.5) * 0.22);
float mossMask = upMoss * aboveSplash * 0.52;
vec3 mossTint = mix(vec3(0.16, 0.27, 0.12), vec3(0.26, 0.39, 0.17), mossNoise * 0.7 + mineralGrain * 0.3);
diffuseColor.rgb = mix(mineralCol, mossTint, mossMask);

// Glossy wet dark basalt below y = -25.5
float wetRock = 1.0 - smoothstep(-27.8, -25.1, wp.y);
diffuseColor.rgb *= mix(1.0, 0.44, wetRock);`,
      )
      .replace(
        "#include <roughnessmap_fragment>",
        `#include <roughnessmap_fragment>
float wetRockR = 1.0 - smoothstep(-27.8 + uTideOffset * 0.65, -24.7, vRockWorldPos.y);
float mossRoughMask = smoothstep(0.58, 0.84, normalize(vRockWorldNormal).y) * smoothstep(-25.4, -21.2, vRockWorldPos.y);
roughnessFactor = mix(roughnessFactor, 0.95, mossRoughMask * 0.65);
roughnessFactor = mix(roughnessFactor, 0.20, wetRockR * 0.90);`,
      )
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>
// Fast screen-space Mikkelsen bump gradient from 1 single 3D micro-rock evaluation (4x faster ALU!)
float hRockC = sampleRockMicroHeight(vRockWorldPos);
vec3 rDpdx = dFdx(vRockWorldPos);
vec3 rDpdy = dFdy(vRockWorldPos);
float rDhdx = dFdx(hRockC);
float rDhdy = dFdy(hRockC);
vec3 wnBase = normalize(vRockWorldNormal);
vec3 rR1 = cross(rDpdy, wnBase);
vec3 rR2 = cross(wnBase, rDpdx);
float rDet = dot(rDpdx, rR1);
vec3 rockGradW = sign(rDet) * (rDhdx * rR1 + rDhdy * rR2) / max(abs(rDet), 1e-4);
vec3 rockGradV = (viewMatrix * vec4(rockGradW, 0.0)).xyz;
rockGradV -= normal * dot(rockGradV, normal);
float rockBumpAmp = mix(0.44, 0.18, smoothstep(0.56, 0.82, wnBase.y));
normal = normalize(normal - rockGradV * rockBumpAmp);`,
      );
  };

  const boulderTargetCount = isHigh ? 32 : 16;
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

  // Hand-placed coastal boulders strictly outside the timber platform & stair clearance zone
  const heroBoulders: readonly {
    readonly x: number;
    readonly z: number;
    readonly sx: number;
    readonly sy: number;
    readonly sz: number;
  }[] = [
    // Cove shoreline & headlands (strictly clear of platform, stairs & dock)
    { x: -46.5, z: -14.5, sx: 6.2, sy: 4.0, sz: 5.0 },
    { x: -43.5, z: 12.2, sx: 5.6, sy: 3.6, sz: 4.6 },
    { x: -37.5, z: -17.5, sx: 4.8, sy: 3.1, sz: 4.1 },
    { x: -38.5, z: 11.5, sx: 4.2, sy: 2.7, sz: 3.5 },
    { x: -52.5, z: -14.0, sx: 3.4, sy: 2.2, sz: 3.0 },
    { x: -50.5, z: 10.8, sx: 3.6, sy: 2.3, sz: 3.2 },
    // East knoll & dramatic sea cliff rim outcrops (far clear of platform)
    { x: 43.0, z: -9.5, sx: 7.4, sy: 5.0, sz: 6.2 },
    { x: 49.5, z: 7.0, sx: 8.2, sy: 5.5, sz: 6.8 },
    { x: 38.5, z: -27.5, sx: 6.8, sy: 4.6, sz: 5.6 },
    { x: 39.5, z: 27.5, sx: 6.5, sy: 4.2, sz: 5.4 },
    { x: 25.5, z: -43.5, sx: 4.2, sy: 2.3, sz: 3.6 },
    { x: 18.5, z: 34.5, sx: 7.0, sy: 4.6, sz: 5.8 },
    { x: -10.0, z: -34.0, sx: 5.2, sy: 3.4, sz: 4.4 },
    { x: -8.5, z: 32.5, sx: 5.0, sy: 3.2, sz: 4.2 },
  ];

  for (let i = 0; i < Math.min(heroBoulders.length, boulderTargetCount); i++) {
    const hb = heroBoulders[i]!;
    const maxR = Math.max(hb.sx, hb.sz);
    if (!isStrictlyClearOfStructures(hb.x, hb.z, maxR)) continue;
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

  // Procedural medium & small boulders scattered around cliff rims & cove shoreline
  let attempts = 0;
  while (boulderPlacements.length < boulderTargetCount && attempts < 800) {
    attempts++;
    const ang = rng() * Math.PI * 2;
    const rad = 30.0 + rng() * 38.0;
    const bx = ISLAND_CENTER_X + Math.cos(ang) * rad;
    const bz = ISLAND_CENTER_Z + Math.sin(ang) * rad;

    const tierRoll = rng();
    const baseSize =
      tierRoll < 0.22
        ? 3.8 + rng() * 4.2 // large
        : tierRoll < 0.62
          ? 1.9 + rng() * 2.0 // medium
          : 0.85 + rng() * 1.1; // small

    const sx = baseSize * (0.85 + rng() * 0.35);
    const sy = baseSize * (0.55 + rng() * 0.32);
    const sz = baseSize * (0.82 + rng() * 0.35);
    const maxR = Math.max(sx, sz);

    if (!isStrictlyClearOfStructures(bx, bz, maxR)) {
      continue;
    }

    const gy = sampleIslandHeight(bx, bz);
    if (gy < -29.2) continue;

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
  boulderMesh.name = "IslandCoastalBoulders";
  boulderMesh.castShadow = true;
  boulderMesh.receiveShadow = true;
  boulderMesh.matrixAutoUpdate = false;
  boulderMesh.updateMatrix();
  for (let i = 0; i < boulderPlacements.length; i++) {
    const bp = boulderPlacements[i]!;
    boulderMesh.setMatrixAt(i, bp.matrix);
    boulderMesh.setColorAt(i, bp.color);
  }
  boulderMesh.instanceMatrix.needsUpdate = true;
  if (boulderMesh.instanceColor) boulderMesh.instanceColor.needsUpdate = true;
  group.add(boulderMesh);

  // ---- C. Smooth Coastal Pebbles & Beach Cobbles (180 high / 70 low)
  const pebbleGeo = createSmoothPebbleGeometry();
  const pebbleMat = new THREE.MeshStandardMaterial({
    roughness: 0.52,
    metalness: 0.04,
  });

  const pebbleTargetCount = isHigh ? 180 : 70;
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

    if (zoneRoll < 0.72) {
      // Cove shoreline cluster (y in [-28.2, -23.5])
      px = -58.0 + rng() * 26.0;
      pz = -16.0 + rng() * 30.0;
    } else {
      // Outer rocky cliff ledges & shoreline crevices
      const ang = rng() * Math.PI * 2;
      const rad = 32.0 + rng() * 32.0;
      px = ISLAND_CENTER_X + Math.cos(ang) * rad;
      pz = ISLAND_CENTER_Z + Math.sin(ang) * rad;
    }

    if (!isStrictlyClearOfStructures(px, pz, 0.5)) {
      continue;
    }

    const gy = sampleIslandHeight(px, pz);
    if (zoneRoll < 0.72 && (gy < -28.3 || gy > -23.2)) continue;
    if (gy < -28.4) continue;

    const sc = 0.25 + rng() * 0.65;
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
  pebbleMesh.matrixAutoUpdate = false;
  pebbleMesh.updateMatrix();
  for (let i = 0; i < pebblePlacements.length; i++) {
    const pp = pebblePlacements[i]!;
    pebbleMesh.setMatrixAt(i, pp.matrix);
    pebbleMesh.setColorAt(i, pp.color);
  }
  pebbleMesh.instanceMatrix.needsUpdate = true;
  if (pebbleMesh.instanceColor) pebbleMesh.instanceColor.needsUpdate = true;
  group.add(pebbleMesh);

  const update = (_elapsedSec: number, seascape?: SeascapeState): void => {
    if (seascape) {
      tideOffsetUniform.value = seascape.tideOffsetUnits;
    }
  };

  // Gentle open-ocean sunset shimmer
  const sampleSunTransmission = (
    _worldPos: THREE.Vector3,
    _sunDirection: THREE.Vector3,
    elapsedSec: number,
  ): number => 0.94 + 0.06 * Math.sin(elapsedSec * 0.6);

  const dispose = (): void => {
    terrainGeo.dispose();
    terrainMat.dispose();
    terrainTextures.dispose();

    boulderGeo.dispose();
    boulderMat.dispose();

    pebbleGeo.dispose();
    pebbleMat.dispose();
  };

  return {
    group,
    update,
    sampleSunTransmission,
    dispose,
  };
}
