import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  MAX_PLACE_LATITUDE_DEG,
  MS_PER_DAY,
  MS_PER_HOUR,
  TIME_OF_DAY_PRESETS,
  evaluateSeascapeAt,
  findNextOccurrence,
  placeUtcMs,
  type SeascapePlace,
  type TimePresetId,
} from "../../packages/mockups/src/webgl/seascape-sim.ts";

/** Evenly spread numbers (fc.double is spread over bit patterns, not values). */
const uniform = (min: number, max: number): fc.Arbitrary<number> =>
  fc.noBias(fc.integer({ min: 0, max: 2 ** 31 - 1 })).map((n) => min + (n / (2 ** 31 - 1)) * (max - min));

// Any place on Earth, with a clock offset that roughly matches its longitude.
const anyPlace: fc.Arbitrary<SeascapePlace> = fc
  .tuple(uniform(-90, 90), uniform(-180, 180), fc.integer({ min: -3, max: 3 }))
  .map(([latitudeDeg, longitudeDeg, zoneSlip]) => ({
    latitudeDeg,
    longitudeDeg,
    utcOffsetMinutes: (Math.round(longitudeDeg / 15) + zoneSlip) * 60,
  }));
// 2020 to 2040, as island wall-clock milliseconds.
const anyInstant = uniform(Date.UTC(2020, 0, 1), Date.UTC(2040, 0, 1));
const PRESET_IDS = TIME_OF_DAY_PRESETS.map((p) => p.id) as readonly TimePresetId[];

const at = (worldMs: number, place: SeascapePlace) =>
  evaluateSeascapeAt(worldMs, 0, "auto", "clear", { place });
const length = (v: { readonly 0: number; readonly 1: number; readonly 2: number }): number =>
  Math.hypot(v[0], v[1], v[2]);

describe("the sky for a real place (PBT)", () => {
  it("matches the almanac at known places and moments", () => {
    const greenwich: SeascapePlace = { latitudeDeg: 51.48, longitudeDeg: 0, utcOffsetMinutes: 0 };
    // Summer solstice 2026: transit 61.9° up, sunrise 03:43 and sunset 20:21 UTC.
    assert.ok(Math.abs(at(Date.parse("2026-06-21T12:00:00Z"), greenwich).sunElevationDeg - 61.95) < 0.3);
    assert.ok(Math.abs(at(Date.parse("2026-06-21T03:43:00Z"), greenwich).sunElevationDeg + 0.83) < 0.4);
    assert.ok(Math.abs(at(Date.parse("2026-06-21T20:21:00Z"), greenwich).sunElevationDeg + 0.83) < 0.4);
    // The clock is the visitor's: Tokyo's winter transit is near 11:39 local, about 30.9° up.
    const tokyo: SeascapePlace = { latitudeDeg: 35.68, longitudeDeg: 139.77, utcOffsetMinutes: 540 };
    assert.ok(Math.abs(at(Date.parse("2026-12-21T11:39:00Z"), tokyo).sunElevationDeg - 30.9) < 0.3);
    assert.equal(placeUtcMs(Date.parse("2026-12-21T11:39:00Z"), tokyo), Date.parse("2026-12-21T02:39:00Z"));
    // New moon 9 December 2026, full moon 24 December 2026.
    const newMoon = at(Date.parse("2026-12-09T01:00:00Z"), greenwich);
    const fullMoon = at(Date.parse("2026-12-24T01:30:00Z"), greenwich);
    assert.ok(newMoon.moonIllumination < 0.02 && newMoon.moonPhaseLabel === "New Moon");
    assert.ok(fullMoon.moonIllumination > 0.98 && fullMoon.moonPhaseLabel === "Full Moon");
    // A full moon rises as the sun sets.
    const evening = at(Date.parse("2026-12-24T16:05:00Z"), greenwich);
    assert.ok(Math.abs(evening.sunElevationDeg) < 3 && Math.abs(evening.moonElevationDeg) < 3);
  });

  it("stays finite, unit-length and in range at any place and time", () => {
    fc.assert(
      fc.property(anyPlace, anyInstant, (place, worldMs) => {
        const s = at(worldMs, place);
        assert.equal(s.realSky, true);
        for (const dir of [s.sunDir, s.moonDir, s.moonSunDir, s.keyLightDir]) {
          assert.ok(Math.abs(length(dir) - 1) < 1e-6);
        }
        assert.ok(s.sunElevationDeg >= -90 && s.sunElevationDeg <= 90);
        assert.ok(s.moonElevationDeg >= -90 && s.moonElevationDeg <= 90);
        assert.ok(s.moonIllumination >= 0 && s.moonIllumination <= 1);
        assert.ok(s.lunarAgeDays >= 0 && s.lunarAgeDays < 29.54);
        // The scene's Sun and Moon stand at the heights the state reports.
        assert.ok(Math.abs(Math.asin(s.sunDir[1]) * (180 / Math.PI) - s.sunElevationDeg) < 0.01);
        assert.ok(Math.abs(Math.asin(s.moonDir[1]) * (180 / Math.PI) - s.moonElevationDeg) < 0.01);
        // The Moon is lit from its real elongation, whatever the composed bearings.
        const dot = s.moonDir[0] * s.moonSunDir[0] + s.moonDir[1] * s.moonSunDir[1] + s.moonDir[2] * s.moonSunDir[2];
        assert.ok(Math.abs(dot - (1 - 2 * s.moonIllumination)) < 0.01);
        assert.deepEqual(at(worldMs, place), s);
      }),
      { numRuns: 400 },
    );
  });

  it("gives the Sun the real noon height for the latitude and season, within the clamp", () => {
    fc.assert(
      fc.property(uniform(-90, 90), uniform(-180, 180), fc.integer({ min: 0, max: 7300 }), (lat, lon, day) => {
        const place: SeascapePlace = { latitudeDeg: lat, longitudeDeg: lon, utcOffsetMinutes: Math.round(lon / 15) * 60 };
        const dayStart = Date.UTC(2020, 0, 1) + day * MS_PER_DAY;
        let highest = -90;
        for (let minute = 0; minute < 1440; minute += 10) {
          highest = Math.max(highest, at(dayStart + minute * 60_000, place).sunElevationDeg);
        }
        // Noon height is 90° minus the gap between latitude and the Sun's declination (at most 23.44°).
        const clamped = Math.max(-MAX_PLACE_LATITUDE_DEG, Math.min(MAX_PLACE_LATITUDE_DEG, lat));
        assert.ok(highest <= 90 - Math.max(0, Math.abs(clamped) - 23.45) + 0.2);
        assert.ok(highest >= 90 - (Math.abs(clamped) + 23.45) - 0.2);
        // Within the clamp there is a sunrise and a sunset every day of the year.
        let lowest = 90;
        for (let minute = 0; minute < 1440; minute += 10) {
          lowest = Math.min(lowest, at(dayStart + minute * 60_000, place).sunElevationDeg);
        }
        assert.ok(highest > 0.5 && lowest < -0.5);
      }),
      { numRuns: 60 },
    );
  });

  it("moves the Sun and Moon smoothly, with no jump across the sky", () => {
    fc.assert(
      fc.property(anyPlace, anyInstant, (place, worldMs) => {
        const a = at(worldMs, place);
        const b = at(worldMs + 20_000, place);
        // Twenty seconds: about a degree at the very most (a body that is up
        // for only a few hours crosses the island's sky in that time).
        for (const [p, q] of [
          [a.sunDir, b.sunDir],
          [a.moonDir, b.moonDir],
          [a.moonSunDir, b.moonSunDir],
        ] as const) {
          assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.025);
        }
      }),
      { numRuns: 500 },
    );
    // Regression: when composed sun.dir passes opposite composed moon.dir at dusk, moonSunDir must not snap.
    const oslo: SeascapePlace = { latitudeDeg: 60, longitudeDeg: 0, utcOffsetMinutes: 0 };
    const baseMs = Date.UTC(2026, 8, 20, 18, 31, 30);
    for (let s = 0; s < 120; s++) {
      const a = at(baseMs + s * 1000, oslo);
      const b = at(baseMs + (s + 1) * 1000, oslo);
      const step = Math.hypot(
        a.moonSunDir[0] - b.moonSunDir[0],
        a.moonSunDir[1] - b.moonSunDir[1],
        a.moonSunDir[2] - b.moonSunDir[2],
      );
      assert.ok(step < 0.005, `moonSunDir jumped by ${step} at +${s}s`);
    }
  });

  it("sets every low afternoon Sun over the open water left of the desk", () => {
    fc.assert(
      fc.property(uniform(-64, 64), uniform(-180, 180), fc.integer({ min: 0, max: 7300 }), (lat, lon, day) => {
        const place: SeascapePlace = { latitudeDeg: lat, longitudeDeg: lon, utcOffsetMinutes: Math.round(lon / 15) * 60 };
        const from = Date.UTC(2020, 0, 1) + day * MS_PER_DAY + 9 * MS_PER_HOUR;
        const when = findNextOccurrence("sunset", from, 31, place);
        const s = at(when, place);
        // (Where the midwinter Sun never climbs past the preset's height, the
        // preset goes to its noon instead, and where it barely does, the Sun
        // is still on its way round from the south at that height: above
        // about 61° for a few weeks round the solstice. Neither is the case here.)
        let noonHeight = -90;
        for (let minute = -720; minute <= 0; minute += 10) {
          noonHeight = Math.max(noonHeight, at(when + minute * 60_000, place).sunElevationDeg);
        }
        if (Math.abs(s.sunElevationDeg - 3.4) < 0.2 && noonHeight > 6) {
          // The window between the west islands and the laptop.
          assert.ok(s.sunDir[0] > -0.6 && s.sunDir[0] < -0.3 && s.sunDir[2] < 0);
        }
      }),
      { numRuns: 120 },
    );
  });

  it("always finds somewhere for a preset to go, however far north", () => {
    fc.assert(
      fc.property(anyPlace, anyInstant, fc.constantFrom(...PRESET_IDS), (place, from, id) => {
        const started = performance.now();
        const t = findNextOccurrence(id, from, 31, place);
        assert.ok(Number.isFinite(t));
        assert.ok(t >= from && t - from <= 31.1 * MS_PER_DAY);
        // Sun-height presets never send the visitor more than two days ahead.
        if (id !== "night" && id !== "milkyway") assert.ok(t - from <= 2.01 * MS_PER_DAY);
        assert.ok(performance.now() - started < 400);
        const s = at(t, place);
        if (id === "dusk" || id === "milkyway" || id === "night") assert.ok(s.sunElevationDeg < 6);
        if (id === "night") assert.ok(s.moonElevationDeg > -1 && s.moonIllumination >= 0.18);
        if (id === "noon") assert.ok(s.sunElevationDeg > -0.5);
      }),
      { numRuns: 150 },
    );
    // High-latitude summer afternoons where the Moon never sets through 6.2° after sundown still find a real night Moon.
    for (const [lat, lon, iso] of [
      [64.15, -21.94, "2025-07-02T14:00:00Z"],
      [65.0, 25.47, "2026-06-20T14:00:00Z"],
      [61.22, -149.9, "2026-06-25T14:00:00Z"],
    ] as const) {
      const place: SeascapePlace = { latitudeDeg: lat, longitudeDeg: lon, utcOffsetMinutes: 0 };
      const from = Date.parse(iso);
      const when = findNextOccurrence("night", from, 31, place);
      const s = at(when, place);
      assert.ok(when > from && s.sunElevationDeg < 2 && s.moonElevationDeg > 0 && s.moonIllumination >= 0.25);
    }
  });

  it("keeps the island's own sky exactly as it was when no place is given", () => {
    fc.assert(
      fc.property(anyInstant, fc.constantFrom(...PRESET_IDS), (worldMs, id) => {
        const own = evaluateSeascapeAt(worldMs, 3, "auto", "auto");
        assert.deepEqual(evaluateSeascapeAt(worldMs, 3, "auto", "auto", {}), own);
        assert.deepEqual(evaluateSeascapeAt(worldMs, 3, "auto", "auto", { place: null, localWeather: null }), own);
        assert.equal(own.realSky, false);
        assert.equal(own.weatherSource, "island");
        assert.deepEqual(own.moonSunDir, own.sunDir);
        assert.equal(findNextOccurrence(id, worldMs, 31, null), findNextOccurrence(id, worldMs));
      }),
      { numRuns: 60 },
    );
  });
});
