import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  MAX_MOBILE_DISTANCE_SCALE,
  NARROW_ASPECT_THRESHOLD,
  computeCameraFraming,
} from "../src/webgl/camera-framing.ts";

describe("camera framing", () => {
  it("keeps desktop distanceScale at 1 and preserves exact apparent zoom with vertical bleed", () => {
    const base = computeCameraFraming({
      canvasWidth: 1440,
      canvasHeight: 660,
    });
    assert.equal(base.visibleHeight, 660);
    assert.equal(base.distanceScale, 1);
    assert.equal(base.hasViewOffset, false);

    const extended = computeCameraFraming({
      canvasWidth: 1440,
      canvasHeight: 660 + 160 + 320,
      bleedTop: 160,
      bleedBottom: 320,
    });
    assert.equal(extended.visibleHeight, 660);
    assert.equal(extended.visibleAspect, base.visibleAspect);
    assert.equal(extended.distanceScale, 1);
    assert.equal(extended.hasViewOffset, true);
    assert.equal(extended.bleedTop, 160);
    assert.equal(extended.bleedBottom, 320);
  });

  it("zooms out smoothly on narrow/mobile viewports so the coastal landscape stays visible", () => {
    const tablet = computeCameraFraming({
      canvasWidth: 768,
      canvasHeight: 676 + 120 + 220,
      bleedTop: 120,
      bleedBottom: 220,
    });
    const phone = computeCameraFraming({
      canvasWidth: 390,
      canvasHeight: 557 + 101 + 202,
      bleedTop: 101,
      bleedBottom: 202,
    });

    assert.ok(tablet.visibleAspect < NARROW_ASPECT_THRESHOLD);
    assert.ok(tablet.distanceScale > 1.05);
    assert.ok(phone.distanceScale > tablet.distanceScale);
    assert.ok(phone.distanceScale <= MAX_MOBILE_DISTANCE_SCALE);
  });

  it("clamps pathological bleed values so visibleHeight never collapses", () => {
    const clamped = computeCameraFraming({
      canvasWidth: 390,
      canvasHeight: 300,
      bleedTop: 200,
      bleedBottom: 300,
    });
    assert.ok(clamped.visibleHeight >= 1);
    assert.ok(Number.isFinite(clamped.visibleAspect));
    assert.ok(clamped.distanceScale >= 1 && clamped.distanceScale <= MAX_MOBILE_DISTANCE_SCALE);
  });
});
