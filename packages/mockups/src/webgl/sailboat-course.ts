/**
 * Where the sailboat is: it beats back and forth along the channel in front of
 * Pine Island, tacking at each end. Pure math so the sea can draw its wake.
 */
import { circuitParamAt, circuitPoint, createCircuit } from "./circuit.js";

// The leg runs square to the desk's line of sight, about 205 units out: far
// enough that the foreground rocks do not hide the hull and its wake.
// It stays left of the town square, which people look at from the desk.
const COURSE = createCircuit(74, -189, 23, 6, 0.43, 0.02);

/** Boat speed along its course in scene units per second. */
export const SAILBOAT_SPEED = 1.7;

export interface SailboatPose {
  x: number;
  z: number;
  /** Unit heading in the XZ plane. */
  headingX: number;
  headingZ: number;
}

const here = { x: 0, z: 0 };
const ahead = { x: 0, z: 0 };

export function sailboatPose(elapsedSec: number, out: SailboatPose): SailboatPose {
  const arc = (Number.isFinite(elapsedSec) ? elapsedSec : 0) * SAILBOAT_SPEED;
  circuitPoint(COURSE, circuitParamAt(COURSE, arc), here);
  circuitPoint(COURSE, circuitParamAt(COURSE, arc + 0.6), ahead);
  const dx = ahead.x - here.x;
  const dz = ahead.z - here.z;
  const len = Math.hypot(dx, dz) || 1;
  out.x = here.x;
  out.z = here.z;
  out.headingX = dx / len;
  out.headingZ = dz / len;
  return out;
}
