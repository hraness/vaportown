import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_START_CLOCK_HOUR,
  MS_PER_HOUR,
  REFERENCE_WORLD_DAY_MS,
  SEA_STATE_PRESETS,
  evaluateSeascapeAt,
  evaluateSeascapeState,
  findNextOccurrence,
  formatCoastalClock,
  wrapClockHour,
} from "../src/webgl/seascape-sim.ts";

describe("seascape-sim diurnal & coastal coupling", () => {
  it("evaluates golden-hour default with sun framed in the NW Pacific sky window", () => {
    const s = evaluateSeascapeState(DEFAULT_START_CLOCK_HOUR, 0, "auto");
    assert.equal(s.formattedClock, "19:57");
    assert.equal(s.phaseId, "golden");
    // Low enough to sit in the band of sky beside the lid, high enough to be a whole disk.
    assert.ok(s.sunElevationDeg > 2.5 && s.sunElevationDeg < 4.5);
    // Open water left of the MacBook lid (-X), out over the bay (-Z)
    assert.ok(s.sunDir[0] < -0.3 && s.sunDir[2] < -0.8);
    assert.ok(s.goldenHourFactor > 0.8);
    assert.ok(s.birdActivity > 0.9);
    // The three-argument form is the reference day under a clear sky.
    assert.equal(s.skyPreset, "clear");
    assert.equal(s.fogAmount, 0);
  });

  it("activates green flash window right as the solar disk kisses 0° horizon", () => {
    const sunsetKiss = evaluateSeascapeState(20.26, 10, "auto");
    const midday = evaluateSeascapeState(13.15, 10, "auto");
    assert.ok(Math.abs(sunsetKiss.sunElevationDeg) < 1.0);
    assert.ok(sunsetKiss.greenFlashFactor > 0.85);
    assert.equal(midday.greenFlashFactor, 0);
  });

  it("finds the next moonset over the bay for Moon and the next dark sky for Stars", () => {
    const from = REFERENCE_WORLD_DAY_MS + 15 * MS_PER_HOUR;
    const moonMs = findNextOccurrence("night", from);
    const starsMs = findNextOccurrence("milkyway", from);
    assert.ok(moonMs > from && starsMs > from);

    const moonState = evaluateSeascapeAt(moonMs, 20, "moderate", "clear");
    assert.ok(Math.abs(moonState.moonElevationDeg - 6.2) < 0.2);
    assert.ok(moonState.moonDir[0] < -0.3 && moonState.moonDir[2] < -0.8);
    assert.ok(moonState.moonIllumination >= 0.28);
    assert.ok(moonState.sunElevationDeg < -12);
    assert.equal(moonState.keyboardBacklight, 1);
    assert.equal(moonState.beaconIntensity, 1);

    const starsState = evaluateSeascapeAt(starsMs, 20, "fresh", "clear");
    assert.ok(starsState.moonElevationDeg < -6);
    assert.ok(starsState.sunElevationDeg < -18);
    assert.ok(starsState.darkSkyClarity > 0.95);
    assert.ok(starsState.bioluminescence > 0.75);
  });

  it("puts the sun where each daytime preset promises", () => {
    const from = Date.UTC(2026, 11, 5, 15);
    const at = (id: "dawn" | "noon" | "sunset" | "dusk") =>
      evaluateSeascapeAt(findNextOccurrence(id, from), 0, "auto", "clear");
    assert.ok(Math.abs(at("dawn").sunElevationDeg - 1.4) < 0.1);
    assert.ok(at("noon").sunElevationDeg > 65);
    assert.ok(Math.abs(at("sunset").sunElevationDeg - 3.4) < 0.1);
    assert.ok(Math.abs(at("dusk").sunElevationDeg + 5.0) < 0.1);
    // Each lands within a day, and sunset and dusk frame the sun's place over open water.
    assert.ok(findNextOccurrence("sunset", from) - from <= 24 * MS_PER_HOUR);
    assert.ok(at("sunset").sunDir[0] < -0.3 && at("sunset").sunDir[2] < -0.8);
  });

  it("turns the star sphere with a proper rotation that keeps Polaris at the pole", () => {
    const s = evaluateSeascapeAt(REFERENCE_WORLD_DAY_MS + 2 * MS_PER_HOUR, 0, "auto", "clear");
    const later = evaluateSeascapeAt(REFERENCE_WORLD_DAY_MS + 5 * MS_PER_HOUR, 0, "auto", "clear");
    const m = s.celestialToWorld;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        let dot = 0;
        for (let k = 0; k < 3; k++) dot += m[r * 3 + k]! * m[c * 3 + k]!;
        assert.ok(Math.abs(dot - (r === c ? 1 : 0)) < 1e-9);
      }
    }
    // The celestial pole (equatorial +Z) stands at the island's latitude and does not move.
    const pole = [m[2]!, m[5]!, m[8]!];
    assert.ok(Math.abs((Math.asin(pole[1]!) * 180) / Math.PI - 36.24) < 0.01);
    assert.ok(Math.abs(later.celestialToWorld[5]! - pole[1]!) < 1e-9);
    assert.ok(Math.abs(later.celestialToWorld[2]! - pole[0]!) < 1e-9);
    // Three hours later the equatorial sky has turned 45 degrees about it.
    assert.ok(Math.abs(later.celestialToWorld[1]! - m[1]!) > 0.5);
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
