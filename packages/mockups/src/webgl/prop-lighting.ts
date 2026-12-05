/**
 * Lighting shared by the small things that live in the seascape (the boat, the
 * islander, sea life): the same sun or moon, sky fill, haze and fog as the
 * islands, so they sit in the scene at every hour instead of on top of it.
 */
import * as THREE from "three";
import type { SeascapeState } from "./seascape-sim.js";

export interface PropLightUniforms {
  readonly uKeyDir: { value: THREE.Vector3 };
  readonly uKeyColor: { value: THREE.Color };
  readonly uSkyAmbient: { value: THREE.Color };
  readonly uFogColor: { value: THREE.Color };
  readonly uSunY: { value: number };
  readonly uGolden: { value: number };
  readonly uNight: { value: number };
  readonly uFog: { value: number };
  readonly uBeacon: { value: number };
  readonly uTime: { value: number };
  [name: string]: THREE.IUniform;
}

export function createPropLightUniforms(): PropLightUniforms {
  return {
    uKeyDir: { value: new THREE.Vector3(-0.6, 0.3, -0.7) },
    uKeyColor: { value: new THREE.Color(1, 0.8, 0.6) },
    uSkyAmbient: { value: new THREE.Color(0.4, 0.5, 0.7) },
    uFogColor: { value: new THREE.Color(0.7, 0.6, 0.5) },
    uSunY: { value: 0.1 },
    uGolden: { value: 0.5 },
    uNight: { value: 0 },
    uFog: { value: 0 },
    uBeacon: { value: 0 },
    uTime: { value: 0 },
  };
}

export function updatePropLight(
  u: PropLightUniforms,
  elapsedSec: number,
  seascape: SeascapeState,
): void {
  u.uKeyDir.value.set(seascape.keyLightDir[0], seascape.keyLightDir[1], seascape.keyLightDir[2]);
  u.uKeyColor.value.setRGB(
    seascape.keyLightColor[0],
    seascape.keyLightColor[1],
    seascape.keyLightColor[2],
  );
  const flash = seascape.lightningFlash;
  u.uSkyAmbient.value.setRGB(
    seascape.hemiSkyColor[0] + flash * 0.9,
    seascape.hemiSkyColor[1] + flash * 1.0,
    seascape.hemiSkyColor[2] + flash * 1.4,
  );
  u.uFogColor.value.setRGB(seascape.fogColor[0], seascape.fogColor[1], seascape.fogColor[2]);
  u.uSunY.value = seascape.sunDir[1];
  u.uGolden.value = seascape.goldenHourFactor;
  u.uNight.value = seascape.nightFactor;
  u.uFog.value = seascape.fogAmount;
  u.uBeacon.value = seascape.beaconIntensity;
  u.uTime.value = elapsedSec;
}

export const PROP_LIGHT_GLSL = /* glsl */ `
uniform vec3 uKeyDir;
uniform vec3 uKeyColor;
uniform vec3 uSkyAmbient;
uniform vec3 uFogColor;
uniform float uSunY;
uniform float uGolden;
uniform float uNight;
uniform float uFog;
uniform float uBeacon;
uniform float uTime;

vec3 propKeyRadiance() {
  return uKeyColor * (0.42 + 1.95 * smoothstep(-0.08, 0.25, uSunY) + 0.45 * uGolden);
}

vec3 propSkyFill(vec3 N) {
  return uSkyAmbient * (0.38 + 0.48 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0));
}

vec3 propAces(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

// Distance haze and fog, then the scene's tone curve.
vec4 propFinish(vec3 lit, vec3 worldPos) {
  float dist = length(cameraPosition - worldPos);
  float haze = max(smoothstep(170.0, 820.0, dist) * 0.34, uFog * smoothstep(40.0, 330.0, dist) * 0.94);
  return vec4(propAces(mix(lit, uFogColor * 1.18, haze) * 0.96), 1.0);
}
`;

export const PROP_VERT = /* glsl */ `
attribute vec3 color;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;

void main() {
  vColor = color;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const PROP_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize(uKeyDir);
  float ndl = max(dot(N, L), 0.0);
  vec3 lit = vColor * (propKeyRadiance() * ndl + propSkyFill(N));
#ifdef WET_SKIN
  // Wet skin: a tight highlight from the sun or moon and the sky at grazing angles.
  vec3 V = normalize(cameraPosition - vWorldPos);
  float spec = pow(max(dot(N, normalize(L + V)), 0.0), 70.0);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  lit += propKeyRadiance() * spec * 0.55 + uSkyAmbient * fresnel * 0.32;
#endif
  gl_FragColor = propFinish(lit, vWorldPos);
}
`;

/** A vertex-coloured, scene-lit material for small props. */
export function createPropMaterial(
  uniforms: PropLightUniforms,
  options: { readonly wet?: boolean } = {},
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: PROP_VERT,
    fragmentShader: options.wet ? `#define WET_SKIN\n${PROP_FRAG}` : PROP_FRAG,
    uniforms,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
}

/**
 * Collects coloured triangles into one geometry: props are a handful of boxes
 * and lofted shapes, and one draw call each is all they should cost.
 */
export class PropMeshBuilder {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly indices: number[] = [];

  vertex(x: number, y: number, z: number, color: readonly [number, number, number]): number {
    this.positions.push(x, y, z);
    this.colors.push(color[0], color[1], color[2]);
    return this.positions.length / 3 - 1;
  }

  triangle(a: number, b: number, c: number): void {
    this.indices.push(a, b, c);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.indices.push(a, b, c, a, c, d);
  }

  /** An axis-aligned box, optionally tapering in x toward the top (roofs, hulls). */
  box(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    color: readonly [number, number, number],
    topScaleX = 1,
    topScaleZ = 1,
  ): void {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const corner = (dx: number, dy: number, dz: number): [number, number, number] => [
      cx + dx * hx * (dy > 0 ? topScaleX : 1),
      cy + dy * hy,
      cz + dz * hz * (dy > 0 ? topScaleZ : 1),
    ];
    const faces: ReadonlyArray<readonly [number, number, number][]> = [
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
      [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
      [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    ];
    for (const face of faces) {
      const ids = face.map(([dx, dy, dz]) => this.vertex(...corner(dx!, dy!, dz!), color));
      this.quad(ids[0]!, ids[1]!, ids[2]!, ids[3]!);
    }
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    geo.computeVertexNormals();
    return geo;
  }
}

const SPRITE_VERT = /* glsl */ `
attribute vec4 aColor;
attribute float aSize;
uniform float uViewportHeight;
varying vec4 vColor;

void main() {
  vColor = aColor;
  vec4 mv = viewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  // aSize is a diameter in scene units; a floor keeps distant lights visible.
  float px = aSize * projectionMatrix[1][1] * uViewportHeight * 0.5 / max(-mv.z, 0.1);
  gl_PointSize = aColor.a > 0.002 ? max(px, MIN_PIXELS * uViewportHeight / 600.0) : 0.0;
}
`;

const SPRITE_FRAG = /* glsl */ `
varying vec4 vColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  float shape = SHAPE;
  if (shape * vColor.a < 0.004) discard;
  gl_FragColor = OUTPUT;
}
`;

/**
 * A small pool of camera-facing soft sprites, refilled every frame: additive
 * for lights (fires, lanterns, ship lights), alpha-blended for vapour (smoke,
 * spray, a whale's blow). One draw call for however many are alive.
 */
export class SpriteField {
  readonly points: THREE.Points;
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly sizes: Float32Array;
  private readonly capacity: number;
  private used = 0;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;

  constructor(capacity: number, mode: "glow" | "puff") {
    this.capacity = capacity;
    this.positions = new Float32Array(capacity * 3);
    this.colors = new Float32Array(capacity * 4);
    this.sizes = new Float32Array(capacity);
    this.geometry = new THREE.BufferGeometry();
    for (const [name, array, width] of [
      ["position", this.positions, 3],
      ["aColor", this.colors, 4],
      ["aSize", this.sizes, 1],
    ] as const) {
      const attr = new THREE.BufferAttribute(array, width);
      attr.setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, attr);
    }
    const viewportHeight = { value: 600 };
    const glow = mode === "glow";
    this.material = new THREE.ShaderMaterial({
      vertexShader: SPRITE_VERT.replace("MIN_PIXELS", glow ? "2.6" : "0.0"),
      fragmentShader: SPRITE_FRAG.replace(
        "SHAPE",
        glow ? "exp(-r2 * 7.0) + exp(-r2 * 2.0) * 0.2" : "exp(-r2 * 2.6) * (1.0 - smoothstep(0.7, 1.0, r2))",
      ).replace(
        "OUTPUT",
        glow ? "vec4(vColor.rgb * shape * vColor.a, 1.0)" : "vec4(vColor.rgb, shape * vColor.a)",
      ),
      uniforms: { uViewportHeight: viewportHeight },
      transparent: true,
      depthWrite: false,
      blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      fog: false,
      toneMapped: false,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = glow ? 4 : 3;
    const size = new THREE.Vector2();
    this.points.onBeforeRender = (renderer) => {
      viewportHeight.value = renderer.getDrawingBufferSize(size).y;
    };
  }

  begin(): void {
    this.used = 0;
  }

  /** Adds one sprite: `size` is its diameter in scene units, `alpha` its strength. */
  add(x: number, y: number, z: number, size: number, r: number, g: number, b: number, alpha: number): void {
    if (this.used >= this.capacity || !(alpha > 0.002)) return;
    const i = this.used++;
    this.positions[i * 3] = x;
    this.positions[i * 3 + 1] = y;
    this.positions[i * 3 + 2] = z;
    this.colors[i * 4] = r;
    this.colors[i * 4 + 1] = g;
    this.colors[i * 4 + 2] = b;
    this.colors[i * 4 + 3] = alpha;
    this.sizes[i] = size;
  }

  end(): void {
    this.geometry.setDrawRange(0, this.used);
    this.points.visible = this.used > 0;
    for (const name of ["position", "aColor", "aSize"]) {
      (this.geometry.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
