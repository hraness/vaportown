/**
 * Builds what Vapor Town is made of from its plan: the streets and their
 * retaining walls, the stairs, the square, the quay and jetties, every
 * building, the lamps, stalls, benches and fields. All of it that never moves
 * becomes one mesh; windows are a second, so each household's light can be
 * switched on its own.
 */
import * as THREE from "three";
import { PropMeshBuilder } from "./prop-lighting.js";
import type { TownBuilding, TownPlan } from "./village-plan.js";
import { TOWN_V } from "./village-site.js";

type Rgb = readonly [number, number, number];

const WALLS: readonly Rgb[] = [
  [0.3, 0.28, 0.24],
  [0.29, 0.2, 0.09],
  [0.24, 0.1, 0.065],
  [0.18, 0.215, 0.25],
  [0.29, 0.165, 0.135],
  [0.27, 0.24, 0.155],
  [0.2, 0.25, 0.195],
  [0.31, 0.295, 0.275],
];
const ROOFS: readonly Rgb[] = [
  [0.185, 0.078, 0.048],
  [0.145, 0.062, 0.042],
  [0.07, 0.075, 0.085],
  [0.2, 0.095, 0.055],
];
const DOORS: readonly Rgb[] = [
  [0.045, 0.085, 0.115],
  [0.1, 0.045, 0.03],
  [0.055, 0.1, 0.065],
  [0.115, 0.095, 0.04],
];
const STONE: Rgb = [0.215, 0.195, 0.16];
const STONE_DARK: Rgb = [0.125, 0.115, 0.1];
const WEED: Rgb = [0.055, 0.075, 0.05];
const COBBLE: Rgb = [0.165, 0.155, 0.14];
const PAVING: Rgb = [0.205, 0.19, 0.165];
const TIMBER: Rgb = [0.14, 0.09, 0.052];
const PLANK: Rgb = [0.235, 0.175, 0.105];
const IRON: Rgb = [0.03, 0.032, 0.036];
const CYPRESS: Rgb = [0.03, 0.062, 0.036];
const LEAF: Rgb = [0.075, 0.15, 0.055];
const CANVAS: Rgb = [0.3, 0.27, 0.2];
const CROPS: readonly Rgb[] = [
  [0.1, 0.17, 0.055],
  [0.27, 0.225, 0.08],
  [0.075, 0.13, 0.06],
];
export const SAIL_TAN: Rgb = [0.225, 0.085, 0.05];

/** A local frame: a position and a turn about the vertical. */
export interface Frame {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly cos: number;
  readonly sin: number;
  /** Vertical stretch: buildings stand taller than they are wide, as harbour towns do. */
  readonly sy: number;
}

/** How much taller buildings are drawn than their plan dimensions. */
export const BUILDING_RISE = 1.25;

export function frameAt(x: number, y: number, z: number, facing: number, sy = 1): Frame {
  return { x, y, z, cos: Math.cos(facing), sin: Math.sin(facing), sy };
}

export function toWorld(f: Frame, lx: number, ly: number, lz: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(f.x + lx * f.cos + lz * f.sin, f.y + ly * f.sy, f.z - lx * f.sin + lz * f.cos);
}

/** A box in a frame; like PropMeshBuilder.box, it can taper toward its top. */
export function obox(
  b: PropMeshBuilder,
  f: Frame,
  cx: number,
  cy: number,
  cz: number,
  sx: number,
  sy: number,
  sz: number,
  color: Rgb,
  topX = 1,
  topZ = 1,
): void {
  const hx = sx / 2;
  const hy = sy / 2;
  const hz = sz / 2;
  const faces: ReadonlyArray<readonly [number, number, number][]> = [
    [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
    [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
    [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
    [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
    [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
    [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
  ];
  for (const face of faces) {
    const ids = face.map(([dx, dy, dz]) => {
      const lx = cx + dx! * hx * (dy! > 0 ? topX : 1);
      const ly = cy + dy! * hy;
      const lz = cz + dz! * hz * (dy! > 0 ? topZ : 1);
      return b.vertex(f.x + lx * f.cos + lz * f.sin, f.y + ly * f.sy, f.z - lx * f.sin + lz * f.cos, color);
    });
    b.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
  }
}

function shade(color: Rgb, k: number): Rgb {
  return [color[0] * k, color[1] * k, color[2] * k];
}

export interface TownWindow {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Building whose light this window shows. */
  readonly building: number;
}

export interface BuiltBuilding {
  readonly building: TownBuilding;
  /** Top of the chimney, where smoke starts; null when it has none. */
  readonly chimney: THREE.Vector3 | null;
  /** A lantern by the door (the tavern's), or null. */
  readonly lantern: THREE.Vector3 | null;
}

class WindowBuilder {
  readonly positions: number[] = [];
  readonly house: number[] = [];
  readonly indices: number[] = [];
  readonly list: TownWindow[] = [];
  private readonly tmp = new THREE.Vector3();

  /** A window on a wall facing the frame's +z, centred at (lx, ly), standing just proud of lz. */
  add(f: Frame, building: number, lx: number, ly: number, lz: number, w: number, h: number): void {
    const base = this.positions.length / 3;
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ] as const) {
      toWorld(f, lx + (dx * w) / 2, ly + (dy * h) / 2, lz + 0.07, this.tmp);
      this.positions.push(this.tmp.x, this.tmp.y, this.tmp.z);
      this.house.push(building);
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    toWorld(f, lx, ly, lz + 0.2, this.tmp);
    this.list.push({ x: this.tmp.x, y: this.tmp.y, z: this.tmp.z, building });
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("aHouse", new THREE.Float32BufferAttribute(this.house, 1));
    geometry.setIndex(this.indices);
    return geometry;
  }
}

/** One building, finished. Returns where its smoke and lantern go. */
function raiseBuilding(
  b: PropMeshBuilder,
  windows: WindowBuilder,
  building: TownBuilding,
): BuiltBuilding {
  const f = frameAt(building.x, building.y, building.z, building.facing, BUILDING_RISE);
  const w = building.width;
  const d = building.depth;
  const wall = WALLS[(building.tint * 3 + building.tier) % WALLS.length]!;
  const roof = ROOFS[(building.tint * 5 + 1) % ROOFS.length]!;
  const door = DOORS[building.tint % DOORS.length]!;
  const shutter = DOORS[(building.tint + 2) % DOORS.length]!;
  const id = building.id;
  let chimney: THREE.Vector3 | null = null;
  let lantern: THREE.Vector3 | null = null;
  const height = building.floors >= 2 ? 6.2 : 3.5;
  // Every building stands on stone that reaches down the slope in front of it.
  const footing = (): void => obox(b, f, 0, -2.4, -d / 2, w + 0.3, 4.8, d + 0.3, STONE);
  const shuttered = (lx: number, ly: number, ww = 0.95, hh = 1.2): void => {
    windows.add(f, id, lx, ly, 0, ww, hh);
    obox(b, f, lx - ww / 2 - 0.17, ly, 0.04, 0.26, hh + 0.06, 0.07, shutter);
    obox(b, f, lx + ww / 2 + 0.17, ly, 0.04, 0.26, hh + 0.06, 0.07, shutter);
    obox(b, f, lx, ly - hh / 2 - 0.07, 0.07, ww + 0.2, 0.09, 0.16, STONE);
  };
  const doorway = (lx: number, ww = 1.05, hh = 2.1): void => {
    obox(b, f, lx, hh / 2, 0.04, ww, hh, 0.1, door);
    obox(b, f, lx, 0.07, 0.42, ww + 0.5, 0.14, 0.7, STONE);
  };
  const gabled = (h: number, rise: number, alongStreet: boolean): void => {
    if (alongStreet) {
      obox(b, f, 0, h + rise / 2, -d / 2, w + 0.7, rise, d + 0.9, roof, 1, 0.05);
    } else {
      obox(b, f, 0, h + rise / 2, -d / 2, w + 0.5, rise, d + 0.7, roof, 0.05, 1);
      // The gable wall under the roof's edge, facing the street.
      obox(b, f, 0, h + rise / 2 - 0.05, -0.02, w - 0.1, rise - 0.1, 0.12, wall, 0.06, 1);
    }
  };
  const stack = (lx: number, lz: number, h: number, size = 0.7): void => {
    obox(b, f, lx, h / 2 + height, lz, size, h, size, STONE_DARK);
    obox(b, f, lx, h + height + 0.08, lz, size + 0.2, 0.16, size + 0.2, STONE);
    chimney = toWorld(f, lx, height + h + 0.3, lz, new THREE.Vector3());
  };

  switch (building.kind) {
    case "house": {
      footing();
      obox(b, f, 0, height / 2, -d / 2, w, height, d, wall);
      gabled(height, 2.3, building.tint % 3 !== 2);
      stack(w * 0.28, -d * 0.62, 3.1);
      doorway(-w * 0.24);
      shuttered(w * 0.2, 1.8);
      if (building.floors >= 2) {
        shuttered(-w * 0.24, 4.7);
        shuttered(w * 0.2, 4.7);
        // A balcony or a window box, by turns.
        if (building.tint % 2 === 0) obox(b, f, w * 0.2, 3.95, 0.3, 1.5, 0.12, 0.6, TIMBER);
        else obox(b, f, w * 0.2, 4.02, 0.14, 1.1, 0.2, 0.22, LEAF);
      }
      break;
    }
    case "tavern": {
      footing();
      obox(b, f, 0, height / 2, -d / 2, w, height, d, wall);
      gabled(height, 2.6, true);
      stack(-w * 0.34, -d * 0.6, 3.4, 0.9);
      doorway(0, 1.4, 2.3);
      for (const lx of [-3, 3]) shuttered(lx, 1.8, 1.3, 1.3);
      for (const lx of [-3, 0, 3]) shuttered(lx, 4.7);
      // The sign and its lantern.
      obox(b, f, -1.5, 3.45, 0.55, 0.08, 0.08, 1.1, IRON);
      obox(b, f, -1.5, 2.95, 0.95, 0.9, 0.7, 0.08, [0.23, 0.16, 0.05]);
      obox(b, f, 1.25, 2.7, 0.35, 0.3, 0.42, 0.3, IRON);
      lantern = toWorld(f, 1.25, 2.7, 0.5, new THREE.Vector3());
      // Two tables outside.
      for (const lx of [-2.7, 2.9]) {
        obox(b, f, lx, 0.78, 1.55, 1.3, 0.1, 0.8, PLANK);
        obox(b, f, lx, 0.38, 1.55, 0.14, 0.76, 0.14, TIMBER);
      }
      break;
    }
    case "bakery": {
      footing();
      obox(b, f, 0, height / 2, -d / 2, w, height, d, wall);
      gabled(height, 2.4, true);
      stack(w * 0.3, -d * 0.55, 4.2, 1.15);
      doorway(-1.6, 1.15);
      windows.add(f, id, 1.2, 1.7, 0, 2.2, 1.4);
      obox(b, f, 1.2, 2.75, 0.55, 2.8, 0.1, 1.1, CANVAS);
      obox(b, f, 1.2, 0.92, 0.2, 2.4, 0.12, 0.4, PLANK);
      shuttered(-1.6, 4.7);
      shuttered(1.5, 4.7);
      break;
    }
    case "shop": {
      footing();
      obox(b, f, 0, height / 2, -d / 2, w, height, d, wall);
      gabled(height, 2.3, false);
      stack(-w * 0.3, -d * 0.6, 3.0);
      doorway(0, 1.15);
      for (const lx of [-2.1, 2.1]) windows.add(f, id, lx, 1.7, 0, 1.7, 1.5);
      // A striped awning over the shop front.
      for (let k = 0; k < 6; k++) {
        obox(b, f, -2.75 + k * 1.1, 2.85, 0.6, 1.1, 0.09, 1.2, k % 2 ? CANVAS : [0.22, 0.07, 0.05]);
      }
      shuttered(-1.7, 4.7);
      shuttered(1.7, 4.7);
      break;
    }
    case "school": {
      footing();
      obox(b, f, 0, 2, -d / 2, w, 4, d, wall);
      obox(b, f, 0, 4 + 1.2, -d / 2, w + 0.7, 2.4, d + 0.9, roof, 1, 0.05);
      doorway(0, 1.3, 2.3);
      for (const lx of [-3.1, -1.7, 1.7, 3.1]) windows.add(f, id, lx, 2.1, 0, 1.0, 1.8);
      // A bell-cote on the ridge.
      obox(b, f, 0, 7.0, -d / 2, 0.9, 1.3, 0.9, wall);
      obox(b, f, 0, 7.95, -d / 2, 1.3, 0.7, 1.3, roof, 0.05, 0.05);
      break;
    }
    case "chapel": {
      obox(b, f, 0, -2.4, -d / 2, w + 0.4, 4.8, d + 0.4, STONE);
      obox(b, f, 0, 2.8, -d / 2 - 1.2, w, 5.6, d - 2.4, wall);
      obox(b, f, 0, 5.6 + 1.7, -d / 2 - 1.2, w + 0.6, 3.4, d - 1.9, roof, 0.05, 1);
      // The tower stands at the street, the door in its foot.
      obox(b, f, 0, 6.5, -1.5, 3.2, 13, 3.2, wall);
      obox(b, f, 0, 13.25, -1.5, 3.6, 0.5, 3.6, STONE);
      obox(b, f, 0, 15.6, -1.5, 3.4, 4.2, 3.4, roof, 0.04, 0.04);
      obox(b, f, 0, 18.4, -1.5, 0.1, 1.5, 0.1, IRON);
      obox(b, f, 0, 18.7, -1.5, 0.7, 0.1, 0.1, IRON);
      obox(b, f, 0, 11.4, 0.12, 1.2, 1.9, 0.1, IRON);
      doorway(0, 1.5, 2.6);
      windows.add(f, id, 0, 6.2, 0.1, 1.2, 1.2);
      break;
    }
    case "workshop": {
      footing();
      obox(b, f, 0, 1.9, -d / 2, w, 3.8, d, shade(PLANK, 0.8));
      obox(b, f, 0, 3.8 + 0.9, -d / 2, w + 0.8, 1.8, d + 1.0, roof, 1, 0.05);
      obox(b, f, -1.6, 1.3, 0.04, 2.6, 2.6, 0.1, TIMBER);
      windows.add(f, id, 2.2, 2.0, 0, 1.4, 1.1);
      // Timber stacked outside, and a sawhorse.
      for (let k = 0; k < 4; k++) obox(b, f, 2.6, 0.2 + k * 0.26, 0.9, 2.6 - k * 0.3, 0.24, 0.5, PLANK);
      obox(b, f, -0.2, 0.75, 1.3, 1.5, 0.1, 0.3, TIMBER);
      break;
    }
    case "boatshed": {
      footing();
      obox(b, f, 0, 2.0, -d / 2, w, 4, d, shade(PLANK, 0.72));
      obox(b, f, 0, 4 + 1.0, -d / 2, w + 0.6, 2.0, d + 0.8, shade(roof, 0.8), 1, 0.05);
      obox(b, f, 0, 1.6, 0.04, 4.4, 3.2, 0.1, TIMBER);
      windows.add(f, id, 3.1, 2.3, 0, 0.9, 0.9);
      break;
    }
    case "netloft": {
      footing();
      obox(b, f, 0, 3.6, -d / 2, w, 7.2, d, shade(PLANK, 0.66));
      obox(b, f, 0, 7.2 + 1.1, -d / 2, w + 0.5, 2.2, d + 0.7, roof, 0.05, 1);
      obox(b, f, 0, 7.2 + 1.05, -0.02, w - 0.1, 2.1, 0.12, shade(PLANK, 0.66), 0.06, 1);
      doorway(-1.2, 1.2);
      windows.add(f, id, 1.2, 1.9, 0, 0.9, 1.1);
      windows.add(f, id, 0, 5.2, 0, 1.3, 1.5);
      obox(b, f, 0, 7.5, 0.6, 0.1, 0.1, 1.3, TIMBER);
      break;
    }
    case "mill": {
      obox(b, f, 0, -2.2, -d / 2, w + 0.6, 4.4, d + 0.6, STONE);
      obox(b, f, 0, 5.0, -d / 2, w - 0.4, 10, d - 0.4, WALLS[7]!, 0.7, 0.7);
      obox(b, f, 0, 10.9, -d / 2, w - 1.2, 1.9, d - 1.2, STONE_DARK, 0.2, 0.2);
      doorway(0, 1.1);
      windows.add(f, id, 0, 5.2, -0.72, 0.8, 1.0);
      break;
    }
    case "fold": {
      // A dry-stone pen with a shelter at the back.
      for (const [lx, lz, sx, sz] of [
        [0, 0, w, 0.5],
        [0, -d, w, 0.5],
        [-w / 2, -d / 2, 0.5, d],
        [w / 2, -d / 2, 0.5, d],
      ] as const) {
        obox(b, f, lx, 0.2, lz, sx, 2.6, sz, STONE);
      }
      obox(b, f, 0, 2.2, -d + 1.2, w - 0.6, 0.2, 2.6, TIMBER);
      break;
    }
  }
  return { building, chimney, lantern };
}

/** A building still going up: stone footing, a timber frame and scaffolding. */
function raiseScaffold(b: PropMeshBuilder, building: TownBuilding): void {
  const f = frameAt(building.x, building.y, building.z, building.facing, BUILDING_RISE);
  const w = building.width;
  const d = building.depth;
  obox(b, f, 0, -2.4, -d / 2, w + 0.3, 4.8, d + 0.3, STONE);
  obox(b, f, 0, 0.8, -d / 2, w, 1.6, d, STONE);
  for (const lx of [-w / 2, 0, w / 2]) {
    for (const lz of [0, -d]) obox(b, f, lx, 3.3, lz, 0.2, 5.0, 0.2, PLANK);
  }
  for (const ly of [3.5, 5.7]) {
    obox(b, f, 0, ly, 0, w + 0.4, 0.18, 0.2, PLANK);
    obox(b, f, 0, ly, -d, w + 0.4, 0.18, 0.2, PLANK);
  }
  obox(b, f, 0, 3.6, 0.7, w + 1.2, 0.1, 1.0, PLANK);
  for (const lx of [-w / 2 - 0.5, w / 2 + 0.5]) obox(b, f, lx, 2.2, 1.1, 0.12, 4.4, 0.12, TIMBER);
  for (let k = 0; k < 3; k++) obox(b, f, -w / 2 - 1.4, 0.2 + k * 0.3, 0.6, 1.6, 0.26, 0.8, STONE);
}

/** The hull of a small fishing boat, bow toward +z, waterline at y = 0. */
export function buildBoatGeometry(hull: Rgb, trim: Rgb): THREE.BufferGeometry {
  const b = new PropMeshBuilder();
  const stations: ReadonlyArray<readonly [number, number, number]> = [
    [-3.1, 0.55, 0.62],
    [-2.4, 0.86, 0.5],
    [-1.0, 1.02, 0.42],
    [0.6, 1.0, 0.42],
    [2.0, 0.74, 0.5],
    [2.9, 0.34, 0.66],
    [3.4, 0.04, 0.84],
  ];
  const ring = (z: number, beam: number, sheer: number, color: Rgb): number[] => [
    b.vertex(-beam, sheer, z, color),
    b.vertex(-beam * 0.5, -0.36, z, color),
    b.vertex(beam * 0.5, -0.36, z, color),
    b.vertex(beam, sheer, z, color),
  ];
  for (let i = 0; i < stations.length - 1; i++) {
    const [z0, b0, s0] = stations[i]!;
    const [z1, b1, s1] = stations[i + 1]!;
    for (const part of [0, 1, 2]) {
      const color = part === 1 ? shade(hull, 0.6) : hull;
      const a = ring(z0, b0, s0, color);
      const c = ring(z1, b1, s1, color);
      b.quad(a[part]!, c[part]!, c[part + 1]!, a[part + 1]!);
    }
    // The inside, as a floor a little below the gunwale.
    const inside = shade(PLANK, 0.8);
    const a0 = b.vertex(-b0 * 0.92, s0 - 0.3, z0, inside);
    const a1 = b.vertex(b0 * 0.92, s0 - 0.3, z0, inside);
    const c0 = b.vertex(-b1 * 0.92, s1 - 0.3, z1, inside);
    const c1 = b.vertex(b1 * 0.92, s1 - 0.3, z1, inside);
    b.quad(a0, a1, c1, c0);
    // Gunwale.
    b.box(-(b0 + b1) / 2, (s0 + s1) / 2 + 0.03, (z0 + z1) / 2, 0.12, 0.1, z1 - z0, trim);
    b.box((b0 + b1) / 2, (s0 + s1) / 2 + 0.03, (z0 + z1) / 2, 0.12, 0.1, z1 - z0, trim);
  }
  const [zs, bs, ss] = stations[0]!;
  const t = ring(zs, bs, ss, hull);
  b.quad(t[3]!, t[2]!, t[1]!, t[0]!);
  b.box(0, 0.32, -0.6, 1.7, 0.08, 0.34, PLANK);
  b.box(0, 0.32, 1.1, 1.5, 0.08, 0.34, PLANK);
  b.box(0, 2.6, 0.75, 0.11, 5.0, 0.11, TIMBER);
  return b.build();
}

export interface BuiltTown {
  readonly staticGeometry: THREE.BufferGeometry;
  readonly windowGeometry: THREE.BufferGeometry;
  readonly windows: readonly TownWindow[];
  readonly buildings: readonly BuiltBuilding[];
  /** Geometry of each staged building, finished and under construction. */
  readonly staged: readonly {
    readonly stage: number;
    readonly finished: THREE.BufferGeometry;
    readonly scaffold: THREE.BufferGeometry;
  }[];
  /** Awnings that go up while someone is selling, with the place they belong to. */
  readonly awnings: readonly { readonly place: number; readonly geometry: THREE.BufferGeometry }[];
  /** The mill's sails, built around the origin, and where their hub is. */
  readonly sails: { readonly geometry: THREE.BufferGeometry; readonly hub: THREE.Vector3; readonly facing: number } | null;
  /** Lantern strings for festival nights, and where their lights hang. */
  readonly festoon: { readonly geometry: THREE.BufferGeometry; readonly lights: readonly THREE.Vector3[] };
  /** The head of every street lamp, in plan order. */
  readonly lampHeads: readonly THREE.Vector3[];
}

export function buildTown(plan: TownPlan, level: number): BuiltTown {
  const b = new PropMeshBuilder();
  const windows = new WindowBuilder();
  const flat = frameAt(0, 0, 0, 0);
  const node = (n: number): [number, number, number] => [
    plan.nodes[n * 3]!,
    plan.nodes[n * 3 + 1]!,
    plan.nodes[n * 3 + 2]!,
  ];
  // Facing of things that look out to sea: down the hill, toward the desk.
  const seaward = Math.atan2(-TOWN_V[0], -TOWN_V[1]);

  // ---- Streets, with a retaining wall and parapet on the downhill side ---------
  const openings = plan.stairs.flatMap((s) => [s.from, s.to]);
  for (const street of plan.streets) {
    const p = street.points;
    const count = p.length / 3;
    const edge = (i: number): { dx: number; dz: number } => {
      const a = Math.max(0, i - 1);
      const c = Math.min(count - 1, i + 1);
      let tx = p[c * 3]! - p[a * 3]!;
      let tz = p[c * 3 + 2]! - p[a * 3 + 2]!;
      const length = Math.hypot(tx, tz) || 1;
      tx /= length;
      tz /= length;
      let dx = tz;
      let dz = -tx;
      if (dx * TOWN_V[0] + dz * TOWN_V[1] > 0) {
        dx = -dx;
        dz = -dz;
      }
      return { dx, dz };
    };
    for (let i = 0; i < count - 1; i++) {
      const e0 = edge(i);
      const e1 = edge(i + 1);
      const hw = street.halfWidth;
      const x0 = p[i * 3]!;
      const y0 = p[i * 3 + 1]!;
      const z0 = p[i * 3 + 2]!;
      const x1 = p[i * 3 + 3]!;
      const y1 = p[i * 3 + 4]!;
      const z1 = p[i * 3 + 5]!;
      const tone = shade(COBBLE, 0.94 + ((i * 7) % 5) * 0.03);
      const up0 = b.vertex(x0 - e0.dx * hw, y0, z0 - e0.dz * hw, tone);
      const dn0 = b.vertex(x0 + e0.dx * hw, y0, z0 + e0.dz * hw, tone);
      const up1 = b.vertex(x1 - e1.dx * hw, y1, z1 - e1.dz * hw, tone);
      const dn1 = b.vertex(x1 + e1.dx * hw, y1, z1 + e1.dz * hw, tone);
      b.quad(up0, dn0, dn1, up1);
      // Retaining wall.
      const mx = (x0 + x1) / 2;
      const mz = (z0 + z1) / 2;
      const open = openings.some((o) => Math.hypot(o[0] - mx, o[2] - mz) < 2.4);
      const lip = open ? 0 : 0.62;
      const wallTone = shade(STONE, 0.9 + ((i * 3) % 4) * 0.04);
      const a = b.vertex(x0 + e0.dx * (hw + 0.28), y0 + lip, z0 + e0.dz * (hw + 0.28), wallTone);
      const c = b.vertex(x1 + e1.dx * (hw + 0.28), y1 + lip, z1 + e1.dz * (hw + 0.28), wallTone);
      const a2 = b.vertex(x0 + e0.dx * (hw + 0.34), y0 - 1.9, z0 + e0.dz * (hw + 0.34), wallTone);
      const c2 = b.vertex(x1 + e1.dx * (hw + 0.34), y1 - 1.9, z1 + e1.dz * (hw + 0.34), wallTone);
      b.quad(a, a2, c2, c);
      // The lower courses are older and darker, and lean out a little.
      const base = shade(STONE_DARK, 1.1 + ((i * 5) % 3) * 0.08);
      const a3 = b.vertex(x0 + e0.dx * (hw + 0.34), y0 - 1.9, z0 + e0.dz * (hw + 0.34), base);
      const c3 = b.vertex(x1 + e1.dx * (hw + 0.34), y1 - 1.9, z1 + e1.dz * (hw + 0.34), base);
      const a4 = b.vertex(x0 + e0.dx * (hw + 0.7), y0 - 5.6, z0 + e0.dz * (hw + 0.7), base);
      const c4 = b.vertex(x1 + e1.dx * (hw + 0.7), y1 - 5.6, z1 + e1.dz * (hw + 0.7), base);
      b.quad(a3, a4, c4, c3);
      if (i % 5 === 2 && !open) {
        const facing = Math.atan2(e0.dx, e0.dz);
        obox(b, frameAt(x0 + e0.dx * (hw + 0.5), y0, z0 + e0.dz * (hw + 0.5), facing), 0, -2.6, 0, 0.9, 5.4, 0.9, shade(STONE, 0.94), 1, 0.45);
      }
      if (lip > 0) {
        const cap = shade(STONE, 1.12);
        const t0 = b.vertex(x0 + e0.dx * (hw + 0.28), y0 + lip, z0 + e0.dz * (hw + 0.28), cap);
        const t1 = b.vertex(x1 + e1.dx * (hw + 0.28), y1 + lip, z1 + e1.dz * (hw + 0.28), cap);
        const i0 = b.vertex(x0 + e0.dx * hw, y0 + lip, z0 + e0.dz * hw, cap);
        const i1 = b.vertex(x1 + e1.dx * hw, y1 + lip, z1 + e1.dz * hw, cap);
        b.quad(i0, t0, t1, i1);
        const f0 = b.vertex(x0 + e0.dx * hw, y0, z0 + e0.dz * hw, wallTone);
        const f1 = b.vertex(x1 + e1.dx * hw, y1, z1 + e1.dz * hw, wallTone);
        const g0 = b.vertex(x0 + e0.dx * hw, y0 + lip, z0 + e0.dz * hw, wallTone);
        const g1 = b.vertex(x1 + e1.dx * hw, y1 + lip, z1 + e1.dz * hw, wallTone);
        b.quad(f0, g0, g1, f1);
      }
    }
  }

  // ---- Stairs ---------------------------------------------------------------------
  for (const stair of plan.stairs) {
    const dx = stair.to[0] - stair.from[0];
    const dz = stair.to[2] - stair.from[2];
    const run = Math.hypot(dx, dz) || 1;
    const rise = stair.to[1] - stair.from[1];
    const steps = Math.max(3, Math.ceil(Math.abs(rise) / 0.42));
    const facing = Math.atan2(dx, dz);
    for (let k = 0; k < steps; k++) {
      const t = (k + 0.5) / steps;
      const top = stair.from[1] + (rise * (k + 1)) / steps;
      const f = frameAt(stair.from[0] + dx * t, 0, stair.from[2] + dz * t, facing);
      obox(b, f, 0, top - 1.6, 0, 2.1, 3.2, run / steps + 0.06, shade(STONE, k % 2 ? 1.08 : 0.98));
    }
    for (const side of [-1.2, 1.2]) {
      const f = frameAt(stair.from[0] + dx / 2, (stair.from[1] + stair.to[1]) / 2, stair.from[2] + dz / 2, facing);
      obox(b, f, side, -1.2, 0, 0.3, Math.abs(rise) + 3.4, run, STONE_DARK);
    }
  }

  // ---- Square, quay, jetties --------------------------------------------------------
  for (const platform of plan.platforms) {
    const corners = platform.corners;
    const half = corners.length / 2;
    const color = platform.kind === "square" ? PAVING : platform.kind === "quay" ? STONE : PLANK;
    for (let i = 0; i < half - 1; i++) {
      const j = corners.length - 1 - i;
      const tone = shade(color, 0.95 + ((i * 5) % 4) * 0.035);
      const q = [corners[i]!, corners[i + 1]!, corners[j - 1]!, corners[j]!].map(([x, z]) =>
        b.vertex(x, platform.y, z, tone),
      );
      b.quad(q[0]!, q[1]!, q[2]!, q[3]!);
    }
    const wallColor = platform.kind === "jetty" ? TIMBER : shade(STONE, 0.86);
    for (let i = 0; i < corners.length; i++) {
      const [x0, z0] = corners[i]!;
      const [x1, z1] = corners[(i + 1) % corners.length]!;
      const drop = platform.kind === "jetty" ? 0.34 : platform.skirt;
      // Below the high-water mark a quay wall is dark with weed.
      const mark = platform.kind === "quay" ? Math.min(drop, platform.y - plan.seaY - 1.15) : drop;
      const q = [
        b.vertex(x0, platform.y, z0, wallColor),
        b.vertex(x0, platform.y - mark, z0, wallColor),
        b.vertex(x1, platform.y - mark, z1, wallColor),
        b.vertex(x1, platform.y, z1, wallColor),
      ];
      b.quad(q[0]!, q[1]!, q[2]!, q[3]!);
      if (mark < drop) {
        const w = [
          b.vertex(x0, platform.y - mark, z0, WEED),
          b.vertex(x0, platform.y - drop, z0, WEED),
          b.vertex(x1, platform.y - drop, z1, WEED),
          b.vertex(x1, platform.y - mark, z1, WEED),
        ];
        b.quad(w[0]!, w[1]!, w[2]!, w[3]!);
      }
    }
    if (platform.kind === "jetty") {
      // Piles down into the water, in pairs.
      const [a, c, e, g] = [corners[0]!, corners[1]!, corners[2]!, corners[3]!];
      for (let k = 0; k <= 5; k++) {
        const t = k / 5;
        for (const [p0, p1] of [
          [a, c],
          [g, e],
        ] as const) {
          obox(b, flat, p0[0] + (p1[0] - p0[0]) * t, platform.y - 2.6, p0[1] + (p1[1] - p0[1]) * t, 0.26, 5.6, 0.26, TIMBER);
        }
      }
    }
    if (platform.kind === "square") {
      // Vaulted stores under the square, their doors in its seaward wall.
      for (let i = 0; i < half - 1; i++) {
        const [x0, z0] = corners[i]!;
        const [x1, z1] = corners[i + 1]!;
        const length = Math.hypot(x1 - x0, z1 - z0);
        const bays = Math.max(1, Math.floor(length / 4.2));
        for (let k = 0; k < bays; k++) {
          const t = (k + 0.5) / bays;
          const f = frameAt(x0 + (x1 - x0) * t, platform.y, z0 + (z1 - z0) * t, seaward);
          obox(b, f, 0, -3.4, 0.03, 1.9, 2.5, 0.12, k % 3 === 1 ? DOORS[1]! : [0.035, 0.035, 0.04]);
          obox(b, f, 0, -1.95, 0.06, 2.3, 0.22, 0.2, shade(STONE, 1.15));
        }
      }
    }
    if (platform.kind === "quay") {
      // Bollards along the edge.
      for (let i = 0; i < half - 1; i++) {
        const [x0, z0] = corners[i]!;
        const [x1, z1] = corners[i + 1]!;
        for (const t of [0.25, 0.75]) {
          obox(b, flat, x0 + (x1 - x0) * t - TOWN_V[0] * 0.5, platform.y + 0.3, z0 + (z1 - z0) * t - TOWN_V[1] * 0.5, 0.34, 0.6, 0.34, IRON);
        }
      }
    }
  }

  // ---- Buildings ---------------------------------------------------------------------
  const built: BuiltBuilding[] = [];
  const staged: { stage: number; finished: THREE.BufferGeometry; scaffold: THREE.BufferGeometry }[] = [];
  for (const building of plan.buildings) {
    if (building.stage === 0) {
      built.push(raiseBuilding(b, windows, building));
      continue;
    }
    const finished = new PropMeshBuilder();
    const scaffold = new PropMeshBuilder();
    const record = raiseBuilding(finished, building.stage <= level ? windows : new WindowBuilder(), building);
    raiseScaffold(scaffold, building);
    built.push(building.stage <= level ? record : { building, chimney: null, lantern: null });
    staged.push({ stage: building.stage, finished: finished.build(), scaffold: scaffold.build() });
  }

  // ---- Street furniture -----------------------------------------------------------------
  const lampHeads: THREE.Vector3[] = [];
  for (const lamp of plan.lamps) {
    obox(b, flat, lamp.x, lamp.y + 1.55, lamp.z, 0.13, 3.1, 0.13, IRON);
    obox(b, flat, lamp.x, lamp.y + 3.3, lamp.z, 0.36, 0.46, 0.36, [0.16, 0.13, 0.07]);
    obox(b, flat, lamp.x, lamp.y + 3.62, lamp.z, 0.5, 0.14, 0.5, IRON, 0.2, 0.2);
    lampHeads.push(new THREE.Vector3(lamp.x, lamp.y + 3.3, lamp.z));
  }

  const awnings: { place: number; geometry: THREE.BufferGeometry }[] = [];
  const stallColors: readonly Rgb[] = [
    [0.22, 0.07, 0.05],
    [0.07, 0.13, 0.19],
    [0.25, 0.19, 0.06],
    [0.09, 0.15, 0.1],
  ];
  let stallIndex = 0;
  for (const place of plan.places) {
    if (place.stage > level) continue;
    const [x, y, z] = node(place.door);
    const f = frameAt(x, y, z, seaward);
    switch (place.kind) {
      case "stall":
      case "fishstall": {
        // The trestle stays out; the awning goes up when someone is selling.
        obox(b, f, 0, 0.82, 0.75, 2.4, 0.1, 0.9, PLANK);
        for (const lx of [-1.05, 1.05]) obox(b, f, lx, 0.4, 0.75, 0.1, 0.8, 0.7, TIMBER);
        const goods = place.kind === "fishstall" ? ([0.2, 0.23, 0.26] as Rgb) : stallIndex % 2 ? ([0.3, 0.13, 0.04] as Rgb) : LEAF;
        obox(b, f, -0.5, 0.96, 0.75, 0.8, 0.16, 0.6, goods);
        obox(b, f, 0.55, 0.94, 0.75, 0.7, 0.12, 0.6, shade(goods, 0.7));
        const awning = new PropMeshBuilder();
        const cloth = stallColors[stallIndex++ % stallColors.length]!;
        for (const lx of [-1.3, 1.3]) {
          obox(awning, f, lx, 1.5, 0.05, 0.09, 3.0, 0.09, TIMBER);
          obox(awning, f, lx, 1.25, 1.45, 0.09, 2.5, 0.09, TIMBER);
        }
        for (let k = 0; k < 4; k++) {
          const tilt = frameAt(x, y, z, seaward);
          obox(awning, tilt, -1.05 + k * 0.7, 2.95 - 0.0, 0.75, 0.7, 0.08, 1.7, k % 2 ? CANVAS : cloth);
        }
        awnings.push({ place: place.id, geometry: awning.build() });
        break;
      }
      case "well": {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          obox(b, frameAt(x + Math.cos(a) * 0.72, y, z + Math.sin(a) * 0.72, -a), 0, 0.42, 0, 0.62, 0.84, 0.3, STONE);
        }
        for (const lx of [-0.8, 0.8]) obox(b, f, lx, 1.4, 0, 0.14, 2.8, 0.14, TIMBER);
        obox(b, f, 0, 3.0, 0, 2.3, 0.7, 1.6, ROOFS[0]!, 1, 0.08);
        obox(b, f, 0, 2.45, 0, 1.6, 0.1, 0.1, TIMBER);
        break;
      }
      case "bench": {
        for (let k = 0; k < place.spots.length; k += 2) {
          const [ax, ay, az] = node(place.spots[k]!);
          const [cx, , cz] = node(place.spots[Math.min(place.spots.length - 1, k + 1)]!);
          const bf = frameAt((ax + cx) / 2, ay, (az + cz) / 2, seaward);
          obox(b, bf, 0, 0.72, -0.1, 2.5, 0.1, 0.62, PLANK);
          obox(b, bf, 0, 1.2, -0.42, 2.5, 0.5, 0.08, PLANK);
          for (const lx of [-1.05, 1.05]) obox(b, bf, lx, 0.36, -0.1, 0.12, 0.72, 0.56, IRON);
        }
        break;
      }
      case "nets": {
        // Drying racks hung with net.
        for (const lx of [-3.2, 0.2]) {
          obox(b, f, lx, 1.1, -1.5, 0.12, 2.2, 0.12, TIMBER);
          obox(b, f, lx + 2.6, 1.1, -1.5, 0.12, 2.2, 0.12, TIMBER);
          obox(b, f, lx + 1.3, 2.15, -1.5, 2.8, 0.1, 0.1, TIMBER);
          obox(b, f, lx + 1.3, 1.35, -1.5, 2.5, 1.5, 0.04, [0.09, 0.105, 0.085]);
        }
        break;
      }
      case "quay": {
        // Crates, a barrel or two, lobster pots.
        const [qx, qy, qz] = node(place.spots[place.spots.length - 1] ?? place.door);
        const qf = frameAt(qx, qy, qz, seaward);
        obox(b, qf, 0.9, 0.35, -1.1, 0.9, 0.7, 0.9, PLANK);
        obox(b, qf, 1.7, 0.3, -0.9, 0.8, 0.6, 0.8, shade(PLANK, 0.8));
        obox(b, qf, 1.2, 0.95, -1.0, 0.8, 0.5, 0.8, shade(PLANK, 1.1));
        obox(b, qf, -0.9, 0.45, -1.2, 0.7, 0.9, 0.7, TIMBER, 0.85, 0.85);
        break;
      }
      case "lookout": {
        const [lx, ly, lz] = node(place.spots[1] ?? place.door);
        const lf = frameAt(lx, ly, lz, seaward);
        obox(b, lf, 0, 0.72, -0.9, 2.4, 0.1, 0.6, PLANK);
        obox(b, lf, 0, 0.36, -0.9, 2.0, 0.72, 0.12, STONE);
        obox(b, lf, -2.6, 3.4, -1.2, 1.3, 6.8, 1.3, CYPRESS, 0.14, 0.14);
        break;
      }
      default:
        break;
    }
  }

  // ---- Fields -----------------------------------------------------------------------------
  for (const field of plan.fields) {
    const crop = CROPS[field.crop % CROPS.length]!;
    const [a, c, e, g] = field.corners as [
      readonly [number, number, number],
      readonly [number, number, number],
      readonly [number, number, number],
      readonly [number, number, number],
    ];
    const rows = 5;
    for (let k = 0; k < rows; k++) {
      const t0 = k / rows;
      const t1 = (k + 0.72) / rows;
      const lerp = (p: readonly [number, number, number], q: readonly [number, number, number], t: number) =>
        [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + 0.3, p[2] + (q[2] - p[2]) * t] as const;
      const tone = shade(crop, k % 2 ? 1.12 : 0.92);
      const q = [lerp(a, g, t0), lerp(c, e, t0), lerp(c, e, t1), lerp(a, g, t1)].map(([x, y, z]) =>
        b.vertex(x, y, z, tone),
      );
      b.quad(q[0]!, q[1]!, q[2]!, q[3]!);
    }
    // A haystack at the corner.
    obox(b, flat, e[0], e[1] + 1.0, e[2], 1.9, 2.2, 1.9, [0.3, 0.24, 0.1], 0.3, 0.3);
  }

  // ---- A few cypresses and fruit trees ------------------------------------------------------
  for (const building of plan.buildings) {
    if (building.kind !== "chapel" && building.kind !== "school" && building.kind !== "tavern") continue;
    const f = frameAt(building.x, building.y, building.z, building.facing);
    const side = building.width / 2 + 1.5;
    if (building.kind === "chapel") {
      for (const lx of [-side, side, side + 1.7]) obox(b, f, lx, 3.6, -1.6, 1.3, 7.2, 1.3, CYPRESS, 0.14, 0.14);
    } else {
      obox(b, f, side, 1.1, -1.2, 0.26, 2.2, 0.26, TIMBER);
      obox(b, f, side, 3.1, -1.2, 2.6, 2.6, 2.6, LEAF, 0.55, 0.55);
    }
  }

  // ---- The mill's sails ------------------------------------------------------------------------
  let sails: BuiltTown["sails"] = null;
  const mill = plan.buildings.find((m) => m.kind === "mill" && m.stage <= level);
  if (mill) {
    const s = new PropMeshBuilder();
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      const c = Math.cos(a);
      const sn = Math.sin(a);
      // Each sail: a stock and a lattice, laid out in the plane the hub turns in.
      const along = (r: number, off: number): [number, number] => [c * r - sn * off, sn * r + c * off];
      const quad = (r0: number, r1: number, o0: number, o1: number, color: Rgb, z: number): void => {
        const pts = [along(r0, o0), along(r1, o0), along(r1, o1), along(r0, o1)].map(([x, y]) => s.vertex(x, y, z, color));
        s.quad(pts[0]!, pts[1]!, pts[2]!, pts[3]!);
      };
      quad(0.2, 5.6, -0.08, 0.08, TIMBER, 0);
      quad(1.3, 5.5, 0.1, 1.15, CANVAS, 0.03);
    }
    s.box(0, 0, 0.1, 0.5, 0.5, 0.5, IRON);
    const f = frameAt(mill.x, mill.y, mill.z, mill.facing, BUILDING_RISE);
    sails = { geometry: s.build(), hub: toWorld(f, 0, 10.2, -0.2, new THREE.Vector3()), facing: mill.facing };
  }

  // ---- Festival lantern strings across the square --------------------------------------------
  const festoon = new PropMeshBuilder();
  const festoonLights: THREE.Vector3[] = [];
  const squareLamps = lampHeads.slice(21, 24);
  const tavern = plan.buildings.find((t) => t.kind === "tavern");
  const shop = plan.buildings.find((t) => t.kind === "shop");
  const anchors = [tavern, shop]
    .filter((x): x is TownBuilding => Boolean(x))
    .map((x) => toWorld(frameAt(x.x, x.y, x.z, x.facing, BUILDING_RISE), 0, 5.4, 0.2, new THREE.Vector3()));
  const paper: readonly Rgb[] = [
    [0.32, 0.09, 0.05],
    [0.3, 0.22, 0.06],
    [0.08, 0.16, 0.22],
  ];
  squareLamps.forEach((head, i) => {
    const to = anchors[i % Math.max(1, anchors.length)];
    if (!to) return;
    for (let k = 1; k < 7; k++) {
      const t = k / 7;
      const sag = Math.sin(t * Math.PI) * 0.9;
      const x = head.x + (to.x - head.x) * t;
      const y = head.y + 0.5 + (to.y - head.y - 0.5) * t - sag;
      const z = head.z + (to.z - head.z) * t;
      obox(festoon, flat, x, y, z, 0.3, 0.4, 0.3, paper[(i + k) % paper.length]!);
      festoonLights.push(new THREE.Vector3(x, y, z));
    }
  });

  return {
    staticGeometry: b.build(),
    windowGeometry: windows.build(),
    windows: windows.list,
    buildings: built,
    staged,
    awnings,
    sails,
    festoon: { geometry: festoon.build(), lights: festoonLights },
    lampHeads,
  };
}
