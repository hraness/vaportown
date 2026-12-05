/**
 * The island's star sphere.
 *
 * Real bright stars (J2000 right ascension, declination, visual magnitude and
 * B−V colour index) so the constellations are the true ones, plus a seeded
 * field of fainter stars whose density rises toward the galactic plane.
 *
 * The camera only ever sees a low band of sky toward the north-west, so only
 * stars that can pass through that band are kept: declination +4° to +70° at
 * the island's latitude. Pure data and math: no DOM, no Three.js.
 */

export interface StarRecord {
  /** Equatorial unit vector (cosδ·cosα, cosδ·sinα, sinδ). */
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly magnitude: number;
  /** B−V colour index: −0.3 blue-white … +1.6 orange-red. */
  readonly colorIndex: number;
}

const DEG = Math.PI / 180;
const MIN_DECLINATION_DEG = 4;
const MAX_DECLINATION_DEG = 70;

// [RA hours, Dec degrees, V magnitude, B−V], grouped by constellation.
const BRIGHT_STARS: ReadonlyArray<readonly [number, number, number, number]> = [
  // Boötes, Corona Borealis, Canes Venatici
  [14.261, 19.18, -0.05, 1.23],
  [14.75, 27.07, 2.37, 0.97],
  [13.911, 18.4, 2.68, 0.58],
  [14.535, 38.31, 3.03, 0.19],
  [15.032, 40.39, 3.5, 0.97],
  [15.258, 33.31, 3.47, 0.95],
  [14.53, 30.37, 3.58, 1.3],
  [15.578, 26.71, 2.23, -0.02],
  [15.464, 29.11, 3.68, 0.28],
  [15.712, 26.3, 3.84, 0.0],
  [15.549, 31.36, 4.14, -0.13],
  [15.96, 26.88, 4.15, 1.23],
  [12.934, 38.32, 2.9, -0.12],
  [12.562, 41.36, 4.26, 0.59],
  // Ursa Major
  [11.062, 61.75, 1.79, 1.07],
  [11.031, 56.38, 2.37, -0.02],
  [11.897, 53.69, 2.44, 0.0],
  [12.257, 57.03, 3.31, 0.08],
  [12.9, 55.96, 1.77, -0.02],
  [13.399, 54.93, 2.27, 0.02],
  [13.42, 54.99, 4.01, 0.16],
  [13.792, 49.31, 1.86, -0.19],
  [8.504, 60.72, 3.36, 0.85],
  [8.987, 48.04, 3.14, 0.19],
  [10.285, 42.91, 3.45, 0.03],
  [10.372, 41.5, 3.05, 1.59],
  [11.308, 33.09, 3.48, 1.4],
  [11.303, 31.53, 3.79, 0.59],
  [11.161, 44.5, 3.01, 1.14],
  [11.767, 47.78, 3.71, 1.18],
  [9.548, 51.68, 3.17, 0.46],
  [9.85, 59.04, 3.8, 0.29],
  [9.525, 63.06, 3.67, 0.33],
  // Leo
  [10.139, 11.97, 1.35, -0.11],
  [11.818, 14.57, 2.14, 0.09],
  [10.333, 19.84, 2.08, 1.15],
  [11.235, 20.52, 2.56, 0.12],
  [11.237, 15.43, 3.34, 0.0],
  [10.278, 23.42, 3.44, 0.31],
  [9.879, 26.01, 3.88, 1.22],
  [9.764, 23.77, 2.98, 0.81],
  [10.122, 16.76, 3.52, -0.03],
  // Coma, Virgo (north edge)
  [13.036, 10.96, 2.83, 0.94],
  [13.198, 27.88, 4.26, 0.57],
  [13.167, 17.53, 4.32, 0.45],
  // Hercules, Ophiuchus (north edge), Serpens
  [16.504, 21.49, 2.77, 0.94],
  [16.688, 31.6, 2.81, 0.65],
  [16.715, 38.92, 3.53, 0.92],
  [17.251, 36.81, 3.16, 1.44],
  [17.005, 30.93, 3.92, -0.01],
  [17.251, 24.84, 3.14, 0.08],
  [17.774, 27.72, 3.42, 0.75],
  [17.244, 14.39, 3.06, 1.44],
  [17.658, 46.01, 3.8, -0.18],
  [17.938, 37.25, 3.86, 1.35],
  [17.963, 29.25, 3.7, 0.94],
  [18.126, 28.76, 3.83, -0.02],
  [17.582, 12.56, 2.08, 0.15],
  [15.738, 6.43, 2.65, 1.17],
  [15.77, 15.42, 3.67, 0.06],
  [15.941, 15.66, 3.85, 0.48],
  // Draco
  [17.943, 51.49, 2.23, 1.52],
  [17.507, 52.3, 2.79, 0.98],
  [17.892, 56.87, 3.75, 1.18],
  [17.537, 55.18, 4.13, 0.25],
  [16.4, 61.51, 2.74, 0.91],
  [15.415, 58.97, 3.29, 1.16],
  [14.073, 64.38, 3.65, -0.05],
  [19.209, 67.66, 3.07, 1.0],
  [12.558, 69.79, 3.87, -0.13],
  [11.523, 69.33, 3.84, 1.62],
  // Lyra
  [18.616, 38.78, 0.03, 0.0],
  [18.835, 33.36, 3.45, 0.0],
  [18.982, 32.69, 3.24, -0.05],
  [18.908, 36.9, 4.3, 1.68],
  [18.739, 39.67, 4.67, 0.16],
  [18.746, 37.61, 4.36, 0.19],
  // Cygnus
  [20.69, 45.28, 1.25, 0.09],
  [20.371, 40.26, 2.2, 0.68],
  [20.77, 33.97, 2.46, 1.03],
  [19.75, 45.13, 2.87, -0.03],
  [19.512, 27.96, 3.08, 1.13],
  [21.216, 30.23, 3.2, 0.99],
  [19.938, 35.08, 3.89, 1.02],
  [19.495, 51.73, 3.79, 0.15],
  [19.285, 53.37, 3.77, 0.96],
  [21.082, 43.93, 3.72, 1.65],
  [21.246, 38.05, 3.72, 0.39],
  [20.953, 41.17, 3.94, 0.02],
  [20.227, 46.74, 3.79, 1.28],
  [19.843, 32.91, 4.23, 1.82],
  // Aquila, Sagitta, Vulpecula, Delphinus
  [19.846, 8.87, 0.77, 0.22],
  [19.771, 10.61, 2.72, 1.52],
  [19.922, 6.41, 3.71, 0.86],
  [19.09, 13.86, 2.99, 0.01],
  [19.979, 19.49, 3.47, 1.57],
  [19.79, 18.53, 3.82, 1.41],
  [19.668, 18.01, 4.37, 0.78],
  [19.684, 17.48, 4.37, 1.05],
  [19.478, 24.66, 4.44, 1.5],
  [20.626, 14.6, 3.63, 0.44],
  [20.661, 15.91, 3.77, -0.06],
  [20.778, 16.12, 3.87, 0.74],
  [20.724, 15.07, 4.43, 0.32],
  [20.554, 11.3, 4.03, -0.13],
  // Pegasus, Andromeda, Triangulum, Aries, Lacerta
  [21.736, 9.88, 2.39, 1.53],
  [23.079, 15.21, 2.49, -0.04],
  [23.063, 28.08, 2.42, 1.67],
  [0.221, 15.18, 2.83, -0.23],
  [22.717, 30.22, 2.94, 0.86],
  [22.691, 10.83, 3.4, -0.09],
  [22.833, 24.6, 3.48, 0.93],
  [22.17, 6.2, 3.53, 0.09],
  [22.117, 25.35, 3.76, 0.44],
  [0.14, 29.09, 2.06, -0.11],
  [1.162, 35.62, 2.06, 1.58],
  [2.065, 42.33, 2.26, 1.37],
  [0.655, 30.86, 3.27, 1.28],
  [23.032, 42.33, 3.62, -0.09],
  [23.626, 46.46, 3.82, 1.01],
  [0.946, 38.5, 3.87, 0.13],
  [1.633, 48.63, 3.57, 1.28],
  [2.159, 34.99, 3.0, 0.14],
  [1.885, 29.58, 3.41, 0.49],
  [2.289, 33.85, 4.01, 0.02],
  [2.12, 23.46, 2.0, 1.15],
  [1.911, 20.81, 2.64, 0.13],
  [1.892, 19.29, 3.88, -0.04],
  [2.833, 27.26, 3.63, -0.1],
  [22.522, 50.28, 3.77, 0.01],
  [22.393, 52.23, 4.43, 1.02],
  // Cassiopeia, Cepheus
  [0.675, 56.54, 2.23, 1.17],
  [0.153, 59.15, 2.27, 0.34],
  [0.945, 60.72, 2.47, -0.15],
  [1.43, 60.24, 2.68, 0.13],
  [1.907, 63.67, 3.38, -0.15],
  [0.818, 57.82, 3.44, 0.57],
  [0.616, 53.9, 3.66, -0.2],
  [21.31, 62.59, 2.44, 0.22],
  [22.181, 58.2, 3.35, 1.57],
  [20.755, 61.84, 3.43, 0.92],
  [22.828, 66.2, 3.52, 1.05],
  [22.486, 58.42, 4.07, 0.6],
  [21.725, 58.78, 4.08, 2.35],
  // Perseus
  [3.405, 49.86, 1.79, 0.48],
  [3.136, 40.96, 2.12, -0.05],
  [3.902, 31.88, 2.85, 0.12],
  [3.964, 40.01, 2.89, -0.18],
  [3.08, 53.51, 2.93, 0.7],
  [3.715, 47.79, 3.01, -0.13],
  [3.086, 38.84, 3.39, 1.65],
  [2.845, 55.9, 3.76, 1.68],
  [3.753, 42.58, 3.77, 0.42],
  [3.158, 44.86, 3.8, 0.98],
  [3.738, 32.29, 3.83, 0.05],
  [3.983, 35.79, 4.04, 0.01],
  [3.151, 49.61, 4.05, 0.6],
  // Auriga
  [5.278, 46.0, 0.08, 0.8],
  [5.992, 44.95, 1.9, 0.03],
  [5.995, 37.21, 2.62, -0.08],
  [4.95, 33.17, 2.69, 1.53],
  [5.033, 43.82, 2.99, 0.54],
  [5.109, 41.23, 3.17, -0.18],
  [5.041, 41.08, 3.75, 1.22],
  [5.992, 54.28, 3.72, 1.0],
  // Taurus (Pleiades, Hyades, horns)
  [4.599, 16.51, 0.85, 1.54],
  [5.438, 28.61, 1.65, -0.13],
  [3.791, 24.11, 2.87, -0.09],
  [3.819, 24.05, 3.63, -0.08],
  [3.748, 24.11, 3.7, -0.11],
  [3.763, 24.37, 3.87, -0.07],
  [3.772, 23.95, 4.18, -0.06],
  [3.753, 24.47, 4.3, -0.11],
  [3.82, 24.14, 5.09, -0.08],
  [3.747, 24.29, 5.46, -0.04],
  [5.627, 21.14, 3.0, -0.19],
  [4.477, 19.18, 3.53, 1.01],
  [4.33, 15.63, 3.65, 0.98],
  [4.382, 17.54, 3.76, 0.98],
  [4.478, 15.87, 3.4, 0.18],
  [4.011, 12.49, 3.47, -0.12],
  [4.704, 22.96, 4.28, -0.13],
  // Gemini, Cancer, Lynx, Leo Minor
  [7.755, 28.03, 1.14, 1.0],
  [7.577, 31.89, 1.58, 0.03],
  [6.629, 16.4, 1.93, 0.0],
  [6.383, 22.51, 2.88, 1.64],
  [6.732, 25.13, 2.98, 1.4],
  [6.248, 22.51, 3.28, 1.6],
  [6.755, 12.9, 3.36, 0.43],
  [7.335, 21.98, 3.53, 0.34],
  [7.741, 24.4, 3.57, 0.93],
  [7.068, 20.57, 3.79, 0.79],
  [7.301, 16.54, 3.58, 0.11],
  [7.429, 27.8, 3.79, 1.03],
  [6.879, 33.96, 3.6, 0.1],
  [7.186, 30.25, 4.41, 1.26],
  [8.275, 9.19, 3.52, 1.48],
  [8.745, 18.15, 3.94, 1.08],
  [8.778, 28.76, 4.02, 1.01],
  [9.351, 34.39, 3.13, 1.55],
  [9.314, 36.8, 3.82, 0.06],
  [10.888, 34.21, 3.83, 1.04],
  // Orion's shoulders (north edge)
  [5.919, 7.41, 0.5, 1.85],
  [5.419, 6.35, 1.64, -0.22],
  [5.585, 9.93, 3.39, -0.18],
  // Canis Minor, Ophiuchus/Serpens tail, Hercules feet
  [7.655, 5.22, 0.38, 0.42],
  [7.453, 8.29, 2.9, -0.09],
  [17.725, 4.57, 2.77, 1.16],
  [16.961, 9.38, 3.2, 1.15],
];

function equatorial(raHours: number, decDeg: number): readonly [number, number, number] {
  const ra = (raHours / 24) * Math.PI * 2;
  const dec = decDeg * DEG;
  const c = Math.cos(dec);
  return [c * Math.cos(ra), c * Math.sin(ra), Math.sin(dec)];
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// North galactic pole and galactic centre as equatorial unit vectors (J2000).
export const GALACTIC_NORTH_POLE: readonly [number, number, number] = [
  -0.8676, -0.1981, 0.456,
];
export const GALACTIC_CENTER: readonly [number, number, number] = [
  -0.0549, -0.8734, -0.4838,
];

/**
 * Builds the star list: every catalogued bright star in the visible declination
 * band, then `faintCount` seeded stars between magnitude 4.2 and `faintLimit`
 * following the real factor of about three per magnitude, concentrated toward
 * the galactic plane.
 */
export function buildStarField(
  faintCount: number,
  faintLimit = 7.4,
  seed = 20261205,
): StarRecord[] {
  const stars: StarRecord[] = [];
  for (const [ra, dec, magnitude, colorIndex] of BRIGHT_STARS) {
    if (dec < MIN_DECLINATION_DEG || dec > MAX_DECLINATION_DEG) continue;
    const [x, y, z] = equatorial(ra, dec);
    stars.push({ x, y, z, magnitude, colorIndex });
  }

  const rand = mulberry32(seed);
  const zMin = Math.sin(MIN_DECLINATION_DEG * DEG);
  const zMax = Math.sin(MAX_DECLINATION_DEG * DEG);
  const brightEdge = 4.2;
  // N(<m) grows as 10^(0.5 m): invert that cumulative count for a magnitude.
  const lo = Math.pow(10, 0.5 * brightEdge);
  const hi = Math.pow(10, 0.5 * faintLimit);
  const target = Math.max(0, Math.floor(faintCount));
  let attempts = 0;
  let placed = 0;
  const maxAttempts = target * 12 + 64;

  while (placed < target && attempts < maxAttempts) {
    attempts++;
    const z = zMin + (zMax - zMin) * rand();
    const ra = rand() * Math.PI * 2;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    const x = r * Math.cos(ra);
    const y = r * Math.sin(ra);

    const galSin =
      x * GALACTIC_NORTH_POLE[0] + y * GALACTIC_NORTH_POLE[1] + z * GALACTIC_NORTH_POLE[2];
    const galLatDeg = Math.asin(Math.max(-1, Math.min(1, galSin))) / DEG;
    const planeBoost = Math.exp(-Math.pow(galLatDeg / 13, 2));
    if (rand() > 0.3 + 0.7 * planeBoost) continue;

    const magnitude = 2 * Math.log10(lo + (hi - lo) * rand());
    // Most field stars are yellow-white dwarfs and orange giants; a few are blue.
    const tint = rand();
    const colorIndex =
      tint < 0.12 ? -0.2 + rand() * 0.25 : tint < 0.7 ? 0.2 + rand() * 0.6 : 0.9 + rand() * 0.7;
    stars.push({ x, y, z, magnitude, colorIndex });
    placed++;
  }
  return stars;
}

/** Linear RGB tint for a B−V colour index, from blue-white through solar white to orange. */
export function starColor(colorIndex: number): readonly [number, number, number] {
  const t = Math.max(-0.35, Math.min(1.9, colorIndex));
  if (t < 0.0) {
    const k = (t + 0.35) / 0.35;
    return [0.62 + 0.3 * k, 0.74 + 0.22 * k, 1.0];
  }
  if (t < 0.65) {
    const k = t / 0.65;
    return [0.92 + 0.08 * k, 0.96 - 0.02 * k, 1.0 - 0.14 * k];
  }
  const k = Math.min(1, (t - 0.65) / 1.1);
  return [1.0, 0.94 - 0.32 * k, 0.86 - 0.52 * k];
}
