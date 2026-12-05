/**
 * The visitor's real weather, as the island shows it.
 *
 * The site's Worker answers `/api/weather` with a small hourly series for a
 * coarse grid cell (see apps/web/src/server/weather.ts). This module checks
 * that answer, and turns it into the scene's own weather inputs for any
 * instant: cloud and fog as fractions, rain and snow as how hard they fall,
 * wind in metres a second. Where the series ends the island's own weather
 * takes over again, gradually.
 *
 * Zero DOM, zero Three.js, zero I/O: pure functions, testable in Node.
 */
import type { LocalWeatherInput, SeascapePlace } from "./seascape-sim.js";

export const LOCAL_WEATHER_VERSION = 1;

/**
 * What the island does about the visitor's weather before they are asked
 * anything:
 * - "coarse": use the approximate place the network already implies (a grid
 *   cell tens of kilometres across), and offer a button for the precise one;
 * - "off": keep the island's own weather and sky until the visitor presses the
 *   button.
 */
export const LOCAL_WEATHER_DEFAULT: "coarse" | "off" = "coarse";

/** Coordinates are snapped to this grid before they leave the browser, and again on the server. */
export const WEATHER_GRID_DEG = 0.25;

const MAX_HOURS = 96;
const MS_PER_HOUR = 3_600_000;
/** The series hands back to the island's weather over its last hours. */
const HANDOVER_MS = 3 * MS_PER_HOUR;
/** A forecast older than this says nothing about now. */
const STALE_LEAD_MS = 2 * MS_PER_HOUR;

export interface LocalWeatherHour {
  /** Start of the hour, true UTC milliseconds. */
  readonly t: number;
  /** Cloud cover, 0..1. */
  readonly cloud: number;
  /** Fog cover, 0..1. */
  readonly fog: number;
  /** Rain, mm per hour. */
  readonly rain: number;
  /** Snow, mm of water per hour. */
  readonly snow: number;
  /** Wind speed at 10 m, metres per second. */
  readonly wind: number;
  /** Bearing the wind blows from, degrees clockwise from north. */
  readonly windFrom: number;
  /** Chance of thunder, 0..1. */
  readonly thunder: number;
  /** Air temperature, °C. */
  readonly temp: number;
}

export interface LocalWeatherPayload {
  readonly v: typeof LOCAL_WEATHER_VERSION;
  /** Short provider name, for the credit line. */
  readonly source: string;
  readonly attribution: string;
  readonly licenseUrl: string;
  /** The grid cell the forecast is for (never the visitor's exact position). */
  readonly cell: { readonly lat: number; readonly lon: number };
  /** True when the cell came from coordinates the visitor chose to share. */
  readonly precise: boolean;
  readonly hours: readonly LocalWeatherHour[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function num(value: unknown, lo: number, hi: number, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(hi, Math.max(lo, value))
    : fallback;
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}

/** Snaps a coordinate to the weather grid. */
export function snapToWeatherGrid(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return +(Math.round(deg / WEATHER_GRID_DEG) * WEATHER_GRID_DEG).toFixed(2) + 0;
}

/**
 * Checks an `/api/weather` answer. Anything else (a stub, an error body, a
 * later version) is null, and the island keeps its own weather.
 */
export function parseLocalWeather(raw: unknown): LocalWeatherPayload | null {
  let value: unknown = raw;
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!isRecord(value) || value["v"] !== LOCAL_WEATHER_VERSION) return null;
  const cell = value["cell"];
  if (!isRecord(cell)) return null;
  const lat = cell["lat"];
  const lon = cell["lon"];
  if (typeof lat !== "number" || typeof lon !== "number") return null;
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    return null;
  }
  if (!Array.isArray(value["hours"])) return null;

  const hours: LocalWeatherHour[] = [];
  for (const item of value["hours"].slice(0, MAX_HOURS)) {
    if (!isRecord(item)) continue;
    const t = item["t"];
    if (typeof t !== "number" || !Number.isFinite(t) || t < 0 || t > 8.64e15) continue;
    hours.push({
      t,
      cloud: num(item["cloud"], 0, 1, 0),
      fog: num(item["fog"], 0, 1, 0),
      rain: num(item["rain"], 0, 200, 0),
      snow: num(item["snow"], 0, 200, 0),
      wind: num(item["wind"], 0, 80, 0),
      windFrom: num(item["windFrom"], 0, 360, 270),
      thunder: num(item["thunder"], 0, 1, 0),
      temp: num(item["temp"], -90, 60, 12),
    });
  }
  hours.sort((a, b) => a.t - b.t);
  const distinct = hours.filter((hour, index) => index === 0 || hour.t > hours[index - 1]!.t);
  if (distinct.length < 2) return null;

  return {
    v: LOCAL_WEATHER_VERSION,
    source: text(value["source"], 40) || "forecast",
    attribution: text(value["attribution"], 200),
    licenseUrl: /^https:\/\//.test(text(value["licenseUrl"], 200)) ? text(value["licenseUrl"], 200) : "",
    cell: { lat, lon },
    precise: value["precise"] === true,
    hours: distinct,
  };
}

/** The place a forecast is for, with the visitor's own clock offset. */
export function placeOfWeather(
  payload: LocalWeatherPayload,
  utcOffsetMinutes: number,
): SeascapePlace {
  return {
    latitudeDeg: payload.cell.lat,
    longitudeDeg: payload.cell.lon,
    utcOffsetMinutes: Number.isFinite(utcOffsetMinutes) ? utcOffsetMinutes : 0,
  };
}

function smooth(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Shortest way round the compass from one bearing to another. */
function mixBearing(fromDeg: number, toDeg: number, t: number): number {
  const delta = ((((toDeg - fromDeg) % 360) + 540) % 360) - 180;
  return (((fromDeg + delta * t) % 360) + 360) % 360;
}

/** How hard it rains, 0..1: drizzle is barely there, 8 mm an hour is a downpour. */
export function rainAmountFor(mmPerHour: number): number {
  if (!Number.isFinite(mmPerHour) || mmPerHour <= 0.02) return 0;
  return Math.min(1, Math.sqrt(mmPerHour / 8));
}

/** How hard it snows, 0..1: snow carries far less water than rain for the same look. */
export function snowAmountFor(mmPerHour: number): number {
  if (!Number.isFinite(mmPerHour) || mmPerHour <= 0.02) return 0;
  return Math.min(1, Math.sqrt(mmPerHour / 2.8));
}

/** Cloud cover for one forecast hour as the scene counts it: never quite bare, closed when it is wet. */
function cloudOf(hour: LocalWeatherHour): number {
  const wet = Math.max(rainAmountFor(hour.rain), snowAmountFor(hour.snow));
  return Math.max(0.1 + 0.9 * hour.cloud, wet > 0 ? 0.74 + 0.22 * wet : 0);
}

/** A plain name for conditions, as the sky control shows it. */
export function describeLocalWeather(sample: {
  readonly cloudCover: number;
  readonly fogAmount: number;
  readonly rainAmount: number;
  readonly snowAmount: number;
  readonly stormActivity: number;
}): string {
  if (sample.stormActivity > 0.45) return "Thunderstorm";
  if (sample.snowAmount > 0.04 && sample.rainAmount > 0.04) return "Sleet";
  if (sample.snowAmount > 0.04) {
    return sample.snowAmount > 0.7 ? "Heavy snow" : sample.snowAmount > 0.38 ? "Snow" : "Light snow";
  }
  if (sample.rainAmount > 0.04) {
    return sample.rainAmount > 0.7
      ? "Heavy rain"
      : sample.rainAmount > 0.4
        ? "Rain"
        : sample.rainAmount > 0.17
          ? "Light rain"
          : "Drizzle";
  }
  if (sample.fogAmount > 0.55) return "Fog";
  if (sample.fogAmount > 0.24) return "Mist";
  if (sample.cloudCover > 0.84) return "Overcast";
  if (sample.cloudCover > 0.58) return "Cloudy";
  if (sample.cloudCover > 0.3) return "Partly cloudy";
  return "Clear";
}

/**
 * The scene's weather inputs at a true UTC instant, or null when the forecast
 * has nothing to say about it (before it starts, after it ends, or stale).
 */
export function localWeatherAt(
  payload: LocalWeatherPayload | null | undefined,
  utcMs: number,
): LocalWeatherInput | null {
  if (!payload || !Number.isFinite(utcMs)) return null;
  const hours = payload.hours;
  const first = hours[0];
  const last = hours[hours.length - 1];
  if (!first || !last) return null;
  // The series starts on the hour the forecast was made for; a little before
  // that still counts (the visitor's clock and the server's differ).
  const lead = first.t - utcMs;
  if (lead > STALE_LEAD_MS || utcMs > last.t) return null;

  const at = Math.max(first.t, utcMs);
  // Binary search for the hour that contains the instant.
  let lo = 0;
  let hi = hours.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (hours[mid]!.t <= at) lo = mid;
    else hi = mid;
  }
  const a = hours[lo]!;
  const b = hours[hi]!;
  const span = Math.max(1, b.t - a.t);
  // Beyond the hourly part the steps are six hours long: ease across them.
  const f = smooth(0, 1, (at - a.t) / span);

  // How hard it falls is what the eye follows, so that is what eases from one
  // hour to the next (millimetres would bring a shower on all at once).
  const rainAmount = mix(rainAmountFor(a.rain), rainAmountFor(b.rain), f);
  const snowAmount = mix(snowAmountFor(a.snow), snowAmountFor(b.snow), f);
  const wet = Math.max(rainAmount, snowAmount);
  const fogFraction = mix(a.fog, b.fog, f);
  // Precipitation needs cloud to fall from, and thickens the air a little.
  const cloudCover = Math.min(
    1,
    Math.max(mix(cloudOf(a), cloudOf(b), f), smooth(0, 0.3, wet) * (0.74 + 0.22 * wet)),
  );
  const fogAmount = Math.min(0.88, 0.9 * fogFraction + 0.1 * rainAmount + 0.16 * snowAmount);
  const stormActivity = smooth(0.12, 0.6, mix(a.thunder, b.thunder, f));

  const weight =
    smooth(-STALE_LEAD_MS, -STALE_LEAD_MS / 2, -lead) * (1 - smooth(last.t - HANDOVER_MS, last.t, utcMs));
  if (weight <= 0) return null;

  const sample = { cloudCover, fogAmount, rainAmount, snowAmount, stormActivity };
  return {
    weight,
    ...sample,
    windSpeedMps: mix(a.wind, b.wind, f),
    windFromDeg: mixBearing(a.windFrom, b.windFrom, f),
    label: describeLocalWeather(sample),
  };
}

/** Air temperature at an instant, for the journal; null outside the forecast. */
export function localTemperatureAt(
  payload: LocalWeatherPayload | null | undefined,
  utcMs: number,
): number | null {
  if (!payload || !Number.isFinite(utcMs)) return null;
  const hours = payload.hours;
  const first = hours[0];
  const last = hours[hours.length - 1];
  if (!first || !last || utcMs > last.t || first.t - utcMs > STALE_LEAD_MS) return null;
  const at = Math.max(first.t, utcMs);
  for (let i = 0; i < hours.length - 1; i++) {
    const a = hours[i]!;
    const b = hours[i + 1]!;
    if (at >= a.t && at <= b.t) return mix(a.temp, b.temp, (at - a.t) / Math.max(1, b.t - a.t));
  }
  return null;
}
