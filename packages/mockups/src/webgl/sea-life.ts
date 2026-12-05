/**
 * Things that pass through: a whale that surfaces, blows and sometimes
 * breaches out in the open water, dolphins that cross in a leaping pod, and a
 * ship working along the horizon. When each appears is decided by `seaLifeAt`
 * in habitat.ts from the island's clock.
 */
import * as THREE from "three";
import { seaLifeAt } from "./habitat.js";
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
const WHALE_BACK: Rgb = [0.07, 0.085, 0.11];
const WHALE_BELLY: Rgb = [0.34, 0.36, 0.38];
const DOLPHIN_BACK: Rgb = [0.2, 0.25, 0.31];
const DOLPHIN_BELLY: Rgb = [0.62, 0.66, 0.7];
const SHIP_HULL: Rgb = [0.1, 0.12, 0.17];
const SHIP_HOUSE: Rgb = [0.78, 0.78, 0.76];
const SHIP_CARGO: ReadonlyArray<Rgb> = [
  [0.55, 0.2, 0.14],
  [0.16, 0.32, 0.46],
  [0.62, 0.5, 0.2],
  [0.22, 0.4, 0.3],
];

/** A spindle along +Z with a dorsal fin and tail flukes: whale or dolphin. */
function buildCetacean(length: number, girth: number, back: Rgb, belly: Rgb, finAt: number): THREE.BufferGeometry {
  const b = new PropMeshBuilder();
  const rings = 9;
  const around = 8;
  const ids: number[][] = [];
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const z = (t - 0.45) * length;
    const radius = girth * Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.92 + 0.06)), 0.7);
    const row: number[] = [];
    for (let a = 0; a < around; a++) {
      const ang = (a / around) * Math.PI * 2;
      const y = Math.cos(ang) * radius * 0.88;
      row.push(b.vertex(Math.sin(ang) * radius, y, z, y < -radius * 0.3 ? belly : back));
    }
    ids.push(row);
  }
  for (let r = 0; r < rings; r++) {
    for (let a = 0; a < around; a++) {
      const n = (a + 1) % around;
      b.quad(ids[r]![a]!, ids[r]![n]!, ids[r + 1]![n]!, ids[r + 1]![a]!);
    }
  }
  const tailZ = -0.45 * length;
  const f0 = b.vertex(0, 0, tailZ + length * 0.06, back);
  const f1 = b.vertex(girth * 1.9, 0.05, tailZ - length * 0.1, back);
  const f2 = b.vertex(0, 0, tailZ - length * 0.03, back);
  const f3 = b.vertex(-girth * 1.9, 0.05, tailZ - length * 0.1, back);
  b.triangle(f0, f1, f2);
  b.triangle(f0, f2, f3);
  const d0 = b.vertex(0, girth * 0.8, finAt * length + length * 0.07, back);
  const d1 = b.vertex(0, girth * 1.45, finAt * length - length * 0.03, back);
  const d2 = b.vertex(0, girth * 0.8, finAt * length - length * 0.06, back);
  b.triangle(d0, d1, d2);
  return b.build();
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

  const whaleGeo = buildCetacean(17, 2.1, WHALE_BACK, WHALE_BELLY, -0.12);
  const whale = new THREE.Mesh(whaleGeo, material);
  whale.rotation.order = "YXZ";
  whale.visible = false;

  const dolphinGeo = buildCetacean(3.3, 0.48, DOLPHIN_BACK, DOLPHIN_BELLY, 0.02);
  const dolphinCount = qualityTier === "high" ? 5 : 3;
  const dolphins: THREE.Mesh[] = [];
  for (let i = 0; i < dolphinCount; i++) {
    const dolphin = new THREE.Mesh(dolphinGeo, material);
    dolphin.rotation.order = "YXZ";
    dolphin.visible = false;
    dolphins.push(dolphin);
    group.add(dolphin);
  }

  const shipGeo = buildShip();
  const ship = new THREE.Mesh(shipGeo, material);
  ship.visible = false;

  const spray = new SpriteField(36, "puff");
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

    // --- Whale: roll at the surface with a blow, then a deep dive, flukes up ---
    const w = life.whale;
    whale.visible = w !== null;
    if (w) {
      const period = 17;
      const cycle = Math.floor(w.ageSec / period);
      const u = (w.ageSec - cycle * period) / period;
      const travel = w.ageSec * 0.55;
      const hx = Math.sin(w.heading);
      const hz = Math.cos(w.heading);
      const x = w.x + hx * travel;
      const z = w.z + hz * travel;
      const breach = w.breaches && cycle === 2;
      let y = -7;
      let pitch = 0;
      if (breach && u < 0.24) {
        // Two thirds of the animal clear of the water, then it falls on its side.
        const b = u / 0.24;
        y = -6 + 12.5 * Math.sin(Math.PI * Math.min(1, b * 1.05));
        pitch = -1.15 + 1.9 * b;
        whale.rotation.z = b * 1.3;
        if (b > 0.72) {
          const s = (b - 0.72) / 0.28;
          for (let i = 0; i < 12; i++) {
            const a = (i / 12) * Math.PI * 2;
            spray.add(x + Math.cos(a) * s * 9, seaY + 0.8 + Math.sin(s * Math.PI) * 5 * (0.5 + 0.5 * Math.sin(i * 2.3)), z + Math.sin(a) * s * 9, 3 + s * 5, white, white, white, (1 - s) * mist);
          }
        }
      } else if (u < 0.36) {
        const a = u / 0.36;
        const dive = cycle % 3 === 1;
        y = -2.3 + 3.1 * Math.sin(Math.PI * a);
        pitch = -0.3 + 0.75 * a + (dive ? Math.max(0, a - 0.55) * 2.4 : 0);
        whale.rotation.z = 0;
        if (a < 0.5) {
          // The blow: a tall bushy column that hangs and drifts downwind.
          const k = a / 0.5;
          for (let i = 0; i < 6; i++) {
            const h = (i / 6) * (2.5 + 6.5 * Math.min(1, k * 2.2));
            spray.add(
              x + hx * 4 + seascape.windDirXZ[0] * h * 0.25 * k,
              seaY + 1.4 + h,
              z + hz * 4 + seascape.windDirXZ[1] * h * 0.25 * k,
              1.6 + i * 0.55 + k * 2,
              white, white, white,
              (1 - k) * mist * 0.85,
            );
          }
        }
      }
      whale.position.set(x, seaY + y, z);
      whale.rotation.y = w.heading;
      whale.rotation.x = pitch;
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
      dolphin.position.set(x, seaY + (airborne ? -0.5 + 2.5 * Math.sin(Math.PI * a) : -2.5), z);
      dolphin.rotation.y = Math.atan2(dx, dz);
      dolphin.rotation.x = airborne ? -0.95 * Math.cos(Math.PI * a) : 0;
      if (airborne && (a < 0.16 || a > 0.84)) {
        spray.add(x, seaY + 0.5, z, 2.2, white, white, white, mist * 0.6);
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
    spray.dispose();
    lights.dispose();
  };

  return { group, update, dispose };
}
