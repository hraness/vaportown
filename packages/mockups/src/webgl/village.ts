/**
 * Vapor Town, drawn: the built town, its lit windows and street lamps, chimney
 * smoke, the fishing boats, the mill, the flock, and every villager going about
 * the day the simulation gives them.
 */
import * as THREE from "three";
import {
  FIGURE_FLAG_CRATE,
  FIGURE_FLAG_HAT,
  FIGURE_FLAG_ROD,
  FIGURE_FLAG_SKIRT,
  FIGURE_FLAG_UMBRELLA,
  buildAnimalField,
  buildPeopleField,
  type FigureField,
} from "./figure.js";
import { islanderAt, type HabitatGrowth } from "./habitat.js";
import { islanderLandmarks } from "./islander.js";
import { SEA_LEVEL_Y, islandSurfaceY } from "./ocean-deck.js";
import {
  PROP_LIGHT_GLSL,
  PropMeshBuilder,
  SpriteField,
  createPropLightUniforms,
  createPropMaterial,
  updatePropLight,
} from "./prop-lighting.js";
import { SYNODIC_MONTH_DAYS, type SeascapeState } from "./seascape-sim.js";
import { SAIL_TAN, buildBoatGeometry, buildTown, frameAt, toWorld, type BuiltTown } from "./village-build.js";
import { buildTownPlan, type TownPlan } from "./village-plan.js";
import type { VillageReport } from "./village-report.js";
import {
  VillageSim,
  isMarketDay,
  type AgentSample,
  type BoatSample,
  type Conditions,
  type Villager,
} from "./village-sim.js";

export interface VillageAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape: SeascapeState) => void;
  readonly setGrowth: (growth: HabitatGrowth) => void;
  /** Gives the town the sky at any moment, so it can plan around the weather to come. */
  readonly setForecast: (stateAt: (worldMs: number) => SeascapeState) => void;
  /** The sky or sea was changed by hand: people should look up now. */
  readonly weatherChanged: () => void;
  /** What is going on in town right now, for the journal and for tests. */
  readonly report: () => VillageReport;
  readonly dispose: () => void;
}

type Rgb = readonly [number, number, number];
const TOPS: readonly Rgb[] = [
  [0.22, 0.06, 0.045],
  [0.05, 0.1, 0.17],
  [0.24, 0.2, 0.13],
  [0.07, 0.13, 0.08],
  [0.26, 0.15, 0.05],
  [0.13, 0.13, 0.14],
  [0.3, 0.28, 0.24],
  [0.16, 0.08, 0.13],
];
const BOTTOMS: readonly Rgb[] = [
  [0.05, 0.06, 0.09],
  [0.1, 0.075, 0.05],
  [0.07, 0.07, 0.07],
  [0.14, 0.12, 0.09],
  [0.09, 0.05, 0.05],
];
const HAIRS: readonly Rgb[] = [
  [0.03, 0.022, 0.016],
  [0.09, 0.05, 0.025],
  [0.2, 0.14, 0.06],
  [0.24, 0.23, 0.22],
  [0.13, 0.05, 0.03],
];
const STRAW: Rgb = [0.3, 0.24, 0.11];
const CAP: Rgb = [0.05, 0.06, 0.08];
const OILSKIN: Rgb = [0.27, 0.2, 0.04];
const GINGER: Rgb = [0.26, 0.13, 0.05];
const CREAM: Rgb = [0.3, 0.26, 0.2];
const SOOT: Rgb = [0.1, 0.1, 0.11];
const DOG_COAT: Rgb = [0.14, 0.09, 0.05];
const DOG_LEGS: Rgb = [0.24, 0.2, 0.15];
const FLEECE: Rgb = [0.29, 0.28, 0.25];
const BLACK_FACE: Rgb = [0.05, 0.045, 0.04];
const WHITE_FACE: Rgb = [0.27, 0.26, 0.23];
const NO_COLOR: Rgb = [0, 0, 0];
/** How tall a grown villager stands, in scene units. */
const FIGURE_HEIGHT = 3.4;

const WINDOW_VERT = /* glsl */ `
attribute float aHouse;
uniform float uLit[32];
varying float vLit;
varying vec3 vWorldPos;

void main() {
  vLit = uLit[int(aHouse + 0.5)];
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const WINDOW_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying float vLit;
varying vec3 vWorldPos;

void main() {
  // Dark glass that picks up a little sky by day; lamplight behind it by night.
  vec3 glass = vec3(0.012, 0.016, 0.02) + uSkyAmbient * 0.05;
  vec3 lamp = vec3(2.0, 1.08, 0.4) * vLit;
  gl_FragColor = propFinish(glass + lamp, vWorldPos);
}
`;

function hash(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function buildVillage(qualityTier: "low" | "high" = "high"): VillageAssembly {
  const group = new THREE.Group();
  group.name = "VaporTown";
  const uniforms = createPropLightUniforms();
  const material = createPropMaterial(uniforms);
  const groundY = (x: number, z: number): number => islandSurfaceY(0, x, z, qualityTier);
  const landmarks = islanderLandmarks();
  const plan: TownPlan = buildTownPlan({
    groundY,
    seaY: SEA_LEVEL_Y,
    keepClear: [{ x: landmarks.cabin.x, z: landmarks.cabin.z, radius: 5.5 }],
    fire: landmarks.fire,
  });

  const litUniform = { value: new Float32Array(32) };
  const windowMaterial = new THREE.ShaderMaterial({
    vertexShader: WINDOW_VERT,
    fragmentShader: WINDOW_FRAG,
    uniforms: { ...uniforms, uLit: litUniform },
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });

  const people: FigureField = buildPeopleField(uniforms, 64);
  const animals: FigureField = buildAnimalField(uniforms, 24);
  const glows = new SpriteField(qualityTier === "high" ? 260 : 150, "glow");
  const puffs = new SpriteField(qualityTier === "high" ? 140 : 60, "puff");
  group.add(people.mesh, animals.mesh, glows.points, puffs.points);

  // Everything rebuilt when the town grows.
  let level = -1;
  let town: BuiltTown | null = null;
  let sim: VillageSim | null = null;
  const owned: { geometry: THREE.BufferGeometry; mesh: THREE.Mesh }[] = [];
  let awnings: { place: number; mesh: THREE.Mesh }[] = [];
  let sails: THREE.Mesh | null = null;
  let festoon: THREE.Mesh | null = null;
  let boats: { mesh: THREE.Group; sail: THREE.Mesh }[] = [];
  const kites: THREE.Mesh[] = [];
  const litNow = new Float32Array(32);

  const track = (geometry: THREE.BufferGeometry, parent: THREE.Object3D = group): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    owned.push({ geometry, mesh });
    parent.add(mesh);
    return mesh;
  };

  const rebuild = (nextLevel: number): void => {
    for (const { geometry, mesh } of owned) {
      mesh.removeFromParent();
      geometry.dispose();
    }
    owned.length = 0;
    for (const boat of boats) boat.mesh.removeFromParent();
    level = nextLevel;
    town = buildTown(plan, level);
    sim = new VillageSim(plan, { level });
    track(town.staticGeometry);
    const windowMesh = new THREE.Mesh(town.windowGeometry, windowMaterial);
    windowMesh.frustumCulled = false;
    owned.push({ geometry: town.windowGeometry, mesh: windowMesh });
    group.add(windowMesh);
    for (const staged of town.staged) {
      if (staged.stage <= level) track(staged.finished);
      else staged.finished.dispose();
      if (staged.stage === level + 1) track(staged.scaffold);
      else staged.scaffold.dispose();
    }
    awnings = town.awnings.map(({ place, geometry }) => ({ place, mesh: track(geometry) }));
    sails = null;
    if (town.sails) {
      sails = track(town.sails.geometry);
      sails.position.copy(town.sails.hub);
    }
    festoon = track(town.festoon.geometry);
    festoon.visible = false;

    const hulls: readonly (readonly [Rgb, Rgb])[] = [
      [[0.05, 0.11, 0.15], [0.3, 0.27, 0.2]],
      [[0.2, 0.06, 0.04], [0.28, 0.25, 0.18]],
      [[0.08, 0.13, 0.07], [0.3, 0.22, 0.07]],
      [[0.25, 0.24, 0.21], [0.05, 0.1, 0.15]],
    ];
    boats = [];
    for (let i = 0; i < sim.boatCount; i++) {
      const [hull, trim] = hulls[i % hulls.length]!;
      const boat = new THREE.Group();
      track(buildBoatGeometry(hull, trim), boat);
      const cloth = new PropMeshBuilder();
      const corners = [
        cloth.vertex(0, 1.3, 1.0, SAIL_TAN),
        cloth.vertex(0, 5.2, 1.3, SAIL_TAN),
        cloth.vertex(0, 4.5, -2.0, SAIL_TAN),
        cloth.vertex(0, 1.35, -2.4, SAIL_TAN),
      ];
      cloth.quad(corners[0]!, corners[1]!, corners[2]!, corners[3]!);
      cloth.box(0, 4.85, -0.35, 0.09, 0.09, 3.6, [0.14, 0.09, 0.05]);
      const sail = track(cloth.build(), boat);
      sail.position.set(0, 0, 0.75);
      group.add(boat);
      boats.push({ mesh: boat, sail });
    }
    if (kites.length === 0) {
      for (let i = 0; i < 3; i++) {
        const kite = new PropMeshBuilder();
        const color: Rgb = i === 0 ? [0.3, 0.06, 0.04] : i === 1 ? [0.28, 0.22, 0.05] : [0.06, 0.14, 0.22];
        const v = [kite.vertex(0, 0.9, 0, color), kite.vertex(0.6, 0, 0, color), kite.vertex(0, -1.1, 0, color), kite.vertex(-0.6, 0, 0, color)];
        kite.quad(v[0]!, v[1]!, v[2]!, v[3]!);
        const mesh = new THREE.Mesh(kite.build(), material);
        mesh.frustumCulled = false;
        mesh.visible = false;
        kites.push(mesh);
        group.add(mesh);
      }
    }
    litNow.fill(0);
  };

  // ---- The sky, as the town sees it ---------------------------------------------------
  let stateAt: ((worldMs: number) => SeascapeState) | null = null;
  const cache = new Map<number, Conditions>();
  const toConditions = (state: SeascapeState): Conditions => ({
    daylight: Math.max(state.daylightFactor, state.goldenHourFactor * 0.7, state.twilightFactor * 0.3),
    // Snow keeps people in much as rain does; a squall without either still counts.
    rain: Math.max(state.rainAmount, state.snowAmount * 0.8, state.stormActivity * 0.9),
    storm: state.stormActivity,
    fog: state.fogAmount,
    wind: state.windSpeedMps,
    // The lit fraction of the Moon's disc, from its age: 1 at full, whatever the sky is doing.
    moon: (1 - Math.cos((state.lunarAgeDays / SYNODIC_MONTH_DAYS) * Math.PI * 2)) / 2,
    fire: islanderAt(state.worldMs).fire > 0.3,
  });
  let current: Conditions = { daylight: 1, rain: 0, storm: 0, fog: 0, wind: 4, moon: 0.5, fire: false };
  const conditionsAt = (worldMs: number): Conditions => {
    if (!stateAt) return current;
    // One-minute steps match the town's weather watch, so a visitor who stayed
    // all day and one who arrives later read the exact same sky history.
    const key = Math.floor(worldMs / 60_000);
    let conditions = cache.get(key);
    if (!conditions) {
      if (cache.size > 4096) cache.clear();
      conditions = toConditions(stateAt(key * 60_000));
      cache.set(key, conditions);
    }
    return conditions;
  };

  const fold = plan.buildings.find((b) => b.kind === "fold");
  const inside = { awake: 0, total: 0 };

  // ---- Per-frame scratch ---------------------------------------------------------------
  const sample = {} as AgentSample;
  const scratch = {} as AgentSample;
  const boatSample = {} as BoatSample;
  const tmp = new THREE.Vector3();
  let lastElapsed = 0;
  let millAngle = 0;
  let outdoors = 0;
  let boatsOut = 0;
  const wardrobe = (v: Villager): { top: Rgb; bottom: Rgb; hair: Rgb; skin: number; flags: number; scale: number } => {
    const a = hash(v.id, 3);
    const b = hash(v.id, 5);
    const c = hash(v.id, 9);
    const hatted = v.role === "fisher" || v.role === "farmer" || v.role === "shepherd" || v.role === "elder" || v.role === "vendor" || c < 0.2;
    const straw = v.role === "farmer" || v.role === "vendor" || v.role === "shepherd";
    let flags = 0;
    if (hatted) flags |= FIGURE_FLAG_HAT;
    if (v.role !== "fisher" && v.role !== "carpenter" && v.role !== "watchman" && b < 0.45) flags |= FIGURE_FLAG_SKIRT;
    return {
      top: v.role === "fisher" ? OILSKIN : v.role === "priest" ? [0.03, 0.03, 0.035] : TOPS[Math.floor(a * TOPS.length)]!,
      bottom: v.role === "priest" ? [0.03, 0.03, 0.035] : BOTTOMS[Math.floor(b * BOTTOMS.length)]!,
      hair: hatted ? (straw ? STRAW : CAP) : HAIRS[Math.floor(c * HAIRS.length)]!,
      skin: hash(v.id, 11) * 0.8,
      flags,
      scale: (v.child ? 0.62 + v.trait * 0.12 : 0.95 + v.trait * 0.13) * (FIGURE_HEIGHT / 3.5),
    };
  };
  let wardrobes: ReturnType<typeof wardrobe>[] = [];

  const update = (elapsedSec: number, seascape: SeascapeState): void => {
    if (level < 0) rebuild(0);
    if (!town || !sim) return;
    updatePropLight(uniforms, elapsedSec, seascape);
    const dt = Math.min(0.25, Math.max(0, elapsedSec - lastElapsed));
    lastElapsed = elapsedSec;
    const t = seascape.worldMs;
    current = toConditions(seascape);
    sim.advanceTo(t, conditionsAt);
    if (wardrobes.length !== sim.villagers.length) wardrobes = sim.villagers.map(wardrobe);

    const dusk = Math.max(seascape.nightFactor, seascape.twilightFactor * 0.85);
    const dark = current.daylight < 0.2;
    const raining = current.rain > 0.25 || current.storm > 0.45;
    const seaY = SEA_LEVEL_Y + seascape.tideOffsetUnits;
    const swell = 0.5 + 0.5 * seascape.waterTurbulence;

    glows.begin();
    puffs.begin();
    people.begin();
    animals.begin();

    // ---- Boats -------------------------------------------------------------------------
    boatsOut = 0;
    for (let i = 0; i < boats.length; i++) {
      const boat = boats[i]!;
      sim.boat(i, t, boatSample, scratch);
      const bob = 0.1 * swell * Math.sin(elapsedSec * 1.1 + i * 2.3);
      boat.mesh.position.set(boatSample.x, seaY + 0.1 + bob, boatSample.z);
      boat.mesh.rotation.set(
        0.04 * swell * Math.sin(elapsedSec * 0.9 + i),
        Math.atan2(boatSample.hx, boatSample.hz),
        0.07 * swell * Math.sin(elapsedSec * 0.7 + i * 1.7),
      );
      // The sail is set under way and brailed up at the berth or lying to.
      const set = boatSample.moving ? 1 : 0.14;
      boat.sail.scale.y += (set - boat.sail.scale.y) * Math.min(1, dt * 1.2);
      boat.sail.rotation.y = 0.5 * Math.sign(seascape.windDirXZ[0] * boatSample.hz - seascape.windDirXZ[1] * boatSample.hx || 1);
      if (boatSample.out) {
        boatsOut++;
        const f = frameAt(boatSample.x, seaY + 0.1 + bob, boatSample.z, Math.atan2(boatSample.hx, boatSample.hz));
        if (dark) {
          toWorld(f, 0, 5.3, 0.75, tmp);
          glows.add(tmp.x, tmp.y, tmp.z, 1.3, 1.0, 0.78, 0.42, 1.1);
        }
        // The crew: one at the helm, the other hauling when they are fishing.
        for (let k = 0; k < boatSample.crew; k++) {
          const look = wardrobes[(i * 2 + k) % wardrobes.length]!;
          toWorld(f, k === 0 ? 0.2 : -0.2, 0.42, k === 0 ? -1.9 : 0.6, tmp);
          const haul = boatSample.fishing && k === 1 ? Math.sin(elapsedSec * 2.2) : 0;
          people.add(
            tmp.x, tmp.y, tmp.z, boatSample.hx, boatSample.hz, look.scale,
            k === 0 ? -0.95 * look.scale : 0,
            k === 0 ? -1.4 : 0, k === 0 ? -1.4 : 0,
            k === 0 ? -0.5 : -0.9 - haul * 0.5, k === 0 ? -0.5 : -0.9 - haul * 0.5,
            k === 0 ? 0 : 0.5 + haul * 0.25,
            look.flags, look.top, look.bottom, look.hair, look.skin,
          );
        }
      }
    }

    // ---- People --------------------------------------------------------------------------
    outdoors = 0;
    let kite = 0;
    for (const villager of sim.villagers) {
      sim.sample(villager.id, t, sample);
      const look = wardrobes[villager.id]!;
      if (villager.role === "cat") {
        if (!sample.visible) continue;
        const stride = sample.speed > 0 ? Math.sin(sample.stride * 5) * 0.6 : 0;
        animals.add(
          sample.x, sample.y, sample.z, sample.hx, sample.hz, 0.62, sample.speed > 0 ? 0 : -0.14,
          stride, -stride, -stride, stride, 0, 0,
          villager.id % 2 ? GINGER : SOOT, villager.id % 2 ? CREAM : SOOT, NO_COLOR, 0,
        );
        continue;
      }
      if (villager.dog) {
        // The dog keeps half a pace behind, and waits by whatever door its person went through.
        sim.sample(villager.id, t - 700, scratch);
        if ((scratch.visible && scratch.aboard < 0) || (!dark && scratch.act === "inside")) {
          const moving = scratch.speed > 0;
          const stride = moving ? Math.sin(scratch.stride * 4.2) * 0.7 : 0;
          const rx = scratch.hz;
          const rz = -scratch.hx;
          animals.add(
            scratch.x + rx * 1.0 - scratch.hx * 0.5, scratch.y, scratch.z + rz * 1.0 - scratch.hz * 0.5,
            scratch.hx, scratch.hz, 1.05, moving ? 0 : -0.22,
            stride, -stride, moving ? -stride : -1.2, moving ? stride : -1.2, 0, 0,
            DOG_COAT, DOG_LEGS, NO_COLOR, 0,
          );
        }
      }
      if (!sample.visible || sample.aboard >= 0) continue;
      outdoors++;
      let { x, y, z, hx, hz } = sample;
      let legA = 0;
      let legB = 0;
      let armC = 0.06 * Math.sin(elapsedSec * 0.8 + villager.id);
      let armD = -armC;
      let lean = 0;
      let lift = 0;
      let flags = look.flags;
      const k = elapsedSec + villager.id * 1.7;
      if (sample.speed > 0) {
        const amp = sample.gait === "run" ? 0.95 : sample.gait === "stroll" ? 0.36 : 0.55;
        const swing = Math.sin(sample.stride * (sample.gait === "run" ? 1.7 : 2.3) / look.scale) * amp;
        legA = swing;
        legB = -swing;
        armC = -swing * 0.8;
        armD = swing * 0.8;
        lift = Math.abs(swing) * 0.1;
        if (sample.gait === "run") lean = 0.2;
        if (sample.gait === "carry") {
          flags |= FIGURE_FLAG_CRATE;
          armC = armD = -1.25;
        }
      } else {
        switch (sample.act) {
          case "chat":
          case "shop":
          case "listen":
            if (Math.sin(k * 0.37) > 0.1) armD = -0.9 + 0.45 * Math.sin(k * 2.3);
            break;
          case "sit":
          case "mend":
            legA = legB = -1.45;
            lift = (sample.act === "mend" ? -1.25 : -0.92) * look.scale;
            armC = armD = sample.act === "mend" ? -0.9 + 0.22 * Math.sin(k * 3.1) : -0.55;
            break;
          case "work": {
            const beat = Math.sin(k * 2.5);
            lean = 0.5 + 0.28 * beat;
            armC = armD = -1.0 - 0.55 * beat;
            break;
          }
          case "sell":
            armC = armD = -0.4 + 0.1 * Math.sin(k * 1.3);
            break;
          case "fish":
            flags |= FIGURE_FLAG_ROD;
            armC = armD = -1.15 + 0.04 * Math.sin(k * 0.9);
            break;
          case "lamp":
            armD = -2.75;
            break;
          case "herd":
          case "watch":
            armD = -0.35;
            break;
          case "kite": {
            armD = -2.4 + 0.2 * Math.sin(k * 1.4);
            const mesh = kites[kite++];
            if (mesh) {
              const [wx, wz] = seascape.windDirXZ;
              const pull = 5 + current.wind * 0.5;
              mesh.visible = true;
              mesh.position.set(
                x + wx * pull + Math.sin(k * 0.9) * 0.9,
                y + 8 + Math.sin(k * 0.6) * 0.8 + current.wind * 0.3,
                z + wz * pull + Math.cos(k * 0.7) * 0.9,
              );
              mesh.rotation.set(0.4, k * 0.2, 0.25 * Math.sin(k * 1.3));
            }
            break;
          }
          case "wash":
            armC = -2.4 + 0.5 * Math.sin(k * 1.6);
            armD = -2.4 - 0.5 * Math.sin(k * 1.6);
            break;
          case "play": {
            // Tag, round and round the place they were told to stay.
            const turn = k * 1.5 * (villager.id % 2 ? 1 : -1);
            x += Math.cos(turn) * 1.4;
            z += Math.sin(turn) * 1.4;
            const dir = villager.id % 2 ? 1 : -1;
            hx = -Math.sin(turn) * dir;
            hz = Math.cos(turn) * dir;
            const swing = Math.sin(k * 9) * 0.9;
            legA = swing;
            legB = -swing;
            armC = -swing;
            armD = swing;
            lean = 0.15;
            break;
          }
          case "dance": {
            const turn = k * 1.3;
            hx = Math.sin(turn);
            hz = Math.cos(turn);
            lift = Math.abs(Math.sin(k * 5)) * 0.28;
            legA = 0.5 * Math.sin(k * 5);
            legB = -legA;
            armC = -2.5 + 0.3 * Math.sin(k * 5);
            armD = -2.5 - 0.3 * Math.sin(k * 5);
            break;
          }
          case "music":
            armC = -1.2 + 0.25 * Math.sin(k * 6.2);
            armD = -1.0 + 0.3 * Math.sin(k * 3.1);
            break;
          default:
            break;
        }
      }
      const upright = sample.act !== "sit" && sample.act !== "mend" && sample.act !== "play" && sample.act !== "dance";
      if (raining && upright && (flags & FIGURE_FLAG_CRATE) === 0 && villager.role !== "fisher") {
        flags |= FIGURE_FLAG_UMBRELLA;
        armD = -1.5;
      }
      people.add(x, y, z, hx, hz, look.scale, lift, legA, legB, armC, armD, lean, flags, look.top, look.bottom, look.hair, look.skin);
      // After dark, anyone on the move carries a lantern.
      if (dark && (sample.speed > 0 || sample.act === "watch" || sample.act === "lamp")) {
        glows.add(x + hz * 0.75 + hx * 0.3, y + 1.6 * look.scale, z - hx * 0.75 + hz * 0.3, 1.25, 1.0, 0.8, 0.42, 1.2);
      }
    }
    for (let i = kite; i < kites.length; i++) kites[i]!.visible = false;

    // ---- The flock -------------------------------------------------------------------------
    const flockOut = sim.flock(t, scratch);
    if (fold) {
      const foldFrame = frameAt(fold.x, fold.y, fold.z, fold.facing);
      const moving = flockOut && scratch.speed > 0;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4 + 0.6;
        let sx: number;
        let sz: number;
        let sy: number;
        if (flockOut) {
          const spread = moving ? 1.6 : 3.4;
          const drift = moving ? 0 : 1.1;
          sx = scratch.x + Math.cos(a) * (1.2 + (i % 3) * spread * 0.5) + Math.sin(elapsedSec * 0.05 + i * 1.9) * drift - (moving ? scratch.hx * (1.5 + i * 0.5) : 0);
          sz = scratch.z + Math.sin(a) * (1.2 + (i % 3) * spread * 0.5) + Math.cos(elapsedSec * 0.043 + i * 2.7) * drift - (moving ? scratch.hz * (1.5 + i * 0.5) : 0);
          sy = Math.max(groundY(sx, sz), scratch.y - 2.5) + 0.02;
        } else {
          toWorld(foldFrame, -2.4 + (i % 4) * 1.6, 0.05, -1.3 - Math.floor(i / 4) * 1.5, tmp);
          sx = tmp.x;
          sz = tmp.z;
          sy = tmp.y;
        }
        const face = moving ? Math.atan2(scratch.hx, scratch.hz) : i * 1.7 + Math.sin(elapsedSec * 0.03 + i) * 1.2;
        const stride = moving ? Math.sin(elapsedSec * 6 + i) * 0.6 : 0;
        animals.add(
          sx, sy, sz, Math.sin(face), Math.cos(face), 1.5, flockOut || dark === false ? 0 : -0.3,
          stride, -stride, -stride, stride, 0, 0,
          FLEECE, i % 4 === 0 ? BLACK_FACE : WHITE_FACE, NO_COLOR, 0,
        );
      }
    }

    // ---- Lamps, windows, smoke ----------------------------------------------------------------
    let lampsLit = 0;
    const lampGlow = 0.3 + 0.7 * dusk;
    town.lampHeads.forEach((head, i) => {
      if (!sim!.isLampLit(i)) return;
      lampsLit++;
      const flicker = 0.92 + 0.08 * Math.sin(elapsedSec * 3.1 + i * 2.2);
      glows.add(head.x, head.y, head.z, 1.35, 1.0, 0.72, 0.36, lampGlow * flicker);
      if (qualityTier === "high") glows.add(head.x, head.y - 1.6, head.z, 7.5, 1.0, 0.62, 0.3, 0.2 * dusk);
    });
    const hour = (((t / 3_600_000) % 24) + 24) % 24;
    const mealtime = (hour > 5.4 && hour < 8.6) || (hour > 11.4 && hour < 13.6) || (hour > 17.4 && hour < 20.8);
    let windowsLit = 0;
    const smokeGrey = 0.07 + 0.55 * seascape.daylightFactor + 0.14 * seascape.goldenHourFactor;
    const [wx, wz] = seascape.windDirXZ;
    const leanWind = 0.4 + seascape.windSpeedMps * 0.22;
    const perStack = qualityTier === "high" ? 6 : 3;
    for (const built of town.buildings) {
      const b = built.building;
      if (b.stage > level) continue;
      sim.occupants(b.place, inside);
      // A household keeps a lamp burning for a while after its last one has turned in.
      const lightsOut = 21.9 + hash(b.id, 17) * 1.7;
      const lampOn = inside.awake > 0 || (inside.total > 0 && hour > 17 && hour < lightsOut);
      const target = lampOn && dusk > 0.12 ? Math.min(1, dusk * 1.4) : 0;
      const lit = litNow[b.id]! + (target - litNow[b.id]!) * Math.min(1, dt * 1.6 + 0.02);
      litNow[b.id] = lit;
      if (lit > 0.5) windowsLit++;
      if (built.lantern && inside.awake > 0) {
        glows.add(built.lantern.x, built.lantern.y, built.lantern.z, 1.5, 1.0, 0.7, 0.34, lampGlow);
      }
      if (built.chimney && inside.awake > 0) {
        const strength = b.kind === "bakery" ? 1 : b.kind === "tavern" ? 0.7 : mealtime ? 0.85 : 0.22;
        for (let i = 0; i < perStack; i++) {
          const age = (elapsedSec * 0.07 + i / perStack + b.id * 0.37) % 1;
          const sway = Math.sin(elapsedSec * 0.6 + i * 2.1 + b.id) * 0.4 * age;
          puffs.add(
            built.chimney.x + (wx * leanWind * age + sway) * 3,
            built.chimney.y + age * 6.5,
            built.chimney.z + wz * leanWind * age * 3,
            0.9 + age * 3.4,
            smokeGrey * (0.7 + 0.3 * seascape.hemiSkyColor[0]),
            smokeGrey * (0.7 + 0.3 * seascape.hemiSkyColor[1]),
            smokeGrey * (0.7 + 0.3 * seascape.hemiSkyColor[2]),
            strength * (1 - age) * Math.min(1, age * 6) * 0.3,
          );
        }
      }
    }
    litUniform.value.set(litNow);
    for (const window of town.windows) {
      const lit = litNow[window.building]!;
      if (lit > 0.05) glows.add(window.x, window.y, window.z, 1.15, 1.0, 0.64, 0.3, lit * 0.75);
    }

    // ---- Stalls, the mill, festival nights -------------------------------------------------------
    for (const awning of awnings) awning.mesh.visible = sim.isSelling(awning.place);
    if (sails && town.sails) {
      millAngle += dt * (0.12 + seascape.windSpeedMps * 0.07);
      sails.rotation.set(0, town.sails.facing, millAngle);
    }
    const festival = sim.festival(t);
    if (festoon) festoon.visible = festival.lit > 0.01;
    if (festival.lit > 0.01) {
      // The square glows with the lanterns over it, so the dancers can be seen.
      glows.add(centre[0], centre[1] + 2.2, centre[2], 30, 1.0, 0.66, 0.34, 0.34 * festival.lit * dusk);
      town.festoon.lights.forEach((light, i) => {
        const hue = i % 3;
        glows.add(light.x, light.y, light.z, 1.2, 1.0, hue === 0 ? 0.45 : 0.75, hue === 2 ? 0.55 : 0.25, festival.lit * (0.85 + 0.15 * Math.sin(elapsedSec * 2 + i)));
      });
    }
    if (festival.release > 0) {
      // Paper lanterns let go from the quay, rising and drifting downwind.
      const quay = plan.platforms.find((p) => p.kind === "quay");
      if (quay) {
        const count = qualityTier === "high" ? 28 : 14;
        for (let i = 0; i < count; i++) {
          const start = (i / count) * 0.65;
          const life = (festival.release - start) / 0.35;
          if (life <= 0 || life >= 1) continue;
          const rise = life * 125;
          const alpha = Math.min(1, life * 8) * Math.max(0, 1 - Math.max(0, (life - 0.55) / 0.45));
          const [qx, qz] = quay.corners[i % (quay.corners.length / 2)]!;
          glows.add(
            qx + wx * rise * 0.5 + Math.sin(i * 3.1 + elapsedSec * 0.2) * 3,
            quay.y + 2 + rise,
            qz + wz * rise * 0.5 + Math.cos(i * 1.7 + elapsedSec * 0.17) * 3,
            1.7, 1.0, 0.6, 0.22, alpha,
          );
        }
      }
    }

    glows.end();
    puffs.end();
    people.end();
    animals.end();
    lastReport = {
      villagers: sim.villagers.length,
      outdoors,
      boatsOut,
      lampsLit,
      windowsLit,
      marketDay: isMarketDay(Math.floor((t - 3.5 * 3_600_000) / 86_400_000)),
      festival: festival.lit > 0.01,
      centre: lastReport.centre,
    };
  };

  const centre = ((): readonly [number, number, number] => {
    const well = plan.places.find((p) => p.kind === "well");
    const n = well ? well.door : 0;
    return [plan.nodes[n * 3]!, plan.nodes[n * 3 + 1]!, plan.nodes[n * 3 + 2]!];
  })();
  let lastReport: VillageReport = {
    villagers: 0,
    outdoors: 0,
    boatsOut: 0,
    lampsLit: 0,
    windowsLit: 0,
    marketDay: false,
    festival: false,
    centre,
  };

  return {
    group,
    update,
    setGrowth: (growth) => {
      if (growth.town !== level) rebuild(growth.town);
    },
    setForecast: (next) => {
      stateAt = next;
      cache.clear();
    },
    weatherChanged: () => {
      cache.clear();
      sim?.weatherChanged();
    },
    report: () => lastReport,
    dispose: () => {
      for (const { geometry } of owned) geometry.dispose();
      for (const kite of kites) kite.geometry.dispose();
      material.dispose();
      windowMaterial.dispose();
      people.dispose();
      animals.dispose();
      glows.dispose();
      puffs.dispose();
    },
  };
}
