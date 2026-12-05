import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  MS_PER_HOUR,
  REFERENCE_WORLD_DAY_MS,
  SEA_STATE_PRESETS,
  SYNODIC_MONTH_DAYS,
  TIME_OF_DAY_PRESETS,
  clockHourAt,
  evaluateSeascapeAt,
  evaluateSeascapeState,
  findNextOccurrence,
  formatCoastalClock,
  wrapClockHour,
  type SeaStatePreset,
  type SkyPreset,
  type TimePresetId,
} from "../../packages/mockups/src/webgl/seascape-sim.ts";

const SEA_PRESET_IDS: readonly SeaStatePreset[] = SEA_STATE_PRESETS.map((p) => p.id);

/**
 * A number spread evenly over a range. fc.double is spread evenly over bit
 * patterns instead, which for a range starting at zero puts nearly every
 * sample within a millisecond of zero: no use for "at any time of any day".
 */
const uniform = (min: number, max: number): fc.Arbitrary<number> =>
  fc.noBias(fc.integer({ min: 0, max: 2 ** 31 - 1 })).map((n) => min + (n / (2 ** 31 - 1)) * (max - min));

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

  it("is continuous from moment to moment across whole days, midnight included", () => {
    fc.assert(
      fc.property(
        uniform(-72, 72),
        (hoursFromReference) => {
          const t = REFERENCE_WORLD_DAY_MS + hoursFromReference * MS_PER_HOUR;
          const a = evaluateSeascapeAt(t, 10.0, "auto", "auto");
          const b = evaluateSeascapeAt(t + 7200, 10.0, "auto", "auto");
          assert.ok(Math.abs(a.sunElevationDeg - b.sunElevationDeg) < 0.1);
          assert.ok(Math.abs(a.moonElevationDeg - b.moonElevationDeg) < 0.1);
          assert.ok(Math.abs(a.tideLevel - b.tideLevel) < 0.01);
          // Weather drifts over hours: seven seconds never shows a step.
          assert.ok(Math.abs(a.fogAmount - b.fogAmount) < 0.01);
          assert.ok(Math.abs(a.cloudCover - b.cloudCover) < 0.01);
          assert.ok(Math.abs(a.vaporDensityScale - b.vaporDensityScale) < 0.02);
        },
      ),
      { numRuns: 250 },
    );
  });

  it("keeps weather, lunar phase and sky rotation in range at any island time", () => {
    fc.assert(
      fc.property(
        uniform(-4e11, 4e12),
        fc.constantFrom("auto", "clear", "mist", "fog", "storm") as fc.Arbitrary<SkyPreset>,
        (worldMs, sky) => {
          const s = evaluateSeascapeAt(worldMs, 3.0, "auto", sky);
          for (const v of [s.fogAmount, s.cloudCover, s.stormActivity, s.auroraActivity, s.lightningFlash, s.moonIllumination]) {
            assert.ok(v >= 0 && v <= 1);
          }
          assert.ok(s.lunarAgeDays >= 0 && s.lunarAgeDays < SYNODIC_MONTH_DAYS);
          assert.ok(Math.abs(s.clockHour - clockHourAt(worldMs)) < 1e-6);
          assert.equal(s.celestialToWorld.length, 9);
          const m = s.celestialToWorld;
          // A rotation: each row is a unit vector.
          for (let r = 0; r < 3; r++) {
            assert.ok(Math.abs(Math.hypot(m[r * 3]!, m[r * 3 + 1]!, m[r * 3 + 2]!) - 1) < 1e-9);
          }
          if (sky === "clear") assert.equal(s.fogAmount, 0);
          if (sky === "fog") assert.ok(s.fogAmount > 0.8);
          const again = evaluateSeascapeAt(worldMs, 3.0, "auto", sky);
          assert.deepEqual(again, s);
        },
      ),
      { numRuns: 200 },
    );
  });

  it("finds each time preset at or after the asking time, with its promise kept", () => {
    fc.assert(
      fc.property(
        uniform(0, 400),
        fc.constantFrom("dawn", "noon", "sunset", "dusk") as fc.Arbitrary<TimePresetId>,
        (daysOn, id) => {
          const from = REFERENCE_WORLD_DAY_MS + daysOn * 24 * MS_PER_HOUR;
          const t = findNextOccurrence(id, from);
          assert.ok(t >= from && t - from <= 24.1 * MS_PER_HOUR);
          const s = evaluateSeascapeAt(t, 0, "auto", "clear");
          const want = { dawn: 1.4, noon: NaN, sunset: 3.4, dusk: -5.0 }[id];
          if (id === "noon") assert.ok(s.sunElevationDeg > 60);
          else assert.ok(Math.abs(s.sunElevationDeg - want) < 0.15);
        },
      ),
      { numRuns: 24 },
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
    const from = REFERENCE_WORLD_DAY_MS + 15 * MS_PER_HOUR;
    const byId = Object.fromEntries(
      TIME_OF_DAY_PRESETS.map((p) => [
        p.id,
        evaluateSeascapeAt(findNextOccurrence(p.id, from), 15.0, "auto", "clear"),
      ]),
    );

    // Solar noon: high sun, zero keyboard backlight, zero beacons, active birds, zero bioluminescence
    assert.ok(byId.noon!.sunElevationDeg > 65);
    assert.equal(byId.noon!.keyboardBacklight, 0);
    assert.equal(byId.noon!.beaconIntensity, 0);
    assert.equal(byId.noon!.bioluminescence, 0);
    assert.equal(byId.noon!.birdActivity, 1);

    // Golden sunset: framed over NW Pacific bay (-X, -Z), warm golden factor high
    assert.ok(byId.sunset!.sunElevationDeg > 2 && byId.sunset!.sunElevationDeg < 5);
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
