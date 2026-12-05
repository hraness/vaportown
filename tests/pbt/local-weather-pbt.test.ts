import assert from "node:assert/strict";
import { describe, it } from "node:test";
import fc from "fast-check";
import {
  LOCAL_WEATHER_VERSION,
  WEATHER_GRID_DEG,
  describeLocalWeather,
  localTemperatureAt,
  localWeatherAt,
  parseLocalWeather,
  placeOfWeather,
  rainAmountFor,
  snapToWeatherGrid,
  snowAmountFor,
  type LocalWeatherHour,
  type LocalWeatherPayload,
} from "../../packages/mockups/src/webgl/local-weather.ts";
import {
  MS_PER_HOUR,
  evaluateSeascapeAt,
  type LocalWeatherInput,
  type SkyPreset,
} from "../../packages/mockups/src/webgl/seascape-sim.ts";

const uniform = (min: number, max: number): fc.Arbitrary<number> =>
  fc.noBias(fc.integer({ min: 0, max: 2 ** 31 - 1 })).map((n) => min + (n / (2 ** 31 - 1)) * (max - min));

const START = Date.UTC(2026, 11, 5, 16);

const hourValues = fc.record({
  cloud: uniform(0, 1),
  fog: uniform(0, 1),
  rain: fc.oneof(fc.constant(0), uniform(0, 30)),
  snow: fc.oneof(fc.constant(0), uniform(0, 12)),
  wind: uniform(0, 35),
  windFrom: uniform(0, 360),
  thunder: fc.oneof(fc.constant(0), uniform(0, 1)),
  temp: uniform(-40, 45),
});

// A forecast the way the Worker sends it: hourly, starting on the hour.
const forecast: fc.Arbitrary<LocalWeatherPayload> = fc
  .array(hourValues, { minLength: 2, maxLength: 60 })
  .map((values) => ({
    v: LOCAL_WEATHER_VERSION,
    source: "test",
    attribution: "Synthetic",
    licenseUrl: "https://example.com/license",
    cell: { lat: 48.25, lon: 11.5 },
    precise: false,
    hours: values.map((value, index): LocalWeatherHour => ({ t: START + index * MS_PER_HOUR, ...value })),
  }));

function assertSample(sample: LocalWeatherInput): void {
  for (const value of [
    sample.weight,
    sample.cloudCover,
    sample.fogAmount,
    sample.rainAmount,
    sample.snowAmount,
    sample.stormActivity,
  ]) {
    assert.ok(Number.isFinite(value) && value >= 0 && value <= 1);
  }
  assert.ok(sample.weight > 0);
  assert.ok(sample.windSpeedMps >= 0 && sample.windSpeedMps <= 80);
  assert.ok(sample.windFromDeg >= 0 && sample.windFromDeg < 360.0001);
  assert.ok(sample.label.length > 0);
}

describe("the visitor's forecast (PBT)", () => {
  it("survives anything that is not a forecast", () => {
    for (const raw of [
      null,
      undefined,
      "",
      "not json",
      "[]",
      '{"status":"ok"}',
      '{"status":"unavailable","reason":"upstream"}',
      { v: 2, cell: { lat: 1, lon: 1 }, hours: [] },
      { v: 1, cell: { lat: 1, lon: 1 }, hours: [{ t: START }] },
      { v: 1, cell: { lat: 91, lon: 1 }, hours: [{ t: START }, { t: START + MS_PER_HOUR }] },
      { v: 1, cell: null, hours: [{ t: START }, { t: START + MS_PER_HOUR }] },
      { v: 1, cell: { lat: "1", lon: 1 }, hours: [{ t: START }, { t: START + MS_PER_HOUR }] },
      { v: 1, cell: { lat: 1, lon: 1 }, hours: "soon" },
    ]) {
      assert.equal(parseLocalWeather(raw), null);
    }
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        const parsed = parseLocalWeather(raw);
        if (parsed) {
          assert.ok(parsed.hours.length >= 2 && parsed.hours.length <= 96);
          for (const time of [parsed.hours[0]!.t - 1, parsed.hours[0]!.t, parsed.hours.at(-1)!.t]) {
            const sample = localWeatherAt(parsed, time);
            if (sample) assertSample(sample);
          }
        }
      }),
      { numRuns: 300 },
    );
  });

  it("clamps hostile numbers, drops bad hours and orders the rest", () => {
    const parsed = parseLocalWeather({
      v: 1,
      source: "x".repeat(500),
      attribution: 7,
      licenseUrl: "javascript:alert(1)",
      cell: { lat: 10, lon: 20 },
      precise: "yes",
      hours: [
        { t: START + 2 * MS_PER_HOUR, cloud: 9, rain: -4, wind: 1e9, windFrom: 720, thunder: Number.NaN, temp: 900 },
        { t: "now" },
        null,
        { t: START, cloud: 0.5 },
        { t: START, cloud: 0.9 },
        { t: START + MS_PER_HOUR, fog: Number.POSITIVE_INFINITY },
      ],
    });
    assert.ok(parsed);
    assert.deepEqual(parsed.hours.map((hour) => hour.t), [START, START + MS_PER_HOUR, START + 2 * MS_PER_HOUR]);
    const last = parsed.hours[2]!;
    assert.deepEqual(
      [last.cloud, last.rain, last.wind, last.windFrom, last.thunder, last.temp],
      [1, 0, 80, 360, 0, 60],
    );
    assert.equal(parsed.hours[1]!.fog, 0);
    assert.equal(parsed.source.length, 40);
    assert.equal(parsed.attribution, "");
    assert.equal(parsed.licenseUrl, "");
    assert.equal(parsed.precise, false);
  });

  it("round-trips a forecast through JSON unchanged", () => {
    fc.assert(
      fc.property(forecast, (payload) => {
        assert.deepEqual(parseLocalWeather(JSON.stringify(payload)), JSON.parse(JSON.stringify(payload)));
      }),
      { numRuns: 100 },
    );
  });

  it("gives bounded scene inputs inside the forecast and nothing outside it", () => {
    fc.assert(
      fc.property(forecast, uniform(-6, 70), (payload, hoursIn) => {
        const end = payload.hours.at(-1)!.t;
        const t = START + hoursIn * MS_PER_HOUR;
        const sample = localWeatherAt(payload, t);
        if (t > end || t < START - 2 * MS_PER_HOUR) {
          assert.equal(sample, null);
          assert.equal(localTemperatureAt(payload, t), null);
          return;
        }
        if (!sample) {
          // Only at the two ends, where the weight has faded to nothing.
          assert.ok(t <= START - MS_PER_HOUR || end - t < 1);
          return;
        }
        assertSample(sample);
        assert.equal(sample.label, describeLocalWeather(sample));
        // Falling water needs a closed sky to fall from.
        if (sample.rainAmount > 0.3 || sample.snowAmount > 0.3) assert.ok(sample.cloudCover >= 0.74);
        // Full strength in the body of the forecast, fading only over its last three hours.
        if (t >= START && end - t >= 3 * MS_PER_HOUR) assert.equal(sample.weight, 1);
        const temp = localTemperatureAt(payload, t);
        assert.ok(temp !== null && temp >= -40 && temp <= 45);
        assert.deepEqual(localWeatherAt(payload, t), sample);
      }),
      { numRuns: 400 },
    );
  });

  it("changes gradually: a minute never shows a step, and the forecast hands over smoothly at its end", () => {
    fc.assert(
      fc.property(forecast, uniform(0, 59), (payload, hoursIn) => {
        const end = payload.hours.at(-1)!.t;
        const t = Math.min(end - 61_000, START + hoursIn * MS_PER_HOUR);
        if (t < START) return;
        const a = localWeatherAt(payload, t);
        const b = localWeatherAt(payload, t + 60_000);
        if (!a || !b) return;
        // An hour can swing a field end to end, with eased steps: at most 1.5/60 of it in a minute.
        for (const key of ["rainAmount", "snowAmount", "fogAmount", "weight"] as const) {
          assert.ok(Math.abs(a[key] - b[key]) < 0.04);
        }
        // Thunder comes on over a narrower band of the forecast's chance.
        assert.ok(Math.abs(a.stormActivity - b.stormActivity) < 0.1);
        // Cloud closes over a starting shower a little faster, still over minutes.
        assert.ok(Math.abs(a.cloudCover - b.cloudCover) < 0.12);
      }),
      { numRuns: 300 },
    );
    // The island sees the hand-over as a blend, never a switch.
    const payload = parseLocalWeather({
      v: 1,
      cell: { lat: 48.25, lon: 11.5 },
      hours: Array.from({ length: 12 }, (_, i) => ({ t: START + i * MS_PER_HOUR, cloud: 1, rain: 6, wind: 9 })),
    });
    assert.ok(payload);
    const place = placeOfWeather(payload, 0);
    let previous: number | null = null;
    for (let minute = 0; minute <= 12 * 60 + 30; minute += 2) {
      const worldMs = START + minute * 60_000;
      const state = evaluateSeascapeAt(worldMs, 0, "auto", "auto", {
        place,
        localWeather: localWeatherAt(payload, worldMs),
      });
      if (previous !== null) assert.ok(Math.abs(state.rainAmount - previous) < 0.03);
      previous = state.rainAmount;
      if (minute < 8 * 60) {
        assert.equal(state.weatherSource, "local");
        assert.equal(state.weatherLabel, "Heavy rain");
        assert.ok(state.rainAmount > 0.8);
      }
      if (minute > 12 * 60) assert.equal(state.weatherSource, "island");
    }
  });

  it("only replaces the island's own weather, never a sky the visitor chose", () => {
    const local: LocalWeatherInput = {
      weight: 1,
      cloudCover: 1,
      fogAmount: 0.3,
      rainAmount: 0.9,
      snowAmount: 0,
      stormActivity: 0.8,
      windSpeedMps: 14,
      windFromDeg: 200,
      label: "Thunderstorm",
    };
    fc.assert(
      fc.property(
        uniform(Date.UTC(2024, 0, 1), Date.UTC(2030, 0, 1)),
        fc.constantFrom("clear", "mist", "fog", "rain", "snow", "storm") as fc.Arbitrary<SkyPreset>,
        (worldMs, sky) => {
          const chosen = evaluateSeascapeAt(worldMs, 2, "auto", sky);
          const withLocal = evaluateSeascapeAt(worldMs, 2, "auto", sky, { localWeather: local });
          assert.deepEqual(withLocal, chosen);
          const own = evaluateSeascapeAt(worldMs, 2, "auto", "auto", { localWeather: local });
          assert.equal(own.weatherSource, "local");
          assert.equal(own.weatherLabel, "Thunderstorm");
          assert.ok(Math.abs(own.rainAmount - 0.9) < 1e-6);
          assert.ok(own.windSpeedMps > 11 && own.waterTurbulence > 1.2);
          // The wind may back and veer, but always crosses the bay the way the scene is built for.
          assert.ok(own.windDirXZ[0] > 0.55);
          for (const value of [own.fogAmount, own.cloudCover, own.stormActivity, own.snowAmount]) {
            assert.ok(value >= 0 && value <= 1);
          }
        },
      ),
      { numRuns: 80 },
    );
    // Garbage in a sample cannot leak into the scene.
    const broken = evaluateSeascapeAt(START, 0, "auto", "auto", {
      localWeather: { ...local, weight: Number.NaN, rainAmount: Number.NaN, windSpeedMps: Number.NaN },
    });
    assert.equal(broken.weatherSource, "island");
    assert.ok(Number.isFinite(broken.rainAmount) && Number.isFinite(broken.windSpeedMps));
  });

  it("maps amounts and the grid sensibly", () => {
    fc.assert(
      fc.property(uniform(0, 60), uniform(0, 60), uniform(-200, 200), (a, b, deg) => {
        const [lo, hi] = a < b ? [a, b] : [b, a];
        assert.ok(rainAmountFor(lo) <= rainAmountFor(hi));
        assert.ok(snowAmountFor(lo) <= snowAmountFor(hi));
        assert.ok(rainAmountFor(hi) <= 1 && snowAmountFor(hi) <= 1);
        // The same water falls harder to the eye as snow than as rain.
        assert.ok(snowAmountFor(a) >= rainAmountFor(a));
        const snapped = snapToWeatherGrid(deg);
        assert.ok(Math.abs(snapped - deg) <= WEATHER_GRID_DEG / 2 + 1e-9);
        assert.equal(snapToWeatherGrid(snapped), snapped);
        // Never more than two decimals leave the browser.
        assert.equal(snapped, Number(snapped.toFixed(2)));
      }),
      { numRuns: 300 },
    );
    assert.equal(rainAmountFor(0), 0);
    assert.equal(rainAmountFor(Number.NaN), 0);
    assert.equal(snapToWeatherGrid(Number.NaN), 0);
  });
});
