/**
 * The plan of Vapor Town: streets that follow the hillside's contours in four
 * tiers above a quay, the buildings along them, the square, the jetties, the
 * fields and pasture, and the web of paths people walk between them.
 *
 * Pure: it is given a ground-height function and returns numbers. The scene
 * draws the plan and the simulation moves people along its paths.
 */
import { TOWN_U, TOWN_V, townToWorld } from "./village-site.js";

export type BuildingKind =
  | "house"
  | "tavern"
  | "bakery"
  | "shop"
  | "school"
  | "chapel"
  | "workshop"
  | "boatshed"
  | "netloft"
  | "mill"
  | "fold";

export type PlaceKind =
  | BuildingKind
  | "square"
  | "well"
  | "stall"
  | "bench"
  | "stage"
  | "ring"
  | "quay"
  | "nets"
  | "fishstall"
  | "jetty"
  | "berth"
  | "beach"
  | "field"
  | "pasture"
  | "lookout"
  | "yard"
  | "schoolyard"
  | "site"
  | "front"
  | "grounds";

export interface TownBuilding {
  readonly id: number;
  readonly kind: BuildingKind;
  /** Front-centre of the building at street level. */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Rotation about the vertical that turns the building's front toward the street. */
  readonly facing: number;
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  /** Which of the town's colours it is painted. */
  readonly tint: number;
  /** Visits of growth the town needs before this building is finished; 0 is always built. */
  readonly stage: number;
  readonly place: number;
  readonly tier: number;
}

export interface TownPlace {
  readonly id: number;
  readonly kind: PlaceKind;
  /** The node people arrive at: a door for buildings, the middle for open places. */
  readonly door: number;
  /** Nodes where one person can stand, sit or work. */
  readonly spots: readonly number[];
  /** People inside cannot be seen. */
  readonly indoor: boolean;
  readonly building: number;
  /** Growth needed before the place exists. */
  readonly stage: number;
}

export interface TownStreet {
  /** Centre-line samples, xyz, from the west end to the east end. */
  readonly points: Float32Array;
  readonly halfWidth: number;
  readonly tier: number;
}

export interface TownStair {
  readonly from: readonly [number, number, number];
  readonly to: readonly [number, number, number];
}

export interface TownPlatform {
  /** Corners in order, xz; the top is flat at `y`. */
  readonly corners: readonly (readonly [number, number])[];
  readonly y: number;
  /** How far the walls go down. */
  readonly skirt: number;
  readonly kind: "square" | "quay" | "jetty";
}

export interface TownLamp {
  readonly node: number;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface TownBerth {
  /** The jetty node a crew boards from. */
  readonly node: number;
  /** Where the boat lies when moored, and its heading. */
  readonly x: number;
  readonly z: number;
  readonly heading: number;
  readonly stage: number;
}

export interface TownField {
  readonly corners: readonly (readonly [number, number, number])[];
  readonly crop: number;
}

export interface TownPlan {
  readonly nodeCount: number;
  /** Node positions, xyz. */
  readonly nodes: Float32Array;
  /** Pairs of node indices. */
  readonly edges: Uint16Array;
  /** Whether a node is on the water (boat lanes) rather than on land. */
  readonly sea: Uint8Array;
  readonly places: readonly TownPlace[];
  readonly buildings: readonly TownBuilding[];
  readonly streets: readonly TownStreet[];
  readonly stairs: readonly TownStair[];
  readonly platforms: readonly TownPlatform[];
  readonly lamps: readonly TownLamp[];
  readonly berths: readonly TownBerth[];
  readonly fields: readonly TownField[];
  /** Fishing grounds, as place ids of kind "grounds". */
  readonly grounds: readonly number[];
  readonly seaY: number;
  /** The beach fire's place id, or -1 when the plan was given no fire. */
  readonly beach: number;
}

export interface TownSurvey {
  /** Height of the drawn ground under a world position. */
  readonly groundY: (x: number, z: number) => number;
  readonly seaY: number;
  /** Things already standing on the shore that buildings must leave room for. */
  readonly keepClear?: readonly { readonly x: number; readonly z: number; readonly radius: number }[];
  /** The islander's campfire, where townsfolk also gather. */
  readonly fire?: { readonly x: number; readonly y: number; readonly z: number };
}

const TIER_HEIGHTS = [4.6, 9.5, 14.4, 19.2] as const;
const TIER_RANGE: readonly (readonly [number, number])[] = [
  [-46, 47],
  [-45, 45],
  [-41, 47],
  [-47, 44],
];
const STREET_HALF = 1.35;
const SAMPLE = 1.5;
const SQUARE_U: readonly [number, number] = [-3.5, 22];

interface Lot {
  readonly tier: number;
  readonly u: number;
  readonly kind: BuildingKind;
  readonly width: number;
  readonly depth: number;
  readonly floors: number;
  readonly stage?: number;
}

// The town as designed, tier by tier from the water up. Gaps are left where
// the stairs climb between tiers.
const LOTS: readonly Lot[] = [
  { tier: 0, u: -40, kind: "boatshed", width: 8, depth: 6, floors: 1 },
  { tier: 0, u: -30.5, kind: "house", width: 6, depth: 5, floors: 2 },
  { tier: 0, u: -18.5, kind: "house", width: 6.4, depth: 5, floors: 1 },
  { tier: 0, u: -11, kind: "netloft", width: 5.6, depth: 5, floors: 2 },
  { tier: 0, u: 27.5, kind: "house", width: 6, depth: 5, floors: 2 },
  { tier: 0, u: 35, kind: "house", width: 6, depth: 5, floors: 1 },
  { tier: 0, u: 42.5, kind: "house", width: 6, depth: 5, floors: 2, stage: 2 },
  { tier: 1, u: -40, kind: "house", width: 6, depth: 5, floors: 2 },
  { tier: 1, u: -32.5, kind: "house", width: 5.6, depth: 5, floors: 1 },
  { tier: 1, u: -20, kind: "house", width: 6.2, depth: 5, floors: 2 },
  { tier: 1, u: -11, kind: "bakery", width: 7, depth: 5.4, floors: 2 },
  { tier: 1, u: 3, kind: "tavern", width: 9, depth: 5.6, floors: 2 },
  { tier: 1, u: 13, kind: "shop", width: 7, depth: 5.2, floors: 2 },
  { tier: 1, u: 20.8, kind: "house", width: 5.4, depth: 5, floors: 2 },
  { tier: 1, u: 32, kind: "house", width: 6, depth: 5, floors: 1 },
  { tier: 1, u: 39.8, kind: "house", width: 6, depth: 5, floors: 2 },
  { tier: 2, u: -36, kind: "house", width: 6, depth: 5, floors: 1 },
  { tier: 2, u: -28, kind: "house", width: 6, depth: 5, floors: 2 },
  { tier: 2, u: -19, kind: "school", width: 9, depth: 5.6, floors: 1 },
  { tier: 2, u: -5, kind: "house", width: 6, depth: 5, floors: 2 },
  { tier: 2, u: 3, kind: "house", width: 6, depth: 5, floors: 1 },
  { tier: 2, u: 11, kind: "workshop", width: 8, depth: 5.6, floors: 1 },
  { tier: 2, u: 23, kind: "house", width: 6, depth: 5, floors: 2 },
  { tier: 2, u: 31, kind: "house", width: 6, depth: 5, floors: 2, stage: 1 },
  { tier: 3, u: -29, kind: "house", width: 6, depth: 5, floors: 1 },
  { tier: 3, u: -15.5, kind: "chapel", width: 6.4, depth: 10, floors: 2 },
  { tier: 3, u: -3, kind: "house", width: 6.4, depth: 5, floors: 2 },
  { tier: 3, u: 6, kind: "house", width: 6, depth: 5, floors: 1, stage: 3 },
  { tier: 3, u: 29, kind: "fold", width: 7, depth: 6, floors: 1 },
  { tier: 3, u: 40, kind: "mill", width: 5.4, depth: 5.4, floors: 3 },
];

// Stairs climb from one tier to the next at these positions along the hill.
const STAIRS: readonly (readonly [number, number])[] = [
  [0, -24.5],
  [0, -6.6],
  [0, 23.3],
  [1, -26.2],
  [1, 26.3],
  [2, -12.4],
  [2, 17.2],
];

function smoothSeries(values: number[], radius: number): number[] {
  return values.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let k = -radius; k <= radius; k++) {
      const j = Math.max(0, Math.min(values.length - 1, i + k));
      const w = radius + 1 - Math.abs(k);
      sum += values[j]! * w;
      weight += w;
    }
    return sum / weight;
  });
}

export function buildTownPlan(survey: TownSurvey): TownPlan {
  const { groundY, seaY } = survey;
  const heightAt = (u: number, v: number): number => {
    const [x, z] = townToWorld(u, v);
    return groundY(x, z) - seaY;
  };

  // ---- Graph ---------------------------------------------------------------
  const nodes: number[] = [];
  const seaFlags: number[] = [];
  const edges: number[] = [];
  const addNode = (x: number, y: number, z: number, sea = false): number => {
    nodes.push(x, y, z);
    seaFlags.push(sea ? 1 : 0);
    return seaFlags.length - 1;
  };
  const link = (a: number, b: number): void => {
    if (a !== b) edges.push(a, b);
  };
  const nodeAtTown = (u: number, v: number, y: number): number => {
    const [x, z] = townToWorld(u, v);
    return addNode(x, y, z);
  };

  // ---- Streets: one contour line per tier ------------------------------------
  interface Tier {
    readonly us: number[];
    readonly vs: number[];
    readonly ys: number[];
    readonly nodeOf: number[]; // node index per sample, or -1
  }
  const tiers: Tier[] = [];
  TIER_HEIGHTS.forEach((height, t) => {
    const [u0, u1] = TIER_RANGE[t]!;
    const us: number[] = [];
    for (let u = u0; u <= u1 + 1e-6; u += SAMPLE) us.push(u);
    let vs = us.map((u) => {
      let v = -30;
      while (v < 46 && heightAt(u, v) < height) v += 0.4;
      return v;
    });
    vs = smoothSeries(vs, 4);
    // Keep the tiers apart: room for a row of houses, and no more than a climb.
    const below = tiers[t - 1];
    if (below) {
      vs = vs.map((v, i) => {
        const vBelow = interpolate(below.us, below.vs, us[i]!);
        return Math.max(vBelow + 7.8, Math.min(vBelow + 12.5, v));
      });
      vs = smoothSeries(vs, 2);
    }
    let ys = us.map((u, i) => {
      const v = vs[i]!;
      return Math.max(heightAt(u, v - STREET_HALF), heightAt(u, v), heightAt(u, v + STREET_HALF));
    });
    const smoothed = smoothSeries(ys, 3);
    ys = ys.map((y, i) => Math.max(y, smoothed[i]!) + 0.14 + seaY);
    if (t === 1) {
      // The square is level.
      let top = -Infinity;
      us.forEach((u, i) => {
        if (u >= SQUARE_U[0] && u <= SQUARE_U[1]) top = Math.max(top, ys[i]!);
      });
      ys = ys.map((y, i) => {
        const u = us[i]!;
        const inside = Math.max(0, Math.min(1, Math.min(u - (SQUARE_U[0] - 4.5), SQUARE_U[1] + 4.5 - u) / 4.5));
        return y + (Math.max(top, y) - y) * inside;
      });
    }
    const nodeOf = us.map((u, i) => (i % 2 === 0 || i === us.length - 1 ? nodeAtTown(u, vs[i]!, ys[i]!) : -1));
    let previous = -1;
    for (const n of nodeOf) {
      if (n < 0) continue;
      if (previous >= 0) link(previous, n);
      previous = n;
    }
    tiers.push({ us, vs, ys, nodeOf });
  });

  function interpolate(us: number[], values: number[], u: number): number {
    const f = Math.max(0, Math.min(us.length - 1, (u - us[0]!) / SAMPLE));
    const i = Math.min(us.length - 2, Math.floor(f));
    return values[i]! + (values[i + 1]! - values[i]!) * (f - i);
  }
  const streetV = (t: number, u: number): number => interpolate(tiers[t]!.us, tiers[t]!.vs, u);
  const streetY = (t: number, u: number): number => interpolate(tiers[t]!.us, tiers[t]!.ys, u);
  const streetNode = (t: number, u: number): number => {
    const tier = tiers[t]!;
    let best = -1;
    let bestDistance = Infinity;
    tier.us.forEach((su, i) => {
      const n = tier.nodeOf[i]!;
      if (n >= 0 && Math.abs(su - u) < bestDistance) {
        best = n;
        bestDistance = Math.abs(su - u);
      }
    });
    return best;
  };
  /** Unit normal of a street pointing downhill (toward the desk), in town (u, v). */
  const downhill = (t: number, u: number): [number, number] => {
    const dv = (streetV(t, u + 1) - streetV(t, u - 1)) / 2;
    const length = Math.hypot(1, dv);
    return [dv / length, -1 / length];
  };
  /** A point beside a street: `along` the hill, `out` downhill from the centre-line. */
  const beside = (t: number, u: number, out: number): [number, number] => {
    const [nu, nv] = downhill(t, u);
    return [u + nu * out, streetV(t, u) + nv * out];
  };
  const spotBeside = (t: number, u: number, out: number, y = streetY(t, u)): number => {
    const [su, sv] = beside(t, u, out);
    const n = nodeAtTown(su, sv, y);
    link(n, streetNode(t, u));
    return n;
  };

  const streets: TownStreet[] = tiers.map((tier, t) => {
    const points = new Float32Array(tier.us.length * 3);
    tier.us.forEach((u, i) => {
      const [x, z] = townToWorld(u, tier.vs[i]!);
      points.set([x, tier.ys[i]!, z], i * 3);
    });
    return { points, halfWidth: STREET_HALF, tier: t };
  });

  // ---- Stairs ----------------------------------------------------------------
  const stairs: TownStair[] = [];
  for (const [t, u] of STAIRS) {
    const [bu, bv] = beside(t, u, -STREET_HALF);
    const [tu, tv] = beside(t + 1, u, STREET_HALF);
    const by = streetY(t, u);
    const ty = streetY(t + 1, u);
    const [bx, bz] = townToWorld(bu, bv);
    const [tx, tz] = townToWorld(tu, tv);
    stairs.push({ from: [bx, by, bz], to: [tx, ty, tz] });
    const low = addNode(bx, by, bz);
    const mid = addNode((bx + tx) / 2, (by + ty) / 2, (bz + tz) / 2);
    const high = addNode(tx, ty, tz);
    link(streetNode(t, u), low);
    link(low, mid);
    link(mid, high);
    link(high, streetNode(t + 1, u));
  }

  // ---- Places ----------------------------------------------------------------
  const places: TownPlace[] = [];
  const addPlace = (
    kind: PlaceKind,
    door: number,
    spots: number[],
    options: { indoor?: boolean; building?: number; stage?: number } = {},
  ): number => {
    places.push({
      id: places.length,
      kind,
      door,
      spots,
      indoor: options.indoor ?? false,
      building: options.building ?? -1,
      stage: options.stage ?? 0,
    });
    return places.length - 1;
  };

  // ---- Buildings -------------------------------------------------------------
  const buildings: TownBuilding[] = [];
  const keepClear = survey.keepClear ?? [];
  let tint = 0;
  for (const lot of LOTS) {
    const [fu, fv] = beside(lot.tier, lot.u, -(STREET_HALF + 0.25));
    const [x, z] = townToWorld(fu, fv);
    if (keepClear.some((c) => Math.hypot(c.x - x, c.z - z) < c.radius + lot.width * 0.5)) continue;
    const [nu, nv] = downhill(lot.tier, lot.u);
    const nx = nu * TOWN_U[0] + nv * TOWN_V[0];
    const nz = nu * TOWN_U[1] + nv * TOWN_V[1];
    const y = streetY(lot.tier, lot.u);
    const door = spotBeside(lot.tier, lot.u, -(STREET_HALF - 0.1));
    const id = buildings.length;
    const spots: number[] = [];
    if (lot.kind === "house") {
      // A doorstep to stand on and a place beside the house to hang washing.
      spots.push(spotBeside(lot.tier, lot.u + lot.width * 0.3, -(STREET_HALF - 0.35)));
      spots.push(spotBeside(lot.tier, lot.u - lot.width * 0.5 - 0.5, -(STREET_HALF - 0.2)));
    } else if (lot.kind === "boatshed" || lot.kind === "workshop" || lot.kind === "netloft") {
      spots.push(spotBeside(lot.tier, lot.u + lot.width * 0.3, 0.3));
      spots.push(spotBeside(lot.tier, lot.u - lot.width * 0.3, 0.5));
    } else if (lot.kind === "fold" || lot.kind === "mill") {
      spots.push(spotBeside(lot.tier, lot.u + 1.5, 0.2));
    } else if (lot.kind === "tavern") {
      // Two tables outside for fine evenings.
      for (const du of [-3.2, -2.2, 2.4, 3.4]) spots.push(spotBeside(lot.tier, lot.u + du, -(STREET_HALF - 0.75)));
    }
    const place = addPlace(lot.kind, door, spots, {
      indoor: lot.kind !== "fold",
      building: id,
      stage: lot.stage ?? 0,
    });
    buildings.push({
      id,
      kind: lot.kind,
      x,
      y,
      z,
      facing: Math.atan2(nx, nz),
      width: lot.width,
      depth: lot.depth,
      floors: lot.floors,
      tint: tint++,
      stage: lot.stage ?? 0,
      place,
      tier: lot.tier,
    });
    if (lot.kind === "school") {
      const yard = [-3.6, -1.8, 0, 1.8, 3.6].map((du, i) => spotBeside(2, lot.u + du, 0.4 + (i % 2) * 0.7));
      addPlace("schoolyard", streetNode(2, lot.u), yard);
    }
    if (lot.kind === "chapel") {
      const yard: number[] = [];
      for (let i = 0; i < 9; i++) yard.push(spotBeside(3, lot.u - 4 + (i % 5) * 2, 0.1 + Math.floor(i / 5) * 1.0));
      addPlace("yard", streetNode(3, lot.u), yard);
    }
    if ((lot.stage ?? 0) > 0) {
      addPlace("site", door, [spotBeside(lot.tier, lot.u - 1.6, 0.2), spotBeside(lot.tier, lot.u + 1.6, 0.4)], {
        building: id,
        stage: lot.stage ?? 0,
      });
    }
  }

  // ---- The square: a terrace built out from the low street ---------------------
  const platforms: TownPlatform[] = [];
  const squareY = streetY(1, (SQUARE_U[0] + SQUARE_U[1]) / 2);
  const squareOut = (u: number): number =>
    Math.max(3.2, Math.min(7.4, streetV(1, u) - streetV(0, u) - 2.6));
  {
    const corners: [number, number][] = [];
    for (let u = SQUARE_U[0]; u <= SQUARE_U[1] + 1e-6; u += 2.55) {
      const [su, sv] = beside(1, u, squareOut(u));
      corners.push(townToWorld(su, sv));
    }
    for (let u = SQUARE_U[1]; u >= SQUARE_U[0] - 1e-6; u -= 2.55) {
      const [su, sv] = beside(1, u, -STREET_HALF);
      corners.push(townToWorld(su, sv));
    }
    platforms.push({ corners, y: squareY, skirt: 7, kind: "square" });
  }
  const squareSpot = (u: number, depthFraction: number): number =>
    spotBeside(1, u, STREET_HALF + (squareOut(u) - STREET_HALF - 0.7) * depthFraction, squareY);
  const well = squareSpot(9.5, 0.45);
  addPlace("well", well, [squareSpot(8.2, 0.5), squareSpot(10.8, 0.52), squareSpot(9.6, 0.72)]);
  for (const u of [1.5, 15.2, 19.4]) {
    const vendor = squareSpot(u, 0.12);
    addPlace("stall", vendor, [squareSpot(u - 0.9, 0.42), squareSpot(u + 0.9, 0.44)]);
  }
  const chat: number[] = [];
  for (const [u, f] of [
    [4.6, 0.5],
    [5.9, 0.56],
    [5.2, 0.72],
    [13, 0.46],
    [14.2, 0.52],
    [13.5, 0.7],
    [17.6, 0.74],
    [18.8, 0.68],
    [0.4, 0.7],
    [-1, 0.62],
  ] as const) {
    chat.push(squareSpot(u, f));
  }
  addPlace("square", streetNode(1, 9.5), chat);
  const benchSpots: number[] = [];
  for (const u of [2.6, 3.6, 11.4, 12.4, 20, 21]) benchSpots.push(squareSpot(u, 0.97));
  addPlace("bench", streetNode(1, 9.5), benchSpots);
  addPlace("stage", squareSpot(7.4, 0.2), []);
  const ring: number[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ring.push(squareSpot(9.5 + Math.cos(a) * 2.5, 0.5 + Math.sin(a) * 0.3));
  }
  addPlace("ring", well, ring);

  // ---- The quay and its two jetties --------------------------------------------
  const QUAY_U: readonly [number, number] = [-15, 31];
  const quayY = seaY + 3.0;
  const jettyY = seaY + 2.25;
  const quayInner = (u: number): number => streetV(0, u) - STREET_HALF - 0.4;
  const quayOuter = (u: number): number => streetV(0, u) - 9.6;
  {
    const corners: [number, number][] = [];
    for (let u = QUAY_U[0]; u <= QUAY_U[1] + 1e-6; u += 4.6) corners.push(townToWorld(u, quayOuter(u)));
    for (let u = QUAY_U[1]; u >= QUAY_U[0] - 1e-6; u -= 4.6) corners.push(townToWorld(u, quayInner(u)));
    platforms.push({ corners, y: quayY, skirt: 7, kind: "quay" });
  }
  const quayNodes: number[] = [];
  for (let u = QUAY_U[0] + 1.5; u <= QUAY_U[1] - 1; u += 3.6) {
    const n = nodeAtTown(u, streetV(0, u) - 6.2, quayY);
    if (quayNodes.length > 0) link(quayNodes[quayNodes.length - 1]!, n);
    quayNodes.push(n);
  }
  const quayNodeNear = (u: number): number =>
    quayNodes[Math.max(0, Math.min(quayNodes.length - 1, Math.round((u - QUAY_U[0] - 1.5) / 3.6)))]!;
  // A ramp at each end, between the harbour front and the quay.
  link(streetNode(0, QUAY_U[0] - 3), quayNodes[0]!);
  link(streetNode(0, QUAY_U[1] + 3), quayNodes[quayNodes.length - 1]!);
  const quaySpot = (u: number, back: number): number => {
    const n = nodeAtTown(u, streetV(0, u) - back, quayY);
    link(n, quayNodeNear(u));
    return n;
  };
  addPlace("nets", quayNodeNear(-9), [quaySpot(-11.5, 3.6), quaySpot(-9.4, 3.9), quaySpot(-7.4, 3.6)]);
  addPlace("fishstall", quaySpot(9.5, 3.3), [quaySpot(8.2, 4.9), quaySpot(9.6, 5.2), quaySpot(11, 4.9)]);
  addPlace("quay", quayNodeNear(8), [
    quaySpot(-3.4, 8.8),
    quaySpot(5.4, 8.9),
    quaySpot(13.6, 8.8),
    quaySpot(25, 8.9),
    quaySpot(27.4, 8.6),
    quaySpot(16.4, 4.4),
  ]);

  const berths: TownBerth[] = [];
  const seaRoutesFrom: number[] = [];
  [2, 20.5].forEach((u, j) => {
    const root = quaySpot(u, 9.2);
    const corners: [number, number][] = [
      townToWorld(u - 1.15, quayOuter(u) + 0.3),
      townToWorld(u - 1.15, quayOuter(u) - 17),
      townToWorld(u + 1.15, quayOuter(u) - 17),
      townToWorld(u + 1.15, quayOuter(u) + 0.3),
    ];
    platforms.push({ corners, y: jettyY, skirt: 5, kind: "jetty" });
    let previous = root;
    const along: number[] = [];
    for (let k = 1; k <= 4; k++) {
      const n = nodeAtTown(u, quayOuter(u) - k * 4, jettyY);
      link(previous, n);
      along.push(n);
      previous = n;
    }
    addPlace("jetty", along[3]!, [
      nodeLinked(u - 0.6, quayOuter(u) - 16.3, jettyY, along[3]!),
      nodeLinked(u + 0.6, quayOuter(u) - 16.3, jettyY, along[3]!),
    ]);
    // Two berths per jetty, one on each side.
    [
      { k: 1, side: -1 },
      { k: 2, side: 1 },
    ].forEach(({ k, side }, b) => {
      const [x, z] = townToWorld(u + side * 2.9, quayOuter(u) - k * 4 - 1);
      const index = berths.length;
      berths.push({
        node: along[k]!,
        x,
        z,
        heading: Math.atan2(-TOWN_V[0], -TOWN_V[1]),
        stage: j === 1 && b === 1 ? 2 : 0,
      });
      addPlace("berth", along[k]!, [], { stage: berths[index]!.stage });
      seaRoutesFrom.push(along[k]!);
    });
  });
  function nodeLinked(u: number, v: number, y: number, to: number): number {
    const n = nodeAtTown(u, v, y);
    link(n, to);
    return n;
  }

  // ---- Boat lanes: out through the harbour mouth to the fishing grounds ---------
  const mouth = ((): number => {
    const [x, z] = townToWorld(11, quayOuter(11) - 34);
    return addNode(x, seaY, z, true);
  })();
  for (const from of seaRoutesFrom) {
    // The berth's own node doubles as the place a boat casts off from.
    link(from, mouth);
  }
  const grounds: number[] = [];
  const lane = (points: readonly (readonly [number, number])[]): void => {
    let previous = mouth;
    const spots: number[] = [];
    points.forEach(([x, z], i) => {
      const n = addNode(x, seaY, z, true);
      link(previous, n);
      previous = n;
      if (i >= points.length - 3) spots.push(n);
    });
    grounds.push(addPlace("grounds", spots[0]!, spots));
  };
  // Near water in front of the town, the west bay where the whales pass, and
  // the banks out past the headland.
  lane([
    [104, -214],
    [96, -224],
    [86, -217],
    [93, -208],
  ]);
  lane([
    [60, -214],
    [-40, -236],
    [-112, -262],
    [-126, -282],
    [-104, -290],
  ]);
  lane([
    [60, -214],
    [-20, -262],
    [-96, -330],
    [-150, -392],
    [-172, -410],
    [-150, -420],
  ]);

  // ---- The harbour front, the beach fire, fields, pasture, lookout --------------
  const frontSpots: number[] = [];
  for (const u of [-36, -27, -14, 33, 40]) frontSpots.push(spotBeside(0, u, STREET_HALF - 0.2));
  addPlace("front", streetNode(0, 0), frontSpots);

  let beach = -1;
  if (survey.fire) {
    const fire = survey.fire;
    const hub = addNode(fire.x, fire.y, fire.z);
    let nearest = -1;
    let nearestDistance = Infinity;
    tiers[0]!.nodeOf.forEach((n) => {
      if (n < 0) return;
      const d = Math.hypot(nodes[n * 3]! - fire.x, nodes[n * 3 + 2]! - fire.z);
      if (d < nearestDistance) {
        nearest = n;
        nearestDistance = d;
      }
    });
    link(hub, nearest);
    const around: number[] = [];
    for (let i = 0; i < 5; i++) {
      const a = 0.5 + i * 1.05;
      const x = fire.x + Math.cos(a) * 2.6;
      const z = fire.z + Math.sin(a) * 2.6;
      const n = addNode(x, Math.max(groundY(x, z), fire.y - 0.4) + 0.05, z);
      link(n, hub);
      around.push(n);
    }
    beach = addPlace("beach", hub, around);
  }

  const fields: TownField[] = [];
  const addField = (t: number, u0: number, u1: number, crop: number): void => {
    const depth = 5.4;
    const ring: [number, number, number][] = [];
    for (const [u, back] of [
      [u0, STREET_HALF + 0.5],
      [u1, STREET_HALF + 0.5],
      [u1, STREET_HALF + 0.5 + depth],
      [u0, STREET_HALF + 0.5 + depth],
    ] as const) {
      const [fu, fv] = beside(t, u, -back);
      const [x, z] = townToWorld(fu, fv);
      ring.push([x, groundY(x, z) + 0.12, z]);
    }
    fields.push({ corners: ring, crop });
    const spots = [0.25, 0.75].map((f) => {
      const u = u0 + (u1 - u0) * f;
      const [fu, fv] = beside(t, u, -(STREET_HALF + 2.6));
      const [x, z] = townToWorld(fu, fv);
      const n = addNode(x, groundY(x, z) + 0.1, z);
      link(n, streetNode(t, u));
      return n;
    });
    addPlace("field", streetNode(t, (u0 + u1) / 2), spots);
  };
  addField(2, 36.5, 46, 0);
  addField(3, 11, 17.5, 1);
  addField(3, 19, 25, 2);

  const pastureSpots: number[] = [];
  let lastPasture = streetNode(3, 30);
  for (const [u, climb] of [
    [24, 5.5],
    [8, 6.5],
    [-9, 6],
    [-24, 6.5],
  ] as const) {
    const [pu, pv] = beside(3, u, -climb);
    const [x, z] = townToWorld(pu, pv);
    const n = addNode(x, groundY(x, z) + 0.1, z);
    link(lastPasture, n);
    link(n, streetNode(3, u));
    lastPasture = n;
    pastureSpots.push(n);
  }
  addPlace("pasture", pastureSpots[0]!, pastureSpots);
  addPlace("lookout", streetNode(3, -44), [
    spotBeside(3, -45.5, 0.9),
    spotBeside(3, -43.2, 1.0),
    spotBeside(3, -41, 0.9),
  ]);

  // ---- Street lamps, in the order the lamplighter walks them --------------------
  const lamps: TownLamp[] = [];
  const addLamp = (t: number, u: number): void => {
    const node = streetNode(t, u);
    const [lu, lv] = beside(t, u, STREET_HALF - 0.15);
    const [x, z] = townToWorld(lu, lv);
    lamps.push({ node, x, y: streetY(t, u), z });
  };
  for (const u of [-42, -27, -13, 0, 13, 25, 38]) addLamp(0, u);
  for (const u of [40, 28, -6, -22, -36]) addLamp(1, u);
  for (const u of [-34, -14, 0, 18, 34]) addLamp(2, u);
  for (const u of [22, 2, -22, -40]) addLamp(3, u);
  // Three on the square, standing at its seaward edge.
  for (const u of [0.5, 9.5, 18.5]) {
    const node = squareSpot(u, 0.86);
    lamps.push({ node, x: nodes[node * 3]!, y: squareY, z: nodes[node * 3 + 2]! });
  }
  // Two on the quay.
  for (const u of [-6, 16]) {
    const node = quaySpot(u, 7.6);
    lamps.push({ node, x: nodes[node * 3]!, y: quayY, z: nodes[node * 3 + 2]! });
  }

  return {
    nodeCount: seaFlags.length,
    nodes: Float32Array.from(nodes),
    edges: Uint16Array.from(edges),
    sea: Uint8Array.from(seaFlags),
    places,
    buildings,
    streets,
    stairs,
    platforms,
    lamps,
    berths,
    fields,
    grounds,
    seaY,
    beach,
  };
}

/** Every place of one kind that exists at a growth level, in plan order. */
export function placesOfKind(plan: TownPlan, kind: PlaceKind, level = Infinity): TownPlace[] {
  return plan.places.filter((p) => p.kind === kind && p.stage <= level);
}
