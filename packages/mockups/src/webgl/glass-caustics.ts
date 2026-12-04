import * as THREE from "three";

export interface GlassWithCaustics {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

export interface OakDeskTextures {
  readonly map: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly dispose: () => void;
}

// Tumbler proportions inspired by Aureliengmz/glasslight
const R0 = 0.26;
const R1 = 0.32;
const H_GLASS = 0.78;
const WALL_T = 0.022;
const BASE_T = 0.115;
const H_WATER = 0.59;

function radiusAtHeight(y: number): number {
  const t = Math.max(0, Math.min(1, y / H_GLASS));
  return R0 + (R1 - R0) * t;
}

function createTumblerGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];

  // Outer bottom center -> flat foot -> subtle chamfer
  pts.push(new THREE.Vector2(0.0001, 0.001));
  pts.push(new THREE.Vector2(R0 - 0.032, 0.001));
  pts.push(new THREE.Vector2(R0 - 0.012, 0.007));
  pts.push(new THREE.Vector2(R0 - 0.002, 0.022));

  // Tapered outer wall up to rim
  const wallSteps = 12;
  for (let i = 1; i <= wallSteps; i++) {
    const y = 0.022 + ((H_GLASS - 0.014 - 0.022) * i) / wallSteps;
    pts.push(new THREE.Vector2(radiusAtHeight(y), y));
  }

  // Smooth rounded drinking lip
  const rimOuter = R1;
  const rimInner = R1 - WALL_T;
  const rimMid = (rimOuter + rimInner) * 0.5;
  const lipR = WALL_T * 0.5;
  const lipCenterY = H_GLASS - lipR;
  for (let i = 0; i <= 8; i++) {
    const a = (Math.PI * i) / 8;
    const r = rimMid + Math.cos(a) * lipR;
    const y = lipCenterY + Math.sin(a) * lipR;
    pts.push(new THREE.Vector2(r, y));
  }

  // Inner tapered wall down toward thick solid glass base
  for (let i = wallSteps - 1; i >= 1; i--) {
    const y = BASE_T + 0.03 + ((H_GLASS - 0.014 - (BASE_T + 0.03)) * i) / wallSteps;
    pts.push(new THREE.Vector2(radiusAtHeight(y) - WALL_T, y));
  }

  // Smooth concave inner floor fillet above thick glass base
  const innerFloorR = radiusAtHeight(BASE_T) - WALL_T;
  pts.push(new THREE.Vector2(innerFloorR, BASE_T + 0.028));
  pts.push(new THREE.Vector2(innerFloorR - 0.012, BASE_T + 0.01));
  pts.push(new THREE.Vector2(innerFloorR - 0.034, BASE_T + 0.002));
  pts.push(new THREE.Vector2(0.0001, BASE_T));

  const geo = new THREE.LatheGeometry(pts, 64);
  geo.computeVertexNormals();
  return geo;
}

function createWaterSideGeometry(): THREE.LatheGeometry {
  const inset = 0.0045;
  const yBot = BASE_T + 0.004;
  const yTop = H_WATER;
  const rBot = radiusAtHeight(yBot) - WALL_T - inset;
  const rTop = radiusAtHeight(yTop) - WALL_T - inset;

  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0001, yBot),
    new THREE.Vector2(rBot - 0.018, yBot),
    new THREE.Vector2(rBot, yBot + 0.012),
    new THREE.Vector2(rTop, yTop),
  ];

  const geo = new THREE.LatheGeometry(pts, 56);
  geo.computeVertexNormals();
  return geo;
}

interface WaterSurfaceMesh {
  readonly mesh: THREE.Mesh;
  readonly geometry: THREE.BufferGeometry;
  readonly update: (elapsedSec: number) => void;
}

function createAnimatedWaterSurface(
  material: THREE.Material,
): WaterSurfaceMesh {
  const radialRings = 20;
  const angularSegs = 56;
  const maxR = radiusAtHeight(H_WATER) - WALL_T - 0.004;

  const vertexCount = 1 + radialRings * (angularSegs + 1);
  const positions = new Float32Array(vertexCount * 3);
  const baseRadii = new Float32Array(vertexCount);
  const baseAngles = new Float32Array(vertexCount);

  // Center vertex
  positions[0] = 0;
  positions[1] = H_WATER;
  positions[2] = 0;
  baseRadii[0] = 0;
  baseAngles[0] = 0;

  let idx = 1;
  for (let ring = 1; ring <= radialRings; ring++) {
    const frac = ring / radialRings;
    const r = maxR * frac;
    // Capillary meniscus curving gently upward near the glass wall
    const meniscus = Math.pow(frac, 5.0) * 0.013;
    for (let seg = 0; seg <= angularSegs; seg++) {
      const theta = (seg / angularSegs) * Math.PI * 2;
      positions[idx * 3] = Math.cos(theta) * r;
      positions[idx * 3 + 1] = H_WATER + meniscus;
      positions[idx * 3 + 2] = Math.sin(theta) * r;
      baseRadii[idx] = frac;
      baseAngles[idx] = theta;
      idx++;
    }
  }

  const indices: number[] = [];
  // Center fan
  for (let seg = 0; seg < angularSegs; seg++) {
    indices.push(0, 1 + seg + 1, 1 + seg);
  }
  // Concentric rings
  const ringStride = angularSegs + 1;
  for (let ring = 1; ring < radialRings; ring++) {
    const rowA = 1 + (ring - 1) * ringStride;
    const rowB = 1 + ring * ringStride;
    for (let seg = 0; seg < angularSegs; seg++) {
      const a = rowA + seg;
      const b = rowA + seg + 1;
      const c = rowB + seg;
      const d = rowB + seg + 1;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geometry = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", posAttr);
  geometry.setIndex(indices);
  geometry.computeVertexNormals();

  const mesh = new THREE.Mesh(geometry, material);

  const update = (elapsedSec: number): void => {
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < vertexCount; i++) {
      const frac = baseRadii[i] ?? 0;
      const theta = baseAngles[i] ?? 0;
      const meniscus = Math.pow(frac, 5.0) * 0.013;
      const damp = 1.0 - frac * 0.55;
      const x = Math.cos(theta) * frac;
      const z = Math.sin(theta) * frac;

      const wave =
        Math.sin(frac * 9.5 - elapsedSec * 2.15) * 0.0022 +
        Math.sin(x * 7.2 + z * 5.4 + elapsedSec * 1.65) * 0.0017 +
        Math.cos(x * 5.8 - z * 8.1 - elapsedSec * 1.35) * 0.0012;

      arr[i * 3 + 1] = H_WATER + meniscus + wave * damp;
    }
    posAttr.needsUpdate = true;
    geometry.computeVertexNormals();
  };

  return { mesh, geometry, update };
}

const CAUSTIC_VERTEX_SHADER = /* glsl */ `
  varying vec3 vLocalPos;
  void main() {
    vLocalPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Soft elliptical glass shadow + contact AO where sunlight is diverted away
const SHADOW_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uR0;
  uniform float uR1;
  uniform float uHeight;
  varying vec3 vLocalPos;

  void main() {
    vec2 p = vLocalPos.xz;
    vec2 sunHoriz = -uSunDir.xz;
    float horizLen = max(length(sunHoriz), 0.0001);
    vec2 sunFwd = sunHoriz / horizLen;
    vec2 sunRight = vec2(-sunFwd.y, sunFwd.x);

    float u = dot(p, sunFwd);
    float v = dot(p, sunRight);

    // Shadow elongation factor from sun elevation
    float sunY = max(uSunDir.y, 0.25);
    float projLen = (horizLen / sunY) * uHeight;

    // Soft elliptical shadow body where rays are refracted away
    float bodyCenterU = projLen * 0.44;
    float bodySemiU = projLen * 0.56 + uR0 * 0.85;
    float bodySemiV = uR1 * 1.08;
    vec2 qBody = vec2((u - bodyCenterU) / bodySemiU, v / bodySemiV);
    float bodyDist = length(qBody);
    float bodyShadow = smoothstep(1.12, 0.22, bodyDist) * 0.34;

    // Carve out the interior slightly where focused caustic light passes through
    float focalHole = smoothstep(0.55, 0.0, length(vec2((u - projLen * 0.48) / (projLen * 0.38), v / (uR0 * 0.62))));
    bodyShadow *= (1.0 - focalHole * 0.55);

    // Tight soft contact shadow right under the thick glass foot
    float baseDist = length(p) / uR0;
    float contactShadow = smoothstep(1.24, 0.72, baseDist) * 0.28;
    float rimRing = smoothstep(0.24, 0.0, abs(baseDist - 0.98)) * 0.14;

    float alpha = clamp(bodyShadow + contactShadow + rimRing, 0.0, 0.46);
    if (alpha < 0.003) discard;

    // Warm dark oak shadow tint (never cold muddy black)
    vec3 shadowColor = vec3(0.16, 0.11, 0.07);
    gl_FragColor = vec4(shadowColor, alpha);
  }
`;

// Real-time GPU-traced RGB-dispersive caustics shader (inspired by Aureliengmz/glasslight)
const CAUSTICS_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uSunDir;
  uniform float uTime;
  uniform float uR0;
  uniform float uR1;
  uniform float uHeight;
  uniform float uWaterHeight;
  varying vec3 vLocalPos;

  // Multi-frequency water surface wave caustic interference net
  float causticNet(vec2 uv, float t) {
    vec2 p = uv * 6.4;
    float v1 = sin(p.x * 1.35 + t * 1.15 + cos(p.y * 1.1 - t * 0.85));
    float v2 = sin(p.y * 1.55 - t * 0.95 + cos(p.x * 1.25 + t * 0.75));
    float v3 = sin((p.x + p.y) * 1.05 + t * 0.82);
    float v4 = cos((p.x - p.y) * 1.30 - t * 1.08);
    float sum = (v1 + v2 + v3 * 0.8 + v4 * 0.7) * 0.28;

    // Sharp bright ridges where wave slope converges (1 / |det(J)|)
    float ridgeA = 1.0 - abs(sum);
    float ridgeB = 1.0 - abs(sin(p.x * 2.1 - p.y * 1.7 + t * 1.35 + v1 * 0.65));
    float sharp = pow(clamp(ridgeA, 0.0, 1.0), 4.2) * 0.78
                + pow(clamp(ridgeB, 0.0, 1.0), 5.0) * 0.48;
    return sharp;
  }

  // Evaluate caustic irradiance at (u, v) for a single wavelength refractive index
  float evalChannelCaustic(float u, float v, float projLen, float ior, float t) {
    // Chromatic focal shift: higher IOR bends rays more sharply (closer focus)
    float dispersionOffset = (ior - 1.333) * 13.5;
    float uDisp = u + dispersionOffset * (0.35 + 0.45 * max(u, 0.0));
    float vDisp = v * (1.0 + (ior - 1.333) * 5.2);

    // 1. Intense focal caustic spot near the foot of the glass (cylindrical lens focus)
    float focusU = uR0 * 1.15 + projLen * 0.24 - dispersionOffset * 0.65;
    vec2 focalCoord = vec2((uDisp - focusU) / (uR0 * 0.88), vDisp / (uR0 * 0.46));
    float focalDist = length(focalCoord);
    float focalCore = exp(-focalDist * focalDist * 2.45) * 1.05;

    // 2. Curved caustic cusp / fan envelope extending downstream along sunDir
    float uNorm = (uDisp - uR0 * 0.32) / max(projLen * 1.32, 0.45);
    float inFan = smoothstep(-0.08, 0.14, uNorm) * smoothstep(1.22, 0.18, uNorm);

    // Fan widens along u with gentle trumpet curve from tapered tumbler walls
    float halfWidth = uR0 * (0.36 + 0.92 * pow(max(uNorm, 0.0), 0.78));
    float absV = abs(vDisp);
    float vNorm = absV / max(halfWidth, 0.02);

    // Soft distance-based penumbra falloff (sun angular diameter ~0.53 deg)
    float penumbra = 0.10 + 0.26 * max(uNorm, 0.0);

    // Twin bright caustic fold arcs along the fan boundary (Jacobian singularity)
    float rimDelta = abs(vNorm - 0.86);
    float rimArc = exp(-(rimDelta * rimDelta) / (penumbra * penumbra * 0.52)) * inFan;

    // Secondary inner refractive cusp arc from thick glass wall + water boundary
    float innerRimDelta = abs(vNorm - 0.42);
    float innerArc = exp(-(innerRimDelta * innerRimDelta) / (penumbra * penumbra * 0.85))
                   * smoothstep(0.05, 0.25, uNorm)
                   * smoothstep(0.95, 0.30, uNorm) * 0.55;

    // 3. Shimmering animated water-wave caustic filaments inside the fan
    float fanMask = smoothstep(1.12, 0.35, vNorm) * inFan;
    vec2 waveCoord = vec2(
      uDisp * 1.45 - t * 0.04,
      vDisp * (1.85 / (0.65 + max(uNorm, 0.0) * 0.7))
    );
    // Subtle dispersion shift in filament phase for prismatic fringes
    waveCoord += vec2(dispersionOffset * 0.22, dispersionOffset * 0.14);
    float filaments = causticNet(waveCoord, t) * fanMask;

    // 4. Crisp crescent glint right at the glass base rim (total internal reflection)
    float rBase = length(vec2(uDisp, vDisp));
    float baseCrescent = exp(-pow((rBase - uR0 * 0.97) / 0.048, 2.0))
                       * smoothstep(-0.15, 0.65, uDisp / max(rBase, 0.001)) * 0.42;

    // Combine with soft distance attenuation
    float distAtten = exp(-max(uNorm, 0.0) * 0.95);
    float total = focalCore * (0.72 + 0.48 * filaments)
                + (rimArc * 0.85 + innerArc * 0.52 + filaments * 0.92) * distAtten
                + baseCrescent;

    return total;
  }

  void main() {
    vec2 p = vLocalPos.xz;
    vec2 sunHoriz = -uSunDir.xz;
    float horizLen = max(length(sunHoriz), 0.0001);
    vec2 sunFwd = sunHoriz / horizLen;
    vec2 sunRight = vec2(-sunFwd.y, sunFwd.x);

    float u = dot(p, sunFwd);
    float v = dot(p, sunRight);

    float sunY = max(uSunDir.y, 0.25);
    float projLen = (horizLen / sunY) * uWaterHeight * 1.45;

    // Separate R, G, B refractive indices for authentic chromatic dispersion
    float cR = evalChannelCaustic(u, v, projLen, 1.322, uTime);
    float cG = evalChannelCaustic(u, v, projLen, 1.333, uTime);
    float cB = evalChannelCaustic(u, v, projLen, 1.346, uTime);

    vec3 dispersed = vec3(cR, cG, cB);

    // Warm late-afternoon sunlight spectrum with golden core & cyan-fringed dispersion
    vec3 sunTint = vec3(1.12, 0.91, 0.68);
    vec3 color = dispersed * sunTint * 0.86;

    // Soft circular outer fade so quad edges are never visible even for low afternoon sun
    float edgeFade = smoothstep(2.45, 1.25, length(p - sunFwd * (projLen * 0.48)));
    color *= edgeFade;

    float lum = max(color.r, max(color.g, color.b));
    if (lum < 0.004) discard;

    gl_FragColor = vec4(color, 1.0);
  }
`;

export function buildGlassWithCaustics(
  sunDir: THREE.Vector3,
): GlassWithCaustics {
  const group = new THREE.Group();
  group.name = "SunlitWaterGlass";

  const normSun = sunDir.clone().normalize();

  // 1. Thick Solid Glass Base Disc (refractive heavy glass puck at bottom)
  const baseDiscBotR = R0 - 0.014;
  const baseDiscTopR = radiusAtHeight(BASE_T) - WALL_T + 0.004;
  const baseDiscGeo = new THREE.CylinderGeometry(
    baseDiscTopR,
    baseDiscBotR,
    BASE_T * 0.86,
    48,
  );
  const baseDiscMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#d9ecee"),
    transparent: true,
    opacity: 0.42,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.45,
    depthWrite: false,
  });
  const baseDiscMesh = new THREE.Mesh(baseDiscGeo, baseDiscMat);
  baseDiscMesh.position.y = BASE_T * 0.45;
  baseDiscMesh.renderOrder = 1;
  group.add(baseDiscMesh);

  // 2. Clearly Visible Refractive Water Volume + Animated Rippling Surface + Meniscus Ring
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#b8d6dc"),
    roughness: 0.06,
    metalness: 0.05,
    transparent: true,
    opacity: 0.58,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.25,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const waterSideGeo = createWaterSideGeometry();
  const waterSideMesh = new THREE.Mesh(waterSideGeo, waterMat);
  waterSideMesh.renderOrder = 1;
  group.add(waterSideMesh);

  const waterSurfaceMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#cbe3e8"),
    roughness: 0.04,
    metalness: 0.06,
    transparent: true,
    opacity: 0.62,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.4,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const waterSurface = createAnimatedWaterSurface(waterSurfaceMat);
  waterSurface.mesh.renderOrder = 1;
  group.add(waterSurface.mesh);

  // Bright, unmistakable curved capillary meniscus ring right at the waterline
  const meniscusR = radiusAtHeight(H_WATER) - WALL_T - 0.0055;
  const meniscusGeo = new THREE.TorusGeometry(meniscusR, 0.0085, 16, 64);
  meniscusGeo.rotateX(Math.PI / 2);
  const meniscusMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#eef7f8"),
    emissive: new THREE.Color("#dff1f4"),
    emissiveIntensity: 0.24,
    roughness: 0.05,
    metalness: 0.1,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    transparent: true,
    opacity: 0.85,
    envMapIntensity: 1.5,
    depthWrite: false,
  });
  const meniscusMesh = new THREE.Mesh(meniscusGeo, meniscusMat);
  meniscusMesh.position.y = H_WATER + 0.008;
  meniscusMesh.renderOrder = 2;
  group.add(meniscusMesh);

  // 3. Outer Tapered Tumbler Glass Shell (transparent physical glass — never hides water)
  const glassGeo = createTumblerGeometry();
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#f4fafb"),
    transparent: true,
    opacity: 0.22,
    roughness: 0.04,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.4,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const glassMesh = new THREE.Mesh(glassGeo, glassMat);
  glassMesh.castShadow = false; // Optical shadow + caustics handled by shaders below
  glassMesh.receiveShadow = true;
  glassMesh.renderOrder = 2;
  group.add(glassMesh);

  // Crisp sunlit glass rim highlight at the top drinking lip
  const rimR = R1 - WALL_T * 0.5;
  const rimGeo = new THREE.TorusGeometry(rimR, WALL_T * 0.45, 16, 64);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color("#ffffff"),
    emissive: new THREE.Color("#f0f7f8"),
    emissiveIntensity: 0.16,
    transparent: true,
    opacity: 0.52,
    roughness: 0.03,
    metalness: 0.14,
    clearcoat: 1.0,
    clearcoatRoughness: 0.02,
    envMapIntensity: 1.6,
    depthWrite: false,
  });
  const rimMesh = new THREE.Mesh(rimGeo, rimMat);
  rimMesh.position.y = H_GLASS - WALL_T * 0.5;
  rimMesh.renderOrder = 3;
  group.add(rimMesh);

  // 4. Soft Elliptical Glass Shadow Plane (flush on desk, sized for low afternoon sun)
  const causticPlaneGeo = new THREE.PlaneGeometry(6.2, 6.2);
  causticPlaneGeo.rotateX(-Math.PI / 2);

  const shadowMat = new THREE.ShaderMaterial({
    vertexShader: CAUSTIC_VERTEX_SHADER,
    fragmentShader: SHADOW_FRAGMENT_SHADER,
    uniforms: {
      uSunDir: { value: normSun.clone() },
      uR0: { value: R0 },
      uR1: { value: R1 },
      uHeight: { value: H_GLASS },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const shadowMesh = new THREE.Mesh(causticPlaneGeo, shadowMat);
  shadowMesh.position.y = 0.0022;
  shadowMesh.renderOrder = 0;
  group.add(shadowMesh);

  // 5. Real-Time Dispersive Caustics Plane (additive sunlight projection)
  const causticsMat = new THREE.ShaderMaterial({
    vertexShader: CAUSTIC_VERTEX_SHADER,
    fragmentShader: CAUSTICS_FRAGMENT_SHADER,
    uniforms: {
      uSunDir: { value: normSun.clone() },
      uTime: { value: 0 },
      uR0: { value: R0 },
      uR1: { value: R1 },
      uHeight: { value: H_GLASS },
      uWaterHeight: { value: H_WATER },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const causticsMesh = new THREE.Mesh(causticPlaneGeo, causticsMat);
  causticsMesh.position.y = 0.0032;
  causticsMesh.renderOrder = 0;
  group.add(causticsMesh);

  const update = (elapsedSec: number): void => {
    const timeUniform = causticsMat.uniforms["uTime"];
    if (timeUniform) {
      timeUniform.value = elapsedSec;
    }
    waterSurface.update(elapsedSec);
  };

  const dispose = (): void => {
    baseDiscGeo.dispose();
    baseDiscMat.dispose();
    glassGeo.dispose();
    glassMat.dispose();
    rimGeo.dispose();
    rimMat.dispose();
    meniscusGeo.dispose();
    meniscusMat.dispose();
    waterSideGeo.dispose();
    waterSurface.geometry.dispose();
    waterMat.dispose();
    waterSurfaceMat.dispose();
    causticPlaneGeo.dispose();
    shadowMat.dispose();
    causticsMat.dispose();
  };

  return {
    group,
    update,
    dispose,
  };
}

// Deterministic pseudo-random hash for procedural oak wood grain
function hash2(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function valueNoise2(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);

  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);

  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm2(x: number, y: number): number {
  let v = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < 4; i++) {
    v += amp * valueNoise2(x * freq, y * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return v;
}

interface KnotDef {
  readonly u: number;
  readonly v: number;
  readonly r: number;
}

const OAK_KNOTS: readonly KnotDef[] = [
  { u: 0.27, v: 0.19, r: 0.042 },
  { u: 0.74, v: 0.54, r: 0.036 },
  { u: 0.42, v: 0.84, r: 0.032 },
];

export function createOakDeskTexture(): OakDeskTextures {
  const SIZE = 1024;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = SIZE;
  colorCanvas.height = SIZE;
  const colorCtx = colorCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = SIZE;
  roughCanvas.height = SIZE;
  const roughCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = SIZE;
  bumpCanvas.height = SIZE;
  const bumpCtx = bumpCanvas.getContext("2d");

  if (colorCtx && roughCtx && bumpCtx) {
    const colorImg = colorCtx.createImageData(SIZE, SIZE);
    const roughImg = roughCtx.createImageData(SIZE, SIZE);
    const bumpImg = bumpCtx.createImageData(SIZE, SIZE);

    const cData = colorImg.data;
    const rData = roughImg.data;
    const bData = bumpImg.data;

    const plankCount = 6;
    const plankOffsets = [0.0, 1.7, 3.1, 0.8, 2.4, 4.2];
    const plankTones = [1.02, 0.96, 1.04, 0.98, 1.01, 0.95];

    for (let y = 0; y < SIZE; y++) {
      const v = y / SIZE;
      const plankPos = v * plankCount;
      const plankIdx = Math.min(plankCount - 1, Math.floor(plankPos));
      const plankFrac = plankPos - plankIdx;
      const pOffset = plankOffsets[plankIdx] ?? 0;
      const pTone = plankTones[plankIdx] ?? 1;

      // Delicate plank seam groove
      const edgeDist = Math.min(plankFrac, 1 - plankFrac);
      const seamFactor = edgeDist < 0.012 ? edgeDist / 0.012 : 1.0;

      for (let x = 0; x < SIZE; x++) {
        const u = x / SIZE;

        // Subtle grain deflection around natural knots
        let knotDark = 0;
        let warpV = 0;
        for (const k of OAK_KNOTS) {
          const du = u - k.u;
          const dv = (v - k.v) * 2.6;
          const dist = Math.sqrt(du * du + dv * dv);
          if (dist < k.r * 3.2) {
            const influence = Math.exp(-(dist * dist) / (k.r * k.r * 2.2));
            warpV += (dv >= 0 ? 1 : -1) * influence * 0.045;
            if (dist < k.r) {
              knotDark = Math.max(knotDark, (1 - dist / k.r) * 0.32);
            }
          }
        }

        // Anisotropic flowing oak growth rings
        const nLow = fbm2(u * 2.4 + pOffset, (v + warpV) * 14.0 + pOffset);
        const nFine = valueNoise2(u * 18.0 + pOffset, v * 150.0);
        const ringCoord = (v + warpV) * 44.0 + nLow * 6.5 + Math.sin(u * Math.PI * 2 + pOffset) * 0.8;
        const ringWave = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI);
        const ringSharp = Math.pow(ringWave, 1.65);

        // Fine oak open-grain pores & medullary flecks
        const poreNoise = valueNoise2(u * 90.0 + pOffset * 3.0, v * 320.0);
        const pore = poreNoise > 0.78 ? (poreNoise - 0.78) * 2.2 : 0;
        const fleck = valueNoise2(u * 14.0, v * 28.0 + pOffset) > 0.72 ? 0.045 : 0;

        // Warm honey / sunlit natural European oak palette
        const grainMix = ringSharp * 0.72 + nFine * 0.28;
        let r = (182 + grainMix * 44 + fleck * 28 - pore * 38) * pTone;
        let g = (141 + grainMix * 38 + fleck * 22 - pore * 34) * pTone;
        let b = (98 + grainMix * 28 + fleck * 14 - pore * 26) * pTone;

        // Apply knot & plank seam shading
        const shade = (1 - knotDark) * (0.68 + 0.32 * seamFactor);
        r = Math.max(0, Math.min(255, Math.round(r * shade)));
        g = Math.max(0, Math.min(255, Math.round(g * shade)));
        b = Math.max(0, Math.min(255, Math.round(b * shade)));

        // Roughness: satin-varnished oak (smoother on flat grain, rougher in pores/seams)
        const roughVal = Math.max(
          95,
          Math.min(
            235,
            Math.round(
              (0.46 + (1 - ringSharp) * 0.14 + pore * 0.24 + (1 - seamFactor) * 0.22) *
                255,
            ),
          ),
        );

        // Bump height: pores & seams recessed
        const bumpVal = Math.max(
          0,
          Math.min(
            255,
            Math.round(
              (0.55 + ringSharp * 0.22 - pore * 0.35 - (1 - seamFactor) * 0.42) *
                255,
            ),
          ),
        );

        const pIdx = (y * SIZE + x) * 4;
        cData[pIdx] = r;
        cData[pIdx + 1] = g;
        cData[pIdx + 2] = b;
        cData[pIdx + 3] = 255;

        rData[pIdx] = roughVal;
        rData[pIdx + 1] = roughVal;
        rData[pIdx + 2] = roughVal;
        rData[pIdx + 3] = 255;

        bData[pIdx] = bumpVal;
        bData[pIdx + 1] = bumpVal;
        bData[pIdx + 2] = bumpVal;
        bData[pIdx + 3] = 255;
      }
    }

    colorCtx.putImageData(colorImg, 0, 0);
    roughCtx.putImageData(roughImg, 0, 0);
    bumpCtx.putImageData(bumpImg, 0, 0);
  }

  const configure = (
    canvas: HTMLCanvasElement,
    colorSpace: THREE.ColorSpace,
  ): THREE.CanvasTexture => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = colorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3.2, 2.6);
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };

  const map = configure(colorCanvas, THREE.SRGBColorSpace);
  const roughnessMap = configure(roughCanvas, THREE.NoColorSpace);
  const bumpMap = configure(bumpCanvas, THREE.NoColorSpace);

  return {
    map,
    roughnessMap,
    bumpMap,
    dispose: () => {
      map.dispose();
      roughnessMap.dispose();
      bumpMap.dispose();
    },
  };
}
