/**
 * A closed circuit on the sea: a tilted ellipse with a slow wobble, tabulated by
 * arc length so whatever follows it (a bird, a boat) moves at constant speed and
 * followers that share a circuit keep a fixed distance all the way round.
 * Pure math: no DOM, no Three.js.
 */
export interface Circuit {
  readonly centerX: number;
  readonly centerZ: number;
  readonly radiusA: number;
  readonly radiusB: number;
  readonly cosTilt: number;
  readonly sinTilt: number;
  readonly wobble: number;
  readonly arc: Float32Array;
  readonly length: number;
}

const CIRCUIT_SAMPLES = 192;

export function circuitPoint(c: Circuit, u: number, out: { x: number; z: number }): void {
  const r = 1 + c.wobble * Math.sin(u * 3 + 0.7);
  const lx = Math.cos(u) * c.radiusA * r;
  const lz = Math.sin(u) * c.radiusB * r;
  out.x = c.centerX + lx * c.cosTilt - lz * c.sinTilt;
  out.z = c.centerZ + lx * c.sinTilt + lz * c.cosTilt;
}

export function createCircuit(
  centerX: number,
  centerZ: number,
  radiusA: number,
  radiusB: number,
  tiltRad: number,
  wobble: number,
): Circuit {
  const arc = new Float32Array(CIRCUIT_SAMPLES + 1);
  const circuit: Circuit = {
    centerX,
    centerZ,
    radiusA,
    radiusB,
    cosTilt: Math.cos(tiltRad),
    sinTilt: Math.sin(tiltRad),
    wobble,
    arc,
    length: 1,
  };
  const p = { x: 0, z: 0 };
  circuitPoint(circuit, 0, p);
  let px = p.x;
  let pz = p.z;
  for (let i = 1; i <= CIRCUIT_SAMPLES; i++) {
    circuitPoint(circuit, (i / CIRCUIT_SAMPLES) * Math.PI * 2, p);
    arc[i] = arc[i - 1]! + Math.hypot(p.x - px, p.z - pz);
    px = p.x;
    pz = p.z;
  }
  return { ...circuit, length: arc[CIRCUIT_SAMPLES]! };
}

/** Circuit parameter (radians) at arc length `s`, wrapping round the loop. */
export function circuitParamAt(c: Circuit, s: number): number {
  const wrapped = ((s % c.length) + c.length) % c.length;
  let lo = 0;
  let hi = CIRCUIT_SAMPLES;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (c.arc[mid]! <= wrapped) lo = mid;
    else hi = mid;
  }
  const span = c.arc[hi]! - c.arc[lo]! || 1;
  return ((lo + (wrapped - c.arc[lo]!) / span) / CIRCUIT_SAMPLES) * Math.PI * 2;
}
