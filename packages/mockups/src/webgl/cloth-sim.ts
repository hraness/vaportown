/**
 * Sailcloth in wind: an XPBD solver for one triangular sail.
 *
 * The sail is a coarse grid of particles joined by stretch, shear and bend
 * constraints. Each small fixed substep integrates gravity and the aerodynamic
 * load on every cloth triangle (pressure along its normal from the wind it
 * actually meets, plus a little skin drag), then solves every constraint once.
 * The luff is carried by the spar and the clew by its sheet; the rest of the
 * sail is free, so it fills, luffs and snaps across on a tack by itself.
 *
 * The solver is coarse on purpose: `upsampleGrid` turns its particles into a
 * smooth surface for display. Fixed substeps and plain arithmetic make it
 * deterministic: the same calls give the same sail. Pure math: no DOM, no
 * Three.js.
 */

export type Vec3 = readonly [number, number, number];

export interface SailSpec {
  /** Grid segments along the luff (tack to head). */
  readonly rows: number;
  /** Grid segments from luff to leech. */
  readonly cols: number;
  readonly tack: Vec3;
  readonly head: Vec3;
  readonly clew: Vec3;
  /** Width kept at the head, as a fraction of the foot. */
  readonly headWidth: number;
  /** Extra cloth along each chord, as a fraction: what lets the sail belly. */
  readonly fullness: number;
  /** Outward curve of the leech, as a fraction of the foot. */
  readonly roach: number;
}

export interface SailTuning {
  /** Normal pressure per unit area per (speed squared). */
  readonly pressure: number;
  /** Tangential skin drag, same units. */
  readonly drag: number;
  /** Fraction of velocity lost per second to internal friction. */
  readonly damping: number;
  readonly stretchCompliance: number;
  readonly shearCompliance: number;
  readonly bendCompliance: number;
}

export const DEFAULT_SAIL_TUNING: SailTuning = {
  pressure: 0.85,
  drag: 0.04,
  damping: 0.55,
  stretchCompliance: 2e-6,
  shearCompliance: 6e-5,
  bendCompliance: 2.5e-3,
};

/** Fixed solver substep in seconds. */
export const SAIL_SUBSTEP_SEC = 1 / 240;
const MAX_SUBSTEPS_PER_ADVANCE = 12;
const MAX_SPEED = 60;

export class SailCloth {
  readonly rows: number;
  readonly cols: number;
  readonly vertexCount: number;
  /** Particle positions, xyz per vertex, row by row from the foot up. */
  readonly positions: Float32Array;

  private readonly previous: Float32Array;
  private readonly velocity: Float32Array;
  private readonly force: Float32Array;
  private readonly inverseMass: Float32Array;
  private readonly pinFrom: Float32Array;
  private readonly pinTo: Float32Array;
  private readonly constraintA: Uint16Array;
  private readonly constraintB: Uint16Array;
  private readonly constraintRest: Float32Array;
  private readonly constraintCompliance: Float32Array;
  private readonly tuning: SailTuning;
  private accumulator = 0;
  private timeSec = 0;

  constructor(spec: SailSpec, tuning: SailTuning = DEFAULT_SAIL_TUNING) {
    this.rows = Math.max(2, Math.floor(spec.rows));
    this.cols = Math.max(2, Math.floor(spec.cols));
    this.tuning = tuning;
    const across = this.cols + 1;
    const n = (this.rows + 1) * across;
    this.vertexCount = n;
    this.positions = new Float32Array(n * 3);
    this.previous = new Float32Array(n * 3);
    this.velocity = new Float32Array(n * 3);
    this.force = new Float32Array(n * 3);
    this.inverseMass = new Float32Array(n).fill(1);
    this.pinFrom = new Float32Array(n * 3);
    this.pinTo = new Float32Array(n * 3);

    this.layOut(spec.tack, spec.head, spec.clew, spec.headWidth, spec.roach, this.positions);
    this.previous.set(this.positions);
    this.pinFrom.set(this.positions);
    this.pinTo.set(this.positions);

    for (let i = 0; i <= this.rows; i++) this.inverseMass[i * across] = 0;
    this.inverseMass[this.cols] = 0;

    const a: number[] = [];
    const b: number[] = [];
    const rest: number[] = [];
    const compliance: number[] = [];
    const link = (p: number, q: number, slack: number, c: number): void => {
      if (this.inverseMass[p] === 0 && this.inverseMass[q] === 0) return;
      const dx = this.positions[q * 3]! - this.positions[p * 3]!;
      const dy = this.positions[q * 3 + 1]! - this.positions[p * 3 + 1]!;
      const dz = this.positions[q * 3 + 2]! - this.positions[p * 3 + 2]!;
      a.push(p);
      b.push(q);
      rest.push(Math.hypot(dx, dy, dz) * slack);
      compliance.push(c);
    };
    const full = 1 + Math.max(0, spec.fullness);
    for (let i = 0; i <= this.rows; i++) {
      for (let j = 0; j <= this.cols; j++) {
        const p = i * across + j;
        if (j < this.cols) link(p, p + 1, full, tuning.stretchCompliance);
        if (i < this.rows) link(p, p + across, 1, tuning.stretchCompliance);
        if (i < this.rows && j < this.cols) {
          link(p, p + across + 1, 1 + spec.fullness * 0.5, tuning.shearCompliance);
          link(p + 1, p + across, 1 + spec.fullness * 0.5, tuning.shearCompliance);
        }
        if (j + 2 <= this.cols) link(p, p + 2, full, tuning.bendCompliance);
        if (i + 2 <= this.rows) link(p, p + 2 * across, 1, tuning.bendCompliance);
      }
    }
    this.constraintA = Uint16Array.from(a);
    this.constraintB = Uint16Array.from(b);
    this.constraintRest = Float32Array.from(rest);
    this.constraintCompliance = Float32Array.from(compliance);
  }

  get constraintCount(): number {
    return this.constraintA.length;
  }

  /** Largest relative over-stretch among the stiff (stretch) constraints. */
  maxStretch(): number {
    let worst = 0;
    for (let k = 0; k < this.constraintA.length; k++) {
      if (this.constraintCompliance[k]! > this.tuning.stretchCompliance) continue;
      const p = this.constraintA[k]! * 3;
      const q = this.constraintB[k]! * 3;
      const len = Math.hypot(
        this.positions[q]! - this.positions[p]!,
        this.positions[q + 1]! - this.positions[p + 1]!,
        this.positions[q + 2]! - this.positions[p + 2]!,
      );
      worst = Math.max(worst, len / this.constraintRest[k]! - 1);
    }
    return worst;
  }

  private layOut(
    tack: Vec3,
    head: Vec3,
    clew: Vec3,
    headWidth: number,
    roach: number,
    out: Float32Array,
  ): void {
    const across = this.cols + 1;
    const fx = clew[0] - tack[0];
    const fy = clew[1] - tack[1];
    const fz = clew[2] - tack[2];
    for (let i = 0; i <= this.rows; i++) {
      const v = i / this.rows;
      const bulge = roach * Math.sin(Math.PI * v);
      const reach = 1 - v * (1 - headWidth) + bulge;
      const lx = tack[0] + (head[0] - tack[0]) * v;
      const ly = tack[1] + (head[1] - tack[1]) * v;
      const lz = tack[2] + (head[2] - tack[2]) * v;
      for (let j = 0; j <= this.cols; j++) {
        const u = (j / this.cols) * reach;
        const p = (i * across + j) * 3;
        out[p] = lx + fx * u;
        out[p + 1] = ly + fy * u;
        out[p + 2] = lz + fz * u;
      }
    }
  }

  /**
   * Moves what holds the sail: the luff runs straight from `tack` to `head` and
   * the clew goes to `clew`. The solver eases the held particles there over the
   * next `advance`, so a swinging boom drags the cloth instead of teleporting it.
   */
  setCorners(tack: Vec3, head: Vec3, clew: Vec3): void {
    const across = this.cols + 1;
    for (let i = 0; i <= this.rows; i++) {
      const v = i / this.rows;
      const p = i * across * 3;
      this.pinTo[p] = tack[0] + (head[0] - tack[0]) * v;
      this.pinTo[p + 1] = tack[1] + (head[1] - tack[1]) * v;
      this.pinTo[p + 2] = tack[2] + (head[2] - tack[2]) * v;
    }
    const c = this.cols * 3;
    this.pinTo[c] = clew[0];
    this.pinTo[c + 1] = clew[1];
    this.pinTo[c + 2] = clew[2];
  }

  /**
   * Advances the sail by `dtSec` of wall time in fixed substeps. `wind` is the
   * air velocity the sail meets and `gravity` the pull on it, both in the
   * sail's own frame. Returns the number of substeps taken.
   */
  advance(dtSec: number, wind: Vec3, gravity: Vec3): number {
    if (!(dtSec > 0)) return 0;
    this.accumulator += Math.min(dtSec, MAX_SUBSTEPS_PER_ADVANCE * SAIL_SUBSTEP_SEC);
    const steps = Math.min(
      MAX_SUBSTEPS_PER_ADVANCE,
      Math.floor(this.accumulator / SAIL_SUBSTEP_SEC + 1e-9),
    );
    for (let s = 1; s <= steps; s++) {
      this.substep(wind, gravity, s / steps);
    }
    this.accumulator -= steps * SAIL_SUBSTEP_SEC;
    if (steps > 0) this.pinFrom.set(this.pinTo);
    return steps;
  }

  /** Runs `seconds` of simulation at once: used to fill the sail before first display. */
  settle(seconds: number, wind: Vec3, gravity: Vec3): void {
    const steps = Math.max(0, Math.round(seconds / SAIL_SUBSTEP_SEC));
    for (let s = 0; s < steps; s++) this.substep(wind, gravity, 1);
    this.pinFrom.set(this.pinTo);
  }

  private substep(wind: Vec3, gravity: Vec3, pinBlend: number): void {
    const h = SAIL_SUBSTEP_SEC;
    const across = this.cols + 1;
    const pos = this.positions;
    const vel = this.velocity;
    const force = this.force;
    const t = this.timeSec;
    force.fill(0);

    // Aerodynamic load, one cloth triangle at a time.
    const { pressure, drag } = this.tuning;
    for (let i = 0; i < this.rows; i++) {
      for (let j = 0; j < this.cols; j++) {
        const p00 = i * across + j;
        const p01 = p00 + 1;
        const p10 = p00 + across;
        const p11 = p10 + 1;
        this.loadTriangle(p00, p01, p11, wind, t, pressure, drag);
        this.loadTriangle(p00, p11, p10, wind, t, pressure, drag);
      }
    }

    const keep = Math.max(0, 1 - this.tuning.damping * h);
    for (let p = 0; p < this.vertexCount; p++) {
      const k = p * 3;
      if (this.inverseMass[p] === 0) {
        for (let c = 0; c < 3; c++) {
          const from = this.pinFrom[k + c]!;
          const next = from + (this.pinTo[k + c]! - from) * pinBlend;
          this.previous[k + c] = pos[k + c]!;
          pos[k + c] = next;
        }
        continue;
      }
      let vx = (vel[k]! + (gravity[0] + force[k]!) * h) * keep;
      let vy = (vel[k + 1]! + (gravity[1] + force[k + 1]!) * h) * keep;
      let vz = (vel[k + 2]! + (gravity[2] + force[k + 2]!) * h) * keep;
      const speed = Math.hypot(vx, vy, vz);
      if (speed > MAX_SPEED) {
        const s = MAX_SPEED / speed;
        vx *= s;
        vy *= s;
        vz *= s;
      }
      this.previous[k] = pos[k]!;
      this.previous[k + 1] = pos[k + 1]!;
      this.previous[k + 2] = pos[k + 2]!;
      pos[k] = pos[k]! + vx * h;
      pos[k + 1] = pos[k + 1]! + vy * h;
      pos[k + 2] = pos[k + 2]! + vz * h;
    }

    const invH2 = 1 / (h * h);
    for (let k = 0; k < this.constraintA.length; k++) {
      const pa = this.constraintA[k]!;
      const pb = this.constraintB[k]!;
      const wa = this.inverseMass[pa]!;
      const wb = this.inverseMass[pb]!;
      const a = pa * 3;
      const b = pb * 3;
      const dx = pos[b]! - pos[a]!;
      const dy = pos[b + 1]! - pos[a + 1]!;
      const dz = pos[b + 2]! - pos[a + 2]!;
      const len = Math.hypot(dx, dy, dz);
      if (len < 1e-9) continue;
      const lambda =
        -(len - this.constraintRest[k]!) / (wa + wb + this.constraintCompliance[k]! * invH2);
      const s = lambda / len;
      pos[a] = pos[a]! - dx * s * wa;
      pos[a + 1] = pos[a + 1]! - dy * s * wa;
      pos[a + 2] = pos[a + 2]! - dz * s * wa;
      pos[b] = pos[b]! + dx * s * wb;
      pos[b + 1] = pos[b + 1]! + dy * s * wb;
      pos[b + 2] = pos[b + 2]! + dz * s * wb;
    }

    const invH = 1 / h;
    for (let k = 0; k < this.vertexCount * 3; k++) {
      vel[k] = (pos[k]! - this.previous[k]!) * invH;
    }
    this.timeSec = t + h;
  }

  private loadTriangle(
    p0: number,
    p1: number,
    p2: number,
    wind: Vec3,
    t: number,
    pressure: number,
    drag: number,
  ): void {
    const pos = this.positions;
    const vel = this.velocity;
    const a = p0 * 3;
    const b = p1 * 3;
    const c = p2 * 3;
    const e1x = pos[b]! - pos[a]!;
    const e1y = pos[b + 1]! - pos[a + 1]!;
    const e1z = pos[b + 2]! - pos[a + 2]!;
    const e2x = pos[c]! - pos[a]!;
    const e2y = pos[c + 1]! - pos[a + 1]!;
    const e2z = pos[c + 2]! - pos[a + 2]!;
    let nx = e1y * e2z - e1z * e2y;
    let ny = e1z * e2x - e1x * e2z;
    let nz = e1x * e2y - e1y * e2x;
    const twiceArea = Math.hypot(nx, ny, nz);
    if (twiceArea < 1e-9) return;
    nx /= twiceArea;
    ny /= twiceArea;
    nz /= twiceArea;

    // Gusts and small eddies: the wind is never the same over the whole sail.
    const cy = (pos[a + 1]! + pos[b + 1]! + pos[c + 1]!) / 3;
    const cz = (pos[a + 2]! + pos[b + 2]! + pos[c + 2]!) / 3;
    const gust =
      1 + 0.2 * Math.sin(t * 1.7 + cy * 0.35) + 0.1 * Math.sin(t * 4.3 + cz * 0.8 + cy * 0.5);
    const rx = wind[0] * gust - (vel[a]! + vel[b]! + vel[c]!) / 3;
    const ry = wind[1] * gust - (vel[a + 1]! + vel[b + 1]! + vel[c + 1]!) / 3;
    const rz = wind[2] * gust - (vel[a + 2]! + vel[b + 2]! + vel[c + 2]!) / 3;
    const speed = Math.hypot(rx, ry, rz);
    if (speed < 1e-6) return;
    const through = rx * nx + ry * ny + rz * nz;
    const area = twiceArea * 0.5;
    const normalLoad = (pressure * area * through * speed) / 3;
    const skin = (drag * area * speed) / 3;
    const fx = nx * normalLoad + (rx - nx * through) * skin;
    const fy = ny * normalLoad + (ry - ny * through) * skin;
    const fz = nz * normalLoad + (rz - nz * through) * skin;
    const force = this.force;
    force[a] = force[a]! + fx;
    force[a + 1] = force[a + 1]! + fy;
    force[a + 2] = force[a + 2]! + fz;
    force[b] = force[b]! + fx;
    force[b + 1] = force[b + 1]! + fy;
    force[b + 2] = force[b + 2]! + fz;
    force[c] = force[c]! + fx;
    force[c + 1] = force[c + 1]! + fy;
    force[c + 2] = force[c + 2]! + fz;
  }
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3)
  );
}

/**
 * Coarse simulation, fine display: resamples a (rows+1)×(cols+1) grid of points
 * to (rows·factor+1)×(cols·factor+1) with Catmull-Rom splines, which pass
 * through every simulated particle. `scratch` must hold (rows+1)·(cols·factor+1)·3.
 */
export function upsampleGrid(
  source: Float32Array,
  rows: number,
  cols: number,
  factor: number,
  out: Float32Array,
  scratch: Float32Array,
): void {
  const fineCols = cols * factor;
  const fineRows = rows * factor;
  const across = cols + 1;
  const fineAcross = fineCols + 1;
  for (let i = 0; i <= rows; i++) {
    for (let fj = 0; fj <= fineCols; fj++) {
      const j1 = Math.min(cols - 1, Math.floor(fj / factor));
      const t = fj / factor - j1;
      const j0 = Math.max(0, j1 - 1);
      const j2 = j1 + 1;
      const j3 = Math.min(cols, j1 + 2);
      for (let c = 0; c < 3; c++) {
        scratch[(i * fineAcross + fj) * 3 + c] = catmullRom(
          source[(i * across + j0) * 3 + c]!,
          source[(i * across + j1) * 3 + c]!,
          source[(i * across + j2) * 3 + c]!,
          source[(i * across + j3) * 3 + c]!,
          t,
        );
      }
    }
  }
  for (let fi = 0; fi <= fineRows; fi++) {
    const i1 = Math.min(rows - 1, Math.floor(fi / factor));
    const t = fi / factor - i1;
    const i0 = Math.max(0, i1 - 1);
    const i2 = i1 + 1;
    const i3 = Math.min(rows, i1 + 2);
    for (let fj = 0; fj <= fineCols; fj++) {
      for (let c = 0; c < 3; c++) {
        out[(fi * fineAcross + fj) * 3 + c] = catmullRom(
          scratch[(i0 * fineAcross + fj) * 3 + c]!,
          scratch[(i1 * fineAcross + fj) * 3 + c]!,
          scratch[(i2 * fineAcross + fj) * 3 + c]!,
          scratch[(i3 * fineAcross + fj) * 3 + c]!,
          t,
        );
      }
    }
  }
}

/** Unit normals of a grid of points by central differences, xyz per vertex. */
export function gridNormals(points: Float32Array, rows: number, cols: number, out: Float32Array): void {
  const across = cols + 1;
  for (let i = 0; i <= rows; i++) {
    const iu = Math.min(rows, i + 1);
    const id = Math.max(0, i - 1);
    for (let j = 0; j <= cols; j++) {
      const jr = Math.min(cols, j + 1);
      const jl = Math.max(0, j - 1);
      const r = (i * across + jr) * 3;
      const l = (i * across + jl) * 3;
      const u = (iu * across + j) * 3;
      const d = (id * across + j) * 3;
      const ax = points[r]! - points[l]!;
      const ay = points[r + 1]! - points[l + 1]!;
      const az = points[r + 2]! - points[l + 2]!;
      const bx = points[u]! - points[d]!;
      const by = points[u + 1]! - points[d + 1]!;
      const bz = points[u + 2]! - points[d + 2]!;
      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
      const p = (i * across + j) * 3;
      out[p] = nx;
      out[p + 1] = ny;
      out[p + 2] = nz;
    }
  }
}
