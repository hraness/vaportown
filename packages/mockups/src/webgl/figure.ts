/**
 * People and animals, drawn in one call each.
 *
 * A figure is a rigid body with four limbs. Every instance carries where it
 * stands, which way it faces, its four limb angles, a lean for the upper body,
 * what it wears and what it carries; the vertex shader poses it. The town
 * works out the angles on the CPU from what each villager is doing.
 */
import * as THREE from "three";
import { PROP_LIGHT_GLSL, type PropLightUniforms } from "./prop-lighting.js";

type Rgb = readonly [number, number, number];

/** Body part a vertex belongs to. */
const BODY = 0;
const LIMB_A = 1; // left leg / near fore leg
const LIMB_B = 2; // right leg / off fore leg
const LIMB_C = 3; // left arm / near hind leg
const LIMB_D = 4; // right arm / off hind leg
const UPPER = 5; // head and torso: leans from the hips
const SKIRT = 6;
const HAT = 7;
const CRATE = 8;
const ROD = 9;
const UMBRELLA = 10;

/** Which instance colour a vertex takes: its own, or one the instance wears. */
const OWN = 0;
const TOP = 1;
const BOTTOM = 2;
const HAIR = 3;
const SKIN = 4;

export const FIGURE_FLAG_SKIRT = 1;
export const FIGURE_FLAG_HAT = 2;
export const FIGURE_FLAG_CRATE = 4;
export const FIGURE_FLAG_ROD = 8;
export const FIGURE_FLAG_UMBRELLA = 16;

const FIGURE_VERT = /* glsl */ `
attribute vec3 color;
attribute vec4 aRig;   // part, colour slot, pivot y, pivot z
attribute vec3 iPos;
attribute vec4 iFrame; // heading x, heading z, scale, lift
attribute vec4 iLimbs; // angles of the four limbs
attribute vec2 iLean;  // upper-body lean, flags
attribute vec3 iTop;
attribute vec3 iBottom;
attribute vec4 iHair;  // hair or hat colour, skin tone
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;

vec3 turn(vec3 p, float py, float pz, float a) {
  float c = cos(a);
  float s = sin(a);
  float y = p.y - py;
  float z = p.z - pz;
  return vec3(p.x, py + y * c - z * s, pz + y * s + z * c);
}

void main() {
  int part = int(aRig.x + 0.5);
  int slot = int(aRig.y + 0.5);
  int flags = int(iLean.y + 0.5);
  vec3 p = position;
  vec3 n = normal;
  float shown = 1.0;
  if (part == ${SKIRT}) shown = float((flags & ${FIGURE_FLAG_SKIRT}) != 0);
  if (part == ${HAT}) shown = float((flags & ${FIGURE_FLAG_HAT}) != 0);
  if (part == ${CRATE}) shown = float((flags & ${FIGURE_FLAG_CRATE}) != 0);
  if (part == ${ROD}) shown = float((flags & ${FIGURE_FLAG_ROD}) != 0);
  if (part == ${UMBRELLA}) shown = float((flags & ${FIGURE_FLAG_UMBRELLA}) != 0);

  float angle = 0.0;
  if (part == ${LIMB_A}) angle = iLimbs.x;
  else if (part == ${LIMB_B}) angle = iLimbs.y;
  else if (part == ${LIMB_C}) angle = iLimbs.z;
  else if (part == ${LIMB_D}) angle = iLimbs.w;
  if (angle != 0.0) {
    p = turn(p, aRig.z, aRig.w, angle);
    n = turn(n, 0.0, 0.0, angle);
  }
  // Arms, head, hat and what is carried lean with the torso, from the hips.
  bool upper = part == ${UPPER} || part == ${LIMB_C} || part == ${LIMB_D} || part >= ${HAT};
  if (upper && iLean.x != 0.0 && HUMAN > 0.5) {
    p = turn(p, 1.5, 0.0, iLean.x);
    n = turn(n, 0.0, 0.0, iLean.x);
  }
  p *= iFrame.z * shown;
  p.y += iFrame.w;
  vec2 h = iFrame.xy;
  vec3 world = vec3(p.x * h.y + p.z * h.x, p.y, -p.x * h.x + p.z * h.y) + iPos;
  vNormal = vec3(n.x * h.y + n.z * h.x, n.y, -n.x * h.x + n.z * h.y);
  vWorldPos = world;

  vec3 skin = mix(vec3(0.42, 0.29, 0.21), vec3(0.17, 0.10, 0.07), iHair.a);
  vColor = slot == ${TOP} ? iTop : slot == ${BOTTOM} ? iBottom : slot == ${HAIR} ? iHair.rgb : slot == ${SKIN} ? skin : color;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`;

const FIGURE_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  float ndl = max(dot(N, normalize(uKeyDir)), 0.0);
  // A little wrap, so a figure a few pixels tall is not lost in its own shade.
  vec3 lit = vColor * (propKeyRadiance() * (ndl * 0.85 + 0.15) + propSkyFill(N) * 1.15);
  gl_FragColor = propFinish(lit, vWorldPos);
}
`;

class RigBuilder {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly rig: number[] = [];
  readonly indices: number[] = [];

  /** A box, optionally tapering toward the top, belonging to one part. */
  box(
    part: number,
    slot: number,
    color: Rgb,
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    pivotY = 0,
    pivotZ = 0,
    topX = 1,
    topZ = 1,
  ): void {
    const hx = sx / 2;
    const hy = sy / 2;
    const hz = sz / 2;
    const faces: ReadonlyArray<readonly [number, number, number][]> = [
      [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]],
      [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]],
      [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]],
      [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]],
      [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]],
      [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]],
    ];
    for (const face of faces) {
      const base = this.positions.length / 3;
      for (const [dx, dy, dz] of face) {
        this.positions.push(
          cx + dx! * hx * (dy! > 0 ? topX : 1),
          cy + dy! * hy,
          cz + dz! * hz * (dy! > 0 ? topZ : 1),
        );
        this.colors.push(color[0], color[1], color[2]);
        this.rig.push(part, slot, pivotY, pivotZ);
      }
      this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }

  build(): THREE.InstancedBufferGeometry {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.colors, 3));
    geometry.setAttribute("aRig", new THREE.Float32BufferAttribute(this.rig, 4));
    geometry.setIndex(this.indices);
    geometry.computeVertexNormals();
    return geometry;
  }
}

const NONE: Rgb = [0, 0, 0];
const SHOE: Rgb = [0.045, 0.035, 0.03];
const CRATE_WOOD: Rgb = [0.2, 0.13, 0.07];
const ROD_WOOD: Rgb = [0.1, 0.07, 0.045];
const OILSKIN: Rgb = [0.05, 0.055, 0.07];

/** A person 3.5 units tall, facing +z, feet on the ground at the origin. */
function buildPersonRig(): THREE.InstancedBufferGeometry {
  const b = new RigBuilder();
  for (const [part, side] of [
    [LIMB_A, -1],
    [LIMB_B, 1],
  ] as const) {
    b.box(part, BOTTOM, NONE, side * 0.2, 0.82, 0, 0.3, 1.36, 0.32, 1.5, 0, 1.12, 1.1);
    b.box(part, OWN, SHOE, side * 0.2, 0.08, 0.07, 0.3, 0.16, 0.5, 1.5, 0);
  }
  // Hips, torso, neck and head.
  b.box(BODY, BOTTOM, NONE, 0, 1.5, 0, 0.66, 0.3, 0.4);
  b.box(UPPER, TOP, NONE, 0, 2.1, 0, 0.66, 1.1, 0.42, 0, 0, 1.26, 1.04);
  b.box(UPPER, SKIN, NONE, 0, 2.74, 0, 0.2, 0.2, 0.2);
  b.box(UPPER, SKIN, NONE, 0, 3.08, 0.01, 0.42, 0.5, 0.44, 0, 0, 0.92, 0.94);
  b.box(UPPER, HAIR, NONE, 0, 3.27, -0.05, 0.47, 0.3, 0.46, 0, 0, 0.84, 0.86);
  b.box(SKIRT, BOTTOM, NONE, 0, 1.0, 0, 0.98, 1.1, 0.78, 0, 0, 0.62, 0.56);
  b.box(HAT, HAIR, NONE, 0, 3.43, 0, 0.9, 0.07, 0.9);
  b.box(HAT, HAIR, NONE, 0, 3.55, 0, 0.5, 0.2, 0.5, 0, 0, 0.86, 0.86);
  for (const [part, side] of [
    [LIMB_C, -1],
    [LIMB_D, 1],
  ] as const) {
    b.box(part, TOP, NONE, side * 0.53, 2.12, 0, 0.22, 1.0, 0.24, 2.62, 0, 1.15, 1.1);
    b.box(part, SKIN, NONE, side * 0.53, 1.52, 0, 0.19, 0.22, 0.2, 2.62, 0);
  }
  b.box(CRATE, OWN, CRATE_WOOD, 0, 1.95, 0.62, 0.9, 0.5, 0.56);
  // A rod held out over the water.
  b.box(ROD, OWN, ROD_WOOD, 0.5, 2.5, 1.8, 0.05, 0.05, 3.6);
  b.box(ROD, OWN, ROD_WOOD, 0.5, 2.95, 3.4, 0.03, 0.9, 0.03);
  b.box(UMBRELLA, OWN, ROD_WOOD, 0.34, 3.2, 0.2, 0.05, 1.5, 0.05);
  b.box(UMBRELLA, OWN, OILSKIN, 0.34, 4.05, 0.2, 2.3, 0.42, 2.3, 0, 0, 0.12, 0.12);
  return b.build();
}

const WOOL: Rgb = [0.3, 0.29, 0.26];

/** A four-legged animal one unit long at the shoulder scale the town gives it. */
function buildAnimalRig(): THREE.InstancedBufferGeometry {
  const b = new RigBuilder();
  b.box(BODY, TOP, WOOL, 0, 0.78, 0, 0.62, 0.6, 1.3, 0, 0, 0.9, 0.94);
  b.box(BODY, BOTTOM, WOOL, 0, 0.98, 0.78, 0.36, 0.36, 0.5);
  b.box(BODY, BOTTOM, WOOL, 0, 0.9, -0.72, 0.12, 0.12, 0.34);
  const legs: ReadonlyArray<readonly [number, number, number]> = [
    [LIMB_A, -0.2, 0.42],
    [LIMB_B, 0.2, 0.42],
    [LIMB_C, -0.2, -0.42],
    [LIMB_D, 0.2, -0.42],
  ];
  for (const [part, x, z] of legs) b.box(part, BOTTOM, WOOL, x, 0.26, z, 0.13, 0.52, 0.13, 0.52, z);
  return b.build();
}

export interface FigureField {
  readonly mesh: THREE.Mesh;
  /** Starts a frame's worth of figures. */
  begin(): void;
  /** Adds one figure and returns its slot. */
  add(
    x: number,
    y: number,
    z: number,
    hx: number,
    hz: number,
    scale: number,
    lift: number,
    limbA: number,
    limbB: number,
    limbC: number,
    limbD: number,
    lean: number,
    flags: number,
    top: Rgb,
    bottom: Rgb,
    hair: Rgb,
    skin: number,
  ): void;
  end(): void;
  dispose(): void;
}

function buildField(
  geometry: THREE.InstancedBufferGeometry,
  uniforms: PropLightUniforms,
  capacity: number,
  human: boolean,
): FigureField {
  const pos = new Float32Array(capacity * 3);
  const frame = new Float32Array(capacity * 4);
  const limbs = new Float32Array(capacity * 4);
  const lean = new Float32Array(capacity * 2);
  const top = new Float32Array(capacity * 3);
  const bottom = new Float32Array(capacity * 3);
  const hair = new Float32Array(capacity * 4);
  const attributes: THREE.InstancedBufferAttribute[] = [];
  for (const [name, array, width] of [
    ["iPos", pos, 3],
    ["iFrame", frame, 4],
    ["iLimbs", limbs, 4],
    ["iLean", lean, 2],
    ["iTop", top, 3],
    ["iBottom", bottom, 3],
    ["iHair", hair, 4],
  ] as const) {
    const attribute = new THREE.InstancedBufferAttribute(array, width);
    attribute.setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, attribute);
    attributes.push(attribute);
  }
  const material = new THREE.ShaderMaterial({
    vertexShader: `#define HUMAN ${human ? "1.0" : "0.0"}\n${FIGURE_VERT}`,
    fragmentShader: FIGURE_FRAG,
    uniforms,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  let used = 0;
  return {
    mesh,
    begin: () => {
      used = 0;
    },
    add: (x, y, z, hx, hz, scale, lift, limbA, limbB, limbC, limbD, leanAngle, flags, t, b, h, skin) => {
      if (used >= capacity) return;
      const i = used++;
      // Written element by element: this runs for every figure on every frame.
      const i3 = i * 3;
      const i4 = i * 4;
      pos[i3] = x;
      pos[i3 + 1] = y;
      pos[i3 + 2] = z;
      frame[i4] = hx;
      frame[i4 + 1] = hz;
      frame[i4 + 2] = scale;
      frame[i4 + 3] = lift;
      limbs[i4] = limbA;
      limbs[i4 + 1] = limbB;
      limbs[i4 + 2] = limbC;
      limbs[i4 + 3] = limbD;
      lean[i * 2] = leanAngle;
      lean[i * 2 + 1] = flags;
      top[i3] = t[0];
      top[i3 + 1] = t[1];
      top[i3 + 2] = t[2];
      bottom[i3] = b[0];
      bottom[i3 + 1] = b[1];
      bottom[i3 + 2] = b[2];
      hair[i4] = h[0];
      hair[i4 + 1] = h[1];
      hair[i4 + 2] = h[2];
      hair[i4 + 3] = skin;
    },
    end: () => {
      geometry.instanceCount = used;
      mesh.visible = used > 0;
      for (const attribute of attributes) attribute.needsUpdate = true;
    },
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}

/** Up to `capacity` people in one draw call. */
export function buildPeopleField(uniforms: PropLightUniforms, capacity: number): FigureField {
  return buildField(buildPersonRig(), uniforms, capacity, true);
}

/** Up to `capacity` sheep, dogs and cats in one draw call. */
export function buildAnimalField(uniforms: PropLightUniforms, capacity: number): FigureField {
  return buildField(buildAnimalRig(), uniforms, capacity, false);
}
