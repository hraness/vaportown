/**
 * GLSL for the island's sky: the diurnal dome (atmosphere, sun, a selenographic
 * moon, the Milky Way, clouds, aurora, sheet lightning, meteors) and the star
 * field, which is drawn as points pinned to the celestial sphere.
 */

const DEG = Math.PI / 180;

function sphereVec(lonDeg: number, latDeg: number): string {
  const lon = lonDeg * DEG;
  const lat = latDeg * DEG;
  const x = Math.sin(lon) * Math.cos(lat);
  const y = Math.sin(lat);
  const z = Math.cos(lon) * Math.cos(lat);
  return `${x.toFixed(4)}, ${y.toFixed(4)}, ${z.toFixed(4)}`;
}

// Near-side lunar maria: [east longitude°, north latitude°, angular radius°].
// Oceanus Procellarum and Mare Frigoris are irregular, so several lobes each.
const LUNAR_MARIA: ReadonlyArray<readonly [number, number, number]> = [
  [-16, 33, 18.5], // Imbrium
  [17.5, 28, 11.5], // Serenitatis
  [31, 8.5, 13.5], // Tranquillitatis
  [59, 17, 8.2], // Crisium
  [51, -8, 12], // Fecunditatis
  [35, -15, 6.0], // Nectaris
  [-57, 18, 19], // Procellarum (centre)
  [-46, 1, 14], // Procellarum (south)
  [-60, 36, 10], // Procellarum (north)
  [-17, -21, 11], // Nubium
  [-39, -24, 7], // Humorum
  [-23, -10, 6.5], // Cognitum
  [-31, 7, 8.5], // Insularum
  [3.6, 13.3, 4.4], // Vaporum
  [1.6, 2.4, 3.6], // Sinus Medii
  [-26, 57, 7], // Frigoris (west)
  [0, 56, 6.5], // Frigoris (centre)
  [25, 55, 6.5], // Frigoris (east)
  [30, 38, 5], // Lacus Somniorum
  [-68.3, -5.2, 2.8], // Grimaldi
  [-9.3, 51.6, 1.9], // Plato
];

// Bright ray craters: [east longitude°, north latitude°, ray length°, brightness].
const LUNAR_RAYS: ReadonlyArray<readonly [number, number, number, number]> = [
  [-11.2, -43.3, 34, 1.0], // Tycho
  [-20, 9.7, 13, 0.75], // Copernicus
  [-38, 8.1, 8, 0.6], // Kepler
  [-47.4, 23.7, 5, 0.9], // Aristarchus
  [46.8, 16.1, 6, 0.6], // Proclus
  [61, -8.9, 5, 0.45], // Langrenus
  [-64, -25, 6, 0.5], // Byrgius A
  [-10, 73.4, 9, 0.45], // Anaxagoras
];

const MARIA_GLSL = `const vec4 LUNAR_MARIA[${LUNAR_MARIA.length}] = vec4[${LUNAR_MARIA.length}](
${LUNAR_MARIA.map(([lon, lat, r]) => `  vec4(${sphereVec(lon, lat)}, ${(r * DEG).toFixed(4)})`).join(",\n")}
);
const vec3 LUNAR_RAY_DIR[${LUNAR_RAYS.length}] = vec3[${LUNAR_RAYS.length}](
${LUNAR_RAYS.map(([lon, lat]) => `  vec3(${sphereVec(lon, lat)})`).join(",\n")}
);
const vec2 LUNAR_RAY_SPEC[${LUNAR_RAYS.length}] = vec2[${LUNAR_RAYS.length}](
${LUNAR_RAYS.map(([, , len, b]) => `  vec2(${(len * DEG).toFixed(4)}, ${b.toFixed(2)})`).join(",\n")}
);`;

/** Hashes, value noise and the two cloud fields, shared by the dome and the stars. */
export const SKY_NOISE_GLSL = /* glsl */ `
const float PI = 3.14159265359;

float sq(float x) {
  return x * x;
}

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float noise3D(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  return mix(
    mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
    mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
    u.z
  );
}

float fbmClouds(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 2.04 + vec2(13.7, 5.9);
    amp *= 0.5;
  }
  return value;
}

float fbmCirrus(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.84, 0.54, -0.54, 0.84);
  for (int i = 0; i < 3; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 2.09 + vec2(9.1, 4.3);
    amp *= 0.5;
  }
  return value;
}

// How far the wind has carried the cloud fields. It is summed frame by frame
// on the CPU: multiplying the wind by the elapsed time would make every gust
// shove the whole sky back and forth, further the longer the page stays open.
uniform vec2 uCloudDrift;

// High cirrus opacity along a view direction.
float cirrusField(vec3 dir, vec2 wind, float cover) {
  vec2 cirrusUV = dir.xz / (dir.y + 0.13);
  vec2 stretched = vec2(cirrusUV.x * 0.52, cirrusUV.y * 1.55) + wind * 0.75;
  float cWarp = fbmCirrus(stretched * 0.68 + vec2(3.1, 7.4));
  float cWisp = fbmCirrus(stretched * 1.38 + vec2(cWarp * 1.25, -cWarp * 0.7));
  float lo = mix(0.62, 0.42, cover);
  float horizonFade = smoothstep(0.015, 0.16, dir.y);
  float zenithFade = 1.0 - smoothstep(0.58, 0.98, dir.y) * 0.42;
  return smoothstep(lo, lo + 0.31, cWisp) * horizonFade * zenithFade * mix(0.30, 0.56, cover);
}

// Alto-cumulus: x = density used for shading, y = coverage mask, z = warp term.
vec3 altoField(vec3 dir, vec2 wind, float cover) {
  vec2 altoUV = dir.xz / (dir.y + 0.22) * 0.62;
  vec2 pCloud = altoUV + wind * 1.15;
  float w1 = fbmClouds(pCloud * 0.85 + vec2(1.7, 9.2));
  float density = fbmClouds(pCloud * 1.45 + vec2(w1 * 0.85, -w1 * 0.65));
  float lo = mix(0.64, 0.34, cover);
  float shape = smoothstep(lo, lo + 0.28, density);
  float fade = smoothstep(0.028, 0.15, dir.y) * (1.0 - smoothstep(0.38, 0.82, dir.y) * (1.0 - cover * 0.8));
  return vec3(density, shape * fade, w1);
}
`;

export const SKY_DOME_VERT = /* glsl */ `
varying vec3 vWorldDir;

void main() {
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SKY_DOME_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uMoonSunDir; // where the Sun stands as the Moon sees it: lights its phase
uniform vec3 uPoleDir;
uniform vec2 uNorthXZ;
uniform vec2 uWindDir;
uniform float uWindSpeed;
uniform mat3 uCelToWorld;
uniform float uDaylight;
uniform float uGolden;
uniform float uTwilight;
uniform float uNight;
uniform float uDarkClarity;
uniform float uGreenFlash;
uniform float uCloudCover;
uniform float uFog;
uniform float uStorm;
uniform float uWet; // rain or snow falling here: a closed, darker sky without the squall
uniform float uAurora;
uniform vec2 uLightning;
uniform float uMeteorChance;
uniform float uTime;

varying vec3 vWorldDir;

${SKY_NOISE_GLSL}
${MARIA_GLSL}

const float MOON_RADIUS = 0.0122;
const float SUN_RADIUS = 0.0150;

float hgPhase(float cosTheta, float g) {
  float g2 = g * g;
  float denom = max(1.0 + g2 - 2.0 * g * cosTheta, 0.0005);
  return (1.0 - g2) / (4.0 * PI * pow(denom, 1.5));
}

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

// Relief of the lunar surface at a point on the unit sphere: overlapping impact
// bowls at two scales over broad highland undulation.
float lunarRelief(vec3 p) {
  float h = noise3D(p * 6.0) * 0.55 + noise3D(p * 13.0 + 4.1) * 0.30;
  vec3 q = p * 17.0;
  vec3 cell = floor(q);
  vec3 f = fract(q) - 0.5;
  float bowl = 1.0;
  for (int k = 0; k < 2; k++) {
    vec3 c = cell + vec3(float(k), float(k), 0.0);
    vec3 o = (vec3(hash31(c), hash31(c + 7.1), hash31(c + 3.3)) - 0.5) * 0.7;
    float size = 0.20 + 0.30 * hash31(c + 11.7);
    float d = length(f - vec3(float(k), float(k), 0.0) - o) / size;
    // Raised rim at d = 1, floor below the surrounding plain inside.
    bowl = min(bowl, smoothstep(0.0, 0.85, d) - 0.35 * exp(-sq((d - 1.0) * 5.0)));
  }
  return h + (1.0 - bowl) * -0.55 + noise3D(p * 41.0) * 0.12;
}

// Radiance of the sunlit, earthlit Moon at a point of its disk (xy in [-1, 1]).
vec3 shadeMoon(vec2 d, vec3 mRight, vec3 mUp, vec3 moonDir, vec3 sunDir) {
  float rSq = clamp(dot(d, d), 0.0, 1.0);
  float z = sqrt(max(1.0 - rSq, 0.0));
  vec3 p = vec3(d.x, d.y, z);

  // Maria: dark basalt plains at their true selenographic places, with eroded edges.
  float edgeNoise = noise3D(p * 4.3 + vec3(7.3, 1.1, 2.9));
  float edgeFine = noise3D(p * 11.0 + vec3(1.9, 5.3, 0.4));
  float mare = 0.0;
  for (int i = 0; i < ${LUNAR_MARIA.length}; i++) {
    float ang = acos(clamp(dot(p, LUNAR_MARIA[i].xyz), -1.0, 1.0));
    float r = LUNAR_MARIA[i].w * (0.80 + 0.42 * edgeNoise + 0.16 * (edgeFine - 0.5));
    mare = max(mare, 1.0 - smoothstep(r * 0.62, r, ang));
  }

  float relief = lunarRelief(p);
  float highlandTone = 0.80 + 0.26 * noise3D(p * 9.0 + 2.2) + (relief - 0.45) * 0.20;
  float mareTone = 0.40 + 0.10 * noise3D(p * 5.0 - 3.1) + (relief - 0.45) * 0.06;
  float albedo = mix(highlandTone, mareTone, mare);

  // Ray systems: a bright halo at each young crater and thin streaks radiating from it.
  for (int j = 0; j < ${LUNAR_RAYS.length}; j++) {
    vec3 c = LUNAR_RAY_DIR[j];
    float ang = acos(clamp(dot(p, c), -1.0, 1.0));
    float len = LUNAR_RAY_SPEC[j].x;
    if (ang < len * 1.6) {
      vec3 e1 = normalize(cross(c, vec3(0.0, 1.0, 0.0)));
      vec3 e2 = cross(c, e1);
      float phi = atan(dot(p, e2), dot(p, e1));
      float streak = pow(valueNoise(vec2(phi * 5.5 + float(j) * 9.0, float(j) * 3.7)), 2.6);
      float reach = exp(-ang / (len * 0.42));
      float halo = exp(-ang / (len * 0.085));
      albedo += LUNAR_RAY_SPEC[j].y * (reach * streak * 0.30 + halo * 0.34) * (1.0 - mare * 0.35);
    }
  }

  // Relief tilts the surface normal, which is what makes the terminator ragged.
  const float eps = 0.012;
  float hx = lunarRelief(normalize(p + vec3(eps, 0.0, 0.0)));
  float hy = lunarRelief(normalize(p + vec3(0.0, eps, 0.0)));
  vec3 bumped = normalize(p - vec3(hx - relief, hy - relief, 0.0) * 1.6);
  vec3 N = normalize(mRight * bumped.x + mUp * bumped.y - moonDir * bumped.z);
  vec3 Nsmooth = normalize(mRight * p.x + mUp * p.y - moonDir * p.z);

  // Lunar regolith backscatters: nearly no limb darkening at full phase.
  float mu0 = dot(N, sunDir);
  float mu0Smooth = dot(Nsmooth, sunDir);
  float mu = max(z, 0.05);
  float lit = max(mu0, 0.0);
  float lommel = 2.0 * lit / (lit + mu);
  float sunlit = mix(lommel, lit, 0.28) * smoothstep(-0.03, 0.06, mu0Smooth);

  vec3 tint = mix(vec3(1.0, 0.985, 0.955), vec3(0.93, 0.95, 1.0), mare);
  vec3 earthshine = vec3(0.020, 0.030, 0.050) * (1.0 - smoothstep(-0.05, 0.25, mu0Smooth));
  return tint * albedo * sunlit + earthshine * albedo;
}

vec3 auroraLight(vec3 dir, float t) {
  vec2 horiz = normalize(dir.xz + vec2(1e-5, 0.0));
  float north = dot(horiz, uNorthXZ);
  float azMask = smoothstep(0.30, 0.86, north);
  if (azMask < 0.002 || dir.y < 0.0) return vec3(0.0);

  float az = atan(horiz.x * uNorthXZ.y - horiz.y * uNorthXZ.x, north);
  float fold = fbmCirrus(vec2(az * 2.4 + t * 0.011, t * 0.017));
  float baseEl = 0.035 + 0.075 * fold + 0.02 * sin(az * 3.0 + t * 0.05);
  float h = dir.y - baseEl;
  float rays = 0.45 + 0.55 * pow(valueNoise(vec2(az * 38.0 + fold * 9.0, t * 0.22)), 1.6);
  float lower = smoothstep(0.0, 0.012, h);
  float green = lower * exp(-max(h, 0.0) * 13.0);
  float crimson = smoothstep(0.03, 0.14, h) * exp(-max(h - 0.05, 0.0) * 5.5);
  float pulse = 0.72 + 0.28 * sin(t * 0.37 + az * 5.0);
  return (vec3(0.10, 0.95, 0.42) * green * 0.55 + vec3(0.75, 0.08, 0.22) * crimson * 0.22)
       * rays * azMask * pulse;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  vec3 sunDir = normalize(uSunDir);
  vec3 moonDir = normalize(uMoonDir);

  float elev = clamp(dir.y, -0.35, 1.0);
  float upT = clamp(dir.y, 0.0, 1.0);

  vec2 horizDir = normalize(dir.xz + vec2(1e-5, 0.0));
  vec2 sunHoriz = normalize(sunDir.xz + vec2(1e-5, 0.0));
  float sunAzimuth = clamp(0.5 + 0.5 * dot(horizDir, sunHoriz), 0.0, 1.0);
  float sunCos = dot(dir, sunDir);
  float sunCosPos = max(sunCos, 0.0);

  float airmass = 1.0 / (upT + 0.095);
  float horizonDensity = clamp(1.0 - exp(-airmass * 0.24), 0.0, 1.0);

  // --- 1. Atmosphere across the day -------------------------------------
  vec3 dayZenith = vec3(0.044, 0.185, 0.545);
  vec3 dayMid = vec3(0.165, 0.425, 0.785);
  vec3 dayHorizon = mix(vec3(0.48, 0.68, 0.88), vec3(0.66, 0.80, 0.94), pow(sunAzimuth, 1.4));
  vec3 skyDay = mix(dayHorizon, dayMid, smoothstep(0.015, 0.30, upT));
  skyDay = mix(skyDay, dayZenith, smoothstep(0.24, 0.86, upT));

  vec3 zenithCerulean = vec3(0.064, 0.144, 0.312);
  vec3 antiSolarIndigo = vec3(0.112, 0.152, 0.285);
  vec3 midLavender = vec3(0.405, 0.305, 0.460);
  vec3 dustyRose = vec3(0.710, 0.365, 0.388);
  vec3 warmApricot = vec3(1.22, 0.53, 0.25);
  vec3 moltenGold = vec3(1.62, 0.75, 0.29);

  vec3 eastHorizon = vec3(0.39, 0.33, 0.47);
  vec3 sunSideHorizon = mix(warmApricot, moltenGold, pow(sunAzimuth, 2.1));
  vec3 goldHorizon = mix(eastHorizon, sunSideHorizon, pow(sunAzimuth, 1.15));
  vec3 goldZenith = mix(antiSolarIndigo, zenithCerulean, 0.45 + 0.55 * sunAzimuth);
  vec3 goldMid = mix(vec3(0.24, 0.25, 0.42), mix(midLavender, dustyRose, pow(sunAzimuth, 1.35)), 0.68);
  vec3 skyGold = mix(goldHorizon, goldMid, smoothstep(0.015, 0.28, upT));
  skyGold = mix(skyGold, goldZenith, smoothstep(0.22, 0.85, upT));

  vec3 twiZenith = vec3(0.014, 0.032, 0.095);
  vec3 twiWestAfterglow = mix(vec3(0.22, 0.15, 0.28), vec3(0.92, 0.34, 0.18), pow(sunAzimuth, 2.4));
  vec3 skyTwi = mix(twiWestAfterglow, vec3(0.055, 0.082, 0.195), smoothstep(0.01, 0.26, upT));
  skyTwi = mix(skyTwi, twiZenith, smoothstep(0.22, 0.78, upT));

  // Belt of Venus and the Earth's shadow rising opposite the sun.
  float antiSolar = 1.0 - sunAzimuth;
  float earthShadowTop = clamp(-sunDir.y * 1.65 + 0.03, 0.0, 0.24);
  float beltBand = exp(-sq((upT - (earthShadowTop + 0.055)) / 0.055)) * pow(antiSolar, 1.4);
  float earthShadowMask = (1.0 - smoothstep(earthShadowTop - 0.02, earthShadowTop + 0.035, upT)) * pow(antiSolar, 1.2);
  skyTwi = mix(skyTwi, vec3(0.038, 0.052, 0.115), earthShadowMask * 0.65);
  skyTwi += vec3(0.36, 0.16, 0.24) * beltBand * (uGolden * 0.45 + uTwilight * 0.95);

  // Night: a dark-site sky with faint airglow toward the horizon.
  vec3 nightZenith = vec3(0.0060, 0.0105, 0.0260);
  vec3 nightHorizon = vec3(0.0185, 0.0300, 0.0560);
  vec3 skyNight = mix(nightHorizon, nightZenith, smoothstep(0.0, 0.42, upT));

  float sunEl = sunDir.y;
  vec3 sky = mix(skyNight, skyTwi, smoothstep(-0.26, -0.06, sunEl));
  sky = mix(sky, skyGold, smoothstep(-0.065, 0.08, sunEl));
  sky = mix(sky, skyDay, smoothstep(0.15, 0.44, sunEl));

  float solarScatterVis = smoothstep(-0.14, 0.06, sunEl);
  if (solarScatterVis > 0.002) {
    float rayleighPhase = 0.75 * (1.0 + sunCos * sunCos);
    vec3 rayleighTint = mix(
      vec3(0.14, 0.28, 0.56),
      mix(vec3(0.98, 0.49, 0.26), vec3(0.45, 0.66, 0.95), uDaylight),
      horizonDensity * (0.35 + 0.65 * sunAzimuth)
    );
    sky += rayleighTint * rayleighPhase * (0.08 + 0.12 * horizonDensity) * smoothstep(-0.08, 0.05, dir.y) * solarScatterVis;

    float mieBroad = hgPhase(sunCos, 0.52);
    float mieMid = hgPhase(sunCos, 0.82);
    float mieAureole = hgPhase(sunCos, 0.948);
    float aboveHorizonMask = smoothstep(-0.07, 0.04, dir.y) * solarScatterVis;

    vec3 mieCoral = mix(vec3(1.28, 0.46, 0.22), vec3(0.62, 0.76, 0.96), uDaylight * 0.85);
    vec3 mieGold = mix(vec3(1.92, 0.95, 0.42), vec3(1.45, 1.42, 1.32), uDaylight * 0.85);
    vec3 mieCoreHalo = mix(vec3(2.95, 1.92, 0.98), vec3(3.4, 3.3, 3.0), uDaylight * 0.85);

    // Kept below the disk's own radiance so the sun reads as a disk inside its glow.
    sky += mieCoral * mieBroad * (0.50 - 0.20 * uDaylight) * aboveHorizonMask;
    sky += mieGold * min(mieMid, 1.6) * 0.20 * aboveHorizonMask;
    sky += mieCoreHalo * min(mieAureole, 4.0) * 0.045 * aboveHorizonMask;
  }

  // Overcast and squalls grey the sky toward a flat, darker tone.
  float overcast = smoothstep(0.55, 1.0, uCloudCover);
  float gloom = max(uStorm, uWet * 0.85);
  float skyLuma = dot(sky, vec3(0.3, 0.55, 0.15));
  sky = mix(sky, vec3(skyLuma) * vec3(0.82, 0.88, 0.98) * (1.0 - 0.38 * gloom), overcast * mix(0.62, 0.92, gloom));

  // --- 2. Solar disk, limb darkening, green flash ------------------------
  float sunAngle = acos(clamp(sunCos, -1.0, 1.0));
  float diskHorizonClip = smoothstep(-0.004, 0.012, dir.y);
  if (sunDir.y > -0.04 && diskHorizonClip > 0.001) {
    // Refraction squashes the disk as it meets the horizon.
    float squash = 1.0 + 0.22 * (1.0 - smoothstep(0.0, 0.07, sunDir.y));
    vec3 sunRel = dir - sunDir;
    float sunAngleSq = length(vec3(sunRel.x, sunRel.y * squash, sunRel.z));
    float diskEdge = 1.0 - smoothstep(SUN_RADIUS * 0.90, SUN_RADIUS * 1.04, sunAngleSq);
    float rNorm = clamp(sunAngleSq / SUN_RADIUS, 0.0, 1.0);
    float mu = sqrt(max(1.0 - rNorm * rNorm, 0.0));
    vec3 lowLimb = mix(vec3(0.96, 0.30, 0.07), vec3(1.0, 0.90, 0.70), pow(mu, 0.46));
    vec3 highLimb = mix(vec3(1.0, 0.92, 0.78), vec3(1.0, 0.99, 0.96), pow(mu, 0.32));
    // Reddened and dimmed by the long air path as it nears the horizon.
    vec3 lowSun = mix(vec3(3.6, 1.05, 0.26), vec3(5.4, 2.9, 1.05), smoothstep(0.0, 0.11, sunDir.y));
    vec3 solarRadiance = mix(lowSun * lowLimb, vec3(9.5, 9.1, 8.4) * highLimb, uDaylight);

    float upperRim = smoothstep(0.62, 0.98, (dir.y - sunDir.y) * squash / SUN_RADIUS) * smoothstep(0.72, 0.98, rNorm);
    solarRadiance += vec3(0.20, 3.8, 2.1) * upperRim * uGreenFlash * 1.8;

    float tightCorona = exp(-sunAngle * 60.0) * 1.10 + exp(-sunAngle * 17.0) * 0.26;
    vec3 coronaTint = mix(vec3(3.3, 1.80, 0.74), vec3(2.4, 2.35, 2.2), uDaylight);
    // Cloud dims the disc; cloud that is raining or snowing hides it.
    float veil = 1.0 - overcast * mix(0.7, 0.985, uWet);
    sky += coronaTint * tightCorona * diskHorizonClip * smoothstep(-0.035, 0.02, sunDir.y) * veil;
    sky += solarRadiance * diskEdge * diskHorizonClip * veil;
  }

  // --- 3. Night sky: Milky Way, meteors, a satellite, aurora --------------
  float moonCos = dot(dir, moonDir);
  float moonAngle = acos(clamp(moonCos, -1.0, 1.0));
  float moonUpVis = smoothstep(-0.03, 0.03, moonDir.y);

  if (uNight > 0.015 && dir.y > 0.002) {
    float horizonExtinction = smoothstep(0.002, 0.075, dir.y);
    float moonGlareDim = 1.0 - clamp(exp(-moonAngle * 7.5) * moonUpVis * 0.65, 0.0, 0.65);

    // The galaxy in its own frame, so it turns with the stars and nothing else.
    vec3 cel = dir * uCelToWorld;
    const vec3 galPole = vec3(-0.8676, -0.1981, 0.4560);
    const vec3 galCenter = vec3(-0.0549, -0.8734, -0.4838);
    vec3 galEast = cross(galPole, galCenter);
    float galLat = asin(clamp(dot(cel, galPole), -1.0, 1.0));
    float galLon = atan(dot(cel, galEast), dot(cel, galCenter));

    float bandProfile = exp(-sq(galLat / 0.17));
    float coreBulge = exp(-sq(galLon / 0.62)) * exp(-sq(galLat / 0.24));
    // The Cygnus star cloud and the brighter inner disk, fading toward the anticentre.
    float cygnus = exp(-sq((galLon - 1.25) / 0.40));
    float diskFalloff = 0.40 + 0.60 * exp(-sq(galLon / 1.75)) + 0.55 * cygnus;

    if ((bandProfile > 0.01 || coreBulge > 0.01) && uDarkClarity > 0.02) {
      vec3 pSphere = cel * 4.2;
      vec3 mwWarp = vec3(
        noise3D(pSphere + vec3(1.7, 4.3, 2.9)),
        noise3D(pSphere + vec3(6.2, 1.4, 8.1)),
        noise3D(pSphere + vec3(3.8, 7.6, 0.5))
      ) - 0.5;
      vec3 qMw = pSphere + mwWarp * 1.15;

      float cloudMacro = noise3D(qMw * 1.65);
      float cloudMid = noise3D(qMw * 3.8 + vec3(2.4, -3.1, 5.2));
      float cloudFine = noise3D(pSphere * 9.5 + mwWarp * 2.2);
      float starCloud = cloudMacro * 0.50 + cloudMid * 0.32 + cloudFine * 0.18;

      // The Great Rift: dust lanes splitting the band from Cygnus to the centre.
      float riftMeander = (noise3D(qMw * 2.1 + vec3(5.1, 2.7, -1.9)) - 0.5) * 0.085;
      float riftSpine = exp(-sq((galLat - 0.012 - riftMeander) / 0.050));
      float dustFilaments = smoothstep(0.30, 0.72, noise3D(qMw * 4.4 + vec3(-3.2, 6.4, 1.8)) * 0.65 + cloudFine * 0.35);
      float riftReach = (1.0 - smoothstep(1.05, 1.75, abs(galLon)));
      float dustTrans = 1.0 - clamp(riftSpine * dustFilaments * 0.90 * riftReach, 0.0, 0.88);

      vec3 outerArmCol = vec3(0.090, 0.128, 0.215);
      vec3 coreWarmCol = vec3(0.30, 0.235, 0.170);
      float nebulaCluster = smoothstep(0.78, 0.93, noise3D(qMw * 6.8 + vec3(4.1, -2.3, 3.7)))
                          * exp(-sq(galLat / 0.10));

      vec3 mwLight = mix(outerArmCol, coreWarmCol, clamp(coreBulge * 1.3, 0.0, 1.0));
      mwLight += vec3(0.13, 0.050, 0.080) * nebulaCluster * (0.3 + 0.7 * cygnus);
      float mwIntensity = (bandProfile * 0.62 * diskFalloff + coreBulge * 1.05)
                        * smoothstep(0.16, 0.80, starCloud) * 2.1 * dustTrans;

      sky += mwLight * mwIntensity * uDarkClarity * horizonExtinction * moonGlareDim;
    }

    // A sporadic meteor every minute or so, never on a schedule the eye can learn.
    float slotLen = 23.0;
    float meteorSlot = floor(uTime / slotLen);
    float slotT = uTime - meteorSlot * slotLen;
    vec2 mSeed = hash22(vec2(meteorSlot * 1.73 + 3.1, meteorSlot * 2.91 + 7.4));
    float fires = step(1.0 - uMeteorChance, hash21(vec2(meteorSlot, 5.5)));
    float startT = mSeed.x * (slotLen - 1.5);
    float uProg = (slotT - startT) / (0.55 + 0.5 * mSeed.y);
    if (fires > 0.5 && uProg > 0.0 && uProg < 1.0 && uNight > 0.35) {
      float azCenter = mix(-0.62, 0.62, fract(meteorSlot * 0.61803 + mSeed.x * 0.28));
      float elStart = 0.10 + mSeed.y * 0.13;
      vec3 pStart = normalize(vec3(sin(azCenter), elStart, -cos(azCenter)));
      vec3 tangent = normalize(cross(pStart, normalize(vec3(0.35 - mSeed.x * 0.7, 0.85, 0.1))));
      tangent = normalize(tangent - vec3(0.0, 0.36, 0.0));

      float headDist = uProg * (0.10 + 0.14 * mSeed.x);
      float trailLen = 0.070 * sin(uProg * PI);
      vec3 pHead = normalize(pStart + tangent * headDist);

      vec3 rel = dir - pStart;
      float along = dot(rel, tangent);
      float segLo = max(0.0, headDist - trailLen);
      float clampedAlong = clamp(along, segLo, headDist);
      vec3 closest = normalize(pStart + tangent * clampedAlong);
      float perpDist = length(dir - closest);

      float wakeT = clamp((along - segLo) / max(trailLen, 1e-4), 0.0, 1.0);
      float streakWidth = mix(0.0004, 0.0011, wakeT);
      float streakCore = (1.0 - smoothstep(0.0, streakWidth, perpDist)) * step(segLo, along) * step(along, headDist + 0.002);
      float headSpark = exp(-length(dir - pHead) * 1300.0) * sin(uProg * PI);

      vec3 meteorCol = mix(vec3(1.1, 0.65, 0.28), vec3(0.65, 1.85, 1.55), pow(wakeT, 1.6));
      sky += (meteorCol * streakCore * pow(wakeT, 1.5) * sin(uProg * PI) * 1.9 + vec3(2.2, 2.5, 2.4) * headSpark * 1.6)
           * uNight * horizonExtinction;
    }

    // One sunlit satellite on a steady pass, fading as it enters the Earth's shadow.
    {
      float orbAng = mod(uTime * 0.0105 + 1.9, PI) - PI * 0.5;
      vec3 satLocal = vec3(sin(orbAng), cos(orbAng) * 0.22, -cos(orbAng));
      vec3 satDir = normalize(vec3(satLocal.x * 0.92 - satLocal.z * 0.39, abs(satLocal.y) + 0.05, satLocal.x * 0.39 + satLocal.z * 0.92));
      float satAngDist = length(dir - satDir);
      if (satAngDist < 0.004) {
        const float RE = 6371.0;
        const float R_ORB = 6921.0;
        float bDot = RE * satDir.y;
        float distOrb = -bDot + sqrt(bDot * bDot + (R_ORB * R_ORB - RE * RE));
        vec3 satEarthPos = vec3(0.0, RE, 0.0) + satDir * distOrb;
        float projSun = dot(satEarthPos, sunDir);
        float perpSunSq = dot(satEarthPos, satEarthPos) - projSun * projSun;
        float inSunlight = projSun > 0.0 ? 1.0 : smoothstep(RE * RE * 0.985, RE * RE * 1.025, perpSunSq);
        float pinpoint = (1.0 - smoothstep(0.0003, 0.0013, satAngDist));
        sky += vec3(0.82, 0.89, 1.0) * pinpoint * inSunlight * uNight * horizonExtinction * 0.9;
      }
    }

    if (uAurora > 0.01) {
      sky += auroraLight(dir, uTime) * uAurora * horizonExtinction;
    }
  }

  // --- 4. The Moon ------------------------------------------------------
  // Low over the sea the Moon is dimmed and reddened by the long air path.
  float lowMoon = 1.0 - smoothstep(0.0, 0.20, moonDir.y);
  // Disk coordinates for every pixel, so the edge's screen-space derivative
  // is taken outside any branch that only some pixels enter.
  vec3 moonUp = normalize(uPoleDir - moonDir * dot(uPoleDir, moonDir));
  vec3 moonRight = cross(moonDir, moonUp);
  vec3 moonRel = dir - moonDir;
  moonRel.y *= 1.0 + 0.16 * lowMoon * lowMoon;
  vec2 moonDisk = vec2(dot(moonRel, moonRight), dot(moonRel, moonUp)) / MOON_RADIUS;
  float moonR = length(moonDisk);
  float moonEdge = fwidth(moonR) * 1.25 + 1e-4;
  if (moonDir.y > -0.05 && diskHorizonClip > 0.001) {
    // Exposure: the sunlit Moon dazzles at night and is only a pale disk by day.
    float moonExposure = mix(2.35, 0.50, uDaylight) * mix(0.72, 1.0, uNight);
    vec3 pathTint = mix(vec3(1.0), vec3(1.0, 0.72, 0.42), lowMoon * 0.75) * (1.0 - 0.35 * lowMoon);

    float haloVis = moonUpVis * (0.15 + 0.85 * uNight) * (1.0 - overcast * 0.6);
    float halo = exp(-moonAngle * 85.0) * 0.50 + exp(-moonAngle * 22.0) * 0.085 + exp(-moonAngle * 6.5) * 0.018;
    sky += vec3(0.62, 0.72, 0.92) * pathTint * halo * haloVis * diskHorizonClip;

    if (moonAngle < MOON_RADIUS * 1.25) {
      float disk = (1.0 - smoothstep(1.0 - moonEdge, 1.0 + moonEdge, moonR)) * diskHorizonClip * moonUpVis;
      if (disk > 0.001) {
        vec3 moonRadiance = shadeMoon(moonDisk / max(moonR, 1.0), moonRight, moonUp, moonDir, normalize(uMoonSunDir));
        // The dark limb is the sky itself by day and earthshine by night.
        // The air in front of the Moon still glows, so its light adds to the sky:
        // the dark limb stays sky-coloured by day and shows earthshine by night.
        sky += moonRadiance * moonExposure * pathTint * disk * (1.0 - overcast * 0.55);
      }
    }
  }

  // --- 5. Clouds --------------------------------------------------------
  if (dir.y > 0.012) {
    vec2 wind = uCloudDrift;
    float cloudNightThin = 1.0 - uDarkClarity * 0.58 * (1.0 - uCloudCover);

    float cirrusAlpha = cirrusField(dir, wind, uCloudCover) * cloudNightThin;
    vec3 cirrusDay = vec3(0.95, 0.97, 1.02);
    vec3 cirrusGold = mix(vec3(0.46, 0.36, 0.48), vec3(1.58, 0.86, 0.49), clamp(pow(sunCosPos, 2.2) * 0.85 + sunAzimuth * 0.32, 0.0, 1.0));
    vec3 cirrusNight = vec3(0.022, 0.032, 0.062) + vec3(0.09, 0.12, 0.18) * pow(max(moonCos, 0.0), 4.0) * moonUpVis;
    vec3 cirrusCol = mix(cirrusNight, cirrusGold, smoothstep(-0.14, 0.04, sunDir.y));
    cirrusCol = mix(cirrusCol, cirrusDay, uDaylight);
    sky = mix(sky, cirrusCol, cirrusAlpha);

    vec3 alto = altoField(dir, wind, uCloudCover);
    float sunClear = mix(smoothstep(0.055, 0.22, sunAngle) * smoothstep(0.045, 0.18, moonAngle), 1.0, overcast);
    float cloudAlpha = clamp(alto.y * (0.30 + 0.70 * sunClear) * mix(0.76, 0.94, uCloudCover) * cloudNightThin, 0.0, 0.94);

    if (cloudAlpha > 0.005) {
      vec2 lightHoriz = sunDir.y > -0.05 ? sunHoriz : normalize(moonDir.xz + vec2(1e-5, 0.0));
      vec2 altoUV = dir.xz / (dir.y + 0.22) * 0.62 + wind * 1.15;
      float densityLit = fbmClouds((altoUV + lightHoriz * 0.11) * 1.45 + vec2(alto.z * 0.85, -alto.z * 0.65));
      float litEdge = clamp((alto.x - densityLit) * 3.8 + 0.42, 0.0, 1.0);

      float silverLining = pow(sunCosPos, 5.0) * (1.0 - alto.y * 0.55) * 1.45;
      float underGlow = (1.0 - smoothstep(0.06, 0.45, dir.y)) * (0.35 + 0.65 * sunAzimuth);
      vec3 goldCloud = mix(vec3(0.16, 0.17, 0.29), vec3(0.52, 0.31, 0.39), litEdge * 0.75 + 0.15);
      goldCloud = mix(goldCloud, vec3(1.72, 0.76, 0.34), clamp(litEdge * underGlow * 0.95 + sq(sunAzimuth) * 0.28, 0.0, 1.0));
      goldCloud += vec3(2.65, 1.58, 0.80) * silverLining * (0.45 + 0.55 * litEdge);

      vec3 dayCloud = mix(vec3(0.52, 0.62, 0.76), vec3(1.12, 1.12, 1.10), litEdge * 0.82 + 0.18);
      dayCloud += vec3(0.85, 0.85, 0.80) * pow(sunCosPos, 6.0) * 0.45;

      float moonLining = pow(max(moonCos, 0.0), 6.0) * moonUpVis;
      vec3 nightCloud = mix(vec3(0.010, 0.015, 0.030), vec3(0.040, 0.057, 0.100), litEdge * 0.75);
      nightCloud += vec3(0.28, 0.36, 0.52) * moonLining * (0.35 + 0.65 * litEdge);

      vec3 cloudCol = mix(nightCloud, goldCloud, smoothstep(-0.12, 0.04, sunDir.y));
      cloudCol = mix(cloudCol, dayCloud, uDaylight);
      // Rain cloud is grey whatever the hour: only a little of the low Sun's colour gets through.
      float cloudLuma = dot(cloudCol, vec3(0.3, 0.55, 0.15));
      cloudCol = mix(cloudCol, vec3(cloudLuma) * vec3(0.92, 0.96, 1.03), uWet * 0.78);
      // Storm cloud is thick: dark slate bases, and lit from inside by sheet lightning.
      cloudCol = mix(cloudCol, cloudCol * vec3(0.34, 0.38, 0.46), gloom * (0.55 + 0.45 * (1.0 - litEdge)));
      if (uLightning.y > 0.003) {
        float flashAz = uLightning.x * 0.62;
        vec3 cellDir = normalize(vec3(sin(flashAz), 0.08, -cos(flashAz)));
        float nearCell = exp(-sq(length(dir - cellDir) / 0.34));
        cloudCol += vec3(1.55, 1.70, 2.15) * uLightning.y * (nearCell * (0.60 + 1.0 * alto.x) + 0.12);
      }
      sky = mix(sky, cloudCol, cloudAlpha);
    }
  }

  // Rain under the squall: slanted grey shafts between the cloud base and the
  // sea, in cells that drift, lit for an instant when the lightning goes.
  if (uStorm > 0.02 && dir.y > -0.01 && dir.y < 0.46) {
    float az = atan(dir.x, -dir.z);
    float slant = az + dir.y * 0.62;
    float cells = smoothstep(0.36, 0.74, noise3D(vec3(slant * 2.4 + 3.1, uTime * 0.006, 5.0)));
    float streaks = 0.50 + 0.50 * noise3D(vec3(slant * 38.0, dir.y * 2.4 - uTime * 0.35, 9.0));
    float shaft = cells * streaks * (1.0 - smoothstep(0.12, 0.46, dir.y)) * smoothstep(-0.01, 0.025, dir.y);
    vec3 rainCol = sky * 0.40 + vec3(0.95, 1.05, 1.30) * uLightning.y * 0.35 * cells;
    sky = mix(sky, rainCol, shaft * uStorm * 0.78);
  }

  // --- 6. Horizon haze, shared with the sea and the islands ---------------
  vec3 hazeDay = mix(vec3(0.50, 0.69, 0.86), vec3(0.72, 0.84, 0.95), pow(sunAzimuth, 1.2));
  vec3 hazeGold = mix(vec3(0.48, 0.36, 0.44), vec3(1.34, 0.65, 0.32), clamp(pow(sunAzimuth, 1.2) * 0.78 + pow(sunCosPos, 3.0) * 0.35, 0.0, 1.0));
  vec3 hazeTwi = mix(vec3(0.06, 0.08, 0.16), vec3(0.48, 0.22, 0.20), sq(sunAzimuth));
  vec3 hazeNight = vec3(0.014, 0.022, 0.044) + vec3(0.028, 0.042, 0.072) * pow(max(moonCos, 0.0), 3.0) * moonUpVis;

  vec3 hazeCol = mix(hazeNight, hazeTwi, smoothstep(-0.24, -0.06, sunEl));
  hazeCol = mix(hazeCol, hazeGold, smoothstep(-0.06, 0.08, sunEl));
  hazeCol = mix(hazeCol, hazeDay, smoothstep(0.15, 0.44, sunEl));
  float hazeLuma = dot(hazeCol, vec3(0.3, 0.55, 0.15));
  hazeCol = mix(hazeCol, vec3(hazeLuma) * vec3(0.84, 0.89, 0.98) * (1.0 - 0.3 * gloom), overcast * mix(0.6, 0.92, gloom));

  if (elev < 0.0) {
    sky = mix(hazeCol, hazeCol * 0.58, (1.0 - smoothstep(-0.22, 0.0, elev)));
  }

  // The sun and moon burn through the haze band rather than being painted over by it.
  // A marine-layer fog bank lifts the haze well above the horizon.
  float fogLuma = dot(hazeCol, vec3(0.3, 0.55, 0.15));
  vec3 fogCol = mix(hazeCol, vec3(fogLuma) * vec3(0.90, 0.94, 1.0), 0.7) * (1.0 + 0.25 * uDaylight);
  sky = mix(sky, fogCol, uFog * exp(-max(dir.y, 0.0) * 5.5) * 0.93);

  float bodyGlow = clamp(exp(-sunAngle * 26.0) * step(-0.04, sunDir.y) + exp(-moonAngle * 40.0) * moonUpVis, 0.0, 1.0);
  float atmHaze = exp(-abs(dir.y) * 15.0) * (1.0 - bodyGlow * 0.85);
  sky = mix(sky, hazeCol, atmHaze * 0.48);

  vec3 finalCol = acesFilm(sky * 0.96);
  gl_FragColor = vec4(finalCol, 1.0);
}
`;

/**
 * Stars are points on the celestial sphere: one vertex per star, positioned by
 * the same rotation that turns the Milky Way, so they hold their constellations
 * and move only as the sky itself turns.
 */
export const STAR_VERT = /* glsl */ `
attribute vec3 aStar; // (magnitude, twinkle phase, twinkle rate)
attribute vec3 aTint;

uniform mat3 uCelToWorld;
uniform vec3 uMoonDir;
uniform float uCloudCover;
uniform float uNight;
uniform float uFog;
uniform float uDarkClarity;
uniform float uTime;
uniform float uPixelScale;
uniform float uMagLimit;

varying vec3 vColor;
varying float vCore;

${SKY_NOISE_GLSL}

void main() {
  vec3 dir = uCelToWorld * position;
  float mag = aStar.x;

  // Extinction: about 0.25 magnitudes per airmass, plus a hard fade into the sea haze.
  float alt = dir.y;
  float airmass = 1.0 / (max(alt, 0.0) + 0.06);
  float seenMag = mag + 0.085 * min(airmass, 12.0) - 0.085;
  // Moonlight and twilight raise the sky background and hide the faint ones.
  float skyLimit = mix(2.2, uMagLimit, uDarkClarity) - 0.4 * (1.0 - uNight);
  float visible = smoothstep(0.0, 1.1, skyLimit - seenMag) * smoothstep(0.004, 0.05, alt) * uNight;

  // The Moon's disk and its glare hide what lies behind and beside it.
  float moonSep = acos(clamp(dot(dir, normalize(uMoonDir)), -1.0, 1.0));
  visible *= smoothstep(0.0125, 0.05, moonSep);
  // A fog bank hides the stars, the low ones first.
  visible *= 1.0 - uFog * mix(1.0, 0.75, smoothstep(0.05, 0.6, alt));

  // Clouds occlude: the same fields the dome draws, evaluated once per star.
  // (Skipped under a clear sky, where there is next to nothing to hide behind.)
  if (visible > 0.002 && alt > 0.012 && uCloudCover > 0.16) {
    vec2 wind = uCloudDrift;
    float cloudNightThin = 1.0 - uDarkClarity * 0.58 * (1.0 - uCloudCover);
    float cover = cirrusField(dir, wind, uCloudCover) * cloudNightThin;
    cover = cover + (1.0 - cover) * clamp(altoField(dir, wind, uCloudCover).y * 0.9 * cloudNightThin, 0.0, 0.94);
    visible *= 1.0 - cover;
    // Nothing shows through a solid deck.
    visible *= 1.0 - smoothstep(0.72, 0.95, uCloudCover);
  }

  // Scintillation grows toward the horizon; overhead the stars are steady.
  float scint = clamp(airmass * 0.035, 0.03, 0.34);
  float twinkle = 1.0 + scint * sin(uTime * aStar.z + aStar.y) * sin(uTime * aStar.z * 0.63 + aStar.y * 1.7);

  // Flux falls by 2.512 per magnitude; the eye and a screen compress that, so
  // brightness goes mostly into intensity and only gently into size.
  // The curve is a long exposure's, not the naked eye's: the faint field
  // stays visible so a dark night reads as crowded with stars.
  float flux = pow(2.512, (5.4 - seenMag) * 0.44);
  float size = clamp(0.95 + 0.42 * (4.6 - seenMag), 0.95, 3.6);
  float intensity = clamp(flux, 0.0, 3.2) * visible * twinkle;

  // Reddening low in the sky.
  vec3 tint = mix(aTint, aTint * vec3(1.0, 0.80, 0.58), clamp(airmass * 0.05, 0.0, 0.6));
  vColor = tint * intensity;
  vCore = size;

  vec4 mv = viewMatrix * vec4(cameraPosition + dir * 1300.0, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = intensity > 0.004 ? (size * 2.0 + 1.0) * uPixelScale : 0.0;
  if (intensity <= 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const STAR_FRAG = /* glsl */ `
varying vec3 vColor;
varying float vCore;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  // A tight Gaussian core; bright stars get a faint wide skirt.
  float sigma = 0.30 + 0.05 * vCore;
  float core = exp(-r2 / (sigma * sigma));
  float skirt = exp(-r2 * 3.0) * 0.07 * smoothstep(1.6, 3.2, vCore);
  float a = (core + skirt) * (1.0 - smoothstep(0.82, 1.0, r2));
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor * a, 1.0);
}
`;
