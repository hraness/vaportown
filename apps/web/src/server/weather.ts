/**
 * GET /api/weather: the hourly forecast for a coarse grid cell, for the home
 * page's seascape (see packages/mockups/src/webgl/local-weather.ts, which
 * checks and reads this answer).
 *
 * Place: `?lat=&lon=` when the visitor chose to share a position (the browser
 * snaps it to the grid first), otherwise the approximate position Cloudflare
 * attaches to the request. Either way it is snapped to a 0.25° cell here before
 * anything else happens, and only the cell is ever sent upstream, cached or
 * returned. Nothing is logged or stored per visitor.
 *
 * Data: MET Norway Locationforecast 2.0 (CC BY 4.0). Their terms ask for an
 * identifying User-Agent, at most four decimals, and no request repeated
 * before its Expires time: the answer is cached per cell until then.
 */

export const WEATHER_GRID_DEG = 0.25;

/** How this site identifies itself to the forecast provider. */
export const WEATHER_USER_AGENT = "vapor.town github.com/vaportown/vaportown";

const FORECAST_ENDPOINT = "https://api.met.no/weatherapi/locationforecast/2.0/complete";
const ATTRIBUTION = "Weather data from MET Norway, adapted (CC BY 4.0)";
const LICENSE_URL = "https://creativecommons.org/licenses/by/4.0/";
const MAX_HOURS = 60;
const MIN_TTL_SEC = 300;
const MAX_TTL_SEC = 7200;
/** What a browser may reuse without asking again. */
const CLIENT_MAX_AGE_SEC = 600;
/** Upstream requests one Worker instance will make: well inside the provider's limit. */
const UPSTREAM_PER_SECOND = 4;
const UPSTREAM_PER_MINUTE = 90;

export interface WeatherCacheLike {
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<void>;
}

export interface WeatherDeps {
  readonly fetch: (input: string, init?: RequestInit) => Promise<Response>;
  readonly cache?: WeatherCacheLike | undefined;
  readonly now: () => number;
}

interface WeatherHour {
  t: number;
  cloud: number;
  fog: number;
  rain: number;
  snow: number;
  wind: number;
  windFrom: number;
  thunder: number;
  temp: number;
}

export interface WeatherCell {
  readonly lat: number;
  readonly lon: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function finite(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function round2(value: number): number {
  // (Adding zero turns a negative zero into a plain one.)
  return Math.round(value * 100) / 100 + 0;
}

/** Snaps a position to the weather grid; null when it is not a position. */
export function weatherCell(lat: unknown, lon: unknown): WeatherCell | null {
  const parse = (value: unknown): number | null => {
    if (typeof value === "number") return Number.isFinite(value) ? value : null;
    if (typeof value !== "string" || !/^-?\d{1,3}(\.\d{1,8})?$/.test(value.trim())) return null;
    return Number(value);
  };
  const la = parse(lat);
  const lo = parse(lon);
  if (la === null || lo === null || Math.abs(la) > 90 || Math.abs(lo) > 180) return null;
  const snap = (deg: number): number => round2(Math.round(deg / WEATHER_GRID_DEG) * WEATHER_GRID_DEG);
  const snappedLon = snap(lo);
  return { lat: snap(la), lon: snappedLon === -180 ? 180 : snappedLon };
}

/** The provider's forecast as the hourly series the seascape reads. */
export function normalizeForecast(raw: unknown): WeatherHour[] {
  if (!isRecord(raw) || !isRecord(raw["properties"])) return [];
  const series = raw["properties"]["timeseries"];
  if (!Array.isArray(series)) return [];
  const hours: WeatherHour[] = [];
  for (const entry of series) {
    if (hours.length >= MAX_HOURS) break;
    if (!isRecord(entry) || typeof entry["time"] !== "string" || !isRecord(entry["data"])) continue;
    const t = Date.parse(entry["time"]);
    const data = entry["data"];
    const instant = isRecord(data["instant"]) && isRecord(data["instant"]["details"]) ? data["instant"]["details"] : null;
    // Only the hourly part: further out the steps are six hours long.
    const next = isRecord(data["next_1_hours"]) ? data["next_1_hours"] : null;
    if (!Number.isFinite(t) || !instant || !next) continue;
    const details = isRecord(next["details"]) ? next["details"] : {};
    const symbol =
      isRecord(next["summary"]) && typeof next["summary"]["symbol_code"] === "string"
        ? next["summary"]["symbol_code"]
        : "";
    const temp = finite(instant["air_temperature"]) ?? 12;
    const amount = Math.max(0, finite(details["precipitation_amount"]) ?? 0);
    // The symbol says what is falling; without one the temperature decides.
    let snowShare = symbol.includes("snow") ? 1 : symbol.includes("sleet") ? 0.5 : 0;
    if (!/snow|sleet|rain/.test(symbol)) snowShare = temp <= 0.3 ? 1 : temp <= 1.8 ? 0.5 : 0;
    const thunderChance = (finite(details["probability_of_thunder"]) ?? 0) / 100;
    const fogFraction = (finite(instant["fog_area_fraction"]) ?? 0) / 100;
    hours.push({
      t,
      cloud: round2(Math.min(1, Math.max(0, (finite(instant["cloud_area_fraction"]) ?? 0) / 100))),
      fog: round2(Math.min(1, Math.max(symbol.startsWith("fog") ? 0.75 : 0, fogFraction))),
      rain: round2(amount * (1 - snowShare)),
      snow: round2(amount * snowShare),
      wind: round2(Math.max(0, finite(instant["wind_speed"]) ?? 0)),
      windFrom: Math.round((((finite(instant["wind_from_direction"]) ?? 270) % 360) + 360) % 360),
      thunder: round2(Math.min(1, Math.max(symbol.includes("thunder") ? 0.7 : 0, thunderChance))),
      temp: Math.round(temp * 10) / 10,
    });
  }
  return hours;
}

// Per-instance brake on upstream requests, so this route cannot be used to
// lean on the provider under this site's name.
let upstreamTimes: number[] = [];

function upstreamAllowed(nowMs: number): boolean {
  upstreamTimes = upstreamTimes.filter((at) => nowMs - at < 60_000);
  const lastSecond = upstreamTimes.filter((at) => nowMs - at < 1000).length;
  if (lastSecond >= UPSTREAM_PER_SECOND || upstreamTimes.length >= UPSTREAM_PER_MINUTE) return false;
  upstreamTimes.push(nowMs);
  return true;
}

const inflight = new Map<string, Promise<{ readonly body: string | null; readonly busy: boolean }>>();
const MAX_UPSTREAM_BYTES = 1_048_576;

function unavailable(reason: string): Response {
  return new Response(JSON.stringify({ status: "unavailable", reason }), {
    status: 200,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });
}

function answer(cellBody: string, precise: boolean): Response {
  // The cached body is the same for everyone in the cell; only this flag differs.
  const body = `${cellBody.slice(0, -1)},"precise":${precise ? "true" : "false"}}`;
  return new Response(body, {
    status: 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // The answer depends on where the request came from: never a shared cache.
      "cache-control": `private, max-age=${CLIENT_MAX_AGE_SEC}`,
    },
  });
}

export async function handleWeatherRequest(request: Request, deps: WeatherDeps): Promise<Response> {
  const method = request.method.toUpperCase();
  if (method !== "GET") {
    return new Response(null, { status: 405, headers: { allow: "GET" } });
  }
  const url = new URL(request.url);
  const asked = url.searchParams.has("lat") || url.searchParams.has("lon");
  let cell: WeatherCell | null;
  if (asked) {
    cell = weatherCell(url.searchParams.get("lat"), url.searchParams.get("lon"));
    if (!cell) return unavailable("bad-position");
  } else {
    const cf = (request as { readonly cf?: { readonly latitude?: unknown; readonly longitude?: unknown } }).cf;
    cell = cf ? weatherCell(cf.latitude, cf.longitude) : null;
    if (!cell) return unavailable("no-position");
  }

  const cacheKey = `https://weather.vapor.internal/v1/${cell.lat}/${cell.lon}`;
  try {
    const cached = await deps.cache?.match(cacheKey);
    if (cached) return answer(await cached.text(), asked);
  } catch {
    // A cache that cannot be read is only a slower answer.
  }

  let pending = inflight.get(cacheKey);
  if (!pending) {
    const nowMs = deps.now();
    if (!upstreamAllowed(nowMs)) return unavailable("busy");
    const task = (async (): Promise<{ readonly body: string | null; readonly busy: boolean }> => {
      let upstream: Response;
      try {
        upstream = await deps.fetch(`${FORECAST_ENDPOINT}?lat=${cell.lat}&lon=${cell.lon}`, {
          headers: { "user-agent": WEATHER_USER_AGENT, accept: "application/json" },
          // workerd supports "follow" and "manual" without extra compatibility flags;
          // "manual" never follows redirects and returns 3xx with upstream.ok === false.
          redirect: "manual",
          signal: AbortSignal.timeout(6000),
        });
      } catch {
        return { body: null, busy: false };
      }
      if (!upstream.ok) return { body: null, busy: false };

      let hours: WeatherHour[];
      try {
        const rawText = await upstream.text();
        if (rawText.length > MAX_UPSTREAM_BYTES) return { body: null, busy: false };
        hours = normalizeForecast(JSON.parse(rawText));
      } catch {
        return { body: null, busy: false };
      }
      if (hours.length < 2) return { body: null, busy: false };

      const cellBody = JSON.stringify({
        v: 1,
        source: "MET Norway",
        attribution: ATTRIBUTION,
        licenseUrl: LICENSE_URL,
        cell,
        hours,
      });

      // Keep it until the provider says a newer forecast may exist.
      const expires = Date.parse(upstream.headers.get("expires") ?? "");
      const ttl = Math.round(
        Math.min(MAX_TTL_SEC, Math.max(MIN_TTL_SEC, Number.isFinite(expires) ? (expires - nowMs) / 1000 : MIN_TTL_SEC)),
      );
      try {
        await deps.cache?.put(
          cacheKey,
          new Response(cellBody, {
            headers: { "content-type": "application/json", "cache-control": `public, max-age=${ttl}` },
          }),
        );
      } catch {
        // Not cached this time; the next request asks again.
      }
      return { body: cellBody, busy: false };
    })();
    pending = task.finally(() => {
      if (inflight.get(cacheKey) === pending) inflight.delete(cacheKey);
    });
    inflight.set(cacheKey, pending);
  }

  const resolved = await pending;
  if (!resolved.body) return unavailable(resolved.busy ? "busy" : "upstream");
  return answer(resolved.body, asked);
}
