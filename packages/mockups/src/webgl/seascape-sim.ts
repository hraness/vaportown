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

export interface TimePresetSpec {
  readonly id: string;
  readonly label: string;
  readonly clockHour: number;
}

export const TIME_OF_DAY_PRESETS: readonly TimePresetSpec[] = [
  { id: "dawn", label: "Dawn", clockHour: 5.95 },
  { id: "noon", label: "Noon", clockHour: 13.15 },
  { id: "sunset", label: "Sunset", clockHour: 19.68 },
  { id: "dusk", label: "Dusk", clockHour: 20.68 },
  { id: "night", label: "Moon", clockHour: 2.33 },
  { id: "milkyway", label: "Stars", clockHour: 4.22 },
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
export const DEFAULT_START_CLOCK_HOUR = 19.68;

/** Automatic diurnal cycle rate: 1 full 24h day every 160 seconds (0.15 hr/s) */
export const AUTO_HOURS_PER_SEC = 24 / 160;

export interface Vec3Tuple {
  readonly 0: number;
  readonly 1: number;
  readonly 2: number;
}

export interface SeascapeState {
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
  readonly moonElevationDeg: number;
  readonly moonIllumination: number;
  readonly siderealAngleRad: number;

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
const CAMERA_BEARING_RAD = 325.0 * DEG_TO_RAD;

// Early summer coastal solar declination (+21.5°) & ecliptic waxing gibbous moon (+21.5°)
const SOLAR_DECLINATION_RAD = 21.5 * DEG_TO_RAD;
const LUNAR_DECLINATION_RAD = 21.5 * DEG_TO_RAD;
// Civil clock offset vs local apparent solar time (PDT coastal California ~ +1.15h)
const SOLAR_NOON_CLOCK_HOUR = 13.15;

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
): { readonly id: DiurnalPhaseId; readonly label: string } {
  const isMorningHalf = clockHour < SOLAR_NOON_CLOCK_HOUR;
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
  return clockHour >= 3.4 && clockHour <= 5.2
    ? { id: "midnight", label: "Milky Way Core" }
    : { id: "midnight", label: "Starlit Night" };
}

export function evaluateSeascapeState(
  rawClockHour: number,
  elapsedSec = 0,
  seaStatePreset: SeaStatePreset = "auto",
): SeascapeState {
  const safeElapsed = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;
  const clockHour = wrapClockHour(rawClockHour);

  // 1. Solar & Lunar Spherical Astronomy
  const solarHourAngleRad =
    ((clockHour - SOLAR_NOON_CLOCK_HOUR) / 24) * Math.PI * 2;
  const sun = equatorialToWorld(SOLAR_DECLINATION_RAD, solarHourAngleRad);

  // Lunar transit at 19.80 (~58% Waxing Gibbous) follows the ecliptic corridor through the
  // unobstructed -33° NW Pacific sky window around 02:20 AM and sets before 04:05 AM!
  // Wrapped on the 24h cycle so crossing 23:59 -> 00:00 is 100% C-infinity continuous.
  const lunarTransitHour = 19.8;
  const lunarDeltaHours = (((clockHour - lunarTransitHour) % 24) + 36) % 24 - 12;
  const lunarHourAngleRad = (lunarDeltaHours / 24) * Math.PI * 2;
  const moon = equatorialToWorld(LUNAR_DECLINATION_RAD, lunarHourAngleRad);

  // True 3D elongation cos(psi) = dot(sunDir, moonDir) -> illuminated fraction = (1 - cos(psi)) / 2
  const sunDotMoon = clamp(
    sun.dir[0] * moon.dir[0] +
      sun.dir[1] * moon.dir[1] +
      sun.dir[2] * moon.dir[2],
    -1,
    1,
  );
  const moonIllumination = clamp(0.5 * (1 - sunDotMoon), 0.02, 1.0);

  // Continuous 1-revolution sidereal sweep across the 24h cycle so stars never jump at 00:00
  const siderealAngleRad =
    ((clockHour / 24) * Math.PI * 2 + 1.18) % (Math.PI * 2);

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
    smoothstep(-7.5, -18.0, sunEl) * (1 - moonSkyGlow * 0.55),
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
  const baseWindAzimuth = lerp(-0.22, 0.34, thermalCurve);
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
        2.6 + thermalCurve * 5.8 + gustStrength * (0.8 + thermalCurve * 1.4);
      waterTurbulence = clamp(
        0.32 + thermalCurve * 0.58 + gustStrength * 0.14,
        0.22,
        1.25,
      );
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
  const vaporDensityScale = clamp(
    1.0 - noonBurnOff + dawnMistBoost + twilightFactor * 0.16,
    0.55,
    1.35,
  );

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
  const keyLightColor = lerpVec3(moonLightCol, solarColor, sunAboveBlend);

  const solarIntensity =
    smoothstep(-2.2, 3.5, sunEl) * lerp(3.15, 3.85, smoothstep(8, 55, sunEl));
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

  const phase = classifyPhase(clockHour, sunEl, moon.elevationDeg);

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
    moonElevationDeg: +moon.elevationDeg.toFixed(3),
    moonIllumination: +moonIllumination.toFixed(3),
    siderealAngleRad: +siderealAngleRad.toFixed(5),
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
    keyboardBacklight,
    screenGlowIntensity,
    beaconIntensity,
    lighthouseSweepAngleRad: +lighthouseSweepAngleRad.toFixed(4),
    birdActivity,
  };
}
