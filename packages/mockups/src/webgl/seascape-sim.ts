/**
 * Unified deterministic physical simulation for the Vapor Town 3D coastal seascape.
 *
 * Models true spherical solar & lunar astronomy at Big Sur / Monterey Headland
 * (36.24° N, camera facing 334° NNW across the Pacific bay), California mixed
 * semidiurnal tides (M2 + K1/O1), diurnal thermal sea-breeze & gust turbulence,
 * marine-layer fog inversion, bioluminescent dinoflagellate surf, avian foraging
 * ecology, coastal beacons, and MacBook Air ALS keyboard/display illumination.
 *
 * Zero DOM, zero Three.js, zero I/O — pure deterministic math testable in Node & PBT.
 */

export type SeaStatePreset = "auto" | "calm" | "moderate" | "fresh";

/** Sky and weather override. "auto" follows the island's own deterministic weather. */
export type SkyPreset = "auto" | "clear" | "mist" | "fog" | "rain" | "snow" | "storm";

export type DiurnalPhaseId =
  | "midnight"
  | "predawn"
  | "dawn"
  | "morning"
  | "midday"
  | "afternoon"
  | "golden"
  | "sunset"
  | "twilight"
  | "moonlit";

export type TimePresetId =
  | "dawn"
  | "noon"
  | "sunset"
  | "dusk"
  | "night"
  | "milkyway";

export interface TimePresetSpec {
  readonly id: TimePresetId;
  readonly label: string;
  /** Clock hour on the reference day; live presets resolve through findNextOccurrence. */
  readonly clockHour: number;
}

export const TIME_OF_DAY_PRESETS: readonly TimePresetSpec[] = [
  { id: "dawn", label: "Dawn", clockHour: 6.02 },
  { id: "noon", label: "Noon", clockHour: 13.15 },
  { id: "sunset", label: "Sunset", clockHour: 19.95 },
  { id: "dusk", label: "Dusk", clockHour: 20.68 },
  { id: "night", label: "Moon", clockHour: 2.33 },
  { id: "milkyway", label: "Stars", clockHour: 1.4 },
] as const;

export const SEA_STATE_PRESETS: readonly {
  readonly id: SeaStatePreset;
  readonly label: string;
}[] = [
  { id: "auto", label: "Auto Sea" },
  { id: "calm", label: "Glassy" },
  { id: "moderate", label: "Swell" },
  { id: "fresh", label: "Whitecap" },
] as const;

/** Default golden-hour start (19:41 PDT — ~6.5° low Pacific sunset framed in the left sky window) */
export const DEFAULT_START_CLOCK_HOUR = 19.95;

export const SKY_PRESETS: readonly {
  readonly id: SkyPreset;
  readonly label: string;
}[] = [
  { id: "auto", label: "Auto Sky" },
  { id: "clear", label: "Clear" },
  { id: "mist", label: "Mist" },
  { id: "fog", label: "Fog" },
  { id: "rain", label: "Rain" },
  { id: "snow", label: "Snow" },
  { id: "storm", label: "Storm" },
] as const;

/**
 * World-clock rates. The island keeps real time by default; the faster rates
 * are for watching a tide turn or a whole day pass.
 */
export const TIME_SPEEDS: readonly {
  readonly multiplier: number;
  readonly label: string;
  readonly description: string;
}[] = [
  { multiplier: 1, label: "1×", description: "real time" },
  { multiplier: 60, label: "60×", description: "one minute per second" },
  { multiplier: 600, label: "600×", description: "ten minutes per second" },
] as const;

export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;
export const SYNODIC_MONTH_DAYS = 29.530588853;
/** New moon of 2000-01-06 18:14, the usual reference lunation. */
export const NEW_MOON_REFERENCE_MS = Date.UTC(2000, 0, 6, 18, 14);
/**
 * Fixed world day (2026-07-23 00:00 island time, moon just past first quarter)
 * used by deterministic captures, tests and the ?seascapeHour parameter.
 */
export const REFERENCE_WORLD_DAY_MS = Date.UTC(2026, 6, 23);

export interface Vec3Tuple {
  readonly 0: number;
  readonly 1: number;
  readonly 2: number;
}

export interface SeascapeState {
  /** Island wall-clock time in ms that this state was evaluated for. */
  readonly worldMs: number;
  readonly clockHour: number;
  readonly formattedClock: string;
  readonly phaseId: DiurnalPhaseId;
  readonly phaseLabel: string;
  readonly seaStatePreset: SeaStatePreset;

  // Celestial unit vectors in Three.js world space (+X right, +Y up, -Z forward bay)
  readonly sunDir: Vec3Tuple;
  readonly sunElevationDeg: number;
  readonly sunAzimuthDeg: number;
  readonly moonDir: Vec3Tuple;
  /**
   * Where the Sun stands as seen from the Moon's disk: the direction that
   * lights its phase. It equals sunDir on the island's own sky; under a real
   * place the two bodies keep composed bearings, so the real elongation is
   * carried here instead.
   */
  readonly moonSunDir: Vec3Tuple;
  readonly moonElevationDeg: number;
  readonly moonIllumination: number;
  readonly lunarAgeDays: number;
  readonly moonPhaseLabel: string;
  readonly siderealAngleRad: number;
  /**
   * Row-major 3×3 rotation taking an equatorial unit vector
   * (cosδ·cosα, cosδ·sinα, sinδ) to Three.js world space for this instant.
   */
  readonly celestialToWorld: readonly number[];

  // Normalized radiometric regime weights [0..1]
  readonly daylightFactor: number;
  readonly goldenHourFactor: number;
  readonly twilightFactor: number;
  readonly nightFactor: number;
  readonly darkSkyClarity: number;
  readonly greenFlashFactor: number;

  // Primary shadow-casting directional light & hemisphere/fill lighting
  readonly keyLightDir: Vec3Tuple;
  readonly keyLightColor: Vec3Tuple;
  readonly keyLightIntensity: number;
  readonly hemiSkyColor: Vec3Tuple;
  readonly hemiGroundColor: Vec3Tuple;
  readonly hemiIntensity: number;
  readonly fillLightColor: Vec3Tuple;
  readonly fillLightIntensity: number;
  readonly fogColor: Vec3Tuple;
  readonly fogDensity: number;
  readonly backdropCssHex: string;
  readonly toneMappingExposure: number;

  // Coupled oceanography, tides & meteorology
  readonly tideLevel: number; // [-1, +1]
  readonly tideOffsetUnits: number; // [-1.45, +1.45] around OCEAN_Y = -28.0
  readonly tideLabel: "Low Tide" | "Flood" | "High Tide" | "Ebb";
  readonly windAzimuthRad: number;
  readonly windDirXZ: readonly [number, number];
  readonly windSpeedMps: number;
  readonly gustStrength: number;
  readonly waterTurbulence: number; // [0.15, 1.35]
  readonly swellAmplitudeScale: number;
  readonly whitecapCoverage: number;
  readonly vaporDensityScale: number;
  readonly bioluminescence: number;

  // Weather (the island's own deterministic weather, a Sky preset, or the
  // visitor's local weather)
  readonly skyPreset: SkyPreset;
  readonly weatherLabel: string;
  /** "local" while the visitor's real weather is what the island shows. */
  readonly weatherSource: "island" | "local";
  readonly rainAmount: number; // [0, 1] rain falling over the bay
  readonly snowAmount: number; // [0, 1] snow falling over the bay
  /** True when the sky follows a real place (latitude, date) rather than the composed summer sky. */
  readonly realSky: boolean;
  readonly fogAmount: number; // [0, 1] marine-layer fog bank over the bay
  readonly cloudCover: number; // [0, 1] alto-cumulus coverage
  readonly stormActivity: number; // [0, 1] distant squall line with lightning
  readonly auroraActivity: number; // [0, 1] rare low northern aurora
  readonly lightningFlash: number; // [0, 1] instantaneous sheet-lightning brightness
  readonly lightningBearing: number; // [-1, 1] where along the horizon the cell flashes

  // Coupled scene props, wildlife & hardware illumination
  readonly keyboardBacklight: number; // [0, 1] MacBook Air ALS curve
  readonly screenGlowIntensity: number; // [0.16, 1.0]
  readonly beaconIntensity: number; // [0, 1] lighthouse & cove dock lantern
  readonly lighthouseSweepAngleRad: number;
  readonly birdActivity: number; // [0, 1]
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

// Monterey / Big Sur coastal headland (36.24° N), camera looking 325° NW across bay
const LAT_RAD = 36.24 * DEG_TO_RAD;
const SIN_LAT = Math.sin(LAT_RAD);
const COS_LAT = Math.cos(LAT_RAD);
// 320° puts the setting sun and moon in the open water between the west islands
// and the laptop, about a third of the way in from the left edge on a wide stage.
const CAMERA_BEARING_RAD = 320.0 * DEG_TO_RAD;

// The island keeps one composed sky: an early-summer sun (+21.5°) that always sets
// into the open-water window left of the laptop, and a moon on a similar track
// (+20°) whose phase follows the real synodic month.
const SOLAR_DECLINATION_RAD = 21.5 * DEG_TO_RAD;
const LUNAR_DECLINATION_RAD = 20.0 * DEG_TO_RAD;
// Civil clock offset vs local apparent solar time (PDT coastal California ~ +1.15h)
const SOLAR_NOON_CLOCK_HOUR = 13.15;
// Right ascension of the sun on the star sphere. Chosen so that the deep-night
// hours stand the Cygnus–Aquila Milky Way upright on the north-west horizon.
const SOLAR_RIGHT_ASCENSION_RAD = (13.4 / 24) * Math.PI * 2;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  const s = clamp(t, 0, 1);
  return [
    a[0] + (b[0] - a[0]) * s,
    a[1] + (b[1] - a[1]) * s,
    a[2] + (b[2] - a[2]) * s,
  ];
}

function normalize3(x: number, y: number, z: number): Vec3Tuple {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}

function linearToHex(rgb: Vec3Tuple): string {
  const toByte = (c: number): number => {
    const srgb = Math.pow(clamp(c, 0, 1), 1 / 2.2);
    return Math.round(clamp(srgb * 255, 0, 255));
  };
  const r = toByte(rgb[0]).toString(16).padStart(2, "0");
  const g = toByte(rgb[1]).toString(16).padStart(2, "0");
  const b = toByte(rgb[2]).toString(16).padStart(2, "0");
  return `#${r}${g}${b}`;
}

export function wrapClockHour(hour: number): number {
  if (!Number.isFinite(hour)) return DEFAULT_START_CLOCK_HOUR;
  const wrapped = hour % 24;
  const pos = wrapped < 0 ? wrapped + 24 : wrapped;
  return pos >= 24 || pos < 0 ? 0 : pos;
}

export function formatCoastalClock(clockHour: number): string {
  const hWrapped = wrapClockHour(clockHour);
  const totalMinutes = Math.floor(hWrapped * 60 + 1e-6) % (24 * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

/**
 * Converts equatorial declination + local hour angle into horizon coordinates
 * and maps into Three.js world space (+X right, +Y up, -Z along CAMERA_BEARING).
 */
function equatorialToWorld(
  decRad: number,
  hourAngleRad: number,
): {
  readonly dir: Vec3Tuple;
  readonly elevationDeg: number;
  readonly azimuthDeg: number;
} {
  const sinDec = Math.sin(decRad);
  const cosDec = Math.cos(decRad);
  const cosH = Math.cos(hourAngleRad);
  const sinH = Math.sin(hourAngleRad);

  const sinAlt = clamp(SIN_LAT * sinDec + COS_LAT * cosDec * cosH, -1, 1);
  const altRad = Math.asin(sinAlt);
  const cosAlt = Math.max(1e-5, Math.cos(altRad));

  // Compass azimuth measured clockwise from True North (0°=N, 90°=E, 180°=S, 270°=W)
  const sinAz = (-cosDec * sinH) / cosAlt;
  const cosAz = (sinDec - SIN_LAT * sinAlt) / (COS_LAT * cosAlt);
  const azRad = Math.atan2(sinAz, cosAz);
  const azDeg = ((azRad * RAD_TO_DEG) % 360 + 360) % 360;

  // Relative horizontal angle from camera forward (-Z)
  const relAz = azRad - CAMERA_BEARING_RAD;
  const x = Math.sin(relAz) * cosAlt;
  const y = sinAlt;
  const z = -Math.cos(relAz) * cosAlt;

  return {
    dir: normalize3(x, y, z),
    elevationDeg: altRad * RAD_TO_DEG,
    azimuthDeg: azDeg,
  };
}

function classifyPhase(
  clockHour: number,
  sunElev: number,
  moonElev: number,
  isMorningHalf: boolean,
  nearTransit = false,
): { readonly id: DiurnalPhaseId; readonly label: string } {
  // A real winter noon can be lower than the island's own late afternoon.
  if (nearTransit && sunElev > 2.2) {
    return { id: "midday", label: sunElev > 14 ? "Solar Noon" : "Low Noon Sun" };
  }
  if (sunElev > 34) {
    return isMorningHalf
      ? { id: "morning", label: "Morning Sun" }
      : clockHour < 15.2
        ? { id: "midday", label: "Solar Noon" }
        : { id: "afternoon", label: "Afternoon Breeze" };
  }
  if (sunElev > 14) {
    return isMorningHalf
      ? { id: "morning", label: "Coastal Morning" }
      : { id: "afternoon", label: "Late Afternoon" };
  }
  if (sunElev > 2.2) {
    return isMorningHalf
      ? { id: "dawn", label: "Golden Dawn" }
      : { id: "golden", label: "Golden Hour" };
  }
  if (sunElev > -1.8) {
    return isMorningHalf
      ? { id: "dawn", label: "Pacific Sunrise" }
      : { id: "sunset", label: "Pacific Sunset" };
  }
  if (sunElev > -8.5) {
    return isMorningHalf
      ? { id: "dawn", label: "Civil Dawn" }
      : { id: "twilight", label: "Blue Hour" };
  }
  if (sunElev > -16.5) {
    return isMorningHalf
      ? { id: "predawn", label: "Nautical Dawn" }
      : { id: "twilight", label: "Astronomical Dusk" };
  }
  if (moonElev > 3.0) {
    return { id: "moonlit", label: "Moonlit Bay" };
  }
  // From when the galactic plane rises out of the sea on the left until it
  // has crossed the view.
  return clockHour >= 1.5 && clockHour <= 5.2
    ? { id: "midnight", label: "Milky Way Core" }
    : { id: "midnight", label: "Starlit Night" };
}

/**
 * Where the visitor is. With a place the Sun and Moon rise, climb and set as
 * they really do there on that date; without one the island keeps its own
 * composed early-summer sky.
 */
export interface SeascapePlace {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  /** Minutes the visitor's wall clock is ahead of UTC (world time is that wall clock). */
  readonly utcOffsetMinutes: number;
}

/**
 * The visitor's real weather at one instant, already in the scene's units.
 * `weight` says how much of the island's own weather it replaces, so a
 * forecast can hand over smoothly where it ends.
 */
export interface LocalWeatherInput {
  readonly weight: number;
  readonly cloudCover: number;
  readonly fogAmount: number;
  readonly rainAmount: number;
  readonly snowAmount: number;
  readonly stormActivity: number;
  readonly windSpeedMps: number;
  /** Compass bearing the wind blows from, degrees clockwise from north. */
  readonly windFromDeg: number;
  readonly label: string;
}

export interface SeascapeEnv {
  /** Age of the moon in days since new; defaults to the reference lunation. */
  readonly lunarAgeDays?: number;
  /** World time the weather is sampled at; defaults to the reference day. */
  readonly worldMs?: number;
  readonly skyPreset?: SkyPreset;
  /** Explicit weather, bypassing both the preset and the island's own weather. */
  readonly weather?: WeatherState;
  /** Real astronomy for this place; needs worldMs. */
  readonly place?: SeascapePlace;
  /** Real weather to blend over the island's own while the sky preset is "auto". */
  readonly localWeather?: LocalWeatherInput;
}

export function clockHourAt(worldMs: number): number {
  if (!Number.isFinite(worldMs)) return DEFAULT_START_CLOCK_HOUR;
  const inDay = ((worldMs % MS_PER_DAY) + MS_PER_DAY) % MS_PER_DAY;
  return wrapClockHour(inDay / MS_PER_HOUR);
}

export function lunarAgeDaysAt(worldMs: number): number {
  if (!Number.isFinite(worldMs)) return 0;
  const synodicMs = SYNODIC_MONTH_DAYS * MS_PER_DAY;
  const phase =
    (((worldMs - NEW_MOON_REFERENCE_MS) % synodicMs) + synodicMs) % synodicMs;
  return phase / MS_PER_DAY;
}

export function moonPhaseLabel(lunarAgeDays: number): string {
  const f = (((lunarAgeDays / SYNODIC_MONTH_DAYS) % 1) + 1) % 1;
  if (f < 0.034 || f >= 0.966) return "New Moon";
  if (f < 0.216) return "Waxing Crescent";
  if (f < 0.284) return "First Quarter";
  if (f < 0.466) return "Waxing Gibbous";
  if (f < 0.534) return "Full Moon";
  if (f < 0.716) return "Waning Gibbous";
  if (f < 0.784) return "Last Quarter";
  return "Waning Crescent";
}

// ---------------------------------------------------------------------------
// Weather: one deterministic history shared by every visitor, so the island has
// the same fog this morning for everyone and keeps changing while nobody looks.
// ---------------------------------------------------------------------------

export interface WeatherState {
  readonly fogAmount: number;
  readonly cloudCover: number;
  readonly stormActivity: number;
  readonly auroraActivity: number;
  readonly rainAmount: number;
  readonly snowAmount: number;
  readonly label: string;
}

function hash1(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function smoothNoise1(x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(hash1(i), hash1(i + 1), u);
}

function weatherLabel(fog: number, cloud: number, storm: number, rain = 0, snow = 0): string {
  if (storm > 0.4) return "Squall Offshore";
  if (snow > 0.12) return snow > 0.6 ? "Heavy Snow" : "Snow";
  if (rain > 0.12) return rain > 0.6 ? "Heavy Rain" : "Rain";
  if (fog > 0.62) return "Fog Bank";
  if (fog > 0.24) return "Sea Mist";
  if (cloud > 0.68) return "Overcast";
  if (cloud > 0.36) return "Scattered Cloud";
  return "Clear";
}

export function evaluateWeather(
  worldMs: number,
  skyPreset: SkyPreset = "auto",
): WeatherState {
  const safeMs = Number.isFinite(worldMs) ? worldMs : REFERENCE_WORLD_DAY_MS;
  const hours = safeMs / MS_PER_HOUR;
  const clockHour = clockHourAt(safeMs);

  // A geomagnetic storm reaches this latitude on roughly one night in fifteen.
  const nightIndex = Math.floor((safeMs - 12 * MS_PER_HOUR) / MS_PER_DAY);
  const nightHour = clockHour < 12 ? clockHour + 24 : clockHour;
  const auroraNight = hash1(nightIndex * 1.618 + 4.2) < 0.07 ? 1 : 0;
  const auroraWindow =
    smoothstep(22.4, 23.6, nightHour) * (1 - smoothstep(26.4, 27.6, nightHour));
  const auroraActivity = auroraNight * auroraWindow;

  let fogAmount: number;
  let cloudCover: number;
  let stormActivity: number;
  let rainAmount = 0;
  let snowAmount = 0;
  switch (skyPreset) {
    case "clear":
      fogAmount = 0;
      cloudCover = 0.14;
      stormActivity = 0;
      break;
    case "mist":
      fogAmount = 0.42;
      cloudCover = 0.4;
      stormActivity = 0;
      break;
    case "fog":
      fogAmount = 1;
      cloudCover = 0.62;
      stormActivity = 0;
      break;
    case "rain":
      fogAmount = 0.2;
      cloudCover = 0.93;
      stormActivity = 0;
      rainAmount = 0.72;
      break;
    case "snow":
      fogAmount = 0.26;
      cloudCover = 0.9;
      stormActivity = 0;
      snowAmount = 0.78;
      break;
    case "storm":
      fogAmount = 0.18;
      cloudCover = 0.96;
      stormActivity = 1;
      break;
    case "auto":
    default: {
      // The marine layer favours the hours around dawn and burns off by noon.
      const marineBias =
        smoothstep(2.5, 6.0, clockHour) * (1 - smoothstep(8.0, 12.0, clockHour));
      const fogRaw =
        smoothNoise1(hours / 5.5 + 11.3) * 0.7 +
        smoothNoise1(hours / 1.9 + 47.9) * 0.3;
      // By day the sun thins whatever bank there is to a mist, and the island's
      // own fog never closes in completely: the far shore stays a silhouette.
      // (The Fog preset is the full bank.)
      const burnOff =
        smoothstep(8.5, 11.5, clockHour) * (1 - smoothstep(17.5, 20.5, clockHour));
      fogAmount =
        smoothstep(0.6, 0.86, fogRaw + 0.17 * marineBias) * (1 - 0.7 * burnOff) * 0.84;
      const cloudRaw =
        smoothNoise1(hours / 7.3 + 3.7) * 0.72 +
        smoothNoise1(hours / 2.6 + 91.1) * 0.28;
      cloudCover = clamp(0.1 + 0.9 * smoothstep(0.22, 0.82, cloudRaw), 0, 1);
      stormActivity =
        smoothstep(0.8, 0.93, smoothNoise1(hours / 19.0 + 50.1)) *
        smoothstep(0.35, 0.7, cloudCover);
      // A band of rain comes through under solid cloud a few times a week.
      rainAmount =
        0.8 *
        smoothstep(0.66, 0.9, smoothNoise1(hours / 6.7 + 23.9)) *
        smoothstep(0.62, 0.92, cloudCover);
      break;
    }
  }

  return {
    fogAmount: +fogAmount.toFixed(4),
    cloudCover: +cloudCover.toFixed(4),
    stormActivity: +stormActivity.toFixed(4),
    auroraActivity: +auroraActivity.toFixed(4),
    rainAmount: +rainAmount.toFixed(4),
    snowAmount: +snowAmount.toFixed(4),
    label: weatherLabel(fogAmount, cloudCover, stormActivity, rainAmount, snowAmount),
  };
}

/** The island's weather with the visitor's real weather laid over it by `weight`. */
function blendLocalWeather(
  island: WeatherState,
  local: LocalWeatherInput,
  weight: number,
): WeatherState {
  const unit = (v: number): number => (Number.isFinite(v) ? clamp(v, 0, 1) : 0);
  const mix = (a: number, b: number): number => +lerp(a, unit(b), weight).toFixed(4);
  return {
    fogAmount: mix(island.fogAmount, local.fogAmount),
    cloudCover: mix(island.cloudCover, local.cloudCover),
    stormActivity: mix(island.stormActivity, local.stormActivity),
    // The aurora is the island's own; real weather only decides whether cloud hides it.
    auroraActivity: island.auroraActivity,
    rainAmount: mix(island.rainAmount, local.rainAmount),
    snowAmount: mix(island.snowAmount, local.snowAmount),
    label: weight > 0.5 ? local.label : island.label,
  };
}

interface CelestialSample {
  readonly sun: ReturnType<typeof equatorialToWorld>;
  readonly moon: ReturnType<typeof equatorialToWorld>;
  /** Hour angle that turns the star sphere (the island's composed sidereal clock). */
  readonly solarHourAngleRad: number;
  readonly moonIllumination: number;
  /** Direction that lights the Moon's phase. */
  readonly moonSunDir: Vec3Tuple;
  /** True before the Sun's transit. */
  readonly isMorning: boolean;
  /** True within three quarters of an hour of the Sun's real transit (place only). */
  readonly nearTransit: boolean;
  /** Age of the Moon in days since new, from the real elongation when a place is given. */
  readonly lunarAgeDays: number;
}

function computeCelestial(
  clockHour: number,
  lunarAgeDays: number,
  worldMs?: number,
  place?: SeascapePlace,
): CelestialSample {
  const solarHourAngleRad =
    ((clockHour - SOLAR_NOON_CLOCK_HOUR) / 24) * Math.PI * 2;
  if (place && worldMs !== undefined) {
    return computePlaceCelestial(worldMs, place, solarHourAngleRad);
  }
  const sun = equatorialToWorld(SOLAR_DECLINATION_RAD, solarHourAngleRad);

  // The moon trails the sun eastward by its elongation, so it transits later each
  // day and its phase and its place in the sky stay consistent.
  const elongationRad = (lunarAgeDays / SYNODIC_MONTH_DAYS) * Math.PI * 2;
  const moon = equatorialToWorld(
    LUNAR_DECLINATION_RAD,
    solarHourAngleRad - elongationRad,
  );

  // True 3D elongation cos(psi) = dot(sunDir, moonDir) -> illuminated fraction = (1 - cos(psi)) / 2
  const sunDotMoon = clamp(
    sun.dir[0] * moon.dir[0] +
      sun.dir[1] * moon.dir[1] +
      sun.dir[2] * moon.dir[2],
    -1,
    1,
  );
  const moonIllumination = clamp(0.5 * (1 - sunDotMoon), 0.0, 1.0);
  return {
    sun,
    moon,
    solarHourAngleRad,
    moonIllumination,
    moonSunDir: sun.dir,
    isMorning: clockHour < SOLAR_NOON_CLOCK_HOUR,
    nearTransit: false,
    lunarAgeDays,
  };
}

// ---------------------------------------------------------------------------
// A real place. Elevation and timing are the real ones for the visitor's
// latitude, longitude and date: the Sun is up exactly as long as it is outside
// their window, as high, and the Moon likewise. Bearings stay the island's.
// Real azimuths would not survive the framing: the desk looks one way through
// two narrow windows of open water, and a winter Sun sets 60° from where a
// summer one does, so most sunsets and nearly every moonset would happen off
// screen or behind the laptop. Each body therefore keeps the island's composed
// track across the sky and moves along it in step with its real day: at its
// real rising it stands where the island's rises, at its real transit due
// south, at its real setting over the open water on the left.
// ---------------------------------------------------------------------------

/** Beyond this the Sun stops rising or setting for weeks, which the composed track cannot show. */
export const MAX_PLACE_LATITUDE_DEG = 65;

const TWO_PI = Math.PI * 2;
const J2000_UNIX_DAYS = 10957.5;
// Half the time each composed track spends above the horizon, as an hour angle.
const COMPOSED_SOLAR_SEMI_ARC = Math.acos(-Math.tan(LAT_RAD) * Math.tan(SOLAR_DECLINATION_RAD));
const COMPOSED_LUNAR_SEMI_ARC = Math.acos(-Math.tan(LAT_RAD) * Math.tan(LUNAR_DECLINATION_RAD));
const COMPOSED_SOLAR_SET_BEARING =
  equatorialToWorld(SOLAR_DECLINATION_RAD, COMPOSED_SOLAR_SEMI_ARC).azimuthDeg * DEG_TO_RAD - Math.PI;
const COMPOSED_LUNAR_SET_BEARING =
  equatorialToWorld(LUNAR_DECLINATION_RAD, COMPOSED_LUNAR_SEMI_ARC).azimuthDeg * DEG_TO_RAD - Math.PI;
const ISLAND_POLE_DIR: Vec3Tuple = [
  -COS_LAT * Math.sin(CAMERA_BEARING_RAD),
  SIN_LAT,
  -COS_LAT * Math.cos(CAMERA_BEARING_RAD),
];
// A body that barely sets (or barely rises) is paced as if each half of its
// track lasted at least this long (about 2.7 hours), so it never races across
// the sky: it simply rises part of the way along and sets before the end.
const MIN_ARC_RAD = 0.7;

function wrapPi(angleRad: number): number {
  const wrapped = (((angleRad + Math.PI) % TWO_PI) + TWO_PI) % TWO_PI - Math.PI;
  return wrapped;
}

/** True UTC milliseconds for an island instant at a place. */
export function placeUtcMs(worldMs: number, place: SeascapePlace): number {
  const offset = Number.isFinite(place.utcOffsetMinutes) ? clamp(place.utcOffsetMinutes, -840, 840) : 0;
  return worldMs - offset * 60_000;
}

interface EquatorialPosition {
  readonly raRad: number;
  readonly decRad: number;
  readonly eclipticLonRad: number;
  readonly eclipticLatRad: number;
}

/** Low-precision solar position (Astronomical Almanac), good to about 0.01°. */
function solarPosition(daysSinceJ2000: number): EquatorialPosition {
  const n = daysSinceJ2000;
  const meanLon = (280.46 + 0.9856474 * n) * DEG_TO_RAD;
  const anomaly = (357.528 + 0.9856003 * n) * DEG_TO_RAD;
  const lon = meanLon + (1.915 * Math.sin(anomaly) + 0.02 * Math.sin(2 * anomaly)) * DEG_TO_RAD;
  const obliquity = (23.439 - 0.0000004 * n) * DEG_TO_RAD;
  return {
    raRad: Math.atan2(Math.cos(obliquity) * Math.sin(lon), Math.cos(lon)),
    decRad: Math.asin(clamp(Math.sin(obliquity) * Math.sin(lon), -1, 1)),
    eclipticLonRad: lon,
    eclipticLatRad: 0,
  };
}

/** Low-precision lunar position: the largest term of each series, good to about a degree. */
function lunarPosition(daysSinceJ2000: number): EquatorialPosition {
  const n = daysSinceJ2000;
  const meanLon = (218.316 + 13.176396 * n) * DEG_TO_RAD;
  const anomaly = (134.963 + 13.064993 * n) * DEG_TO_RAD;
  const latArg = (93.272 + 13.22935 * n) * DEG_TO_RAD;
  const lon = meanLon + 6.289 * DEG_TO_RAD * Math.sin(anomaly);
  const lat = 5.128 * DEG_TO_RAD * Math.sin(latArg);
  const obliquity = (23.439 - 0.0000004 * n) * DEG_TO_RAD;
  const sinDec =
    Math.sin(lat) * Math.cos(obliquity) + Math.cos(lat) * Math.sin(obliquity) * Math.sin(lon);
  return {
    raRad: Math.atan2(
      Math.sin(lon) * Math.cos(obliquity) - Math.tan(lat) * Math.sin(obliquity),
      Math.cos(lon),
    ),
    decRad: Math.asin(clamp(sinDec, -1, 1)),
    eclipticLonRad: lon,
    eclipticLatRad: lat,
  };
}

/**
 * Places a body on its composed track: real elevation, with the bearing the
 * island's track has at the matching point of the body's real day.
 */
/** Identity inside ±0.9, then approaches ±1 smoothly without ever reaching it. */
function easeIntoUnit(x: number): number {
  const magnitude = Math.abs(x);
  if (magnitude <= 0.9) return x;
  return Math.sign(x) * (0.9 + 0.1 * Math.tanh((magnitude - 0.9) / 0.1));
}

function composedBody(
  realDecRad: number,
  realHourAngleRad: number,
  sinLat: number,
  cosLat: number,
  composedDecRad: number,
  setBearing: number,
): ReturnType<typeof equatorialToWorld> {
  const hourAngle = wrapPi(realHourAngleRad);
  const sinAlt = clamp(
    sinLat * Math.sin(realDecRad) + cosLat * Math.cos(realDecRad) * Math.cos(hourAngle),
    -1,
    1,
  );
  const altRad = Math.asin(sinAlt);
  const tanProduct = (sinLat / Math.max(1e-6, cosLat)) * Math.tan(realDecRad);
  const realSemiArc = clamp(Math.acos(clamp(-tanProduct, -1, 1)), MIN_ARC_RAD, Math.PI - MIN_ARC_RAD);
  const magnitude = Math.abs(hourAngle);
  // In step with the body's real day: it leaves the rising bearing at its real
  // rising, stands south at its real transit and reaches the setting bearing
  // at its real setting, at an even pace in between (and round the north by night).
  const up = magnitude <= realSemiArc;
  const dayFraction = up ? magnitude / realSemiArc : (magnitude - realSemiArc) / (Math.PI - realSemiArc);
  const inStep = up ? dayFraction * setBearing : setBearing + dayFraction * (Math.PI - setBearing);
  // Near the horizon the bearing is the one the island's track has at this
  // very height, so a Sun three degrees up stands over the open water whether
  // its real path is steep or as shallow as a northern winter's.
  // (Eased toward the ends of the track: a body higher or lower than the
  // island's ever goes slows to a stop there instead of hitting a wall.)
  const hourAngleAtHeight = Math.acos(
    easeIntoUnit((sinAlt - SIN_LAT * Math.sin(composedDecRad)) / (COS_LAT * Math.cos(composedDecRad))),
  );
  const atHeight =
    (((equatorialToWorld(composedDecRad, hourAngleAtHeight).azimuthDeg * DEG_TO_RAD - Math.PI) % TWO_PI) + TWO_PI) %
    TWO_PI;
  const nearHorizon = up ? smoothstep(0.2, 0.5, dayFraction) : 1 - smoothstep(0.5, 0.8, dayFraction);
  const bearing = lerp(inStep, Math.min(Math.PI, atHeight), nearHorizon);
  const azimuthRad = Math.PI + (hourAngle < 0 ? -bearing : bearing);
  const onTrack = { azimuthDeg: ((azimuthRad * RAD_TO_DEG) % 360 + 360) % 360 };
  const relAz = onTrack.azimuthDeg * DEG_TO_RAD - CAMERA_BEARING_RAD;
  const cosAlt = Math.cos(altRad);
  return {
    dir: normalize3(Math.sin(relAz) * cosAlt, sinAlt, -Math.cos(relAz) * cosAlt),
    elevationDeg: altRad * RAD_TO_DEG,
    azimuthDeg: onTrack.azimuthDeg,
  };
}

function computePlaceCelestial(
  worldMs: number,
  place: SeascapePlace,
  siderealHourAngleRad: number,
): CelestialSample {
  const latDeg = Number.isFinite(place.latitudeDeg)
    ? clamp(place.latitudeDeg, -MAX_PLACE_LATITUDE_DEG, MAX_PLACE_LATITUDE_DEG)
    : 0;
  const lonRad = (Number.isFinite(place.longitudeDeg) ? place.longitudeDeg : 0) * DEG_TO_RAD;
  const sinLat = Math.sin(latDeg * DEG_TO_RAD);
  const cosLat = Math.cos(latDeg * DEG_TO_RAD);
  const n = placeUtcMs(worldMs, place) / MS_PER_DAY - J2000_UNIX_DAYS;
  // Greenwich mean sidereal time, then the local sidereal time at this longitude.
  const localSidereal = (280.46061837 + 360.98564736629 * n) * DEG_TO_RAD + lonRad;

  const sunAt = solarPosition(n);
  const moonAt = lunarPosition(n);
  const sunHourAngle = wrapPi(localSidereal - sunAt.raRad);
  const sun = composedBody(
    sunAt.decRad,
    sunHourAngle,
    sinLat,
    cosLat,
    SOLAR_DECLINATION_RAD,
    COMPOSED_SOLAR_SET_BEARING,
  );
  const moon = composedBody(
    moonAt.decRad,
    localSidereal - moonAt.raRad,
    sinLat,
    cosLat,
    LUNAR_DECLINATION_RAD,
    COMPOSED_LUNAR_SET_BEARING,
  );

  // Real elongation of the Moon from the Sun: its phase and its age.
  const lonDiff = moonAt.eclipticLonRad - sunAt.eclipticLonRad;
  const cosElongation = clamp(Math.cos(moonAt.eclipticLatRad) * Math.cos(lonDiff), -1, 1);
  const moonIllumination = clamp(0.5 * (1 - cosElongation), 0, 1);
  const lunarAgeDays = ((((lonDiff % TWO_PI) + TWO_PI) % TWO_PI) / TWO_PI) * SYNODIC_MONTH_DAYS;

  // The Moon's north-aligned disc basis in world space matches sky-shaders.ts;
  // projecting the real equatorial Sun onto it gives a smooth, singularity-free
  // limb direction even when composed sun.dir passes opposite moon.dir.
  const m = moon.dir;
  const poleDot = ISLAND_POLE_DIR[0] * m[0] + ISLAND_POLE_DIR[1] * m[1] + ISLAND_POLE_DIR[2] * m[2];
  const moonUp = normalize3(
    ISLAND_POLE_DIR[0] - m[0] * poleDot,
    ISLAND_POLE_DIR[1] - m[1] * poleDot,
    ISLAND_POLE_DIR[2] - m[2] * poleDot,
  );
  const moonRight: Vec3Tuple = [
    m[1] * moonUp[2] - m[2] * moonUp[1],
    m[2] * moonUp[0] - m[0] * moonUp[2],
    m[0] * moonUp[1] - m[1] * moonUp[0],
  ];
  const dRa = sunAt.raRad - moonAt.raRad;
  const cosDecS = Math.cos(sunAt.decRad);
  const sinDecS = Math.sin(sunAt.decRad);
  const cosDecM = Math.cos(moonAt.decRad);
  const sinDecM = Math.sin(moonAt.decRad);
  const cR = -cosDecS * Math.sin(dRa);
  const cU = -sinDecM * cosDecS * Math.cos(dRa) + cosDecM * sinDecS;
  const cM = cosDecM * cosDecS * Math.cos(dRa) + sinDecM * sinDecS;
  const celX = m[0] * cM + moonRight[0] * cR + moonUp[0] * cU;
  const celY = m[1] * cM + moonRight[1] * cR + moonUp[1] * cU;
  const celZ = m[2] * cM + moonRight[2] * cR + moonUp[2] * cU;
  const moonSunDir = normalize3(celX, celY, celZ);

  return {
    sun,
    moon,
    solarHourAngleRad: siderealHourAngleRad,
    moonIllumination,
    moonSunDir,
    isMorning: sunHourAngle < 0,
    nearTransit: Math.abs(sunHourAngle) < 0.1964,
    lunarAgeDays,
  };
}

/** Rotation from the equatorial star sphere to world space at a local sidereal angle. */
/** World-space XZ unit vector pointing at true north along the horizon. */
export const NORTH_HORIZON_XZ: readonly [number, number] = [
  -Math.sin(CAMERA_BEARING_RAD),
  -Math.cos(CAMERA_BEARING_RAD),
];

function celestialToWorldMatrix(siderealRad: number): number[] {
  const cL = Math.cos(siderealRad);
  const sL = Math.sin(siderealRad);
  const cB = Math.cos(CAMERA_BEARING_RAD);
  const sB = Math.sin(CAMERA_BEARING_RAD);
  return [
    -sL * cB + cL * SIN_LAT * sB,
    cL * cB + sL * SIN_LAT * sB,
    -COS_LAT * sB,
    cL * COS_LAT,
    sL * COS_LAT,
    SIN_LAT,
    cL * SIN_LAT * cB + sL * sB,
    sL * SIN_LAT * cB - cL * sB,
    -COS_LAT * cB,
  ];
}

export function evaluateSeascapeState(
  rawClockHour: number,
  elapsedSec = 0,
  seaStatePreset: SeaStatePreset = "auto",
  env: SeascapeEnv = {},
): SeascapeState {
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const clockHour = wrapClockHour(rawClockHour);
  const worldMs =
    env.worldMs !== undefined && Number.isFinite(env.worldMs)
      ? env.worldMs
      : REFERENCE_WORLD_DAY_MS + clockHour * MS_PER_HOUR;
  const meanLunarAgeDays =
    env.lunarAgeDays !== undefined && Number.isFinite(env.lunarAgeDays)
      ? ((env.lunarAgeDays % SYNODIC_MONTH_DAYS) + SYNODIC_MONTH_DAYS) %
        SYNODIC_MONTH_DAYS
      : lunarAgeDaysAt(worldMs);
  const skyPreset: SkyPreset = env.skyPreset ?? "clear";
  const islandWeather = env.weather ?? evaluateWeather(worldMs, skyPreset);
  // The visitor's own weather takes over only from the island's own ("auto"):
  // a chosen sky is a chosen sky.
  const local =
    env.localWeather && skyPreset === "auto" && env.weather === undefined
      ? env.localWeather
      : undefined;
  const localWeight = local ? clamp(Number.isFinite(local.weight) ? local.weight : 0, 0, 1) : 0;
  const weather = local && localWeight > 0 ? blendLocalWeather(islandWeather, local, localWeight) : islandWeather;
  const weatherSource: SeascapeState["weatherSource"] = localWeight > 0.5 ? "local" : "island";

  // 1. Solar & Lunar Spherical Astronomy
  const realSky = env.place !== undefined && env.worldMs !== undefined && Number.isFinite(env.worldMs);
  const celestial = computeCelestial(
    clockHour,
    meanLunarAgeDays,
    realSky ? worldMs : undefined,
    realSky ? env.place : undefined,
  );
  const { sun, moon, solarHourAngleRad, moonIllumination } = celestial;
  const lunarAgeDays = celestial.lunarAgeDays;

  // Local sidereal angle: one turn of the star sphere per day, continuous at 00:00.
  const twoPi = Math.PI * 2;
  const siderealAngleRad =
    (((solarHourAngleRad + SOLAR_RIGHT_ASCENSION_RAD) % twoPi) + twoPi) % twoPi;
  const celestialToWorld = celestialToWorldMatrix(siderealAngleRad);

  // 2. Radiometric Regime Weights
  const sunEl = sun.elevationDeg;
  const daylightFactor = smoothstep(-2.5, 22.0, sunEl);
  const goldenRise = smoothstep(-3.2, 4.5, sunEl);
  const goldenFall = 1 - smoothstep(9.5, 24.0, sunEl);
  const goldenHourFactor = clamp(goldenRise * goldenFall, 0, 1);

  const twilightRise = smoothstep(-15.5, -5.5, sunEl);
  const twilightFall = 1 - smoothstep(-0.5, 5.5, sunEl);
  const twilightFactor = clamp(twilightRise * twilightFall, 0, 1);

  const nightFactor = 1 - smoothstep(-14.5, -2.2, sunEl);
  const moonUpFactor = smoothstep(-1.5, 10.0, moon.elevationDeg);
  const moonSkyGlow = moonUpFactor * moonIllumination * 0.28;
  const darkSkyClarity = clamp(
    smoothstep(-7.5, -18.0, sunEl) *
      (1 - moonSkyGlow * 0.55) *
      (1 - weather.fogAmount * 0.35),
    0,
    1,
  );

  // Fleeting atmospheric dispersion green-flash window as upper solar limb kisses 0°
  const greenFlashFactor = Math.exp(-Math.pow((sunEl - 0.15) / 0.85, 2));

  // Continuity across 00:00 midnight requires integer harmonic ratios over 24h (M2 = 12h, K1 = 24h)
  const m2Phase = ((clockHour + 1.6) / 12.0) * Math.PI * 2;
  const k1Phase = ((clockHour - 4.2) / 24.0) * Math.PI * 2;
  const tideLevel = clamp(
    Math.cos(m2Phase) * 0.72 + Math.cos(k1Phase) * 0.28,
    -1,
    1,
  );
  const tideSlope =
    -Math.sin(m2Phase) * (0.72 / 12.42) - Math.sin(k1Phase) * (0.28 / 24.0);
  const tideOffsetUnits = +(tideLevel * 1.45).toFixed(4);
  const tideLabel: SeascapeState["tideLabel"] =
    tideLevel > 0.52
      ? "High Tide"
      : tideLevel < -0.52
        ? "Low Tide"
        : tideSlope >= 0
          ? "Flood"
          : "Ebb";

  // 4. Coupled Coastal Wind, Gusts & Ocean Wave Turbulence
  // California thermal sea breeze peaks ~15:30 from WNW (onshore +X/+Z advection), calms overnight
  const thermalCurve =
    0.5 - 0.5 * Math.cos(((clockHour - 3.5) / 24) * Math.PI * 2);
  const gustWave =
    0.5 +
    0.32 * Math.sin(safeElapsed * 0.37 + 1.1) +
    0.18 * Math.sin(safeElapsed * 0.89 + 2.7);
  const gustStrength = clamp(gustWave, 0, 1);

  // Wind blows predominantly onshore from WNWbay toward ENE (+X, slightly +Z) in afternoon,
  // shifting gently toward along-shore NNW at night/dawn
  let baseWindAzimuth = lerp(-0.22, 0.34, thermalCurve);
  if (local && localWeight > 0) {
    // The real wind's bearing, as seen from the desk. The scene is composed for
    // wind crossing from the left, so only how far it blows toward or away from
    // the far shore is taken from the real one.
    const toward = ((Number.isFinite(local.windFromDeg) ? local.windFromDeg : 270) + 180) * DEG_TO_RAD;
    const rel = toward - CAMERA_BEARING_RAD;
    const localAzimuth = clamp(Math.atan2(-Math.cos(rel), Math.max(0.25, Math.abs(Math.sin(rel)))), -0.8, 0.8);
    baseWindAzimuth = lerp(baseWindAzimuth, localAzimuth, localWeight);
  }
  const windAzimuthRad =
    baseWindAzimuth + Math.sin(safeElapsed * 0.11) * 0.08;
  const windDirXZ: readonly [number, number] = [
    Math.cos(windAzimuthRad),
    Math.sin(windAzimuthRad),
  ];

  let windSpeedMps: number;
  let waterTurbulence: number;
  switch (seaStatePreset) {
    case "calm":
      windSpeedMps = 2.1 + gustStrength * 0.8;
      waterTurbulence = 0.24 + gustStrength * 0.08;
      break;
    case "moderate":
      windSpeedMps = 5.8 + gustStrength * 1.5;
      waterTurbulence = 0.68 + gustStrength * 0.14;
      break;
    case "fresh":
      windSpeedMps = 10.6 + gustStrength * 2.4;
      waterTurbulence = 1.16 + gustStrength * 0.18;
      break;
    case "auto":
    default:
      windSpeedMps =
        2.6 +
        thermalCurve * 5.8 +
        gustStrength * (0.8 + thermalCurve * 1.4) +
        weather.stormActivity * 4.2;
      waterTurbulence = clamp(
        0.32 +
          thermalCurve * 0.58 +
          gustStrength * 0.14 +
          weather.stormActivity * 0.4 -
          weather.fogAmount * 0.12,
        0.22,
        1.3,
      );
      if (local && localWeight > 0) {
        // The sea answers the real wind: a breeze of 5 m/s is a lively chop,
        // 12 m/s and more is whitecaps to the horizon.
        const realWind = clamp(Number.isFinite(local.windSpeedMps) ? local.windSpeedMps : 0, 0, 30);
        windSpeedMps = lerp(windSpeedMps, realWind * (0.9 + 0.2 * gustStrength), localWeight);
        waterTurbulence = lerp(
          waterTurbulence,
          clamp(0.22 + realWind * 0.085 + gustStrength * 0.1, 0.22, 1.3),
          localWeight,
        );
      }
      break;
  }

  const swellAmplitudeScale = clamp(0.55 + waterTurbulence * 0.62, 0.45, 1.42);
  const whitecapCoverage = clamp(
    smoothstep(0.42, 1.18, waterTurbulence) * (0.78 + 0.22 * gustStrength),
    0,
    1,
  );

  // Marine layer inversion: thicker cool fog banks at dawn & twilight, slightly burn-off at noon
  const noonBurnOff = smoothstep(32, 68, sunEl) * 0.36;
  const dawnMistBoost =
    smoothstep(3.5, 8.0, clockHour) * (1 - smoothstep(8.0, 11.5, clockHour)) * 0.28;
  // In fair weather only thin wisps drift over the water, so the sea stays in
  // view; a fog bank is weather, and rolls in on its own schedule.
  const vaporDensityScale = clamp(
    0.34 -
      noonBurnOff * 0.4 +
      dawnMistBoost * 0.9 +
      twilightFactor * 0.1 +
      weather.fogAmount * 1.25 +
      // Falling rain and snow hang a veil over the far shore.
      weather.rainAmount * 0.3 +
      weather.snowAmount * 0.4,
    0.16,
    1.75,
  );

  // Sheet lightning inside the offshore squall: irregular, a stroke and a return stroke.
  let lightningFlash = 0;
  let lightningBearing = 0;
  if (weather.stormActivity > 0.05) {
    const slotSec = 5.5;
    const slot = Math.floor(safeElapsed / slotSec);
    const strikes = hash1(slot * 3.17 + 9.4) < 0.42 + 0.3 * weather.stormActivity;
    const sinceStrike = safeElapsed - slot * slotSec - hash1(slot * 1.31 + 2.2) * slotSec * 0.7;
    if (strikes && sinceStrike >= 0 && sinceStrike < 0.9) {
      // One stroke and one return stroke: two flashes in under a second, with
      // no faster flicker (the general flash limit is three a second).
      const flicker = 1;
      const restrike = sinceStrike > 0.28 ? Math.exp(-(sinceStrike - 0.28) * 7.0) * 0.7 : 0;
      lightningFlash = clamp(
        (Math.exp(-sinceStrike * 11.0) + restrike) * flicker * weather.stormActivity,
        0,
        1,
      );
      lightningBearing = hash1(slot * 7.77 + 0.6) * 2 - 1;
    }
  }

  // Bioluminescent Noctiluca dinoflagellates in breaking surf during dark night hours
  const bioluminescence = clamp(
    smoothstep(-6.5, -15.0, sunEl) *
      (0.52 + 0.48 * darkSkyClarity) *
      (0.58 + 0.42 * clamp(waterTurbulence, 0, 1)),
    0,
    1,
  );

  // 5. Scene Directional, Hemisphere, Fog & Tone-Mapping Couplings
  const sunAboveBlend = smoothstep(-1.5, 4.0, sunEl);
  const moonKeyWeight = (1 - sunAboveBlend) * moonUpFactor;

  // Ensure shadow-casting key light always remains above shallow grazing angle (y >= 0.12)
  const safeSunKey = normalize3(
    sun.dir[0],
    Math.max(sun.dir[1], 0.085),
    sun.dir[2],
  );
  const safeMoonKey = normalize3(
    moon.dir[0],
    Math.max(moon.dir[1], 0.16),
    moon.dir[2],
  );
  const starZenithKey: Vec3Tuple = [-0.28, 0.88, -0.38];

  const nightKeyDir = lerpVec3(starZenithKey, safeMoonKey, moonKeyWeight);
  const keyLightDir = normalize3(
    lerp(nightKeyDir[0], safeSunKey[0], sunAboveBlend),
    lerp(nightKeyDir[1], safeSunKey[1], sunAboveBlend),
    lerp(nightKeyDir[2], safeSunKey[2], sunAboveBlend),
  );

  // Physically progression of key light chromaticity:
  // Moonlit silver-blue -> Twilight lavender -> Molten golden-hour -> Crisp warm-white noon
  const noonSunCol: Vec3Tuple = [1.0, 0.96, 0.9];
  const goldenSunCol: Vec3Tuple = [1.0, 0.72, 0.42];
  const deepSunsetCol: Vec3Tuple = [1.0, 0.48, 0.22];
  const moonLightCol: Vec3Tuple = [0.62, 0.76, 1.0];

  const warmDayBlend = smoothstep(28.0, 6.0, sunEl);
  const lowHorizonBlend = smoothstep(6.0, -1.0, sunEl);
  const solarColor = lerpVec3(
    lerpVec3(noonSunCol, goldenSunCol, warmDayBlend),
    deepSunsetCol,
    lowHorizonBlend,
  );
  // Under rain or snow the light is the flat grey of a closed sky.
  const wetDim = clamp(1.6 * Math.max(weather.rainAmount, weather.snowAmount * 0.7), 0, 1);
  const clearKeyColor = lerpVec3(moonLightCol, solarColor, sunAboveBlend);
  const keyLuma = 0.3 * clearKeyColor[0] + 0.55 * clearKeyColor[1] + 0.15 * clearKeyColor[2];
  const keyLightColor: Vec3Tuple =
    wetDim > 0
      ? lerpVec3(clearKeyColor, [keyLuma * 0.5, keyLuma * 0.53, keyLuma * 0.58], wetDim * 0.92)
      : clearKeyColor;

  const solarIntensity =
    smoothstep(-2.2, 3.5, sunEl) *
    lerp(3.15, 3.85, smoothstep(8, 55, sunEl)) *
    (1 - 0.5 * wetDim);
  const lunarIntensity =
    (0.14 + 0.48 * moonUpFactor * moonIllumination) * (1 - sunAboveBlend);
  const keyLightIntensity = +(solarIntensity + lunarIntensity).toFixed(3);

  // Hemisphere sky/ground bounce
  const dayHemiSky: Vec3Tuple = [0.62, 0.79, 0.98];
  const goldenHemiSky: Vec3Tuple = [0.66, 0.75, 0.9];
  const twilightHemiSky: Vec3Tuple = [0.3, 0.36, 0.62];
  const nightHemiSky: Vec3Tuple = [0.09, 0.14, 0.28];

  let hemiSkyColor = lerpVec3(nightHemiSky, twilightHemiSky, smoothstep(-16, -5, sunEl));
  hemiSkyColor = lerpVec3(hemiSkyColor, goldenHemiSky, smoothstep(-4, 8, sunEl));
  hemiSkyColor = lerpVec3(hemiSkyColor, dayHemiSky, smoothstep(12, 38, sunEl));

  if (wetDim > 0) {
    // The sky that lights the shadows is grey cloud, not blue.
    const hemiLuma = 0.3 * hemiSkyColor[0] + 0.55 * hemiSkyColor[1] + 0.15 * hemiSkyColor[2];
    hemiSkyColor = lerpVec3(
      hemiSkyColor,
      [hemiLuma * 0.7, hemiLuma * 0.73, hemiLuma * 0.78],
      wetDim * 0.85,
    );
  }

  const dayGround: Vec3Tuple = [0.46, 0.38, 0.3];
  const goldenGround: Vec3Tuple = [0.48, 0.34, 0.24];
  const nightGround: Vec3Tuple = [0.05, 0.06, 0.1];
  let hemiGroundColor = lerpVec3(nightGround, goldenGround, smoothstep(-8, 6, sunEl));
  hemiGroundColor = lerpVec3(hemiGroundColor, dayGround, smoothstep(12, 38, sunEl));

  const hemiIntensity = +(
    lerp(0.34 + moonSkyGlow * 0.45, 1.05, smoothstep(-8, 28, sunEl))
  ).toFixed(3);

  const fillLightColor = lerpVec3(
    [0.24, 0.34, 0.58],
    [0.86, 0.91, 1.0],
    smoothstep(-8, 18, sunEl),
  );
  const fillLightIntensity = +(
    lerp(0.14 + moonSkyGlow * 0.25, 0.38, smoothstep(-8, 24, sunEl))
  ).toFixed(3);

  // Coherent horizon fog & CSS stage backdrop color (linear RGB)
  const nightFog: Vec3Tuple = [0.018, 0.028, 0.062];
  const twilightFog: Vec3Tuple = [0.16, 0.15, 0.28];
  const goldenFog: Vec3Tuple = [0.79, 0.48, 0.27];
  const dayFog: Vec3Tuple = [0.58, 0.74, 0.88];

  let fogColor = lerpVec3(nightFog, twilightFog, smoothstep(-15, -4, sunEl));
  fogColor = lerpVec3(fogColor, goldenFog, smoothstep(-3.5, 6.5, sunEl));
  fogColor = lerpVec3(fogColor, dayFog, smoothstep(14, 42, sunEl));

  if (wetDim > 0) {
    // Air full of rain or snow is grey at any hour.
    const fogLuma = 0.3 * fogColor[0] + 0.55 * fogColor[1] + 0.15 * fogColor[2];
    fogColor = lerpVec3(fogColor, [fogLuma * 0.86, fogLuma * 0.9, fogLuma * 0.97], wetDim * 0.8);
  }

  const fogDensity = +(0.00072 + 0.00032 * vaporDensityScale).toFixed(6);
  const backdropCssHex = linearToHex(fogColor);
  const toneMappingExposure = +(
    lerp(1.12, 1.01, smoothstep(-10, 36, sunEl))
  ).toFixed(3);

  // 6. Hardware ALS Backlight, Beacons & Avian Ecology
  // MacBook Air ambient light sensor turns keyboard backlight on smoothly as sun drops below 4.5°
  const keyboardBacklight = +(1 - smoothstep(-3.5, 4.5, sunEl)).toFixed(3);
  const screenGlowIntensity = +(
    lerp(0.18, 1.0, 1 - smoothstep(-6.0, 16.0, sunEl))
  ).toFixed(3);

  // Coastal lighthouse & cove dock lantern kindle at civil sunset (sunEl < 3°)
  const beaconIntensity = +(1 - smoothstep(-2.5, 3.5, sunEl)).toFixed(3);
  // Point Sur lighthouse rotates once every 14 seconds
  const lighthouseSweepAngleRad = ((safeElapsed / 14.0) * Math.PI * 2) % (Math.PI * 2);

  // Seabirds (Brown Pelicans & Western Gulls) forage from civil dawn (~-4°) through civil dusk (~-3°)
  const birdActivity = +(smoothstep(-4.5, 4.0, sunEl)).toFixed(3);

  const phase = classifyPhase(clockHour, sunEl, moon.elevationDeg, celestial.isMorning, celestial.nearTransit);

  return {
    clockHour,
    formattedClock: formatCoastalClock(clockHour),
    phaseId: phase.id,
    phaseLabel: phase.label,
    seaStatePreset,
    sunDir: sun.dir,
    sunElevationDeg: +sun.elevationDeg.toFixed(3),
    sunAzimuthDeg: +sun.azimuthDeg.toFixed(2),
    moonDir: moon.dir,
    moonSunDir: celestial.moonSunDir,
    moonElevationDeg: +moon.elevationDeg.toFixed(3),
    moonIllumination: +moonIllumination.toFixed(3),
    worldMs,
    lunarAgeDays: +lunarAgeDays.toFixed(3),
    moonPhaseLabel: moonPhaseLabel(lunarAgeDays),
    siderealAngleRad: +siderealAngleRad.toFixed(5),
    celestialToWorld,
    daylightFactor: +daylightFactor.toFixed(4),
    goldenHourFactor: +goldenHourFactor.toFixed(4),
    twilightFactor: +twilightFactor.toFixed(4),
    nightFactor: +nightFactor.toFixed(4),
    darkSkyClarity: +darkSkyClarity.toFixed(4),
    greenFlashFactor: +greenFlashFactor.toFixed(4),
    keyLightDir,
    keyLightColor,
    keyLightIntensity,
    hemiSkyColor,
    hemiGroundColor,
    hemiIntensity,
    fillLightColor,
    fillLightIntensity,
    fogColor,
    fogDensity,
    backdropCssHex,
    toneMappingExposure,
    tideLevel: +tideLevel.toFixed(4),
    tideOffsetUnits,
    tideLabel,
    windAzimuthRad: +windAzimuthRad.toFixed(4),
    windDirXZ,
    windSpeedMps: +windSpeedMps.toFixed(2),
    gustStrength: +gustStrength.toFixed(4),
    waterTurbulence: +waterTurbulence.toFixed(4),
    swellAmplitudeScale: +swellAmplitudeScale.toFixed(4),
    whitecapCoverage: +whitecapCoverage.toFixed(4),
    vaporDensityScale: +vaporDensityScale.toFixed(4),
    bioluminescence: +bioluminescence.toFixed(4),
    skyPreset,
    weatherLabel: weather.label,
    weatherSource,
    rainAmount: weather.rainAmount,
    snowAmount: weather.snowAmount,
    realSky,
    fogAmount: weather.fogAmount,
    cloudCover: weather.cloudCover,
    stormActivity: weather.stormActivity,
    auroraActivity: +(weather.auroraActivity * darkSkyClarity).toFixed(4),
    lightningFlash: +lightningFlash.toFixed(4),
    lightningBearing: +lightningBearing.toFixed(4),
    keyboardBacklight,
    screenGlowIntensity,
    beaconIntensity,
    lighthouseSweepAngleRad: +lighthouseSweepAngleRad.toFixed(4),
    birdActivity,
  };
}

/** Evaluates the island at a world instant (island wall-clock milliseconds). */
export function evaluateSeascapeAt(
  worldMs: number,
  elapsedSec = 0,
  seaStatePreset: SeaStatePreset = "auto",
  skyPreset: SkyPreset = "auto",
  surroundings: {
    readonly place?: SeascapePlace | null;
    readonly localWeather?: LocalWeatherInput | null;
  } = {},
): SeascapeState {
  const safeMs = Number.isFinite(worldMs) ? worldMs : REFERENCE_WORLD_DAY_MS;
  return evaluateSeascapeState(clockHourAt(safeMs), elapsedSec, seaStatePreset, {
    worldMs: safeMs,
    lunarAgeDays: lunarAgeDaysAt(safeMs),
    skyPreset,
    ...(surroundings.place ? { place: surroundings.place } : {}),
    ...(surroundings.localWeather ? { localWeather: surroundings.localWeather } : {}),
  });
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

/** Weekday of a world instant; world time is island wall-clock, so no time zone applies. */
export function worldWeekday(worldMs: number): string {
  if (!Number.isFinite(worldMs)) return WEEKDAYS[0];
  const day = Math.floor(worldMs / MS_PER_DAY);
  // 1970-01-01 was a Thursday.
  return WEEKDAYS[(((day + 4) % 7) + 7) % 7] ?? WEEKDAYS[0];
}

const SEARCH_STEP_MS = 3 * 60_000;

/**
 * The next world instant, at or after `fromWorldMs`, at which a preset's scene
 * occurs: the sun a few degrees above the sea for Sunset, a lit moon hanging low
 * in the dark for Moon, a moonless astronomical night for Stars. The moon's
 * phase is real, so Moon and Stars can be several days ahead.
 *
 * With a place the Sun and Moon are the real ones, and far enough north the
 * scene asked for may not happen at all: a midsummer sky that never gets dark,
 * a midwinter Sun that never climbs to its "sunset" height. The search is
 * bounded, and when nothing qualifies it returns the nearest thing to it (the
 * darkest hour of the white night, the low noon of the dark day), so every
 * preset always goes somewhere sensible.
 */
export function findNextOccurrence(
  presetId: TimePresetId,
  fromWorldMs: number,
  maxDays = 31,
  place?: SeascapePlace | null,
): number {
  const start = Number.isFinite(fromWorldMs) ? fromWorldMs : REFERENCE_WORLD_DAY_MS;
  const days = Number.isFinite(maxDays) ? clamp(maxDays, 1, 62) : 31;
  const steps = Math.ceil((days * MS_PER_DAY) / SEARCH_STEP_MS);
  const where = place ?? undefined;

  const sample = (ms: number) => {
    const hour = clockHourAt(ms);
    const c = computeCelestial(hour, lunarAgeDaysAt(ms), where ? ms : undefined, where);
    return {
      hour,
      morning: c.isMorning,
      sunEl: c.sun.elevationDeg,
      moonEl: c.moon.elevationDeg,
      illum: c.moonIllumination,
    };
  };

  // Linear refinement of a threshold crossing between two samples.
  const refine = (t0: number, v0: number, v1: number, target: number): number => {
    const span = v1 - v0;
    if (Math.abs(span) < 1e-9) return t0;
    return t0 + clamp((target - v0) / span, 0, 1) * SEARCH_STEP_MS;
  };

  // The nearest miss so far, for when the scene never quite happens.
  let nearestMs = start;
  let nearestScore = Number.POSITIVE_INFINITY;
  const consider = (ms: number, score: number): void => {
    if (score < nearestScore) {
      nearestScore = score;
      nearestMs = ms;
    }
  };
  // Sun-height presets happen within two days or not this season, and then
  // settle for the closest approach on the first day; the Moon and Stars look
  // through the whole month, a little reluctant to go far.
  const firstDaySteps = Math.ceil(MS_PER_DAY / SEARCH_STEP_MS);
  const sunPreset = presetId !== "night" && presetId !== "milkyway";
  const lastStep = sunPreset ? Math.min(steps, 2 * firstDaySteps) : steps;

  let prev = sample(start);
  if (presetId === "milkyway" && isStarfieldInstant(prev)) return start;

  for (let i = 1; i <= lastStep; i++) {
    const t = start + i * SEARCH_STEP_MS;
    if (presetId === "milkyway") {
      // Only one hour of the night can qualify: skip the astronomy elsewhere.
      const hour = clockHourAt(t);
      if (hour < 1.7 || hour > 2.7) continue;
    }
    const cur = sample(t);
    const t0 = t - SEARCH_STEP_MS;
    const daysAhead = (t - start) / MS_PER_DAY;

    switch (presetId) {
      case "dawn":
        if (cur.morning && prev.sunEl < 1.4 && cur.sunEl >= 1.4) {
          return refine(t0, prev.sunEl, cur.sunEl, 1.4);
        }
        if (i <= firstDaySteps && cur.morning) consider(t, Math.abs(cur.sunEl - 1.4));
        break;
      case "noon":
        if (prev.morning && !cur.morning) {
          // The Sun's transit falls between the two samples.
          return where
            ? t0 + SEARCH_STEP_MS / 2
            : refine(t0, prev.hour - SOLAR_NOON_CLOCK_HOUR, cur.hour - SOLAR_NOON_CLOCK_HOUR, 0);
        }
        break;
      case "sunset":
        if (!cur.morning && prev.sunEl > 3.4 && cur.sunEl <= 3.4) {
          return refine(t0, prev.sunEl, cur.sunEl, 3.4);
        }
        if (i <= firstDaySteps && !cur.morning) consider(t, Math.abs(cur.sunEl - 3.4));
        break;
      case "dusk":
        if (!cur.morning && prev.sunEl > -5.0 && cur.sunEl <= -5.0) {
          return refine(t0, prev.sunEl, cur.sunEl, -5.0);
        }
        if (i <= firstDaySteps && !cur.morning) consider(t, Math.abs(cur.sunEl + 5.0));
        break;
      case "night": {
        const moonSetting = cur.illum >= 0.28 && prev.moonEl > 6.2 && cur.moonEl <= 6.2;
        if (moonSetting && cur.sunEl < -12) {
          return refine(t0, prev.moonEl, cur.moonEl, 6.2);
        }
        // A low lit Moon in the least-bright sky on offer; or, at high summer
        // latitudes where the Moon never sets through 6.2° after sundown, any
        // lit Moon above the horizon in twilight or night.
        if (moonSetting && cur.sunEl < 0) {
          consider(t, cur.sunEl + 12 + daysAhead * 0.5);
        } else if (cur.illum >= 0.28 && cur.moonEl > 0.5 && cur.sunEl < 2) {
          consider(t, 40 + cur.sunEl + Math.abs(cur.moonEl - 6.2) * 0.5 + daysAhead * 0.4);
        }
        break;
      }
      case "milkyway":
        if (isStarfieldInstant(cur)) return t;
        if (cur.hour >= 1.7 && cur.hour <= 2.7 && cur.sunEl < 0) {
          // The darkest this hour gets, preferring the Moon down.
          consider(t, cur.sunEl + 18 + (cur.moonEl < -6 ? 0 : 12) + daysAhead * 0.25);
        }
        break;
    }
    prev = cur;
  }
  if (presetId === "night" && where && nearestScore === Number.POSITIVE_INFINITY) {
    for (let i = 0; i <= lastStep; i += 4) {
      const t = start + i * SEARCH_STEP_MS;
      const s = sample(t);
      consider(t, s.sunEl + (s.illum >= 0.2 && s.moonEl > -0.5 ? 0 : 40));
    }
  }
  if (presetId === "milkyway" && where && nearestScore === Number.POSITIVE_INFINITY) {
    // Its hour is daylight here (a clock far from the Sun's): the darkest of the coming day.
    for (let i = 0; i <= firstDaySteps; i += 4) {
      const t = start + i * SEARCH_STEP_MS;
      consider(t, sample(t).sunEl);
    }
  }
  return nearestMs;
}

function isStarfieldInstant(s: {
  readonly hour: number;
  readonly sunEl: number;
  readonly moonEl: number;
}): boolean {
  // Deep night with the moon down, in the hour the galactic plane stands on the
  // sea horizon in the open water left of the desk.
  return s.sunEl < -18 && s.moonEl < -6 && s.hour >= 1.7 && s.hour <= 2.7;
}
