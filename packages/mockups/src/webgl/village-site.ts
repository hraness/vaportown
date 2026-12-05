/**
 * Where Vapor Town stands on Pine Island: the slope that faces the desk.
 *
 * The town has its own frame. `u` runs along the hillside's contours (to the
 * right as seen from the desk) and `v` runs uphill, away from the desk. This
 * file holds only the frame, with no terrain in it, so the island can clear
 * its trees from the town's ground without loading the town itself.
 */

/** World position of the town frame's origin, on the low street. */
export const TOWN_ORIGIN: readonly [number, number] = [130, -246];

const BEARING = 0.375;
/** Unit vector along the contours, in world (x, z). */
export const TOWN_U: readonly [number, number] = [Math.cos(BEARING), Math.sin(BEARING)];
/** Unit vector uphill, in world (x, z). */
export const TOWN_V: readonly [number, number] = [Math.sin(BEARING), -Math.cos(BEARING)];

/** The stretch of hillside the town occupies, along the contours. */
export const TOWN_U_MIN = -50;
export const TOWN_U_MAX = 48;
/** The band of height above the sea that the town is built on. */
export const TOWN_LOW = 1.2;
export const TOWN_HIGH = 22.5;

export function townU(x: number, z: number): number {
  return (x - TOWN_ORIGIN[0]) * TOWN_U[0] + (z - TOWN_ORIGIN[1]) * TOWN_U[1];
}

export function townV(x: number, z: number): number {
  return (x - TOWN_ORIGIN[0]) * TOWN_V[0] + (z - TOWN_ORIGIN[1]) * TOWN_V[1];
}

export function townToWorld(u: number, v: number): [number, number] {
  return [
    TOWN_ORIGIN[0] + u * TOWN_U[0] + v * TOWN_V[0],
    TOWN_ORIGIN[1] + u * TOWN_U[1] + v * TOWN_V[1],
  ];
}

/**
 * Whether a point of Pine Island is town ground, where the forest is cleared.
 * `heightAboveSea` is the ground's height there. The slope behind the town is
 * left to the trees, and so is the island's far side.
 */
export function inTownClearing(x: number, z: number, heightAboveSea: number): boolean {
  if (heightAboveSea < TOWN_LOW || heightAboveSea > TOWN_HIGH) return false;
  const u = townU(x, z);
  if (u < TOWN_U_MIN - 4 || u > TOWN_U_MAX + 4) return false;
  const v = townV(x, z);
  return v > -30 && v < 46;
}
