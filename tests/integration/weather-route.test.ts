import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { describe, it } from "node:test";
import fc from "fast-check";
import worker, { type WorkerEnv } from "../../apps/web/src/worker.ts";
import {
  WEATHER_USER_AGENT,
  normalizeForecast,
  weatherCell,
  type WeatherCacheLike,
} from "../../apps/web/src/server/weather.ts";
import {
  WEATHER_GRID_DEG,
  localWeatherAt,
  parseLocalWeather,
  snapToWeatherGrid,
} from "../../packages/mockups/src/webgl/local-weather.ts";

// A provider answer in MET Norway's Locationforecast shape, with made-up values.
const START = Date.UTC(2026, 11, 5, 16);
function providerHour(index: number, instant: Record<string, number>, next?: { symbol: string; mm: number; thunder?: number }) {
  return {
    time: new Date(START + index * 3_600_000).toISOString().replace(".000Z", "Z"),
    data: {
      instant: { details: instant },
      ...(next
        ? {
            next_1_hours: {
              summary: { symbol_code: next.symbol },
              details: { precipitation_amount: next.mm, probability_of_thunder: next.thunder ?? 0 },
            },
          }
        : { next_6_hours: { summary: { symbol_code: "cloudy" }, details: { precipitation_amount: 3 } } }),
    },
  };
}
const PROVIDER_BODY = {
  type: "Feature",
  properties: {
    timeseries: [
      providerHour(0, { air_temperature: 4.2, cloud_area_fraction: 100, wind_speed: 6.1, wind_from_direction: 251.3, fog_area_fraction: 0 }, { symbol: "rain", mm: 2.4 }),
      providerHour(1, { air_temperature: 0.4, cloud_area_fraction: 96.5, wind_speed: 4, wind_from_direction: 380 }, { symbol: "sleet", mm: 1 }),
      providerHour(2, { air_temperature: -2, cloud_area_fraction: 90, wind_speed: 2 }, { symbol: "heavysnow", mm: 1.5 }),
      providerHour(3, { air_temperature: 18, cloud_area_fraction: 80, wind_speed: 9 }, { symbol: "heavyrainandthunder", mm: 7, thunder: 20 }),
      providerHour(4, { air_temperature: 6, cloud_area_fraction: 40, wind_speed: 1, fog_area_fraction: 62 }, { symbol: "fog", mm: 0 }),
      providerHour(5, { air_temperature: -5, cloud_area_fraction: 100, wind_speed: 3 }, { symbol: "cloudy", mm: 0.5 }),
      // Beyond the hourly part: six-hour steps, which the island does not read.
      providerHour(6, { air_temperature: 3, cloud_area_fraction: 10 }),
      "not an entry",
    ],
  },
};

interface Harness {
  readonly env: WorkerEnv;
  readonly upstream: { url: string; headers: Headers }[];
  readonly stored: Map<string, Response>;
  now: number;
}

let clockBase = START;
function harness(respond?: () => Promise<Response> | Response): Harness {
  // Each harness starts a fresh minute, clear of the route's own brake on upstream requests.
  clockBase += 120_000;
  const upstream: Harness["upstream"] = [];
  const stored = new Map<string, Response>();
  const cache: WeatherCacheLike = {
    async match(key) {
      return stored.get(key)?.clone();
    },
    async put(key, response) {
      stored.set(key, response);
    },
  };
  const state: Harness = {
    upstream,
    stored,
    now: clockBase,
    env: {
      __clock: { nowMs: () => state.now },
      __weatherCache: cache,
      __weatherFetch: async (url, init) => {
        upstream.push({ url, headers: new Headers(init?.headers) });
        return respond
          ? respond()
          : new Response(JSON.stringify(PROVIDER_BODY), {
              headers: { expires: new Date(state.now + 1800_000).toUTCString() },
            });
      },
    },
  };
  return state;
}

function get(h: Harness, path: string, cf?: Record<string, unknown>): Promise<Response> {
  const request = new Request(`https://vapor.town${path}`);
  if (cf) Object.defineProperty(request, "cf", { value: cf });
  return worker.fetch(request, h.env);
}

describe("GET /api/weather", () => {
  it("reads the provider's hours as rain, sleet, snow, thunder and fog", () => {
    const hours = normalizeForecast(PROVIDER_BODY);
    assert.equal(hours.length, 6);
    assert.deepEqual(hours[0], { t: START, cloud: 1, fog: 0, rain: 2.4, snow: 0, wind: 6.1, windFrom: 251, thunder: 0, temp: 4.2 });
    assert.deepEqual([hours[1]!.rain, hours[1]!.snow, hours[1]!.windFrom], [0.5, 0.5, 20]);
    assert.deepEqual([hours[2]!.rain, hours[2]!.snow], [0, 1.5]);
    assert.deepEqual([hours[3]!.rain, hours[3]!.thunder], [7, 0.7]);
    assert.deepEqual([hours[4]!.fog, hours[4]!.rain], [0.75, 0]);
    // No word for what is falling: the cold decides.
    assert.deepEqual([hours[5]!.rain, hours[5]!.snow], [0, 0.5]);
    for (const junk of [null, 4, "x", {}, { properties: {} }, { properties: { timeseries: "soon" } }]) {
      assert.deepEqual(normalizeForecast(junk), []);
    }
  });

  it("uses the approximate place on the request, rounded to a grid cell", async () => {
    const h = harness();
    // What the edge attaches to a request (a made-up position).
    const response = await get(h, "/api/weather", { latitude: "12.34567", longitude: "-56.78901", city: "Nowhere" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, max-age=600");
    const text = await response.text();
    assert.ok(!text.includes("12.34") && !text.includes("56.78") && !text.includes("Nowhere"));
    const payload = parseLocalWeather(text);
    assert.ok(payload);
    assert.deepEqual(payload.cell, { lat: 12.25, lon: -56.75 });
    assert.equal(payload.precise, false);
    assert.equal(payload.source, "MET Norway");
    assert.match(payload.attribution, /MET Norway.*CC BY 4\.0/);
    assert.equal(payload.licenseUrl, "https://creativecommons.org/licenses/by/4.0/");
    assert.equal(localWeatherAt(payload, START + 600_000)?.label, "Rain");

    // Only the cell goes upstream, under this site's name.
    assert.equal(h.upstream.length, 1);
    assert.equal(h.upstream[0]!.url, "https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=12.25&lon=-56.75");
    assert.equal(h.upstream[0]!.headers.get("user-agent"), WEATHER_USER_AGENT);
    assert.match(WEATHER_USER_AGENT, /^vapor\.town github\.com\/vaportown\/vaportown$/);
    // And only the cell is kept, until the provider's own expiry.
    assert.deepEqual([...h.stored.keys()], ["https://weather.vapor.internal/v1/12.25/-56.75"]);
    assert.equal([...h.stored.values()][0]!.headers.get("cache-control"), "public, max-age=1800");
  });

  it("takes a position the visitor chose to share, rounds it too, and shares the cell's cache", async () => {
    const h = harness();
    const precise = await get(h, "/api/weather?lat=12.3&lon=-56.8", { latitude: "70", longitude: "20" });
    const payload = parseLocalWeather(await precise.text());
    assert.ok(payload);
    assert.deepEqual(payload.cell, { lat: 12.25, lon: -56.75 });
    assert.equal(payload.precise, true);
    // A neighbour in the same cell, placed by the network: no second upstream request.
    const coarse = parseLocalWeather(await (await get(h, "/api/weather", { latitude: "12.2", longitude: "-56.7" })).text());
    assert.ok(coarse);
    assert.equal(coarse.precise, false);
    assert.deepEqual(coarse.hours, payload.hours);
    assert.equal(h.upstream.length, 1);
  });

  it("answers 'no local weather' whenever it cannot do better", async () => {
    const unavailable = async (response: Response, reason: string) => {
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("cache-control"), "no-store");
      const text = await response.text();
      assert.deepEqual(JSON.parse(text), { status: "unavailable", reason });
      assert.equal(parseLocalWeather(text), null);
    };
    const h = harness();
    await unavailable(await get(h, "/api/weather"), "no-position");
    await unavailable(await get(h, "/api/weather", { latitude: "north", longitude: "1" }), "no-position");
    for (const query of ["?lat=91&lon=0", "?lat=1", "?lat=1e2&lon=3", "?lat=1&lon=abc", "?lat=&lon="]) {
      await unavailable(await get(h, `/api/weather${query}`, { latitude: "1", longitude: "1" }), "bad-position");
    }
    assert.equal(h.upstream.length, 0);

    await unavailable(await get(harness(() => new Response("busy", { status: 429 })), "/api/weather?lat=1&lon=2"), "upstream");
    await unavailable(await get(harness(() => new Response("<html>")), "/api/weather?lat=1&lon=2"), "upstream");
    await unavailable(await get(harness(() => new Response("{}")), "/api/weather?lat=1&lon=2"), "upstream");
    const down = harness(() => Promise.reject(new Error("network")));
    await unavailable(await get(down, "/api/weather?lat=1&lon=2"), "upstream");
    assert.equal(down.stored.size, 0);

    // Oversized upstream bodies are rejected without parsing.
    const huge = harness(() => new Response(" ".repeat(1_100_000)));
    await unavailable(await get(huge, "/api/weather?lat=1&lon=2"), "upstream");

    // Simultaneous cold-cache requests in the same cell share a single upstream fetch instead of tripping the rate brake.
    let releaseUpstream!: () => void;
    const gate = new Promise<void>((resolve) => {
      releaseUpstream = resolve;
    });
    const burst = harness(async () => {
      await gate;
      return new Response(JSON.stringify(PROVIDER_BODY), {
        headers: { expires: new Date(START + 3600_000).toUTCString() },
      });
    });
    const pendingBurst = Array.from({ length: 8 }, (_, idx) =>
      get(burst, idx % 2 === 0 ? "/api/weather?lat=59.91&lon=10.75" : "/api/weather", {
        latitude: "59.95",
        longitude: "10.81",
      }),
    );
    releaseUpstream();
    const replies = await Promise.all(pendingBurst);
    assert.equal(burst.upstream.length, 1);
    for (let idx = 0; idx < replies.length; idx++) {
      const parsed = parseLocalWeather(await replies[idx]!.text());
      assert.ok(parsed, `reply ${idx} failed`);
      assert.equal(parsed.precise, idx % 2 === 0);
    }

    const post = await worker.fetch(new Request("https://vapor.town/api/weather", { method: "POST" }), h.env);
    assert.equal(post.status, 405);
  });

  it("holds back when asked for many places at once", async () => {
    const h = harness();
    const reasons: string[] = [];
    for (let i = 0; i < 7; i++) {
      const body = (await (await get(h, `/api/weather?lat=${i}&lon=${i}`)).json()) as { reason?: string };
      reasons.push(body.reason ?? "ok");
    }
    assert.deepEqual(reasons, ["ok", "ok", "ok", "ok", "busy", "busy", "busy"]);
    assert.equal(h.upstream.length, 4);
    h.now += 1500;
    assert.equal(((await (await get(h, "/api/weather?lat=9&lon=9")).json()) as { v?: number }).v, 1);
  });

  it("snaps any position to the same cell the browser would send", () => {
    assert.deepEqual(weatherCell("12.3749", "179.9"), { lat: 12.25, lon: 180 });
    assert.deepEqual(weatherCell(-89.99, -179.95), { lat: -90, lon: 180 });
    assert.equal(weatherCell("12.3", null), null);
    assert.equal(weatherCell(Number.NaN, 0), null);
    fc.assert(
      fc.property(
        fc.double({ min: -90, max: 90, noNaN: true }),
        fc.double({ min: -180, max: 180, noNaN: true }),
        (lat, lon) => {
          const cell = weatherCell(lat, lon);
          assert.ok(cell);
          assert.ok(Math.abs(cell.lat - lat) <= WEATHER_GRID_DEG / 2 + 1e-9);
          assert.ok(Math.abs(cell.lat) <= 90 && cell.lon > -180 && cell.lon <= 180);
          // The browser snaps first; the server agrees with it and changes nothing more.
          const sent = weatherCell(String(snapToWeatherGrid(lat)), String(snapToWeatherGrid(lon)));
          assert.ok(sent);
          assert.ok(sent.lat === cell.lat && sent.lon === cell.lon);
          assert.equal(cell.lat, Number(cell.lat.toFixed(2)));
          assert.equal(cell.lon, Number(cell.lon.toFixed(2)));
        },
      ),
      { numRuns: 500 },
    );
  });

  it("executes inside real workerd with caches.default and manual redirect rejection", async () => {
    const require = createRequire(import.meta.url);
    const wrangler = createRequire(require.resolve("wrangler/package.json"));
    const { Miniflare, convertV4MiniflareOptions } = wrangler("miniflare");
    const { build } = wrangler("esbuild") as typeof import("esbuild");

    const bundled = await build({
      entryPoints: ["apps/web/src/worker.ts"],
      bundle: true,
      format: "esm",
      platform: "browser",
      write: false,
      logLevel: "silent",
    });

    let upstreamCalls = 0;
    let shouldRedirect = false;
    const mf = new Miniflare(
      convertV4MiniflareOptions({
        modules: true,
        script: bundled.outputFiles[0]!.text,
        compatibilityDate: "2026-04-01",
        compatibilityFlags: ["nodejs_compat"],
        bindings: { APP_ORIGIN: "https://vapor.town", AUTH_MODE: "dev" },
        outboundService(request: Request) {
          upstreamCalls++;
          assert.equal(request.headers.get("user-agent"), WEATHER_USER_AGENT);
          if (shouldRedirect) {
            return new Response(null, { status: 302, headers: { location: "https://evil.example/" } });
          }
          return new Response(JSON.stringify(PROVIDER_BODY), {
            status: 200,
            headers: {
              "content-type": "application/json",
              expires: new Date(Date.now() + 1800_000).toUTCString(),
            },
          });
        },
      }),
    );

    try {
      const first = await mf.dispatchFetch("https://vapor.town/api/weather?lat=59.91&lon=10.75");
      assert.equal(first.status, 200);
      const parsed = parseLocalWeather(await first.text());
      assert.ok(parsed);
      assert.deepEqual(parsed.cell, { lat: 60, lon: 10.75 });
      assert.equal(parsed.precise, true);
      assert.equal(upstreamCalls, 1);

      // Second request in the same cell hits real workerd caches.default without calling upstream.
      const second = await mf.dispatchFetch("https://vapor.town/api/weather?lat=60.04&lon=10.71");
      const parsedSecond = parseLocalWeather(await second.text());
      assert.ok(parsedSecond);
      assert.equal(upstreamCalls, 1);

      // Upstream 3xx redirects are never followed and fail closed in workerd.
      shouldRedirect = true;
      const redirected = await mf.dispatchFetch("https://vapor.town/api/weather?lat=64.15&lon=-21.94");
      assert.deepEqual(await redirected.json(), { status: "unavailable", reason: "upstream" });
      assert.equal(upstreamCalls, 2);
    } finally {
      await mf.dispose();
    }
  });
});
