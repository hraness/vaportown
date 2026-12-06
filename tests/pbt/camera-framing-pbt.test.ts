import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  MAX_MOBILE_DISTANCE_SCALE,
  NARROW_ASPECT_THRESHOLD,
  computeCameraFraming,
} from "../../packages/mockups/src/webgl/camera-framing.ts";

describe("camera framing invariants (PBT)", () => {
  it("preserves exact visible aspect and zoom scale under arbitrary top/bottom bleed", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 280, max: 2560 }),
        fc.integer({ min: 240, max: 1200 }),
        fc.integer({ min: 0, max: 360 }),
        fc.integer({ min: 0, max: 420 }),
        (width, visibleHeight, bleedTop, bleedBottom) => {
          const base = computeCameraFraming({
            canvasWidth: width,
            canvasHeight: visibleHeight,
          });
          const extended = computeCameraFraming({
            canvasWidth: width,
            canvasHeight: visibleHeight + bleedTop + bleedBottom,
            bleedTop,
            bleedBottom,
          });

          assert.equal(extended.visibleHeight, base.visibleHeight);
          assert.ok(Math.abs(extended.visibleAspect - base.visibleAspect) < 1e-12);
          assert.ok(Math.abs(extended.distanceScale - base.distanceScale) < 1e-12);

          // In Three.js setViewOffset(w, visibleHeight, 0, -bleedTop, w, canvasHeight),
          // the vertical frustum height scales by canvasHeight / visibleHeight, so
          // CSS pixels per world unit (canvasHeight / frustumHeight) is invariant.
          const frustumHeightRatio = extended.canvasHeight / extended.visibleHeight;
          const pixelsPerFrustumUnit = extended.canvasHeight / frustumHeightRatio;
          assert.ok(Math.abs(pixelsPerFrustumUnit - base.canvasHeight) < 1e-9);
        },
      ),
      { numRuns: 400 },
    );
  });

  it("keeps desktop at 1.0 and scales mobile distance monotonically within bounds", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 240, max: 2400 }),
        fc.integer({ min: 240, max: 2400 }),
        fc.integer({ min: 280, max: 1000 }),
        (w1, w2, h) => {
          const narrowW = Math.min(w1, w2);
          const wideW = Math.max(w1, w2);
          const narrow = computeCameraFraming({ canvasWidth: narrowW, canvasHeight: h });
          const wide = computeCameraFraming({ canvasWidth: wideW, canvasHeight: h });

          assert.ok(narrow.distanceScale >= 1 && narrow.distanceScale <= MAX_MOBILE_DISTANCE_SCALE);
          assert.ok(wide.distanceScale >= 1 && wide.distanceScale <= MAX_MOBILE_DISTANCE_SCALE);
          assert.ok(narrow.distanceScale >= wide.distanceScale - 1e-12);

          if (wide.visibleAspect >= NARROW_ASPECT_THRESHOLD) {
            assert.equal(wide.distanceScale, 1);
          }
        },
      ),
      { numRuns: 400 },
    );
  });
});
