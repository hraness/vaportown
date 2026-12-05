/**
 * Rain and snow over the bay.
 *
 * Both are one draw call each, animated entirely on the GPU: every streak or
 * flake has a fixed column in a wedge of air that opens out from the desk
 * toward the far shore, and falls down it on a loop. The wedge starts beyond
 * the tree that shelters the desk, so the laptop stays dry and everything on
 * the desk hides the weather behind it through the ordinary depth test.
 *
 * Drops keep one world speed at every distance, so near ones cross the view
 * quickly and far ones seem to hang: the same parallax real rain has. A streak
 * is as long as a drop travels in about one twenty-fifth of a second.
 *
 * Loaded on demand, the first time it rains or snows.
 */
import * as THREE from "three";
import type { SeascapeState } from "./seascape-sim.js";

export interface PrecipitationAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape: SeascapeState) => void;
  readonly dispose: () => void;
}

// The desk camera sits near z = +3.3 looking down -Z; the wedge is laid out from there.
const CAMERA_Z = 3.3;
const NEAR_DEPTH = 15;
const FAR_DEPTH = 330;
const SEA_Y = -29;
const RAIN_SPEED = 42;
const STREAK_SECONDS = 1 / 26;
const SNOW_SPEED = 7.5;

/** Small deterministic generator, so the field is the same on every visit. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Column {
  readonly x: number;
  readonly top: number;
  readonly z: number;
  readonly height: number;
  readonly depth: number;
}

/** A column of air somewhere in the wedge the desk looks into. */
function column(random: () => number): Column {
  // More columns near than far: the near ones are the ones that read.
  const depth = NEAR_DEPTH + (FAR_DEPTH - NEAR_DEPTH) * Math.pow(random(), 1.7);
  const halfWidth = 10 + depth * 1.05;
  const top = Math.min(74, 4 + depth * 0.3);
  const bottom = Math.max(SEA_Y, -2 - depth * 0.55);
  return {
    x: (random() * 2 - 1) * halfWidth,
    top,
    z: CAMERA_Z - depth,
    height: top - bottom,
    depth,
  };
}

const RAIN_VERT = /* glsl */ `
uniform float uTime;
uniform vec2 uSlant;
uniform vec2 uViewport;
uniform float uWidthPx;
attribute vec3 aOrigin;
attribute vec4 aFall; // height of the column, speed, phase, streak length
attribute vec2 aCorner; // 0 head / 1 tail, -1 / +1 side
varying float vAlpha;
varying float vSide;

void main() {
  float fallen = fract(aFall.z + uTime * aFall.y / aFall.x) * aFall.x;
  vec3 travel = vec3(uSlant.x, -1.0, uSlant.y);
  vec3 head = aOrigin + travel * fallen;
  vec3 tail = head - travel * aFall.w;
  vec4 clipHead = projectionMatrix * viewMatrix * vec4(head, 1.0);
  vec4 clipTail = projectionMatrix * viewMatrix * vec4(tail, 1.0);
  vec2 along = (clipTail.xy / max(clipTail.w, 1e-4) - clipHead.xy / max(clipHead.w, 1e-4)) * uViewport;
  vec2 across = normalize(vec2(-along.y, along.x) + vec2(1e-6, 0.0));
  vec4 clip = aCorner.x > 0.5 ? clipTail : clipHead;
  clip.xy += across * aCorner.y * (uWidthPx / uViewport) * clip.w;
  gl_Position = clip;
  // Near streaks are the bright ones; each fades toward its tail and as it
  // nears the bottom of its column, so nothing pops out at the sea.
  float nearness = 1.0 - smoothstep(20.0, 230.0, clipHead.w);
  float landing = 1.0 - smoothstep(0.9, 1.0, fallen / aFall.x);
  vAlpha = mix(0.2, 0.6, nearness) * (1.0 - 0.8 * aCorner.x) * landing;
  vSide = aCorner.y;
}
`;

const RAIN_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;
varying float vSide;

void main() {
  float core = 1.0 - smoothstep(0.25, 1.0, abs(vSide));
  gl_FragColor = vec4(uColor, vAlpha * core * uOpacity);
}
`;

const SNOW_VERT = /* glsl */ `
uniform float uTime;
uniform vec2 uSlant;
uniform float uPixelScale;
attribute vec3 aOrigin;
attribute vec4 aFall; // height of the column, speed, phase, flake size
varying float vAlpha;

void main() {
  float fallen = fract(aFall.z + uTime * aFall.y / aFall.x) * aFall.x;
  // Each flake wanders on its own slow sway as it comes down.
  float sway = sin(uTime * (0.55 + aFall.z * 0.6) + aFall.z * 43.0) * 0.55
             + sin(uTime * 1.3 + aFall.z * 91.0) * 0.16;
  vec3 pos = aOrigin + vec3(uSlant.x * fallen + sway, -fallen, uSlant.y * fallen + sway * 0.4);
  vec4 mv = viewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  float size = uPixelScale * aFall.w / max(-mv.z, 0.1);
  gl_PointSize = clamp(size, 1.3, 11.0);
  float landing = 1.0 - smoothstep(0.92, 1.0, fallen / aFall.x);
  // A flake smaller than a pixel is drawn a pixel wide and fainter instead.
  vAlpha = landing * clamp(size / 1.3, 0.35, 1.0) * mix(0.55, 0.95, 1.0 - smoothstep(20.0, 260.0, -mv.z));
}
`;

const SNOW_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
varying float vAlpha;

void main() {
  float r = length(gl_PointCoord - 0.5);
  float flake = 1.0 - smoothstep(0.18, 0.5, r);
  gl_FragColor = vec4(uColor, vAlpha * flake * uOpacity);
}
`;

export function buildPrecipitation(qualityTier: "low" | "high"): PrecipitationAssembly {
  const group = new THREE.Group();
  group.name = "Precipitation";
  const high = qualityTier === "high";

  // ---- Rain: a quad per streak, a pixel or so wide whatever the display ----
  const rainCount = high ? 9000 : 2600;
  const rainRandom = mulberry32(0x5eed01);
  const rainOrigin = new Float32Array(rainCount * 4 * 3);
  const rainFall = new Float32Array(rainCount * 4 * 4);
  const rainCorner = new Float32Array(rainCount * 4 * 2);
  const rainIndex = new Uint16Array(rainCount * 6);
  for (let i = 0; i < rainCount; i++) {
    const c = column(rainRandom);
    const speed = RAIN_SPEED * (0.8 + 0.4 * rainRandom());
    const phase = rainRandom();
    const length = speed * STREAK_SECONDS * (0.8 + 0.5 * rainRandom());
    for (let v = 0; v < 4; v++) {
      const at = i * 4 + v;
      rainOrigin.set([c.x, c.top, c.z], at * 3);
      rainFall.set([c.height, speed, phase, length], at * 4);
      rainCorner.set([v < 2 ? 0 : 1, v % 2 === 0 ? -1 : 1], at * 2);
    }
    rainIndex.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("aOrigin", new THREE.BufferAttribute(rainOrigin, 3));
  rainGeo.setAttribute("aFall", new THREE.BufferAttribute(rainFall, 4));
  rainGeo.setAttribute("aCorner", new THREE.BufferAttribute(rainCorner, 2));
  rainGeo.setIndex(new THREE.BufferAttribute(rainIndex, 1));
  const rainUniforms = {
    uTime: { value: 0 },
    uSlant: { value: new THREE.Vector2() },
    uViewport: { value: new THREE.Vector2(1440, 600) },
    uWidthPx: { value: 1.3 },
    uColor: { value: new THREE.Color(0.8, 0.84, 0.9) },
    uOpacity: { value: 1 },
  };
  const rainMat = new THREE.ShaderMaterial({
    vertexShader: RAIN_VERT,
    fragmentShader: RAIN_FRAG,
    uniforms: rainUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  const rain = new THREE.Mesh(rainGeo, rainMat);
  rain.name = "RainStreaks";
  rain.frustumCulled = false;
  rain.renderOrder = 3;
  rain.visible = false;
  const size = new THREE.Vector2();
  rain.onBeforeRender = (renderer) => {
    renderer.getDrawingBufferSize(size);
    rainUniforms.uViewport.value.copy(size);
    // About a CSS pixel wide: thinner than that vanishes on dense displays.
    rainUniforms.uWidthPx.value = 1.25 * Math.max(1, renderer.getPixelRatio());
  };
  group.add(rain);

  // ---- Snow: soft points ----
  const snowCount = high ? 7000 : 2200;
  const snowRandom = mulberry32(0x5eed02);
  const snowOrigin = new Float32Array(snowCount * 3);
  const snowFall = new Float32Array(snowCount * 4);
  for (let i = 0; i < snowCount; i++) {
    const c = column(snowRandom);
    snowOrigin.set([c.x, c.top, c.z], i * 3);
    snowFall.set(
      [c.height, SNOW_SPEED * (0.65 + 0.7 * snowRandom()), snowRandom(), 0.11 + 0.13 * snowRandom()],
      i * 4,
    );
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("aOrigin", new THREE.BufferAttribute(snowOrigin, 3));
  snowGeo.setAttribute("aFall", new THREE.BufferAttribute(snowFall, 4));
  // Points need a position attribute to be drawn at all.
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowOrigin, 3));
  const snowUniforms = {
    uTime: { value: 0 },
    uSlant: { value: new THREE.Vector2() },
    uPixelScale: { value: 900 },
    uColor: { value: new THREE.Color(0.95, 0.97, 1.0) },
    uOpacity: { value: 1 },
  };
  const snowMat = new THREE.ShaderMaterial({
    vertexShader: SNOW_VERT,
    fragmentShader: SNOW_FRAG,
    uniforms: snowUniforms,
    transparent: true,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.name = "SnowFlakes";
  snow.frustumCulled = false;
  snow.renderOrder = 3;
  snow.visible = false;
  snow.onBeforeRender = (renderer, _scene, camera) => {
    renderer.getDrawingBufferSize(size);
    // Pixels per world unit at distance one.
    snowUniforms.uPixelScale.value = 0.5 * size.y * (camera.projectionMatrix.elements[5] ?? 3.27);
  };
  group.add(snow);

  const update = (elapsedSec: number, seascape: SeascapeState): void => {
    const rainAmount = seascape.rainAmount;
    const snowAmount = seascape.snowAmount;
    const wind = Math.min(16, seascape.windSpeedMps);
    const wx = seascape.windDirXZ[0];
    const wz = seascape.windDirXZ[1];
    // Light from the sky: pale by day, slate at night, white in a lightning stroke.
    const day = Math.max(seascape.daylightFactor, seascape.goldenHourFactor * 0.8, seascape.twilightFactor * 0.35);
    const flash = seascape.lightningFlash;

    rain.visible = rainAmount > 0.01;
    if (rain.visible) {
      rainUniforms.uTime.value = elapsedSec;
      // Light rain is fewer drops, not fainter ones.
      rainGeo.setDrawRange(0, Math.ceil(rainCount * Math.min(1, 0.18 + 0.82 * rainAmount)) * 6);
      const slant = Math.min(0.55, wind * 0.034);
      rainUniforms.uSlant.value.set(wx * slant, wz * slant);
      rainUniforms.uColor.value.setRGB(
        0.2 + 0.6 * day + flash * 0.5,
        0.24 + 0.6 * day + flash * 0.5,
        0.32 + 0.58 * day + flash * 0.6,
      );
      rainUniforms.uOpacity.value = (0.5 + 0.5 * rainAmount) * (0.45 + 0.55 * day + flash * 0.5);
    }

    snow.visible = snowAmount > 0.01;
    if (snow.visible) {
      snowUniforms.uTime.value = elapsedSec;
      snowGeo.setDrawRange(0, Math.ceil(snowCount * Math.min(1, 0.15 + 0.85 * snowAmount)));
      const drift = Math.min(1.6, wind * 0.13);
      snowUniforms.uSlant.value.set(wx * drift, wz * drift);
      snowUniforms.uColor.value.setRGB(0.3 + 0.66 * day, 0.34 + 0.64 * day, 0.44 + 0.56 * day);
      snowUniforms.uOpacity.value = 0.55 + 0.45 * day;
    }
  };

  const dispose = (): void => {
    rainGeo.dispose();
    rainMat.dispose();
    snowGeo.dispose();
    snowMat.dispose();
  };

  return { group, update, dispose };
}
