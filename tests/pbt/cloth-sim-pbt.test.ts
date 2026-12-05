import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  SAIL_SUBSTEP_SEC,
  SailCloth,
  gridNormals,
  upsampleGrid,
  type SailSpec,
  type Vec3,
} from "../../packages/mockups/src/webgl/cloth-sim.ts";

const MAINSAIL: SailSpec = {
  rows: 9,
  cols: 6,
  tack: [0, 3.7, 0.9],
  head: [0, 18.9, 1.0],
  clew: [0, 3.8, -6.0],
  headWidth: 0.07,
  fullness: 0.06,
  roach: 0.09,
};
const GRAVITY: Vec3 = [0, -9, 0];

const wind = fc.tuple(
  fc.double({ min: -11, max: 11, noNaN: true, noDefaultInfinity: true }),
  fc.double({ min: -11, max: 11, noNaN: true, noDefaultInfinity: true }),
);
const frameTimes = fc.array(fc.double({ min: 0.001, max: 0.12, noNaN: true, noDefaultInfinity: true }), {
  minLength: 1,
  maxLength: 40,
});

describe("sailcloth XPBD solver (PBT)", () => {
  it("stays finite, keeps its luff on the spar and never tears, in any wind and frame pacing", () => {
    fc.assert(
      fc.property(wind, frameTimes, ([wx, wz], frames) => {
        const cloth = new SailCloth(MAINSAIL);
        const w: Vec3 = [wx, 0, wz];
        cloth.settle(0.5, w, GRAVITY);
        for (const dt of frames) cloth.advance(dt, w, GRAVITY);
        for (const value of cloth.positions) assert.ok(Number.isFinite(value));
        // The luff column lies exactly on the line from tack to head.
        const across = cloth.cols + 1;
        for (let i = 0; i <= cloth.rows; i++) {
          const v = i / cloth.rows;
          const p = i * across * 3;
          assert.ok(Math.abs(cloth.positions[p]! - 0) < 1e-5);
          assert.ok(Math.abs(cloth.positions[p + 1]! - (3.7 + (18.9 - 3.7) * v)) < 1e-4);
        }
        // Clew held where the boom is.
        assert.ok(Math.abs(cloth.positions[cloth.cols * 3 + 2]! - -6.0) < 1e-4);
        assert.ok(cloth.maxStretch() < 0.3);
      }),
      { numRuns: 40 },
    );
  });

  it("is deterministic: the same calls give the same sail", () => {
    fc.assert(
      fc.property(wind, frameTimes, ([wx, wz], frames) => {
        const run = (): Float32Array => {
          const cloth = new SailCloth(MAINSAIL);
          for (const dt of frames) cloth.advance(dt, [wx, 0, wz], GRAVITY);
          return cloth.positions.slice();
        };
        assert.deepEqual(run(), run());
      }),
      { numRuns: 25 },
    );
  });

  it("fills to leeward: the belly goes the way the wind blows", () => {
    fc.assert(
      fc.property(fc.double({ min: 3, max: 10, noNaN: true }), fc.boolean(), (speed, toStarboard) => {
        const cloth = new SailCloth(MAINSAIL);
        const side = toStarboard ? 1 : -1;
        cloth.settle(2.5, [side * speed, 0, -speed * 0.3], GRAVITY);
        let belly = 0;
        for (let p = 0; p < cloth.vertexCount; p++) belly += cloth.positions[p * 3]!;
        assert.ok((belly / cloth.vertexCount) * side > 0.1);
      }),
      { numRuns: 16 },
    );
  });

  it("follows its corners when the rig moves, as it does on a boat that heels and tacks", () => {
    fc.assert(
      fc.property(
        wind,
        fc.array(
          fc.tuple(
            fc.double({ min: -1.2, max: 1.2, noNaN: true, noDefaultInfinity: true }),
            fc.double({ min: -0.4, max: 0.4, noNaN: true, noDefaultInfinity: true }),
          ),
          { minLength: 1, maxLength: 30 },
        ),
        ([wx, wz], moves) => {
          const cloth = new SailCloth(MAINSAIL);
          let tack: Vec3 = MAINSAIL.tack;
          let head: Vec3 = MAINSAIL.head;
          let clew: Vec3 = MAINSAIL.clew;
          for (const [boom, heel] of moves) {
            // Swing the boom about the mast and lean the mast over.
            tack = [Math.sin(heel) * 3.7, Math.cos(heel) * 3.7, 0.9];
            head = [Math.sin(heel) * 18.9, Math.cos(heel) * 18.9, 1.0];
            clew = [Math.sin(boom) * 6.9 + Math.sin(heel) * 3.8, Math.cos(heel) * 3.8, 0.9 - Math.cos(boom) * 6.9];
            cloth.setCorners(tack, head, clew);
            cloth.advance(1 / 30, [wx, 0, wz], GRAVITY);
          }
          for (const value of cloth.positions) assert.ok(Number.isFinite(value));
          const across = cloth.cols + 1;
          const at = (index: number): Vec3 => [
            cloth.positions[index * 3]!,
            cloth.positions[index * 3 + 1]!,
            cloth.positions[index * 3 + 2]!,
          ];
          const near = (a: Vec3, b: Vec3): boolean => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-3;
          assert.ok(near(at(0), tack));
          assert.ok(near(at(cloth.rows * across), head));
          assert.ok(near(at(cloth.cols), clew));
        },
      ),
      { numRuns: 25 },
    );
  });

  it("takes whole substeps and never more than its cap for one call", () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 5, noNaN: true }), (dt) => {
        const cloth = new SailCloth(MAINSAIL);
        const steps = cloth.advance(dt, [4, 0, -2], GRAVITY);
        assert.ok(Number.isInteger(steps) && steps >= 0 && steps <= 12);
        assert.ok(steps <= dt / SAIL_SUBSTEP_SEC + 1e-6);
      }),
      { numRuns: 60 },
    );
  });

  it("draws a fine surface through every simulated particle, with unit normals", () => {
    fc.assert(
      fc.property(wind, fc.integer({ min: 1, max: 4 }), ([wx, wz], factor) => {
        const cloth = new SailCloth(MAINSAIL);
        cloth.settle(0.4, [wx, 0, wz], GRAVITY);
        const fineRows = cloth.rows * factor;
        const fineCols = cloth.cols * factor;
        const fine = new Float32Array((fineRows + 1) * (fineCols + 1) * 3);
        const scratch = new Float32Array((cloth.rows + 1) * (fineCols + 1) * 3);
        upsampleGrid(cloth.positions, cloth.rows, cloth.cols, factor, fine, scratch);
        for (let i = 0; i <= cloth.rows; i++) {
          for (let j = 0; j <= cloth.cols; j++) {
            for (let c = 0; c < 3; c++) {
              const coarse = cloth.positions[(i * (cloth.cols + 1) + j) * 3 + c]!;
              const shown = fine[(i * factor * (fineCols + 1) + j * factor) * 3 + c]!;
              assert.ok(Math.abs(coarse - shown) < 1e-4);
            }
          }
        }
        const normals = new Float32Array(fine.length);
        gridNormals(fine, fineRows, fineCols, normals);
        for (let p = 0; p < normals.length; p += 3) {
          assert.ok(Math.abs(Math.hypot(normals[p]!, normals[p + 1]!, normals[p + 2]!) - 1) < 1e-4);
        }
      }),
      { numRuns: 20 },
    );
  });
});
