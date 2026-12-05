import * as THREE from "three";
import {
  circuitParamAt,
  circuitPoint,
  createCircuit,
  type Circuit,
} from "./circuit.js";
import type { SeascapeState } from "./seascape-sim.js";

export interface CoastalBirdsAssembly {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape: SeascapeState) => void;
  readonly dispose: () => void;
}

export type BirdQualityTier = "low" | "high";

const OCEAN_BASE_Y = -28.0;

interface BirdAgent {
  readonly species: "pelican" | "gull";
  readonly echelonIndex: number;
  readonly circuit: Circuit;
  /** Signed airspeed along the circuit in scene units per second. */
  readonly speed: number;
  readonly arcOffset: number;
  readonly baseAltAboveSea: number;
  readonly altSwing: number;
  readonly phaseOffset: number;
  readonly flapCycleSec: number;
  readonly flapBurstRatio: number;
  readonly flapFreqHz: number;
  readonly scale: number;
  readonly tintSeed: number;
}

/**
 * Builds an anatomical ~112-triangle seabird mesh in local space:
 *   +Z = forward flight direction, +Y = dorsal up, +X = starboard wing.
 * Vertex attribute `aWingMeta` = vec4(absSpan [0..1], chordFrac [0..1], sideSign [-1|0|+1], partId [0=body,1=wing,2=tail])
 */
function createAnatomicalSeabirdGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const wingMeta: number[] = [];
  const indices: number[] = [];

  const pushVertex = (
    px: number,
    py: number,
    pz: number,
    nx: number,
    ny: number,
    nz: number,
    span: number,
    chord: number,
    side: number,
    part: number,
  ): number => {
    const idx = positions.length / 3;
    positions.push(px, py, pz);
    const len = Math.hypot(nx, ny, nz) || 1;
    normals.push(nx / len, ny / len, nz / len);
    wingMeta.push(span, chord, side, part);
    return idx;
  };

  // 1. Fusiform Aerodynamic Body + Tucked Neck/Head/Bill (7 longitudinal rings x 6 sides = 72 tris)
  // Scale: unit wingspan ~ 2.0 local units (scaled per species: gull ~1.35m = 13.5u, pelican ~2.05m = 20.5u)
  const bodyProfile: ReadonlyArray<readonly [number, number, number, number]> = [
    // [z, radiusX, radiusY, yOffset]
    [-0.30, 0.018, 0.012, 0.008], // tail base peduncle
    [-0.16, 0.048, 0.040, -0.004], // hind body
    [-0.02, 0.068, 0.058, -0.010], // deep keeled breast / pectoral muscles
    [0.11, 0.056, 0.050, 0.002], // shoulder / crop
    [0.20, 0.036, 0.034, 0.018], // tucked S-neck
    [0.27, 0.030, 0.028, 0.024], // head crown
    [0.39, 0.005, 0.006, 0.014], // tapered bill tip
  ];

  const radialSides = 6;
  const ringIndices: number[][] = [];
  for (let r = 0; r < bodyProfile.length; r++) {
    const [z, rx, ry, yo] = bodyProfile[r]!;
    const ring: number[] = [];
    for (let s = 0; s < radialSides; s++) {
      const a = (s / radialSides) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const px = ca * rx;
      const py = sa * ry + yo;
      // Normalized chord encodes longitudinal position along body [0=tail..1=bill]
      const bodyLong = r / (bodyProfile.length - 1);
      ring.push(pushVertex(px, py, z, ca / Math.max(rx, 0.01), sa / Math.max(ry, 0.01), 0.15, 0, bodyLong, 0, 0));
    }
    ringIndices.push(ring);
  }

  for (let r = 0; r < ringIndices.length - 1; r++) {
    const r0 = ringIndices[r]!;
    const r1 = ringIndices[r + 1]!;
    for (let s = 0; s < radialSides; s++) {
      const sNext = (s + 1) % radialSides;
      const a = r0[s]!;
      const b = r0[sNext]!;
      const c = r1[s]!;
      const d = r1[sNext]!;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  // 2. Fanned Wedge Tail Feathers (6 triangles, double-sided feel via cambered dorsal/ventral)
  const tailBaseTop = pushVertex(0, 0.014, -0.27, 0, 1, -0.1, 0.05, 0.1, 0, 2);
  const tailBaseBot = pushVertex(0, 0.004, -0.27, 0, -1, -0.1, 0.05, 0.1, 0, 2);
  const tailFanPts: ReadonlyArray<readonly [number, number]> = [
    [-0.085, -0.43],
    [-0.042, -0.455],
    [0.0, -0.465],
    [0.042, -0.455],
    [0.085, -0.43],
  ];
  const tailRim: number[] = [];
  for (const [tx, tz] of tailFanPts) {
    tailRim.push(pushVertex(tx, 0.008, tz, tx * 0.4, 1.0, -0.2, Math.abs(tx) * 2.0, 0.0, Math.sign(tx), 2));
  }
  for (let i = 0; i < tailRim.length - 1; i++) {
    const p0 = tailRim[i]!;
    const p1 = tailRim[i + 1]!;
    indices.push(tailBaseTop, p0, p1);
    indices.push(tailBaseBot, p1, p0);
  }

  // 3. Sculpted High-Aspect Cambered Gull/Pelican Airfoil Wings (Left & Right)
  //    6 spanwise stations from root -> mid-arm -> carpal wrist -> inner hand -> outer primaries -> swept tip
  //    3 chordwise stations (leading edge, cambered dorsal/ventral spar crest, thin trailing edge)
  const wingStations: ReadonlyArray<{
    readonly span: number;
    readonly leadZ: number;
    readonly trailZ: number;
    readonly camberY: number;
    readonly thickY: number;
  }> = [
    { span: 0.045, leadZ: 0.115, trailZ: -0.135, camberY: 0.018, thickY: 0.016 },
    { span: 0.24, leadZ: 0.128, trailZ: -0.115, camberY: 0.032, thickY: 0.013 },
    { span: 0.46, leadZ: 0.145, trailZ: -0.082, camberY: 0.038, thickY: 0.010 }, // Carpal wrist bend forward!
    { span: 0.68, leadZ: 0.095, trailZ: -0.088, camberY: 0.024, thickY: 0.007 },
    { span: 0.86, leadZ: 0.022, trailZ: -0.105, camberY: 0.010, thickY: 0.004 },
    { span: 1.0, leadZ: -0.068, trailZ: -0.125, camberY: -0.004, thickY: 0.002 }, // Swept primary tip!
  ];

  for (const side of [-1, 1] as const) {
    const dorsalRows: number[][] = [];
    const ventralRows: number[][] = [];

    for (const st of wingStations) {
      const x = side * st.span;
      const midZ = st.leadZ * 0.62 + st.trailZ * 0.38;

      // Shared sharp leading & trailing edges, distinct dorsal & ventral cambered mid-spar!
      const leadIdx = pushVertex(
        x,
        st.camberY * 0.55,
        st.leadZ,
        0,
        0.55,
        0.84,
        st.span,
        1.0,
        side,
        1,
      );
      const dorsalMidIdx = pushVertex(
        x,
        st.camberY + st.thickY,
        midZ,
        0,
        1.0,
        0.08,
        st.span,
        0.62,
        side,
        1,
      );
      const ventralMidIdx = pushVertex(
        x,
        st.camberY - st.thickY * 0.65,
        midZ,
        0,
        -1.0,
        -0.05,
        st.span,
        0.62,
        side,
        1,
      );
      const trailIdx = pushVertex(
        x,
        st.camberY * 0.15,
        st.trailZ,
        0,
        0.35,
        -0.93,
        st.span,
        0.0,
        side,
        1,
      );

      dorsalRows.push([leadIdx, dorsalMidIdx, trailIdx]);
      ventralRows.push([leadIdx, ventralMidIdx, trailIdx]);
    }

    for (let i = 0; i < wingStations.length - 1; i++) {
      const d0 = dorsalRows[i]!;
      const d1 = dorsalRows[i + 1]!;
      const v0 = ventralRows[i]!;
      const v1 = ventralRows[i + 1]!;

      for (let c = 0; c < 2; c++) {
        const da = d0[c]!;
        const db = d0[c + 1]!;
        const dc = d1[c]!;
        const dd = d1[c + 1]!;

        const va = v0[c]!;
        const vb = v0[c + 1]!;
        const vc = v1[c]!;
        const vd = v1[c + 1]!;

        if (side > 0) {
          // Dorsal (+Y normal)
          indices.push(da, dc, db);
          indices.push(db, dc, dd);
          // Ventral (-Y normal)
          indices.push(va, vb, vc);
          indices.push(vb, vd, vc);
        } else {
          indices.push(da, db, dc);
          indices.push(db, dd, dc);
          indices.push(va, vc, vb);
          indices.push(vb, vc, vd);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute("aWingMeta", new THREE.Float32BufferAttribute(wingMeta, 4));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

const BIRD_VERT = /* glsl */ `
attribute vec4 aWingMeta;
attribute vec4 aBirdState; // (flapPhase, flapAmp, speciesId [0=gull,1=pelican], tintVar)

uniform float uTime;
uniform float uGust;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec4 vWingMeta;
varying vec4 vBirdState;

void main() {
  float span = aWingMeta.x;
  float chord = aWingMeta.y;
  float side = aWingMeta.z;
  float part = aWingMeta.w;

  float phase = aBirdState.x;
  float amp = aBirdState.y;
  float isPelican = aBirdState.z;

  vec3 pos = position;
  vec3 norm = normal;

  if (part > 0.5 && part < 1.5) {
    // 2-jointed avian wing kinematics (inner arm humerus/radius + outer carpal wrist/primaries)
    float wristSplit = 0.46;
    float innerSpan = min(span, wristSplit);
    float outerSpan = max(span - wristSplit, 0.0);

    // Signature gull/pelican M-arch during motionless glides: slight positive inner dihedral, level outer hand
    float glideInnerArch = mix(0.14, 0.11, isPelican);
    float glideOuterDroop = mix(-0.19, -0.15, isPelican);

    float sArm = sin(phase);
    float cArm = cos(phase);
    // Outer primaries lag the shoulder by ~62° and fold cleanly on the recovery upstroke
    float sWrist = sin(phase - 1.08);
    float upstrokeFold = max(0.0, cArm) * amp * 0.58;

    float armAngle = glideInnerArch * (1.0 - amp * 0.45) + sArm * amp * 0.68;
    float wristRelAngle = glideOuterDroop * (1.0 - amp * 0.45) + sWrist * amp * 0.82 - upstrokeFold;
    float totalOuterAngle = armAngle + wristRelAngle;

    // Subtle aeroelastic primary feather flutter in coastal gusts
    float tipFlutter = sin(uTime * 19.0 + phase * 2.3 + span * 6.0) * (0.008 + 0.014 * uGust) * pow(span, 2.2);

    // Compute articulated wing centerline lift & lateral foreshortening so wingspan stays constant!
    float wristX = side * wristSplit * cos(armAngle);
    float wristY = wristSplit * sin(armAngle);

    if (span <= wristSplit) {
      float ca = cos(armAngle);
      float sa = sin(armAngle);
      pos.x = side * innerSpan * ca;
      pos.y += innerSpan * sa;
      norm = normalize(vec3(norm.x * ca - side * norm.y * sa, norm.y * ca + side * norm.x * sa, norm.z));
    } else {
      float co = cos(totalOuterAngle);
      float so = sin(totalOuterAngle);
      pos.x = wristX + side * outerSpan * co;
      pos.y += wristY + outerSpan * so + tipFlutter;
      // Aerodynamic pitch twist on downstroke for forward thrust
      pos.z += (chord - 0.5) * sWrist * amp * 0.045 * (outerSpan / 0.54);
      norm = normalize(vec3(norm.x * co - side * norm.y * so, norm.y * co + side * norm.x * so, norm.z));
    }
  } else if (part > 1.5) {
    // Subtle tail counter-balance pitch with wingbeat
    pos.y -= sin(phase) * amp * 0.018;
  } else {
    // Subtle body heave reaction opposite wing downstroke
    pos.y -= sin(phase) * amp * 0.022;
  }

  #ifdef USE_INSTANCING
    mat4 worldMat = modelMatrix * instanceMatrix;
  #else
    mat4 worldMat = modelMatrix;
  #endif

  vec4 wp = worldMat * vec4(pos, 1.0);
  vWorldPos = wp.xyz;
  vWorldNormal = normalize(mat3(worldMat) * norm);
  vWingMeta = aWingMeta;
  vBirdState = aBirdState;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BIRD_FRAG = /* glsl */ `
uniform vec3 uSunDir;
uniform vec3 uKeyColor;
uniform vec3 uSkyAmbient;
uniform vec3 uFogColor;
uniform float uDaylight;
uniform float uGolden;

varying vec3 vWorldPos;
varying vec3 vWorldNormal;
varying vec4 vWingMeta;
varying vec4 vBirdState;

vec3 acesFilm(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 N = normalize(vWorldNormal);
  vec3 L = normalize(uSunDir);
  vec3 V = normalize(cameraPosition - vWorldPos);
  float dist = length(cameraPosition - vWorldPos);

  float span = vWingMeta.x;
  float chord = vWingMeta.y;
  float part = vWingMeta.w;
  float isPelican = vBirdState.z;
  float tint = vBirdState.w;

  bool isDorsal = N.y > -0.05;

  // Authentic California Western Gull vs California Brown Pelican plumage
  vec3 albedo;
  if (isPelican < 0.5) {
    // Western Gull: snowy white head/body/tail/underwing, slate-gray dorsal mantle, jet-black primary wingtips
    vec3 snowPlumage = vec3(0.88, 0.89, 0.91) * (0.95 + 0.08 * tint);
    vec3 slateMantle = vec3(0.24, 0.28, 0.34);
    vec3 blackPrimaries = vec3(0.045, 0.050, 0.062);

    if (part > 0.5 && part < 1.5) {
      albedo = isDorsal ? mix(slateMantle, snowPlumage, (1.0 - smoothstep(0.0, 0.08, chord)) * 0.85) : snowPlumage * 0.92;
      // Crisp black outer primary wingtips with tiny sub-terminal white mirror
      float primaryMask = smoothstep(0.74, 0.84, span);
      float mirrorSpot = smoothstep(0.91, 0.95, span) * (1.0 - smoothstep(0.96, 0.99, span)) * smoothstep(0.35, 0.70, chord);
      albedo = mix(albedo, blackPrimaries, primaryMask * (1.0 - mirrorSpot * 0.75));
    } else if (part < 0.5 && chord > 0.84) {
      // Yellow gull bill tip
      albedo = vec3(0.78, 0.58, 0.14);
    } else {
      albedo = snowPlumage;
    }
  } else {
    // California Brown Pelican: dark grey-brown body & flight feathers, silvery-ash coverts, pale cream head/neck
    vec3 darkFlight = vec3(0.085, 0.078, 0.075);
    vec3 ashCoverts = vec3(0.26, 0.24, 0.22) * (0.92 + 0.14 * tint);
    vec3 creamCrown = vec3(0.72, 0.69, 0.62);

    if (part > 0.5 && part < 1.5) {
      albedo = mix(darkFlight, ashCoverts, smoothstep(0.32, 0.78, chord) * (isDorsal ? 0.85 : 0.35));
    } else if (part < 0.5 && chord > 0.58 && chord < 0.86) {
      albedo = creamCrown;
    } else {
      albedo = mix(darkFlight, ashCoverts, 0.5);
    }
  }

  float NdotL = dot(N, L);
  float sunWrap = smoothstep(-0.22, 0.75, NdotL);
  vec3 directLight = uKeyColor * sunWrap * (0.85 + 1.15 * uDaylight + 0.65 * uGolden);
  vec3 ambientLight = uSkyAmbient * (0.52 + 0.48 * clamp(N.y * 0.5 + 0.5, 0.0, 1.0));

  vec3 color = albedo * (ambientLight + directLight);

  // Subsurface feather translucency when gliding between observer and low golden sun
  if (part > 0.5) {
    float thinFeather = (1.0 - smoothstep(0.0, 0.55, chord)) + smoothstep(0.68, 1.0, span) * 0.55;
    float backScatter = pow(max(dot(-V, L), 0.0), 3.2);
    color += uKeyColor * vec3(1.35, 0.82, 0.42) * backScatter * thinFeather * (0.28 + 0.55 * uGolden);
  }

  // Coherent coastal aerial perspective matching islands & sky dome
  float hazeT = clamp(smoothstep(75.0, 420.0, dist) * 0.72, 0.0, 0.82);
  color = mix(color, uFogColor * 1.18, hazeT);

  gl_FragColor = vec4(acesFilm(color * 0.96), 1.0);
}
`;

export function buildCoastalBirds(
  qualityTier: BirdQualityTier = "high",
): CoastalBirdsAssembly {
  const group = new THREE.Group();
  group.name = "CaliforniaCoastalSeabirds";

  // Brown pelicans cross the whole bay low over the water in single file, each
  // well over a wingspan behind the last. Gulls each keep their own circuit:
  // different places, sizes, heights and directions, so no two share a heading.
  const agents: BirdAgent[] = [];

  const pelicanCircuit = createCircuit(4, -214, 222, 40, 0.05, 0.03);
  const pelicanCount = qualityTier === "low" ? 3 : 5;
  for (let i = 0; i < pelicanCount; i++) {
    agents.push({
      species: "pelican",
      echelonIndex: i,
      circuit: pelicanCircuit,
      speed: 8.6,
      arcOffset: -i * 17.5,
      baseAltAboveSea: 8.4 + (i % 2) * 1.1,
      altSwing: 0.9,
      phaseOffset: i * 0.9,
      flapCycleSec: 9.2,
      flapBurstRatio: 0.28,
      flapFreqHz: 2.35,
      scale: 5.3 - i * 0.12,
      tintSeed: (i * 0.37) % 1,
    });
  }

  // [centerX, centerZ, radiusA, radiusB, tilt, altAboveSea, speed, scale]
  const gullCircuits: ReadonlyArray<readonly number[]> = [
    [-86, -152, 46, 18, 0.5, 45, 6.4, 3.9], // wheeling in the open left window
    [92, -196, 46, 18, -0.6, 43, -5.8, 3.8], // over the channel off Pine Island
    [0, -192, 152, 30, 0.08, 52, 7.4, 3.4], // long crossing behind the desk
    [-152, -252, 60, 24, -0.3, 57, -6.2, 3.2], // round the lighthouse headland
    [150, -290, 70, 28, 0.2, 78, 5.4, 3.3], // high over Pine Island
    [10, -244, 172, 40, -0.1, 74, -6.8, 3.0], // high crossing, the other way
    [-62, -122, 26, 14, 1.0, 34, -5.2, 4.2], // low and close over the cove mouth
  ];
  const gullCount = qualityTier === "low" ? 4 : 7;
  for (let i = 0; i < gullCount; i++) {
    const [cx, cz, ra, rb, tilt, alt, speed, scale] = gullCircuits[i]! as [
      number, number, number, number, number, number, number, number,
    ];
    const circuit = createCircuit(cx, cz, ra, rb, tilt, 0.08);
    agents.push({
      species: "gull",
      echelonIndex: i,
      circuit,
      speed,
      arcOffset: circuit.length * ((i * 0.381966) % 1),
      baseAltAboveSea: alt,
      altSwing: 3.6 + (i % 3) * 1.2,
      phaseOffset: i * 1.37,
      flapCycleSec: 7.4 + (i % 4) * 1.3,
      flapBurstRatio: 0.22,
      flapFreqHz: 3.25,
      scale,
      tintSeed: (i * 0.618) % 1,
    });
  }

  const totalBirds = agents.length;
  const geometry = createAnatomicalSeabirdGeometry();
  const stateArray = new Float32Array(totalBirds * 4);
  const stateAttr = new THREE.InstancedBufferAttribute(stateArray, 4);
  stateAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("aBirdState", stateAttr);

  const uTime = { value: 0 };
  const uGust = { value: 0.3 };
  const uSunDir = { value: new THREE.Vector3(-0.68, 0.16, -0.71) };
  const uKeyColor = { value: new THREE.Color(1.0, 0.76, 0.48) };
  const uSkyAmbient = { value: new THREE.Color(0.35, 0.44, 0.62) };
  const uFogColor = { value: new THREE.Color(0.79, 0.48, 0.27) };
  const uDaylight = { value: 0.5 };
  const uGolden = { value: 0.8 };

  const material = new THREE.ShaderMaterial({
    vertexShader: BIRD_VERT,
    fragmentShader: BIRD_FRAG,
    uniforms: {
      uTime,
      uGust,
      uSunDir,
      uKeyColor,
      uSkyAmbient,
      uFogColor,
      uDaylight,
      uGolden,
    },
    fog: false,
    toneMapped: false,
  });

  const instanced = new THREE.InstancedMesh(geometry, material, totalBirds);
  instanced.name = "SeabirdFlockInstanced";
  instanced.frustumCulled = false;
  instanced.castShadow = false;
  instanced.receiveShadow = false;
  group.add(instanced);

  const mat4 = new THREE.Matrix4();
  const pos = new THREE.Vector3();
  const prevVel = new THREE.Vector3();
  const nextVel = new THREE.Vector3();
  const forward = new THREE.Vector3();
  const upVec = new THREE.Vector3();
  const rightVec = new THREE.Vector3();
  const basisMat = new THREE.Matrix4();
  const scaleVec = new THREE.Vector3();

  const planar = { x: 0, z: 0 };
  const sampleTrajectory = (
    agent: BirdAgent,
    t: number,
    seaY: number,
    windX: number,
    windZ: number,
    out: THREE.Vector3,
  ): void => {
    const arcPos = t * agent.speed + agent.arcOffset;
    circuitPoint(agent.circuit, circuitParamAt(agent.circuit, arcPos), planar);
    // The whole circuit leans a little downwind and breathes over a few minutes.
    const drift = agent.species === "pelican" ? 2.0 : 5.0;
    const x = planar.x + windX * drift + Math.sin(t * 0.021 + agent.phaseOffset) * drift;
    const z = planar.z + windZ * drift + Math.cos(t * 0.017 - agent.phaseOffset) * drift;
    const lift =
      agent.species === "pelican"
        ? Math.sin(x * 0.055 - t * 0.5) * agent.altSwing
        : Math.sin((arcPos / agent.circuit.length) * Math.PI * 2 + agent.phaseOffset) * agent.altSwing;
    out.set(x, seaY + agent.baseAltAboveSea + lift, z);
  };

  // Last line of defence against two birds drawn through each other where
  // circuits cross: each pair nearer than their combined reach is eased apart,
  // one up and one down, by an amount that falls smoothly to zero at that reach.
  const separation = new Float32Array(totalBirds);
  const positions = new Float32Array(totalBirds * 3);

  const pPrev = new THREE.Vector3();
  const pNext = new THREE.Vector3();

  const update = (elapsedSec: number, seascape: SeascapeState): void => {
    const activity = seascape.birdActivity;
    if (activity <= 0.005) {
      instanced.visible = false;
      return;
    }
    instanced.visible = true;

    uTime.value = elapsedSec;
    uGust.value = seascape.gustStrength;
    uSunDir.value.set(seascape.keyLightDir[0], seascape.keyLightDir[1], seascape.keyLightDir[2]);
    uKeyColor.value.setRGB(
      seascape.keyLightColor[0],
      seascape.keyLightColor[1],
      seascape.keyLightColor[2],
    );
    uSkyAmbient.value.setRGB(
      seascape.hemiSkyColor[0],
      seascape.hemiSkyColor[1],
      seascape.hemiSkyColor[2],
    );
    uFogColor.value.setRGB(
      seascape.fogColor[0],
      seascape.fogColor[1],
      seascape.fogColor[2],
    );
    uDaylight.value = seascape.daylightFactor;
    uGolden.value = seascape.goldenHourFactor;

    const seaY = OCEAN_BASE_Y + seascape.tideOffsetUnits;
    const [wx, wz] = seascape.windDirXZ;
    const dtSample = 0.08;

    for (let i = 0; i < totalBirds; i++) {
      sampleTrajectory(agents[i]!, elapsedSec, seaY, wx, wz, pos);
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y;
      positions[i * 3 + 2] = pos.z;
      separation[i] = 0;
    }
    for (let i = 0; i < totalBirds; i++) {
      for (let j = i + 1; j < totalBirds; j++) {
        const reach = (agents[i]!.scale + agents[j]!.scale) * 1.45;
        const dx = positions[i * 3]! - positions[j * 3]!;
        const dy = positions[i * 3 + 1]! - positions[j * 3 + 1]!;
        const dz = positions[i * 3 + 2]! - positions[j * 3 + 2]!;
        const gap = Math.hypot(dx, dy * 1.6, dz);
        if (gap < reach) {
          const k = 1 - gap / reach;
          const push = k * k * (3 - 2 * k) * reach * 0.42;
          separation[i] = separation[i]! + push;
          separation[j] = separation[j]! - push;
        }
      }
    }

    for (let i = 0; i < totalBirds; i++) {
      const agent = agents[i]!;
      sampleTrajectory(agent, elapsedSec, seaY, wx, wz, pos);
      sampleTrajectory(agent, elapsedSec - dtSample, seaY, wx, wz, pPrev);
      sampleTrajectory(agent, elapsedSec + dtSample, seaY, wx, wz, pNext);

      prevVel.subVectors(pos, pPrev).divideScalar(dtSample);
      nextVel.subVectors(pNext, pos).divideScalar(dtSample);

      forward.addVectors(prevVel, nextVel).multiplyScalar(0.5);
      const speed = Math.max(0.001, forward.length());
      forward.divideScalar(speed);

      // Centripetal acceleration a_lat -> physical aerodynamic bank angle tan(phi) = a_lat / g_eff
      const ax = (nextVel.x - prevVel.x) / dtSample;
      const az = (nextVel.z - prevVel.z) / dtSample;
      // Right vector in horizontal plane = (-forward.z, 0, forward.x) when +X is starboard of +Z?
      // Wait: in right-handed Three.js, Up=(0,1,0) x Forward=(fx,0,fz) = (fz, 0, -fx) = Starboard (+X local when Forward=+Z)!
      const horizRightX = forward.z;
      const horizRightZ = -forward.x;
      const horizLen = Math.hypot(horizRightX, horizRightZ) || 1;
      const rx = horizRightX / horizLen;
      const rz = horizRightZ / horizLen;

      const latAccel = ax * rx + az * rz;
      const maxBank = agent.species === "pelican" ? 0.36 : 0.58;
      const bankAngle = Math.max(
        -maxBank,
        Math.min(maxBank, Math.atan2(latAccel, 7.5)),
      );

      // Banked local basis: Up tilts inward toward turn center!
      upVec
        .set(rx * Math.sin(bankAngle), Math.cos(bankAngle), rz * Math.sin(bankAngle))
        .normalize();
      rightVec.crossVectors(upVec, forward).normalize();
      upVec.crossVectors(forward, rightVec).normalize();

      // Intermittent flap-glide envelope:
      // Pelicans propagate flap bursts down the echelon with a 0.32s aerodynamic reaction lag!
      const lagSec =
        agent.species === "pelican" ? agent.echelonIndex * 0.32 : agent.phaseOffset;
      const cycleT =
        (((elapsedSec - lagSec) % agent.flapCycleSec) + agent.flapCycleSec) %
        agent.flapCycleSec;
      const normCycle = cycleT / agent.flapCycleSec;

      let flapEnv = 0;
      if (normCycle < agent.flapBurstRatio) {
        const uBurst = normCycle / agent.flapBurstRatio;
        // Smooth raised-cosine ramp into and out of the wingbeat burst so glides lock smoothly!
        flapEnv = Math.sin(uBurst * Math.PI);
        flapEnv = Math.min(1, flapEnv * 1.35);
      }

      const flapPhase = (elapsedSec - lagSec) * agent.flapFreqHz * Math.PI * 2;
      // Scale smoothly to 0 as twilight deepens into roosting hour
      const duskRoostScale = Math.min(1, activity * 1.25) * agent.scale;
      // Retreat smoothly toward distant sea stacks as dusk falls
      if (activity < 0.85) {
        const retreat = (0.85 - activity) * 140;
        pos.z -= retreat;
      }

      pos.y += separation[i]!;
      basisMat.makeBasis(rightVec, upVec, forward);
      basisMat.setPosition(pos);
      scaleVec.set(duskRoostScale, duskRoostScale, duskRoostScale);
      mat4.copy(basisMat).scale(scaleVec);
      instanced.setMatrixAt(i, mat4);

      const base = i * 4;
      stateArray[base] = flapPhase;
      stateArray[base + 1] = flapEnv;
      stateArray[base + 2] = agent.species === "pelican" ? 1 : 0;
      stateArray[base + 3] = agent.tintSeed;
    }

    instanced.instanceMatrix.needsUpdate = true;
    stateAttr.needsUpdate = true;
  };

  const dispose = (): void => {
    geometry.dispose();
    material.dispose();
  };

  return {
    group,
    update,
    dispose,
  };
}
