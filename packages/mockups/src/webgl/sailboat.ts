/**
 * The sloop that works the channel off Pine Island.
 *
 * Hull, cabin and spars are one small lit mesh. The mainsail and jib are cloth:
 * each is simulated on a coarse grid in the boat's own frame (see cloth-sim.ts)
 * against the wind the boat actually meets, then drawn as a smooth surface. The
 * boat trims to that wind, heels to it, and when it turns through the wind at
 * the end of each leg the sails luff and fill on the other side by themselves.
 */
import * as THREE from "three";
import { SailCloth, gridNormals, upsampleGrid, type Vec3 } from "./cloth-sim.js";
import {
  PROP_LIGHT_GLSL,
  PropMeshBuilder,
  createPropLightUniforms,
  createPropMaterial,
  updatePropLight,
  type PropLightUniforms,
} from "./prop-lighting.js";
import { SAILBOAT_SPEED, sailboatPose, type SailboatPose } from "./sailboat-course.js";
import type { SeascapeState } from "./seascape-sim.js";

export interface SailboatAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape: SeascapeState) => void;
  /** Flies or strikes the masthead pennant. */
  readonly setPennant: (flying: boolean) => void;
  readonly dispose: () => void;
}

const OCEAN_BASE_Y = -28.0;
const BOAT_SCALE = 1.0;

// Boat frame: +Z bow, +Y up, +X starboard, waterline at y = 0.
const DECK_Y = 1.42;
const MAST_Z = 1.1;
const MAST_TOP_Y = 19.4;
const GOOSENECK: Vec3 = [0, 3.7, MAST_Z - 0.18];
const MAIN_HEAD: Vec3 = [0, 18.9, MAST_Z - 0.14];
const BOOM_LENGTH = 6.9;
const JIB_TACK: Vec3 = [0, DECK_Y + 0.5, 7.35];
const JIB_HEAD: Vec3 = [0, 15.9, MAST_Z + 0.55];
const JIB_FOOT = 7.1;

const SAIL_VERT = /* glsl */ `
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vNormal = normalize(mat3(modelMatrix) * normal);
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

const SAIL_FRAG = /* glsl */ `
${PROP_LIGHT_GLSL}
uniform vec3 uCloth;
uniform float uPanels;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  if (dot(N, V) < 0.0) N = -N;
  vec3 L = normalize(uKeyDir);
  float facing = dot(N, L);

  // Sailcloth is thin: lit from the front it is matte white, and from behind
  // the light comes through it warm, with the seams showing darker.
  float front = max(facing, 0.0);
  float through = max(-facing, 0.0);
  float panel = abs(fract(vUv.y * uPanels) - 0.5) * 2.0;
  float seamDark = 1.0 - 0.16 * smoothstep(0.90, 0.985, panel);
  float edge = 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.03, min(vUv.x, 1.0 - vUv.x)));
  float weave = 0.97 + 0.03 * sin(vUv.x * 220.0) * sin(vUv.y * 340.0);

  vec3 key = propKeyRadiance();
  vec3 cloth = uCloth * seamDark * edge * weave;
  vec3 lit = cloth * (key * front * 0.92 + propSkyFill(N) * 1.05);
  lit += cloth * key * through * vec3(0.62, 0.50, 0.36) * (0.55 + 0.45 * seamDark);
  // A soft sheen where the curved cloth turns toward the light.
  vec3 H = normalize(L + V);
  lit += key * pow(max(dot(N, H), 0.0), 18.0) * 0.07;
  gl_FragColor = propFinish(lit, vWorldPos);
}
`;

const LIGHT_VERT = /* glsl */ `
attribute vec3 color;
uniform float uNight;
uniform float uPixelScale;
varying vec3 vColor;

void main() {
  vColor = color;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = uNight > 0.12 ? clamp(900.0 / -mv.z, 3.0, 9.0) * uPixelScale : 0.0;
}
`;

const LIGHT_FRAG = /* glsl */ `
uniform float uNight;
varying vec3 vColor;

void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(d, d);
  float glow = exp(-r2 * 9.0) + exp(-r2 * 2.2) * 0.22;
  gl_FragColor = vec4(vColor * glow * smoothstep(0.12, 0.5, uNight) * 1.6, 1.0);
}
`;

const WHITE: readonly [number, number, number] = [0.9, 0.9, 0.88];
const NAVY: readonly [number, number, number] = [0.05, 0.09, 0.17];
const ANTIFOUL: readonly [number, number, number] = [0.3, 0.07, 0.06];
const TEAK: readonly [number, number, number] = [0.52, 0.36, 0.2];
const SPAR: readonly [number, number, number] = [0.72, 0.73, 0.75];
const GLASS: readonly [number, number, number] = [0.04, 0.06, 0.09];

function buildHull(): THREE.BufferGeometry {
  const b = new PropMeshBuilder();
  const stations = 12;
  const ring = 6;
  const sternZ = -7.2;
  const bowZ = 8.0;
  const maxBeam = 2.35;
  const rows: number[][] = [];
  const sheerPoints: Array<[number, number, number]> = [];

  for (const side of [1, -1]) {
    const sideRows: number[] = [];
    for (let s = 0; s <= stations; s++) {
      const t = s / stations;
      const z = sternZ + (bowZ - sternZ) * t;
      const beam =
        t < 0.42
          ? maxBeam * (0.74 + 0.26 * Math.sin((t / 0.42) * Math.PI * 0.5))
          : maxBeam * Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.42) / 0.58, 2.3)));
      const sheer = DECK_Y - 0.08 + 0.62 * t * t + 0.1 * (1 - t) * (1 - t);
      const keel = -0.95 + 0.75 * Math.pow(Math.abs(t - 0.45) / 0.55, 2.2);
      for (let q = 0; q <= ring; q++) {
        const a = (q / ring) * Math.PI * 0.5;
        const x = side * Math.max(beam, 0.02) * Math.pow(Math.sin(a), 0.72);
        const y = keel + (sheer - keel) * (1 - Math.cos(a) * Math.cos(a) * (1 - q / ring));
        const color = y < 0.06 ? ANTIFOUL : y < 0.3 ? NAVY : q === ring ? NAVY : WHITE;
        sideRows.push(b.vertex(x, y, z, color));
      }
      if (side === 1) sheerPoints.push([Math.max(beam, 0.02), sheer, z]);
    }
    rows.push(sideRows);
    for (let s = 0; s < stations; s++) {
      for (let q = 0; q < ring; q++) {
        const i0 = sideRows[s * (ring + 1) + q]!;
        const i1 = sideRows[s * (ring + 1) + q + 1]!;
        const i2 = sideRows[(s + 1) * (ring + 1) + q + 1]!;
        const i3 = sideRows[(s + 1) * (ring + 1) + q]!;
        if (side === 1) b.quad(i0, i3, i2, i1);
        else b.quad(i0, i1, i2, i3);
      }
    }
  }

  // Deck, laid as strips from the centreline out to each sheer.
  for (let s = 0; s < stations; s++) {
    const [x0, y0, z0] = sheerPoints[s]!;
    const [x1, y1, z1] = sheerPoints[s + 1]!;
    const a = b.vertex(-x0, y0, z0, TEAK);
    const c = b.vertex(x0, y0, z0, TEAK);
    const d = b.vertex(x1, y1, z1, TEAK);
    const e = b.vertex(-x1, y1, z1, TEAK);
    b.quad(a, c, d, e);
  }
  // Transom.
  const [tx, ty, tz] = sheerPoints[0]!;
  const t0 = b.vertex(-tx, ty, tz, WHITE);
  const t1 = b.vertex(tx, ty, tz, WHITE);
  const t2 = b.vertex(tx * 0.5, -0.1, tz, NAVY);
  const t3 = b.vertex(-tx * 0.5, -0.1, tz, NAVY);
  b.quad(t0, t3, t2, t1);

  // Coachroof with dark windows, cockpit coaming, spars.
  b.box(0, DECK_Y + 0.5, 1.0, 2.5, 0.95, 5.2, WHITE, 0.82, 0.9);
  b.box(1.16, DECK_Y + 0.56, 1.2, 0.05, 0.36, 3.2, GLASS);
  b.box(-1.16, DECK_Y + 0.56, 1.2, 0.05, 0.36, 3.2, GLASS);
  b.box(0, DECK_Y + 0.22, -4.4, 2.9, 0.4, 3.4, TEAK, 0.94, 1);
  b.box(0, (DECK_Y + MAST_TOP_Y) / 2, MAST_Z, 0.2, MAST_TOP_Y - DECK_Y, 0.26, SPAR, 0.6, 0.6);
  b.box(0, DECK_Y + 0.75, -6.3, 0.12, 1.3, 0.12, SPAR);
  return b.build();
}

interface SailRig {
  readonly cloth: SailCloth;
  readonly mesh: THREE.Mesh;
  readonly fine: Float32Array;
  readonly normals: Float32Array;
  readonly scratch: Float32Array;
  readonly fineRows: number;
  readonly fineCols: number;
  readonly factor: number;
}

function buildSail(
  cloth: SailCloth,
  factor: number,
  uniforms: PropLightUniforms,
  clothColor: THREE.Color,
  panels: number,
  track: (o: THREE.BufferGeometry | THREE.Material) => void,
): SailRig {
  const fineRows = cloth.rows * factor;
  const fineCols = cloth.cols * factor;
  const count = (fineRows + 1) * (fineCols + 1);
  const fine = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const scratch = new Float32Array((cloth.rows + 1) * (fineCols + 1) * 3);
  const uvs = new Float32Array(count * 2);
  const indices: number[] = [];
  for (let i = 0; i <= fineRows; i++) {
    for (let j = 0; j <= fineCols; j++) {
      const p = i * (fineCols + 1) + j;
      uvs[p * 2] = j / fineCols;
      uvs[p * 2 + 1] = i / fineRows;
      if (i < fineRows && j < fineCols) {
        indices.push(p, p + 1, p + fineCols + 2, p, p + fineCols + 2, p + fineCols + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  const positionAttr = new THREE.BufferAttribute(fine, 3);
  positionAttr.setUsage(THREE.DynamicDrawUsage);
  const normalAttr = new THREE.BufferAttribute(normals, 3);
  normalAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", positionAttr);
  geometry.setAttribute("normal", normalAttr);
  geometry.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const material = new THREE.ShaderMaterial({
    vertexShader: SAIL_VERT,
    fragmentShader: SAIL_FRAG,
    uniforms: { ...uniforms, uCloth: { value: clothColor }, uPanels: { value: panels } },
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false,
  });
  track(geometry);
  track(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  return { cloth, mesh, fine, normals, scratch, fineRows, fineCols, factor };
}

function refreshSail(rig: SailRig): void {
  upsampleGrid(rig.cloth.positions, rig.cloth.rows, rig.cloth.cols, rig.factor, rig.fine, rig.scratch);
  gridNormals(rig.fine, rig.fineRows, rig.fineCols, rig.normals);
  const geometry = rig.mesh.geometry;
  (geometry.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
  (geometry.getAttribute("normal") as THREE.BufferAttribute).needsUpdate = true;
}

export function buildSailboat(qualityTier: "low" | "high" = "high"): SailboatAssembly {
  const group = new THREE.Group();
  group.name = "SailboatAssembly";
  const boat = new THREE.Group();
  boat.name = "Sloop";
  boat.rotation.order = "YXZ";
  boat.scale.setScalar(BOAT_SCALE);
  group.add(boat);

  const disposables: Array<THREE.BufferGeometry | THREE.Material> = [];
  const track = (o: THREE.BufferGeometry | THREE.Material): void => {
    disposables.push(o);
  };
  const uniforms = createPropLightUniforms();

  const hullGeo = buildHull();
  const hullMat = createPropMaterial(uniforms);
  track(hullGeo);
  track(hullMat);
  boat.add(new THREE.Mesh(hullGeo, hullMat));

  // Boom: a spar the solver's clew rides on, turned each frame to the trim angle.
  const boomBuilder = new PropMeshBuilder();
  boomBuilder.box(0, 0, -BOOM_LENGTH / 2, 0.16, 0.2, BOOM_LENGTH, SPAR);
  const boomGeo = boomBuilder.build();
  track(boomGeo);
  const boom = new THREE.Mesh(boomGeo, hullMat);
  boom.position.set(GOOSENECK[0], GOOSENECK[1] - 0.16, GOOSENECK[2]);
  boat.add(boom);

  // Standing rigging: forestay, backstay and a shroud each side.
  const rigGeo = new THREE.BufferGeometry();
  rigGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [
        0, MAST_TOP_Y - 3.2, MAST_Z, 0, DECK_Y + 0.4, 7.7,
        0, MAST_TOP_Y, MAST_Z, 0, DECK_Y + 1.3, -6.9,
        0, MAST_TOP_Y - 3.6, MAST_Z, 2.1, DECK_Y, MAST_Z - 0.4,
        0, MAST_TOP_Y - 3.6, MAST_Z, -2.1, DECK_Y, MAST_Z - 0.4,
      ],
      3,
    ),
  );
  const rigMat = new THREE.LineBasicMaterial({
    color: 0x1b1f26,
    transparent: true,
    opacity: 0.55,
    fog: false,
    toneMapped: false,
  });
  track(rigGeo);
  track(rigMat);
  boat.add(new THREE.LineSegments(rigGeo, rigMat));

  // Sails.
  const rows = qualityTier === "high" ? 12 : 9;
  const cols = qualityTier === "high" ? 8 : 6;
  const factor = qualityTier === "high" ? 4 : 3;
  const mainClewRest: Vec3 = [0, GOOSENECK[1] + 0.12, GOOSENECK[2] - BOOM_LENGTH];
  const mainCloth = new SailCloth({
    rows,
    cols,
    tack: GOOSENECK,
    head: MAIN_HEAD,
    clew: mainClewRest,
    headWidth: 0.07,
    fullness: 0.06,
    roach: 0.09,
  });
  const jibClewRest: Vec3 = [0, JIB_TACK[1] + 0.35, JIB_TACK[2] - JIB_FOOT];
  const jibCloth = new SailCloth({
    rows,
    cols: Math.max(4, cols - 2),
    tack: JIB_TACK,
    head: JIB_HEAD,
    clew: jibClewRest,
    headWidth: 0.02,
    fullness: 0.07,
    roach: -0.03,
  });
  const main = buildSail(mainCloth, factor, uniforms, new THREE.Color(0.93, 0.91, 0.86), 9, track);
  const jib = buildSail(jibCloth, factor, uniforms, new THREE.Color(0.9, 0.89, 0.85), 7, track);
  boat.add(main.mesh, jib.mesh);

  // Navigation lights: white at the masthead and stern, red to port, green to starboard.
  const lightGeo = new THREE.BufferGeometry();
  lightGeo.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      [0, MAST_TOP_Y + 0.2, MAST_Z, -1.9, DECK_Y + 0.5, 5.2, 1.9, DECK_Y + 0.5, 5.2, 0, DECK_Y + 1.5, -6.4, 0, DECK_Y + 0.7, 1.2],
      3,
    ),
  );
  lightGeo.setAttribute(
    "color",
    new THREE.Float32BufferAttribute(
      [1, 0.96, 0.85, 1, 0.1, 0.08, 0.1, 1, 0.3, 1, 0.95, 0.85, 1, 0.62, 0.25],
      3,
    ),
  );
  const pixelScale = { value: 1 };
  const lightMat = new THREE.ShaderMaterial({
    vertexShader: LIGHT_VERT,
    fragmentShader: LIGHT_FRAG,
    uniforms: { uNight: uniforms.uNight, uPixelScale: pixelScale },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
    toneMapped: false,
  });
  track(lightGeo);
  track(lightMat);
  const lights = new THREE.Points(lightGeo, lightMat);
  lights.frustumCulled = false;
  lights.onBeforeRender = (renderer) => {
    pixelScale.value = renderer.getPixelRatio();
  };
  boat.add(lights);

  // Masthead pennant: streams downwind once the visitor has earned it.
  const pennantBuilder = new PropMeshBuilder();
  const p0 = pennantBuilder.vertex(0, 0.45, 0, [0.8, 0.12, 0.1]);
  const p1 = pennantBuilder.vertex(0, -0.45, 0, [0.8, 0.12, 0.1]);
  const p2 = pennantBuilder.vertex(0, 0, 2.9, [0.95, 0.75, 0.2]);
  pennantBuilder.triangle(p0, p1, p2);
  const pennantGeo = pennantBuilder.build();
  track(pennantGeo);
  const pennant = new THREE.Mesh(pennantGeo, hullMat);
  pennant.position.set(0, MAST_TOP_Y + 0.7, MAST_Z);
  pennant.visible = false;
  boat.add(pennant);

  const pose: SailboatPose = { x: 0, z: 0, headingX: 1, headingZ: 0 };
  let lastElapsed = Number.NaN;
  let settled = false;
  let side = 0;

  const update = (elapsedSec: number, seascape: SeascapeState): void => {
    updatePropLight(uniforms, elapsedSec, seascape);
    sailboatPose(elapsedSec, pose);
    const yaw = Math.atan2(pose.headingX, pose.headingZ);
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);

    // The wind the boat meets, in the boat's own frame.
    const windSpeed = Math.min(seascape.windSpeedMps, 10.5) * (1 + 0.25 * seascape.gustStrength);
    const trueX = seascape.windDirXZ[0] * windSpeed - pose.headingX * SAILBOAT_SPEED;
    const trueZ = seascape.windDirXZ[1] * windSpeed - pose.headingZ * SAILBOAT_SPEED;
    const localX = trueX * cosYaw - trueZ * sinYaw;
    const localZ = trueX * sinYaw + trueZ * cosYaw;
    const apparent = Math.hypot(localX, localZ) || 1e-6;

    // Trim: the boom lies to leeward, eased further the further aft the wind is.
    const offBow = Math.acos(Math.max(-1, Math.min(1, -localZ / apparent)));
    const targetSide = Math.tanh((localX / apparent) * 5.0);
    const dt = Number.isFinite(lastElapsed) ? Math.min(0.1, Math.max(0, elapsedSec - lastElapsed)) : 0;
    lastElapsed = elapsedSec;
    // The boom swings across over about a second rather than instantly.
    side = settled ? side + (targetSide - side) * Math.min(1, dt * 2.6) : targetSide;
    const sheet = Math.max(0.1, Math.min(1.45, (offBow - 0.42) * 0.6));
    const boomX = Math.sin(sheet) * side;
    const boomZ = -Math.cos(sheet);
    const boomLen = Math.hypot(boomX, boomZ) || 1;
    const mainClew: Vec3 = [
      GOOSENECK[0] + (boomX / boomLen) * BOOM_LENGTH,
      GOOSENECK[1] + 0.12,
      GOOSENECK[2] + (boomZ / boomLen) * BOOM_LENGTH,
    ];
    boom.rotation.y = Math.atan2(-boomX, -boomZ);
    const jibSheet = Math.max(0.17, Math.min(0.85, sheet * 0.8));
    const jibX = Math.sin(jibSheet) * side;
    const jibZ = -Math.cos(jibSheet);
    const jibLen = Math.hypot(jibX, jibZ) || 1;
    const jibClew: Vec3 = [
      JIB_TACK[0] + (jibX / jibLen) * JIB_FOOT,
      JIB_TACK[1] + 0.35,
      JIB_TACK[2] + (jibZ / jibLen) * JIB_FOOT,
    ];
    mainCloth.setCorners(GOOSENECK, MAIN_HEAD, mainClew);
    jibCloth.setCorners(JIB_TACK, JIB_HEAD, jibClew);

    // Heel to leeward with the wind's side force, and ride the swell.
    const heel = -side * Math.min(0.3, 0.034 * windSpeed * Math.sin(offBow));
    const swell = 0.5 + 0.5 * seascape.waterTurbulence;
    const roll = heel + 0.028 * swell * Math.sin(elapsedSec * 0.83 + pose.x * 0.05);
    const pitch = 0.03 * swell * Math.sin(elapsedSec * 1.07 + pose.z * 0.07);
    boat.position.set(
      pose.x,
      OCEAN_BASE_Y + seascape.tideOffsetUnits + 0.12 * swell * Math.sin(elapsedSec * 0.9 + pose.x * 0.04),
      pose.z,
    );
    boat.rotation.set(pitch, yaw, roll);

    pennant.rotation.y =
      Math.atan2(localX, localZ) + 0.16 * Math.sin(elapsedSec * 6.1) + 0.07 * Math.sin(elapsedSec * 13.7);

    const wind: Vec3 = [localX, 0, localZ];
    const gravity: Vec3 = [-Math.sin(roll) * 9, -Math.cos(roll) * 9, 0];
    if (!settled) {
      // Fill the sails before the first frame so a still image shows them drawing.
      mainCloth.settle(1.2, wind, gravity);
      jibCloth.settle(1.2, wind, gravity);
      settled = true;
    } else if (dt > 0) {
      mainCloth.advance(dt, wind, gravity);
      jibCloth.advance(dt, wind, gravity);
    }
    refreshSail(main);
    refreshSail(jib);
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
  };

  return {
    group,
    update,
    setPennant: (flying) => {
      pennant.visible = flying;
    },
    dispose,
  };
}
