import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  SEA_STATE_PRESETS,
  TIME_OF_DAY_PRESETS,
  evaluateSeascapeState,
  formatCoastalClock,
  wrapClockHour,
  type SeaStatePreset,
} from "../../packages/mockups/src/webgl/seascape-sim.ts";

const SEA_PRESET_IDS: readonly SeaStatePreset[] = SEA_STATE_PRESETS.map((p) => p.id);

describe("seascape-sim physical invariants (PBT)", () => {
  it("preserves unit vectors, bounded radiometric weights, and finite outputs for all inputs", () => {
    fc.assert(
      fc.property(
        fc.double({ min: -720, max: 720, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0, max: 100_000, noNaN: true, noDefaultInfinity: true }),
        fc.constantFrom(...SEA_PRESET_IDS),
        (rawHour, elapsed, seaPreset) => {
          const s = evaluateSeascapeState(rawHour, elapsed, seaPreset);

          assert.ok(s.clockHour >= 0 && s.clockHour < 24);
          assert.match(s.formattedClock, /^\d{2}:\d{2}$/);
          assert.match(s.backdropCssHex, /^#[0-9a-f]{6}$/);

          for (const vec of [s.sunDir, s.moonDir, s.keyLightDir]) {
            const len = Math.hypot(vec[0], vec[1], vec[2]);
            assert.ok(
              Math.abs(len - 1) < 1e-3,
              `expected unit vector, got length ${len}`,
            );
          }

          const windLen = Math.hypot(s.windDirXZ[0], s.windDirXZ[1]);
          assert.ok(Math.abs(windLen - 1) < 1e-3);

          // Key shadow-casting light must never dip below horizon (prevents planar shadow acne)
          assert.ok(s.keyLightDir[1] >= 0.08);

          for (const unitVal of [
            s.daylightFactor,
            s.goldenHourFactor,
            s.twilightFactor,
            s.nightFactor,
            s.darkSkyClarity,
            s.greenFlashFactor,
            s.bioluminescence,
            s.keyboardBacklight,
            s.beaconIntensity,
            s.birdActivity,
            s.moonIllumination,
            s.gustStrength,
            s.whitecapCoverage,
          ]) {
            assert.ok(
              Number.isFinite(unitVal) && unitVal >= 0 && unitVal <= 1,
              `out-of-range [0,1] value: ${unitVal}`,
            );
          }

          // Tide offset must never submerge the cove boat dock (DOCK_Y = -24.8 vs OCEAN_Y = -28.0)
          assert.ok(-28.0 + s.tideOffsetUnits < -25.8);
          assert.ok(s.waterTurbulence >= 0.15 && s.waterTurbulence <= 1.45);
        },
      ),
      { numRuns: 300 },
    );
  });

  it("is 24-hour periodic in solar elevation, tide derivable solar hour, and formatted clock", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 24, noNaN: true, noDefaultInfinity: true }),
        fc.integer({ min: -5, max: 5 }),
        (hour, kDays) => {
          const a = evaluateSeascapeState(hour, 10.0, "auto");
          const b = evaluateSeascapeState(hour + kDays * 24, 10.0, "auto");
          const rawDiff = Math.abs(a.clockHour - b.clockHour);
          const circularDiff = Math.min(rawDiff, 24 - rawDiff);
          assert.ok(circularDiff < 1e-9, `circularDiff=${circularDiff}`);
          if (circularDiff < 1e-12) {
            assert.equal(a.formattedClock, b.formattedClock);
          }
          assert.ok(Math.abs(a.sunElevationDeg - b.sunElevationDeg) < 1e-3);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("is strictly continuous across every minute of the 24h cycle including midnight 00:00", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 24, noNaN: true, noDefaultInfinity: true }),
        (hour) => {
          const dt = 0.002; // ~7.2 seconds of clock time
          const a = evaluateSeascapeState(hour, 10.0, "auto");
          const b = evaluateSeascapeState(hour + dt, 10.0, "auto");
          assert.ok(Math.abs(a.sunElevationDeg - b.sunElevationDeg) < 0.1);
          assert.ok(Math.abs(a.moonElevationDeg - b.moonElevationDeg) < 0.1);
          assert.ok(Math.abs(a.tideLevel - b.tideLevel) < 0.01);
        },
      ),
      { numRuns: 250 },
    );
  });

  it("orders sea-state presets monotonically in wind speed and water turbulence", () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 24, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0, max: 5000, noNaN: true, noDefaultInfinity: true }),
        (hour, elapsed) => {
          const calm = evaluateSeascapeState(hour, elapsed, "calm");
          const mod = evaluateSeascapeState(hour, elapsed, "moderate");
          const fresh = evaluateSeascapeState(hour, elapsed, "fresh");
          assert.ok(calm.windSpeedMps < mod.windSpeedMps);
          assert.ok(mod.windSpeedMps < fresh.windSpeedMps);
          assert.ok(calm.waterTurbulence < mod.waterTurbulence);
          assert.ok(mod.waterTurbulence < fresh.waterTurbulence);
        },
      ),
      { numRuns: 120 },
    );
  });

  it("couples diurnal ecology, MacBook ALS backlight, and coastal beacons consistently across presets", () => {
    const byId = Object.fromEntries(
      TIME_OF_DAY_PRESETS.map((p) => [p.id, evaluateSeascapeState(p.clockHour, 15.0)]),
    );

    // Solar noon: high sun, zero keyboard backlight, zero beacons, active birds, zero bioluminescence
    assert.ok(byId.noon!.sunElevationDeg > 65);
    assert.equal(byId.noon!.keyboardBacklight, 0);
    assert.equal(byId.noon!.beaconIntensity, 0);
    assert.equal(byId.noon!.bioluminescence, 0);
    assert.equal(byId.noon!.birdActivity, 1);

    // Golden sunset: framed over NW Pacific bay (-X, -Z), warm golden factor high
    assert.ok(byId.sunset!.sunElevationDeg > 4 && byId.sunset!.sunElevationDeg < 12);
    assert.ok(byId.sunset!.sunDir[0] < -0.25 && byId.sunset!.sunDir[2] < -0.75);
    assert.ok(byId.sunset!.goldenHourFactor > 0.75);

    // Moonlit bay: Moon framed above NW Pacific horizon, keyboard backlight & beacons fully lit
    assert.ok(byId.night!.moonElevationDeg > 4 && byId.night!.moonElevationDeg < 14);
    assert.ok(byId.night!.moonDir[2] < -0.8);
    assert.equal(byId.night!.keyboardBacklight, 1);
    assert.equal(byId.night!.beaconIntensity, 1);
    assert.equal(byId.night!.birdActivity, 0);

    // Dark-sky Milky Way core: both Sun (< -15°) and Moon (< 0°) below horizon -> peak darkSkyClarity & bioluminescence
    assert.ok(byId.milkyway!.sunElevationDeg < -15);
    assert.ok(byId.milkyway!.moonElevationDeg < 0);
    assert.ok(byId.milkyway!.darkSkyClarity > byId.night!.darkSkyClarity);
    assert.ok(byId.milkyway!.bioluminescence > 0.6);

    assert.equal(formatCoastalClock(0), "00:00");
    assert.equal(formatCoastalClock(13.5), "13:30");
  });
});
