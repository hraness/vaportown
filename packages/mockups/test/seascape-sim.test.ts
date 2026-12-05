import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_START_CLOCK_HOUR,
  SEA_STATE_PRESETS,
  TIME_OF_DAY_PRESETS,
  evaluateSeascapeState,
  formatCoastalClock,
  wrapClockHour,
} from "../src/webgl/seascape-sim.ts";

describe("seascape-sim diurnal & coastal coupling", () => {
  it("evaluates golden-hour default with sun framed in the NW Pacific sky window", () => {
    const s = evaluateSeascapeState(DEFAULT_START_CLOCK_HOUR, 0, "auto");
    assert.equal(s.formattedClock, "19:40");
    assert.equal(s.phaseId, "golden");
    assert.ok(s.sunElevationDeg > 5 && s.sunElevationDeg < 8.5);
    // NW sky window (-X left of MacBook lid, -Z forward over Pacific bay)
    assert.ok(s.sunDir[0] < -0.45 && s.sunDir[2] < -0.75);
    assert.ok(s.goldenHourFactor > 0.8);
    assert.equal(s.birdActivity, 1);
  });

  it("activates green flash window right as the solar disk kisses 0° horizon", () => {
    const sunsetKiss = evaluateSeascapeState(20.26, 10, "auto");
    const midday = evaluateSeascapeState(13.15, 10, "auto");
    assert.ok(Math.abs(sunsetKiss.sunElevationDeg) < 1.0);
    assert.ok(sunsetKiss.greenFlashFactor > 0.85);
    assert.equal(midday.greenFlashFactor, 0);
  });

  it("frames the illuminated Moon over the bay in Moon preset and clears it for Stars preset", () => {
    const moonPreset = TIME_OF_DAY_PRESETS.find((p) => p.id === "night")!;
    const starsPreset = TIME_OF_DAY_PRESETS.find((p) => p.id === "milkyway")!;

    const moonState = evaluateSeascapeState(moonPreset.clockHour, 20, "moderate");
    const starsState = evaluateSeascapeState(starsPreset.clockHour, 20, "fresh");

    assert.ok(moonState.moonElevationDeg > 4 && moonState.moonElevationDeg < 8);
    assert.ok(moonState.moonDir[0] < -0.4 && moonState.moonDir[2] < -0.8);
    assert.ok(moonState.moonIllumination > 0.45);
    assert.equal(moonState.keyboardBacklight, 1);
    assert.equal(moonState.beaconIntensity, 1);

    assert.ok(starsState.moonElevationDeg < -4);
    assert.ok(starsState.darkSkyClarity > 0.9);
    assert.ok(starsState.bioluminescence > 0.75);
  });

  it("wraps negative and multi-day clock hours cleanly into [0, 24)", () => {
    assert.equal(wrapClockHour(0), 0);
    assert.equal(wrapClockHour(24), 0);
    assert.equal(wrapClockHour(-1e-17), 0);
    assert.equal(wrapClockHour(-6), 18);
    assert.equal(formatCoastalClock(6.5), "06:30");
    assert.equal(SEA_STATE_PRESETS.length, 4);
  });
});
