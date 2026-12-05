/**
 * Things that pass through: a whale that surfaces, blows and sometimes
 * breaches out in the open water, dolphins that cross in a leaping pod, and a
 * ship working along the horizon. When each appears is decided by `seaLifeAt`
 * in habitat.ts from the island's clock.
 */
import * as THREE from "three";
import { WHALE_SPEED, seaLifeAt } from "./habitat.js";
import {
  PropMeshBuilder,
  SpriteField,
  createPropLightUniforms,
  createPropMaterial,
  updatePropLight,
} from "./prop-lighting.js";
import type { SeascapeState } from "./seascape-sim.js";

export interface SeaLifeAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape: SeascapeState) => void;
  readonly dispose: () => void;
}

type Rgb = readonly [number, number, number];
const OCEAN_BASE_Y = -28.0;
const WHALE_BACK: Rgb = [0.009, 0.011, 0.015];
const WHALE_BELLY: Rgb = [0.5, 0.52, 0.53];
const DOLPHIN_BACK: Rgb = [0.032, 0.04, 0.055];
const DOLPHIN_BELLY: Rgb = [0.56, 0.6, 0.64];
const SHIP_HULL: Rgb = [0.1, 0.12, 0.17];
const SHIP_HOUSE: Rgb = [0.78, 0.78, 0.76];
const SHIP_CARGO: ReadonlyArray<Rgb> = [
  [0.55, 0.2, 0.14],
  [0.16, 0.32, 0.46],
  [0.62, 0.5, 0.2],
  [0.22, 0.4, 0.3],
];

/**
 * A cetacean along +Z (head forward): a tapered body, tail flukes, a dorsal fin
 * and a pair of pectoral fins. `pectoral` is the fin length as a fraction of
 * the body: long white wings make a humpback, short ones a dolphin.
 */
function buildCetacean(
  length: number,
  girth: number,
  back: Rgb,
  belly: Rgb,
  finAt: number,
  finHeight: number,
  pectoral: number,
): THREE.BufferGeometry {
  const b = new PropMeshBuilder();
  const rings = 13;
  const around = 10;
  const ids: number[][] = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const z = (t - 0.45) * length;
    // Thin at the tail stock, fullest just behind the head, blunt at the snout.
    const radius =
      girth * (0.1 + 0.9 * Math.pow(Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.8) * 0.9 + 0.04)), 0.62));
    const row: number[] = [];
    for (let a = 0; a < around; a++) {
      const ang = (a / around) * Math.PI * 2;
      const y = Math.cos(ang) * radius * 0.86;
      row.push(b.vertex(Math.sin(ang) * radius, y, z, y < -radius * 0.5 ? belly : back));
    }
    ids.push(row);
  }
  for (let r = 0; r < rings; r++) {
    for (let a = 0; a < around; a++) {
      const n = (a + 1) % around;
      b.quad(ids[r]![a]!, ids[r]![n]!, ids[r + 1]![n]!, ids[r + 1]![a]!);
    }
  }
  // Flukes: two swept blades with a notch between them.
  const tailZ = -0.45 * length;
  for (const side of [1, -1]) {
    const root = b.vertex(0, 0, tailZ + length * 0.05, back);
    const tip = b.vertex(side * length * 0.17, 0.04 * girth, tailZ - length * 0.075, back);
    const trailing = b.vertex(side * length * 0.06, 0, tailZ - length * 0.04, back);
    const notch = b.vertex(0, 0, tailZ - length * 0.012, back);
    b.triangle(root, tip, trailing);
    b.triangle(root, trailing, notch);
  }
  // Dorsal fin.
  const dz = finAt * length;
  const d0 = b.vertex(0, girth * 0.78, dz + length * 0.06, back);
  const d1 = b.vertex(0, girth * (0.78 + finHeight), dz - length * 0.035, back);
  const d2 = b.vertex(0, girth * 0.76, dz - length * 0.05, back);
  b.triangle(d0, d1, d2);
  // Pectoral fins, swept back and down.
  const pz = 0.2 * length;
  for (const side of [1, -1]) {
    const rootFront = b.vertex(side * girth * 0.82, -girth * 0.34, pz + length * 0.035, belly);
    const rootBack = b.vertex(side * girth * 0.82, -girth * 0.4, pz - length * 0.03, belly);
    const tip = b.vertex(
      side * (girth * 0.82 + length * pectoral * 0.62),
      -girth * 0.5 - length * pectoral * 0.3,
      pz - length * pectoral * 0.72,
      belly,
    );
    const mid = b.vertex(
      side * (girth * 0.82 + length * pectoral * 0.4),
      -girth * 0.4 - length * pectoral * 0.16,
      pz - length * pectoral * 0.3 + length * 0.03,
      belly,
    );
    b.triangle(rootFront, mid, rootBack);
    b.triangle(mid, tip, rootBack);
  }
  return b.build();
}

const WHALE_LENGTH = 17;
const WHALE_GIRTH = 2.15;
const WHALE_CYCLE_SEC = 17;

interface WhalePose {
  y: number;
  pitch: number;
  roll: number;
  /** Progress of the blow, or -1 when there is none. */
  blow: number;
  /** Progress of white water where the body leaves the sea, or -1. */
  wash: number;
  /** Progress of the landing splash, or -1. */
  splash: number;
}

const easeOut = (t: number): number => 1 - (1 - t) * (1 - t);
const ramp = (lo: number, hi: number, t: number): number => Math.min(1, Math.max(0, (t - lo) / (hi - lo)));

/**
 * What the whale is doing `ageSec` into its visit: every seventeen seconds it
 * rolls at the surface and blows; every third roll ends with the flukes raised
 * for a deep dive; and a whale that breaches does so on its third surfacing.
 * Heights are of the body's centre above the sea; pitch is nose-down positive.
 */
function whalePose(ageSec: number, breaches: boolean, out: WhalePose): WhalePose {
  const cycle = Math.floor(ageSec / WHALE_CYCLE_SEC);
  const u = (ageSec - cycle * WHALE_CYCLE_SEC) / WHALE_CYCLE_SEC;
  out.y = -9;
  out.pitch = 0;
  out.roll = 0;
  out.blow = -1;
  out.wash = -1;
  out.splash = -1;
  if (breaches && cycle === 2) {
    const b = u / 0.36;
    if (b < 0.3) {
      // Driving up out of the water, nearly vertical.
      out.y = -8 + 13 * easeOut(b / 0.3);
      out.pitch = -1.25;
    } else if (b < 0.5) {
      // Hanging at the top, starting to twist onto its side.
      const k = (b - 0.3) / 0.2;
      out.y = 5 + 0.6 * Math.sin(Math.PI * k);
      out.pitch = -1.25 + 0.45 * k;
      out.roll = 0.9 * k;
    } else if (b < 0.72) {
      const k = (b - 0.5) / 0.22;
      out.y = 5 - 6.5 * k * k;
      out.pitch = -0.8 + 0.7 * k;
      out.roll = 0.9 + 0.6 * k;
    } else if (b < 1) {
      const k = (b - 0.72) / 0.28;
      out.y = -1.5 - 7 * k;
      out.pitch = -0.1;
      out.roll = 1.5;
    }
    if (b > 0.03 && b < 0.5) out.wash = ramp(0.03, 0.5, b);
    if (b > 0.64 && b < 1.5) out.splash = ramp(0.64, 1.5, b);
    return out;
  }
  if (u < 0.42) {
    // The roll: only the top of the back and the dorsal fin break the surface.
    const a = u / 0.42;
    const dive = cycle % 3 === 1 ? ramp(0.55, 0.85, a) : 0;
    out.y = -3.6 + 2.5 * Math.sin(Math.PI * a) - dive * 1.2 - ramp(0.86, 1, a) * 5 * (dive > 0 ? 1 : 0);
    out.pitch = -0.22 + 0.5 * a + dive * 0.78;
    if (a > 0.08 && a < 0.62) out.blow = ramp(0.08, 0.62, a);
  }
  return out;
}

function buildShip(): THREE.BufferGeometry {
  const b = new PropMeshBuilder();
  b.box(0, 3.4, 0, 9, 6.8, 70, SHIP_HULL, 1.1, 1.04);
  b.box(0, 12.5, -25, 8.4, 11.5, 7, SHIP_HOUSE);
  b.box(0, 19.6, -25, 1.2, 3.4, 1.2, SHIP_HULL);
  for (let i = 0; i < 7; i++) {
    const tall = 4.4 + ((i * 7) % 3) * 1.5;
    b.box(0, 6.8 + tall / 2, -15 + i * 7, 7.8, tall, 6.2, SHIP_CARGO[i % SHIP_CARGO.length]!);
  }
  return b.build();
}

export function buildSeaLife(qualityTier: "low" | "high" = "high"): SeaLifeAssembly {
  const group = new THREE.Group();
  group.name = "SeaLife";
  const uniforms = createPropLightUniforms();
  const material = createPropMaterial(uniforms);

  const wetMaterial = createPropMaterial(uniforms, { wet: true });
  const whaleGeo = buildCetacean(WHALE_LENGTH, WHALE_GIRTH, WHALE_BACK, WHALE_BELLY, -0.16, 0.34, 0.3);
  const whale = new THREE.Mesh(whaleGeo, wetMaterial);
  whale.rotation.order = "YXZ";
  whale.visible = false;
  const pose: WhalePose = { y: 0, pitch: 0, roll: 0, blow: -1, wash: -1, splash: -1 };

  const dolphinGeo = buildCetacean(4.4, 0.6, DOLPHIN_BACK, DOLPHIN_BELLY, 0.0, 1.15, 0.16);
  const dolphinCount = qualityTier === "high" ? 5 : 3;
  const dolphins: THREE.Mesh[] = [];
  for (let i = 0; i < dolphinCount; i++) {
    const dolphin = new THREE.Mesh(dolphinGeo, wetMaterial);
    dolphin.rotation.order = "YXZ";
    dolphin.visible = false;
    dolphins.push(dolphin);
    group.add(dolphin);
  }

  const shipGeo = buildShip();
  const ship = new THREE.Mesh(shipGeo, material);
  ship.visible = false;

  const spray = new SpriteField(56, "puff");
  const lights = new SpriteField(10, "glow");
  group.add(whale, ship, spray.points, lights.points);

  const update = (elapsedSec: number, seascape: SeascapeState): void => {
    updatePropLight(uniforms, elapsedSec, seascape);
    const seaY = OCEAN_BASE_Y + seascape.tideOffsetUnits;
    const light = Math.max(seascape.daylightFactor, seascape.goldenHourFactor, seascape.twilightFactor * 0.6);
    const life = seaLifeAt(seascape.worldMs, light);
    const white = 0.5 + 0.5 * light;
    const mist = (1 - seascape.fogAmount * 0.8) * 0.75;
    spray.begin();
    lights.begin();

    // --- Whale: roll at the surface with a blow, a deep dive, sometimes a breach ---
    const w = life.whale;
    whale.visible = w !== null;
    if (w) {
      whalePose(w.ageSec, w.breaches, pose);
      const travel = w.ageSec * WHALE_SPEED;
      const hx = Math.sin(w.heading);
      const hz = Math.cos(w.heading);
      const x = w.x + hx * travel;
      const z = w.z + hz * travel;
      whale.position.set(x, seaY + pose.y, z);
      // A breaching whale twists its back toward the desk and lands on its side.
      whale.rotation.set(pose.pitch, w.heading, pose.roll * (hx >= 0 ? 1 : -1));
      whale.visible = pose.y > -8.5;

      if (pose.blow >= 0) {
        // The blow: a bushy column that shoots up, then hangs and drifts downwind.
        const k = pose.blow;
        const rise = Math.min(1, k * 4.5);
        const fade = Math.pow(1 - k, 0.8);
        const bx = x + hx * WHALE_LENGTH * 0.3;
        const bz = z + hz * WHALE_LENGTH * 0.3;
        for (let i = 0; i < 8; i++) {
          const h = (i / 7) * 8.2 * rise;
          const drift = h * 0.32 * k + k * 2.2;
          spray.add(
            bx + seascape.windDirXZ[0] * drift,
            seaY + 1.2 + h,
            bz + seascape.windDirXZ[1] * drift,
            2.0 + i * 0.62 + k * 3.2,
            white, white, white,
            fade * mist * 0.9,
          );
        }
      }
      if (pose.wash >= 0) {
        // White water sheeting off the body as it leaves the sea.
        const k = pose.wash;
        // Where the body crosses the surface: back along the heading from its centre.
        const back = pose.y / Math.max(0.25, Math.tan(-pose.pitch));
        const wx = x - hx * back;
        const wz = z - hz * back;
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2 + 0.4;
          spray.add(
            wx + Math.cos(a) * (2.2 + k * 2.4),
            seaY + 0.7 + 1.6 * Math.sin(k * Math.PI) * (0.4 + 0.6 * ((i * 5) % 3) * 0.5),
            wz + Math.sin(a) * (2.2 + k * 2.4),
            3.4 + k * 1.6,
            white, white, white,
            (1 - k * 0.5) * mist * 0.95,
          );
        }
      }
      if (pose.splash >= 0) {
        // The landing: a crown of spray thrown outward and a column up the middle.
        const k = pose.splash;
        const sx = x + hx * 4.5;
        const sz = z + hz * 4.5;
        const fade = Math.pow(1 - k, 1.25) * mist;
        const lift = Math.sin(Math.PI * Math.min(1, k * 1.5));
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2;
          const reach = 3 + k * (8 + 4 * ((i * 7) % 5) * 0.25);
          spray.add(
            sx + Math.cos(a) * reach,
            seaY + 0.9 + lift * (2.5 + 4.5 * ((i * 3) % 4) * 0.33),
            sz + Math.sin(a) * reach,
            4.2 + k * 7.5,
            white, white, white,
            fade * 0.95,
          );
        }
        for (let i = 0; i < 5; i++) {
          spray.add(sx, seaY + 1.5 + lift * (2 + i * 2.6), sz, 5 + k * 6 - i * 0.5, white, white, white, fade);
        }
      }
    }

    // --- Dolphins: a pod leaping in turn along its line -----------------------
    const pod = life.dolphins;
    for (let i = 0; i < dolphins.length; i++) {
      const dolphin = dolphins[i]!;
      const active = pod !== null && i < pod.count;
      dolphin.visible = active;
      if (!active || !pod) continue;
      const p = pod.ageSec / pod.durationSec;
      const dx = pod.toX - pod.fromX;
      const dz = pod.toZ - pod.fromZ;
      const len = Math.hypot(dx, dz) || 1;
      const lag = (i % 2 === 0 ? 1 : -1) * Math.ceil(i / 2);
      const along = p + lag * 0.02;
      const x = pod.fromX + dx * along + (-dz / len) * lag * 2.4;
      const z = pod.fromZ + dz * along + (dx / len) * lag * 2.4;
      const u = (pod.ageSec / 3.1 + i * 0.37) % 1;
      const airborne = u < 0.4;
      const a = u / 0.4;
      dolphin.position.set(x, seaY + (airborne ? -0.6 + 3.0 * Math.sin(Math.PI * a) : -2.8), z);
      dolphin.rotation.y = Math.atan2(dx, dz);
      dolphin.rotation.x = airborne ? -0.95 * Math.cos(Math.PI * a) : 0;
      if (airborne && (a < 0.16 || a > 0.84)) {
        spray.add(x, seaY + 0.6, z, 3.4, white, white, white, mist * 0.75);
      }
    }

    // --- A ship on the horizon ---------------------------------------------------
    const passage = life.ship;
    ship.visible = passage !== null;
    if (passage) {
      const x = passage.fromX + (passage.toX - passage.fromX) * passage.progress;
      ship.position.set(x, seaY - 1.2, passage.z);
      const heading = passage.toX > passage.fromX ? Math.PI / 2 : -Math.PI / 2;
      ship.rotation.y = heading;
      const night = seascape.nightFactor;
      const bow = Math.sign(passage.toX - passage.fromX);
      lights.add(x - bow * 25, seaY + 21, passage.z, 2.4, 1, 0.95, 0.85, night * 1.2);
      lights.add(x + bow * 30, seaY + 12, passage.z, 2.0, 1, 0.95, 0.85, night);
      for (let i = 0; i < 5; i++) {
        lights.add(x - bow * (20 - i * 9), seaY + 8.5, passage.z, 1.6, 1, 0.7, 0.36, night * 0.7);
      }
    }
    spray.end();
    lights.end();
  };

  const dispose = (): void => {
    whaleGeo.dispose();
    dolphinGeo.dispose();
    shipGeo.dispose();
    material.dispose();
    wetMaterial.dispose();
    spray.dispose();
    lights.dispose();
  };

  return { group, update, dispose };
}
