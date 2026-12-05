/**
 * The islander and their home on Pine Island: a cabin above the beach, a
 * campfire, a shore path they walk through the day, and the few things that
 * accumulate there as the visitor keeps coming back (a cairn, path lanterns, a
 * garden). What the islander does comes from `islanderAt` in habitat.ts.
 */
import * as THREE from "three";
import {
  ISLANDER_CABIN,
  ISLANDER_FIRE,
  islanderAt,
  type HabitatGrowth,
} from "./habitat.js";
import { PINE_ISLAND_CENTER, SEA_LEVEL_Y, pineIslandGroundY } from "./ocean-deck.js";
import {
  PropMeshBuilder,
  SpriteField,
  createPropLightUniforms,
  createPropMaterial,
  updatePropLight,
} from "./prop-lighting.js";
import type { SeascapeState } from "./seascape-sim.js";

export interface IslanderAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape: SeascapeState) => void;
  readonly setGrowth: (growth: HabitatGrowth) => void;
  readonly dispose: () => void;
}

type Rgb = readonly [number, number, number];
const JACKET: Rgb = [0.74, 0.17, 0.12];
const TROUSERS: Rgb = [0.13, 0.16, 0.24];
const SKIN: Rgb = [0.86, 0.66, 0.52];
const HAT: Rgb = [0.83, 0.72, 0.42];
const TIMBER: Rgb = [0.42, 0.28, 0.17];
const ROOF: Rgb = [0.2, 0.16, 0.15];
const STONE: Rgb = [0.5, 0.5, 0.48];
const LEAF: Rgb = [0.24, 0.46, 0.2];
const POST: Rgb = [0.22, 0.18, 0.14];
const LAMP: Rgb = [0.3, 0.25, 0.16];

const FIGURE_HEIGHT = 4.0;
const PATH_SAMPLES = 28;

interface ShorePath {
  readonly points: Float32Array; // xyz per sample
  readonly length: number;
}

/**
 * Finds the islander's path: the strip of shore facing the desk, a little above
 * the high-water line, by walking in from the sea along a fan of bearings until
 * the ground is high enough to stand on.
 */
function surveyShorePath(): ShorePath {
  const [cx, cz] = PINE_ISLAND_CENTER;
  const toDesk = Math.atan2(-cz, -cx);
  const standY = SEA_LEVEL_Y + 3.6;
  const raw: number[] = [];
  for (let i = 0; i < PATH_SAMPLES; i++) {
    const bearing = toDesk - 0.62 + (i / (PATH_SAMPLES - 1)) * 1.02;
    const dx = Math.cos(bearing);
    const dz = Math.sin(bearing);
    let r = 150;
    while (r > 20 && pineIslandGroundY(cx + dx * r, cz + dz * r) < standY) r -= 0.75;
    r -= 1.6;
    raw.push(cx + dx * r, cz + dz * r);
  }
  // Smooth the line so the walk does not zigzag with every cove.
  const points = new Float32Array(PATH_SAMPLES * 3);
  let length = 0;
  for (let i = 0; i < PATH_SAMPLES; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(PATH_SAMPLES - 1, i + 1);
    const x = (raw[a * 2]! + raw[i * 2]! * 2 + raw[b * 2]!) / 4;
    const z = (raw[a * 2 + 1]! + raw[i * 2 + 1]! * 2 + raw[b * 2 + 1]!) / 4;
    points[i * 3] = x;
    points[i * 3 + 1] = Math.max(standY - 0.4, pineIslandGroundY(x, z)) + 0.05;
    points[i * 3 + 2] = z;
    if (i > 0) length += Math.hypot(x - points[(i - 1) * 3]!, z - points[(i - 1) * 3 + 2]!);
  }
  return { points, length };
}

function pathPoint(path: ShorePath, s: number, out: THREE.Vector3): THREE.Vector3 {
  const f = Math.max(0, Math.min(1, s)) * (PATH_SAMPLES - 1);
  const i = Math.min(PATH_SAMPLES - 2, Math.floor(f));
  const t = f - i;
  const p = path.points;
  return out.set(
    p[i * 3]! + (p[i * 3 + 3]! - p[i * 3]!) * t,
    p[i * 3 + 1]! + (p[i * 3 + 4]! - p[i * 3 + 1]!) * t,
    p[i * 3 + 2]! + (p[i * 3 + 5]! - p[i * 3 + 2]!) * t,
  );
}

/** Where the islander's cabin and campfire stand, for the town that grew up around them. */
export function islanderLandmarks(): {
  readonly cabin: { readonly x: number; readonly z: number };
  readonly fire: { readonly x: number; readonly y: number; readonly z: number };
} {
  const path = surveyShorePath();
  const [cx, cz] = PINE_ISLAND_CENTER;
  const cabinAt = pathPoint(path, ISLANDER_CABIN, new THREE.Vector3());
  const inland = new THREE.Vector2(cx - cabinAt.x, cz - cabinAt.z).normalize();
  const fire = pathPoint(path, ISLANDER_FIRE, new THREE.Vector3());
  return {
    cabin: { x: cabinAt.x + inland.x * 7.5, z: cabinAt.z + inland.y * 7.5 },
    fire: { x: fire.x, y: fire.y, z: fire.z },
  };
}

export function buildIslander(): IslanderAssembly {
  const group = new THREE.Group();
  group.name = "Islander";
  const uniforms = createPropLightUniforms();
  const material = createPropMaterial(uniforms);
  const geometries: THREE.BufferGeometry[] = [];
  const mesh = (builder: PropMeshBuilder): THREE.Mesh => {
    const geometry = builder.build();
    geometries.push(geometry);
    const m = new THREE.Mesh(geometry, material);
    m.frustumCulled = false;
    return m;
  };

  const path = surveyShorePath();
  const [cx, cz] = PINE_ISLAND_CENTER;
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();

  // --- Cabin, set back from the path on higher ground -----------------------
  const cabinAt = pathPoint(path, ISLANDER_CABIN, new THREE.Vector3());
  const inland = new THREE.Vector2(cx - cabinAt.x, cz - cabinAt.z).normalize();
  const cabinX = cabinAt.x + inland.x * 7.5;
  const cabinZ = cabinAt.z + inland.y * 7.5;
  const cabinY = pineIslandGroundY(cabinX, cabinZ) - 0.3;
  const cabin = new PropMeshBuilder();
  cabin.box(0, 1.9, 0, 6.4, 3.8, 5.0, TIMBER);
  cabin.box(0, 5.0, 0, 7.4, 2.6, 5.8, ROOF, 0.04, 1);
  cabin.box(2.0, 6.0, -1.2, 0.8, 2.2, 0.8, STONE);
  cabin.box(-1.6, 1.3, 2.55, 1.1, 2.6, 0.12, POST);
  const cabinMesh = mesh(cabin);
  cabinMesh.position.set(cabinX, cabinY, cabinZ);
  // The door and windows face the desk.
  cabinMesh.rotation.y = Math.atan2(-cabinX, -cabinZ);
  group.add(cabinMesh);
  const cabinFront = (lx: number, ly: number, out: THREE.Vector3): THREE.Vector3 =>
    out.set(lx, ly, 2.7).applyEuler(cabinMesh.rotation).add(cabinMesh.position);

  // --- Garden beside the cabin, and the cairn by the fire: both grow --------
  const garden = new PropMeshBuilder();
  for (let row = 0; row < 3; row++) {
    for (let k = 0; k < 5; k++) {
      garden.box(-6.2 + row * 1.2, 0.45, -1.6 + k * 0.9, 0.7, 0.9, 0.6, LEAF, 0.5, 0.5);
    }
  }
  const gardenMesh = mesh(garden);
  gardenMesh.position.copy(cabinMesh.position);
  gardenMesh.rotation.copy(cabinMesh.rotation);
  group.add(gardenMesh);

  const fireAt = pathPoint(path, ISLANDER_FIRE, new THREE.Vector3());
  const cairnStones: THREE.Mesh[] = [];
  let stackY = 0;
  for (let i = 0; i < 9; i++) {
    const size = 1.5 - i * 0.13;
    const stone = new PropMeshBuilder();
    stone.box(0, 0, 0, size, 0.42, size * 0.86, STONE, 0.86, 0.86);
    const stoneMesh = mesh(stone);
    stoneMesh.position.set(fireAt.x + 4.6, fireAt.y + 0.2 + stackY, fireAt.z + 0.8);
    stoneMesh.rotation.y = i * 1.1;
    stackY += 0.42;
    cairnStones.push(stoneMesh);
    group.add(stoneMesh);
  }

  const fireRing = new PropMeshBuilder();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    fireRing.box(Math.cos(a) * 0.9, 0.15, Math.sin(a) * 0.9, 0.5, 0.36, 0.5, STONE);
  }
  fireRing.box(0, 0.22, 0, 1.3, 0.22, 0.26, POST);
  fireRing.box(0, 0.3, 0, 0.26, 0.22, 1.3, POST);
  const fireMesh = mesh(fireRing);
  fireMesh.position.copy(fireAt);
  group.add(fireMesh);

  // --- Lantern posts along the path ----------------------------------------
  const lanternSpots: THREE.Vector3[] = [];
  const posts: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const spot = pathPoint(path, 0.2 + i * 0.13, new THREE.Vector3());
    const post = new PropMeshBuilder();
    post.box(0, 1.1, 0, 0.16, 2.2, 0.16, POST);
    post.box(0, 2.35, 0, 0.42, 0.46, 0.42, LAMP);
    const postMesh = mesh(post);
    postMesh.position.set(spot.x + inland.x * 1.4, spot.y, spot.z + inland.y * 1.4);
    posts.push(postMesh);
    lanternSpots.push(postMesh.position.clone().add(new THREE.Vector3(0, 2.4, 0)));
    group.add(postMesh);
  }

  // --- The islander ----------------------------------------------------------
  const figure = new THREE.Group();
  figure.scale.setScalar(FIGURE_HEIGHT / 3.4);
  const body = new PropMeshBuilder();
  body.box(0, 2.15, 0, 0.9, 1.3, 0.5, JACKET, 0.86, 1);
  body.box(0, 3.05, 0, 0.46, 0.5, 0.46, SKIN);
  body.box(0, 3.36, 0, 0.86, 0.1, 0.86, HAT);
  body.box(0, 3.46, 0, 0.5, 0.18, 0.5, HAT);
  const bodyMesh = mesh(body);
  const limb = (color: Rgb, length: number, width: number): THREE.Mesh => {
    const b = new PropMeshBuilder();
    b.box(0, -length / 2, 0, width, length, width, color);
    return mesh(b);
  };
  const legL = limb(TROUSERS, 1.5, 0.34);
  const legR = limb(TROUSERS, 1.5, 0.34);
  const armL = limb(JACKET, 1.2, 0.26);
  const armR = limb(JACKET, 1.2, 0.26);
  legL.position.set(-0.24, 1.5, 0);
  legR.position.set(0.24, 1.5, 0);
  armL.position.set(-0.6, 2.72, 0);
  armR.position.set(0.6, 2.72, 0);
  const rod = new PropMeshBuilder();
  rod.box(0, 0, 2.4, 0.06, 0.06, 4.8, POST);
  const rodMesh = mesh(rod);
  rodMesh.position.set(0.6, 1.9, 0.2);
  rodMesh.rotation.x = -0.5;
  figure.add(bodyMesh, legL, legR, armL, armR, rodMesh);
  group.add(figure);

  const glows = new SpriteField(16, "glow");
  const puffs = new SpriteField(28, "puff");
  group.add(glows.points, puffs.points);

  let growth: HabitatGrowth = {
    cairnStones: 0,
    pathLanterns: 0,
    secondWindow: false,
    pennant: false,
    garden: 0,
    town: 0,
  };
  const applyGrowth = (): void => {
    cairnStones.forEach((stone, i) => {
      stone.visible = i < growth.cairnStones;
    });
    posts.forEach((post, i) => {
      post.visible = i < growth.pathLanterns;
    });
    gardenMesh.visible = growth.garden > 0.02;
    gardenMesh.scale.set(1, 0.25 + 0.75 * growth.garden, 1);
  };
  applyGrowth();

  let gait = 0;
  let lastS = Number.NaN;
  let facing = 0;
  const here = new THREE.Vector3();
  const ahead = new THREE.Vector3();

  const update = (elapsedSec: number, seascape: SeascapeState): void => {
    updatePropLight(uniforms, elapsedSec, seascape);
    const state = islanderAt(seascape.worldMs);
    const night = seascape.nightFactor;
    const dusk = Math.max(night, seascape.twilightFactor);

    // Position on the path, and a gait that advances with ground actually covered.
    const sitting = state.activity === "fireside";
    const s = state.pathPosition + (sitting ? 0.022 : 0);
    pathPoint(path, s, here);
    const moved = Number.isFinite(lastS) ? (s - lastS) * path.length : 0;
    lastS = s;
    const stride = Math.abs(moved) < 3 ? moved : 0;
    gait += stride * 1.9;
    if (Math.abs(stride) > 1e-4) {
      pathPoint(path, s + Math.sign(stride) * 0.02, ahead);
      facing = Math.atan2(ahead.x - here.x, ahead.z - here.z);
    } else if (sitting) {
      facing = Math.atan2(fireAt.x - here.x, fireAt.z - here.z);
    } else if (state.activity === "fishing") {
      // Facing the water: away from the island's centre.
      facing = Math.atan2(here.x - cx, here.z - cz);
    }
    figure.visible = state.outside;
    figure.position.copy(here);
    figure.rotation.y = facing;
    const walking = Math.min(1, Math.abs(stride) * 40);
    const swing = Math.sin(gait) * 0.62 * walking;
    figure.position.y += sitting ? -0.75 : Math.abs(Math.sin(gait)) * 0.06 * walking;
    legL.rotation.x = sitting ? -1.45 : swing;
    legR.rotation.x = sitting ? -1.45 : -swing;
    armL.rotation.x = sitting ? -0.7 : -swing * 0.8;
    armR.rotation.x = state.activity === "fishing" ? -1.2 : sitting ? -0.7 : swing * 0.8;
    rodMesh.visible = state.activity === "fishing";

    // Lights: warm points that carry across the water after dark.
    glows.begin();
    const flicker =
      0.78 + 0.22 * Math.sin(elapsedSec * 11.3) * Math.sin(elapsedSec * 7.1 + 1.3) + 0.08 * Math.sin(elapsedSec * 23.0);
    const fire = state.fire * (0.4 + 0.6 * dusk);
    glows.add(fireAt.x, fireAt.y + 0.9, fireAt.z, 3.4, 1.0, 0.5, 0.14, fire * flicker * 1.5);
    glows.add(fireAt.x, fireAt.y + 0.5, fireAt.z, 9.0, 1.0, 0.36, 0.08, fire * flicker * 0.3);
    const windowGlow = state.cabinLight * dusk * 1.2;
    cabinFront(1.3, 2.1, tmp);
    glows.add(tmp.x, tmp.y, tmp.z, 1.5, 1.0, 0.68, 0.3, windowGlow);
    if (growth.secondWindow) {
      cabinFront(-0.1, 2.1, tmp);
      glows.add(tmp.x, tmp.y, tmp.z, 1.5, 1.0, 0.68, 0.3, windowGlow);
    }
    for (let i = 0; i < growth.pathLanterns; i++) {
      const spot = lanternSpots[i]!;
      glows.add(spot.x, spot.y, spot.z, 1.2, 1.0, 0.74, 0.34, dusk * (0.8 + 0.1 * Math.sin(elapsedSec * 3 + i)));
    }
    if (state.outside && state.carriesLantern) {
      tmp.set(0.75, 1.5, 0.3).applyAxisAngle(THREE.Object3D.DEFAULT_UP, facing).add(here);
      glows.add(tmp.x, tmp.y, tmp.z, 1.3, 1.0, 0.8, 0.4, 1.3);
    }
    glows.end();

    // Smoke: from the chimney when the stove is lit, and from the campfire.
    puffs.begin();
    const sky = seascape.hemiSkyColor;
    const grey = 0.36 + 0.5 * seascape.daylightFactor + 0.2 * seascape.goldenHourFactor;
    const [wx, wz] = seascape.windDirXZ;
    const lean = 0.4 + seascape.windSpeedMps * 0.22;
    const smoke = (origin: THREE.Vector3, count: number, strength: number, rise: number): void => {
      for (let i = 0; i < count; i++) {
        const age = (elapsedSec * 0.11 + i / count) % 1;
        const sway = Math.sin(elapsedSec * 0.7 + i * 2.1) * 0.5 * age;
        puffs.add(
          origin.x + (wx * lean * age + sway) * rise * 0.35,
          origin.y + age * rise,
          origin.z + wz * lean * age * rise * 0.35,
          1.2 + age * 4.2,
          grey * (0.7 + 0.3 * sky[0]),
          grey * (0.7 + 0.3 * sky[1]),
          grey * (0.7 + 0.3 * sky[2]),
          strength * (1 - age) * Math.min(1, age * 6) * 0.5,
        );
      }
    };
    tmp2.set(2.0, 7.2, -1.2).applyEuler(cabinMesh.rotation).add(cabinMesh.position);
    smoke(tmp2, 9, state.smoke, 13);
    tmp2.copy(fireAt).setY(fireAt.y + 1.2);
    smoke(tmp2, 7, state.fire * 0.8, 9);
    puffs.end();
  };

  const dispose = (): void => {
    for (const geometry of geometries) geometry.dispose();
    material.dispose();
    glows.dispose();
    puffs.dispose();
  };

  return {
    group,
    update,
    setGrowth: (next) => {
      growth = next;
      applyGrowth();
    },
    dispose,
  };
}
