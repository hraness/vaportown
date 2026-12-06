import * as THREE from "three";
import type { SeascapeState } from "./seascape-sim.js";

export interface GlassWithCaustics {
  readonly group: THREE.Group;
  readonly causticTexture: THREE.Texture;
  readonly update: (
    renderer: THREE.WebGLRenderer,
    elapsedSec: number,
    sunTransmission?: number,
    seascape?: SeascapeState,
  ) => void;
  readonly dispose: () => void;
}

export interface OakDeskTextures {
  readonly map: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly dispose: () => void;
}

// Unit mapping: 1 Three.js unit = 10 cm (internal shader math stays in cm for 1:1 optical fidelity)
const CM_PER_UNIT = 10.0;
const UNIT_PER_CM = 1.0 / CM_PER_UNIT;

// Tumbler dimensions in cm (matching Aureliengmz/glasslight)
const R0_CM = 2.75; // 0.275 Three.js units
const R1_CM = 3.3; // 0.330 Three.js units
const H_CM = 8.4; // 0.840 Three.js units
const WALL_T_CM = 0.2; // 0.020 Three.js units
const BASE_T_CM = 1.15; // 0.115 Three.js units
const WATER_H_CM = 5.6; // 0.560 Three.js units

// Quality-tier adaptive photon & caustic render-target budgets are configured in buildGlassWithCaustics()

// Shared GLSL 300 es optical physics core (ported from Aureliengmz/glasslight, MIT)
const GLSL_COMMON = /* glsl */ `
uniform vec4 uG;    // (R0, R1, H, T) in cm
uniform vec4 uG2;   // (B, W, 0, 0) in cm
uniform vec2 uTilt; // gentle water surface slosh tilt
uniform float uProc;
uniform float uTime;
uniform vec3 uL;    // unit vector toward sun
uniform float uWavy;
uniform float uRot;
uniform int uPhot;

float gDrop = 0.0;

#define M_AIR 0
#define M_GLASS 1
#define M_WATER 2
#define M_CAV 3
#define TEPS 1e-4

float slopeB() { return (uG.y - uG.x) / uG.z; }
float rOut(float y) { return uG.x + slopeB() * y; }
float rIn(float y) { return rOut(y) - uG.w; }

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

// Animated procedural water surface height + gradient + curved capillary meniscus
vec3 waterS(vec2 xz) {
  float h = dot(uTilt, xz);
  vec2 g = uTilt;
  if (uProc > 0.0) {
    float a = uProc;
    float t = uTime;
    float p1 = xz.x * 3.1 + t * 2.15;
    float p2 = xz.y * 2.7 - t * 1.80;
    float p3 = (xz.x + xz.y) * 2.2 + t * 2.65;
    float p4 = (xz.x - xz.y) * 2.9 - t * 2.25;
    h += a * (sin(p1) + sin(p2) + 0.85 * sin(p3) + 0.55 * sin(p4));
    g += a * vec2(
      3.1 * cos(p1) + 0.85 * 2.2 * cos(p3) + 0.55 * 2.9 * cos(p4),
      2.7 * cos(p2) + 0.85 * 2.2 * cos(p3) - 0.55 * 2.9 * cos(p4)
    );
  }
  float rho = length(xz);
  float ri = rIn(uG2.y);
  float e = exp(-max(ri - rho, 0.0) / 0.085);
  h += 0.07 * e;
  g += xz / max(rho, 1e-3) * (0.07 / 0.085) * e;
  return vec3(uG2.y + h, g);
}

// Cone x^2 + z^2 = (a + b*y)^2; accept root whose outward gradient satisfies sgn * dot(d, n) > 0
float hitCone(vec3 o, vec3 d, float a, float b, float y0, float y1, float sgn) {
  float ra = a + b * o.y;
  float A = d.x * d.x + d.z * d.z - b * b * d.y * d.y;
  float Bq = o.x * d.x + o.z * d.z - ra * b * d.y;
  float C = o.x * o.x + o.z * o.z - ra * ra;
  float disc = Bq * Bq - A * C;
  if (disc < 0.0 || abs(A) < 1e-9) return 1e9;
  float s = sqrt(disc);
  float t1 = (-Bq - s) / A;
  float t2 = (-Bq + s) / A;
  if (t1 > t2) { float tt = t1; t1 = t2; t2 = tt; }
  vec3 p = o + d * t1;
  float r = a + b * p.y;
  if (t1 > TEPS && p.y >= y0 && p.y <= y1 && r > 0.0 && sgn * dot(d, vec3(p.x, -r * b, p.z)) > 0.0) return t1;
  p = o + d * t2;
  r = a + b * p.y;
  if (t2 > TEPS && p.y >= y0 && p.y <= y1 && r > 0.0 && sgn * dot(d, vec3(p.x, -r * b, p.z)) > 0.0) return t2;
  return 1e9;
}

float hitWater(vec3 o, vec3 d) {
  if (abs(d.y) < 1e-4) return 1e9;
  float t = (uG2.y - o.y) / d.y;
  for (int i = 0; i < 3; i++) {
    vec3 p = o + d * t;
    t = (waterS(p.xz).x - o.y) / d.y;
  }
  if (t < TEPS) return 1e9;
  vec3 p = o + d * t;
  if (length(p.xz) > rIn(p.y) || p.y < uG2.x) return 1e9;
  return t;
}

// Next intersection event: 0 none, 1 outer cone, 2 inner cone, 3 table plane, 4 cavity floor, 5 rim plane, 6 water
int nextEvent(vec3 o, vec3 d, int m, out float tb) {
  float H = uG.z;
  float B = uG2.x;
  float b = slopeB();
  float ai = uG.x - uG.w;
  tb = 1e9;
  int sid = 0;
  float t;
  if (m == M_AIR) {
    t = hitCone(o, d, uG.x, b, 0.0, H, -1.0);
    if (t < tb) { tb = t; sid = 1; }
    if (d.y < 0.0) {
      t = (H - o.y) / d.y;
      if (t > TEPS && t < tb) {
        vec3 p = o + d * t;
        if (length(p.xz) < rOut(H)) { tb = t; sid = 5; }
      }
      t = -o.y / d.y;
      if (t > TEPS && t < tb) { tb = t; sid = 3; }
    }
  } else if (m == M_GLASS) {
    t = hitCone(o, d, uG.x, b, 0.0, H, 1.0);
    if (t < tb) { tb = t; sid = 1; }
    t = hitCone(o, d, ai, b, B, H, -1.0);
    if (t < tb) { tb = t; sid = 2; }
    if (d.y < 0.0) {
      t = -o.y / d.y;
      if (t > TEPS && t < tb) { tb = t; sid = 3; }
    } else if (d.y > 0.0) {
      t = (B - o.y) / d.y;
      if (t > TEPS && t < tb) {
        vec3 p = o + d * t;
        if (length(p.xz) < rIn(B)) { tb = t; sid = 4; }
      }
      t = (H - o.y) / d.y;
      if (t > TEPS && t < tb) { tb = t; sid = 5; }
    }
  } else {
    t = hitCone(o, d, ai, b, B, H, 1.0);
    if (t < tb) { tb = t; sid = 2; }
    t = hitWater(o, d);
    if (t < tb) { tb = t; sid = 6; }
    if (m == M_WATER && d.y < 0.0) {
      t = (B - o.y) / d.y;
      if (t > TEPS && t < tb) { tb = t; sid = 4; }
    }
    if (m == M_CAV && d.y > 0.0) {
      t = (H - o.y) / d.y;
      if (t > TEPS && t < tb) { tb = t; sid = 5; }
    }
  }
  return sid;
}

// Micro-condensation droplets on the inner glass wall above the waterline
vec3 dropletNormal(vec3 p, vec3 nOut, float wy) {
  float yl = p.y - wy;
  if (yl < 0.15 || p.y > uG.z - 0.35) return nOut;
  float ang = atan(p.x, p.z) + uRot;
  ang = mod(ang + 3.14159265, 6.2831853) - 3.14159265;
  const float NC = 40.0;
  vec2 q = vec2((ang / 6.2831853 + 0.5) * NC, p.y / 0.5);
  vec2 c = floor(q);
  vec2 f = fract(q);
  vec2 best = vec2(0.0);
  float hit = 0.0;
  float dens = smoothstep(0.15, 0.6, yl) * (1.0 - smoothstep(uG.z - 1.4, uG.z - 0.35, p.y) * 0.7);
  for (int j = -1; j <= 1; j++) {
    for (int i = -1; i <= 1; i++) {
      vec2 cc = c + vec2(float(i), float(j));
      vec2 key = vec2(mod(cc.x, NC), cc.y);
      vec2 h = hash22(key);
      vec2 h2 = hash22(key + 17.31);
      if (h2.x > 0.82 * dens) continue;
      vec2 cp = vec2(float(i), float(j)) + 0.2 + 0.6 * h;
      float r = mix(0.12, 0.5, h2.y * h2.y);
      vec2 dv = f - cp;
      float dd = length(dv);
      if (dd < r) {
        best = dv / r;
        hit = 1.0;
      }
    }
  }
  if (hit < 0.5) return nOut;
  if (uPhot == 1) { gDrop = 1.0; return nOut; }
  vec3 t1 = normalize(vec3(p.z, 0.0, -p.x));
  vec3 nc = normalize(-nOut + (best.x * t1 + best.y * vec3(0.0, 1.0, 0.0)) * 0.9 * smoothstep(0.0, 1.0, 1.0 - dot(best, best) * 0.3));
  return -nc;
}

// Pressed-glass wall waviness: curves and splits caustic filaments organically
vec3 wavy(vec3 p, vec3 n, float ph) {
  float a = atan(p.x, p.z) + uRot;
  float y = p.y;
  float lo = 0.026 * sin(5.0 * a + 0.55 * y + 1.3 + ph)
           + 0.020 * sin(8.0 * a - 0.85 * y + 4.1 + ph * 2.0)
           + 0.012 * sin(13.0 * a + 1.35 * y + 2.2 - ph);
  float env = 0.55 + 0.45 * sin(4.0 * a + 0.9 * y + 0.4 + ph) * sin(7.0 * a - 0.6 * y + 2.0);
  float hi = 0.0105 * sin(19.0 * a + 0.7 * y + 0.6 + ph)
           + 0.0090 * sin(31.0 * a - 1.1 * y + 3.3 - ph)
           + 0.0070 * sin(47.0 * a + 1.6 * y + 5.0 + ph * 2.0)
           + 0.0045 * sin(67.0 * a - 2.2 * y + 1.1)
           + 0.0030 * sin(89.0 * a + 2.9 * y + 4.2);
  float d = lo + hi * env * 1.25;
  float dv = 0.016 * sin(3.0 * a + 1.7 * y + ph)
           + 0.011 * sin(7.0 * a - 2.6 * y + 1.0)
           + 0.006 * sin(12.0 * a + 3.4 * y + 2.0);
  float above = smoothstep(uG2.y + 0.2, uG2.y + 1.5, p.y);
  d *= uWavy * (1.0 - 0.45 * above);
  dv *= uWavy;
  vec3 t1 = normalize(vec3(p.z, 0.0, -p.x));
  return normalize(n + t1 * d + vec3(0.0, 1.0, 0.0) * dv);
}

// Surface interface: 0 refract/reflect, 1 pass-through, 2 land on table
int iface(vec3 p, int sid, int m, out vec3 n, out int m2) {
  float H = uG.z;
  n = vec3(0.0, 1.0, 0.0);
  m2 = m;
  if (sid == 1) {
    n = normalize(vec3(p.x, -rOut(p.y) * slopeB(), p.z));
    n = wavy(p, n, 0.0);
    m2 = (m == M_AIR) ? M_GLASS : M_AIR;
    return 0;
  }
  if (sid == 2) {
    n = normalize(vec3(p.x, -rIn(p.y) * slopeB(), p.z));
    n = normalize(wavy(p, n, 1.7) * 0.35 + n * 0.65);
    float wy = waterS(p.xz).x;
    n = dropletNormal(p, n, wy);
    if (m == M_GLASS) m2 = (p.y < wy) ? M_WATER : M_CAV;
    else m2 = M_GLASS;
    return 0;
  }
  if (sid == 4) {
    m2 = (m == M_GLASS) ? M_WATER : M_GLASS;
    return 0;
  }
  if (sid == 5) {
    float rho = length(p.xz);
    if (m == M_CAV) { m2 = M_AIR; return 1; }
    if (m == M_AIR && rho < rIn(H)) { m2 = M_CAV; return 1; }
    float ri = rIn(H);
    float ro = rOut(H);
    float s = clamp((rho - (ri + ro) * 0.5) / ((ro - ri) * 0.5), -1.0, 1.0);
    vec3 rad = vec3(p.x, 0.0, p.z) / max(rho, 1e-4);
    n = normalize(vec3(0.0, 1.0, 0.0) * sqrt(max(1.0 - s * s, 0.03)) + rad * s);
    m2 = (m == M_AIR) ? M_GLASS : M_AIR;
    return 0;
  }
  if (sid == 6) {
    vec3 w = waterS(p.xz);
    n = normalize(vec3(-w.y, 1.0, -w.z));
    m2 = (m == M_WATER) ? M_CAV : M_WATER;
    return 0;
  }
  return 2;
}

// Unpolarized Fresnel reflectance
float fresnelU(float ci, float eta) {
  float st2 = eta * eta * (1.0 - ci * ci);
  if (st2 >= 1.0) return 1.0;
  float ct = sqrt(1.0 - st2);
  float rs = (eta * ci - ct) / (eta * ci + ct);
  float rp = (ci - eta * ct) / (ci + eta * ct);
  return 0.5 * (rs * rs + rp * rp);
}
`;

// ---- Pass 1A: GPU Photon-Splatted Dispersive Caustics (VS_PHOTON / FS_PHOTON)
const VS_PHOTON = /* glsl */ `
${GLSL_COMMON}

uniform vec3 uSu;
uniform vec3 uSv;
uniform vec4 uSrc;  // (umin, vmin, umax, vmax) in cm
uniform vec4 uDom;  // (cx, cz, size, lscale) in cm
uniform float uNg;
uniform float uNw;
uniform int uMode;

out vec2 vSrc;
out float vPid;
flat out float vPidF;
out float vW;

void main() {
  vec2 s = mix(uSrc.xy, uSrc.zw, position.xy);
  vec3 o = uSu * s.x + uSv * s.y + uL * 60.0;
  vec3 d = -uL;
  int m = M_AIR;
  float thr = 1.0;
  float pid = 0.0;
  bool touched = false;
  vec2 land = vec2(0.0);
  float w = 0.0;
  bool done = false;

  for (int k = 0; k < 12; k++) {
    float t;
    int sid = nextEvent(o, d, m, t);
    if (sid == 0) {
      land = o.xz;
      pid = -1.0;
      done = true;
      break;
    }
    vec3 p = o + d * t;
    if (sid == 3 && m == M_GLASS) {
      float ci0 = -d.y;
      float F0 = fresnelU(ci0, uNg);
      if (F0 >= 1.0) {
        d = reflect(d, vec3(0.0, 1.0, 0.0));
        o = p + vec3(0.0, 2e-3, 0.0);
        pid = mod(pid * 8.0 + 7.0, 65521.0);
        continue;
      }
      thr *= 1.0 - F0;
    }
    if (sid == 3) {
      land = p.xz;
      if (touched) {
        w = thr;
      } else {
        pid = -1.0;
      }
      done = true;
      break;
    }
    vec3 n;
    int m2;
    int kind = iface(p, sid, m, n, m2);
    if (gDrop > 0.5) {
      thr *= 0.4;
      gDrop = 0.0;
    }
    if (kind == 1) {
      m = m2;
      o = p + d * 2e-3;
      pid = mod(pid * 8.0 + float(sid), 65521.0);
      continue;
    }
    if (uMode == 1 && touched) {
      land = p.xz;
      pid = -1.0;
      done = true;
      break;
    }
    touched = true;
    float n1 = (m == M_GLASS) ? uNg : ((m == M_WATER) ? uNw : 1.0);
    float n2 = (m2 == M_GLASS) ? uNg : ((m2 == M_WATER) ? uNw : 1.0);
    vec3 nn = dot(d, n) < 0.0 ? n : -n;
    float ci = -dot(d, nn);
    float eta = n1 / n2;
    float F = fresnelU(ci, eta);
    if (uMode == 1) {
      if (sid != 1) {
        land = p.xz;
        pid = -1.0;
        done = true;
        break;
      }
      d = reflect(d, nn);
      o = p + nn * 2e-3;
      thr = F;
      pid = 1.0;
      continue;
    }
    vec3 td = refract(d, nn, eta);
    if (dot(td, td) < 0.5) {
      d = reflect(d, nn);
      o = p + nn * 2e-3;
      pid = mod(pid * 8.0 + 7.0, 65521.0);
      continue;
    }
    thr *= (1.0 - F);
    if (m == M_GLASS) thr *= exp(-t * 0.012);
    d = td;
    o = p - nn * 2e-3;
    m = m2;
    pid = mod(pid * 8.0 + float(sid), 65521.0);
  }
  if (!done) {
    land = o.xz;
    pid = -1.0;
  }
  vSrc = s;
  vPid = pid;
  vPidF = pid;
  vW = w;
  vec2 c = (land - uDom.xy) / uDom.z * 2.0;
  gl_Position = vec4(c, pid < 0.0 ? 2.0 : 0.0, 1.0);
}
`;

const FS_PHOTON = /* glsl */ `
in vec2 vSrc;
in float vPid;
flat in float vPidF;
in float vW;

uniform float uTexelArea;
uniform float uScale;
uniform vec3 uChannelMask;

out vec4 fragColor;

void main() {
  if (vPid < 0.0 || vW <= 0.0 || abs(vPid - vPidF) > 0.01) discard;
  vec2 dx = dFdx(vSrc);
  vec2 dy = dFdy(vSrc);
  float a = abs(dx.x * dy.y - dx.y * dy.x);
  float E = min(vW * a / uTexelArea, 160.0);
  fragColor = vec4(uChannelMask * (E * uScale), 1.0);
}
`;

// ---- Pass 1B: Separable Variable Blur (physical sun angular diameter softening)
const VS_FULLSCREEN = /* glsl */ `
out vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy * 2.0, 0.0, 1.0);
}
`;

const FS_BLUR = /* glsl */ `
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uDir;
uniform vec4 uDom;
uniform float uTexelCm;
uniform float uR0;
uniform float uChroma;

out vec4 fragColor;

void main() {
  vec2 pl = uDom.xy + (vUv - 0.5) * uDom.z;
  float dist = max(length(pl) - uR0, 0.0);
  float rad = clamp(0.85 + dist * 0.0055 / uTexelCm, 0.85, 6.0);
  vec4 acc = vec4(0.0);
  float ws = 0.0;
  for (int k = -4; k <= 4; k++) {
    float x = float(k) * 0.5;
    float w = exp(-x * x * 0.5);
    acc += texture(uTex, vUv + uDir * x * rad) * w;
    ws += w;
  }
  vec3 c = acc.rgb / ws;
  float l = (c.r + c.g + c.b) / 3.0;
  c = l + (c - l) * uChroma;
  fragColor = vec4(max(c, vec3(0.0)), 1.0);
}
`;

// ---- Desk Projection Mesh 1: Physical Refracted Shadow + Contact AO
const VS_DESK_PLANE = /* glsl */ `
out vec2 vCausticUv;
out vec2 vLocalCm;
uniform vec4 uDom;
void main() {
  // PlaneGeometry lies in XZ after rotateX(-PI/2) and is centered at uDom.xy / 10
  vLocalCm = uDom.xy + position.xz * 10.0;
  vCausticUv = (vLocalCm - uDom.xy) / uDom.z + 0.5;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FS_DESK_SHADOW = /* glsl */ `
${GLSL_COMMON}

in vec2 vCausticUv;
in vec2 vLocalCm;
uniform vec4 uDom;

out vec4 fragColor;

float litSample(vec2 pl) {
  if (length(pl) < uG.x) return 0.0;
  vec3 p = vec3(pl.x, 0.0, pl.y);
  return hitCone(p, uL, uG.x, slopeB(), 0.0, uG.z, -1.0) < 1e8 ? 0.0 : 1.0;
}

void main() {
  vec2 pl = vLocalCm;
  float rho = length(pl);
  float e = 0.14 + max(rho - uG.x, 0.0) * 0.015;
  float lit = 0.125 * (
    litSample(pl + e * vec2(-0.94, -0.34)) +
    litSample(pl + e * vec2( 0.94,  0.34)) +
    litSample(pl + e * vec2(-0.34,  0.94)) +
    litSample(pl + e * vec2( 0.34, -0.94)) +
    litSample(pl + e * vec2(-0.45, -0.45)) +
    litSample(pl + e * vec2( 0.45,  0.45)) +
    litSample(pl + e * vec2(-0.20,  0.50)) +
    litSample(pl + e * vec2( 0.20, -0.50))
  );

  float umbra = (1.0 - lit) * 0.36;
  // Subtle contact ambient occlusion directly under & hugging the glass foot
  float contactAO = 0.24 * exp(-max(rho - uG.x, 0.0) / 0.55) + 0.10 * exp(-max(rho - uG.x, 0.0) / 2.8);
  if (rho < uG.x) {
    contactAO = mix(0.20, 0.32, smoothstep(0.0, uG.x, rho));
  }

  // Smooth fade near plane edges so no boundary is ever visible
  vec2 edge = smoothstep(vec2(0.0), vec2(0.08), vCausticUv) * smoothstep(vec2(1.0), vec2(0.92), vCausticUv);
  float alpha = clamp(umbra + contactAO * 0.72, 0.0, 0.48) * edge.x * edge.y;
  if (alpha < 0.003) discard;

  // Warm oiled-oak shadow tint
  fragColor = vec4(0.12, 0.072, 0.038, alpha);
}
`;

// ---- Desk Projection Mesh 2: Additive RGB-Dispersive Photon-Splatted Caustics
const FS_DESK_CAUSTICS = /* glsl */ `
in vec2 vCausticUv;
in vec2 vLocalCm;

uniform sampler2D uCausticTex;
uniform vec4 uDom;
uniform vec3 uSunCol;
uniform float uSinEl;
uniform float uDappleFactor;
uniform float uTime;

out vec4 fragColor;

void main() {
  vec2 edge = smoothstep(vec2(0.0), vec2(0.07), vCausticUv) * smoothstep(vec2(1.0), vec2(0.93), vCausticUv);
  float mask = edge.x * edge.y;
  if (mask <= 0.001) discard;

  vec3 caustic = texture(uCausticTex, vCausticUv).rgb / max(uDom.w, 1e-4);

  // Subtle slow dappled-canopy light modulation in afternoon sun
  float dapple = 0.92 + 0.08 * sin(vLocalCm.x * 0.16 + uTime * 0.35) * cos(vLocalCm.y * 0.14 - uTime * 0.28);
  float modFactor = uDappleFactor * dapple;

  // Warm sunlit American dark walnut reflectance * light color * caustic irradiance
  vec3 walnutReflect = vec3(0.46, 0.28, 0.16);
  vec3 col = caustic * uSunCol * walnutReflect * (0.48 + 0.55 * uSinEl) * modFactor * mask;

  // Soft shoulder compression so bright caustic cusps glow warmly without clipping flat white
  col = col / (1.0 + col * 0.28);
  col = pow(max(col, vec3(0.0)), vec3(1.0 / 2.2));

  float lum = max(col.r, max(col.g, col.b));
  if (lum < 0.003) discard;

  fragColor = vec4(col, 1.0);
}
`;

// ---- Pass 2: Analytical Multi-Bounce Ray-Traced Glass + Water + Meniscus
const VS_GLASS = /* glsl */ `
out vec3 vLocalPos;
out vec3 vLocalCam;
out vec2 vGlassW;

void main() {
  vLocalPos = position;
  mat4 invM = inverse(modelMatrix);
  vLocalCam = (invM * vec4(cameraPosition, 1.0)).xyz;
  vGlassW = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz * 10.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FS_GLASS = /* glsl */ `
${GLSL_COMMON}

in vec3 vLocalPos;
in vec3 vLocalCam;
in vec2 vGlassW;

uniform sampler2D uCausticTex;
uniform vec4 uDom;     // (cx, cz, size, lscale) in glass-local cm
uniform vec3 uSunCol;
uniform float uSunI;
uniform float uSinEl;
uniform float uDappleFactor;

out vec4 fragColor;

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, 3.7);
    a *= 0.5;
  }
  return s;
}

// Total sunlight + live photon-splatted caustics at glass-local table point pl (cm)
vec3 lightAtLocal(vec2 pl) {
  float direct = 0.0;
  if (length(pl) >= uG.x) {
    vec3 p = vec3(pl.x, 0.0, pl.y);
    direct = hitCone(p, uL, uG.x, slopeB(), 0.0, uG.z, -1.0) < 1e8 ? 0.0 : uSinEl;
  }
  vec2 uv = (pl - uDom.xy) / uDom.z + 0.5;
  vec3 caustic = vec3(0.0);
  if (uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) {
    caustic = texture(uCausticTex, uv).rgb / max(uDom.w, 1e-4);
  }
  return (vec3(direct) + caustic * uDappleFactor);
}

// Procedural oiled-oak wood grain (harmonized with Three.js oak desk)
vec3 wood(vec2 wp, out vec2 bump, out float spec) {
  float ca = 0.83;
  float sa = 0.56;
  vec2 q = vec2(ca * wp.x - sa * wp.y, sa * wp.x + ca * wp.y);
  float pw = 5.6;
  float pidx = floor(q.y / pw);
  float pv = q.y - pidx * pw;
  float r1 = hash12(vec2(pidx, 3.7));
  float r2 = hash12(vec2(pidx, 9.1));
  float r3 = hash12(vec2(pidx, 1.3));
  float segL = 60.0 + 60.0 * r3;
  float sx = q.x + r1 * 97.0;
  float seg = floor(sx / segL);
  float su = sx - seg * segL;
  float r4 = hash12(vec2(pidx, seg + 4.0));
  float warp = fbm(vec2(sx * 0.028, (pv + r4 * 20.0) * 0.22)) * 3.2 + 0.5 * sin(sx * 0.05 + r4 * 6.0);
  float ring = (pv + r4 * 17.0) * 0.5 + warp + 0.5 * fbm(vec2(sx * 0.11, pv * 0.45));
  float f = fract(ring);
  float late = smoothstep(0.45, 0.85, f) * (1.0 - smoothstep(0.88, 1.0, f));
  float fine = vnoise(vec2(sx * 0.35, pv * 16.0 + r4 * 40.0));
  float fine2 = vnoise(vec2(sx * 0.9, pv * 45.0));
  float pores = smoothstep(0.74, 0.93, vnoise(vec2(sx * 3.2, pv * 52.0)));
  float flecks = smoothstep(0.86, 0.97, vnoise(vec2(sx * 1.6 + pv * 0.3, pv * 9.0 + sx * 0.02)));

  // Rich oiled American dark walnut linear albedo matching createDarkWalnutDeskTextures() (#563522)
  vec3 base = vec3(0.165, 0.076, 0.038);
  base *= 0.82 + 0.30 * r4;
  base.g *= 0.92 + 0.15 * r1;
  base.b *= 0.88 + 0.24 * r2;
  float gc = 0.5 + 0.85 * vnoise(vec2(sx * 0.02, pidx * 3.1 + pv * 0.3));
  float lines = 1.0 - smoothstep(0.0, 0.035, abs(fract(ring * 2.0 + 0.3 * fine) - 0.5));
  base *= 1.0 - (0.10 * late + 0.09 * lines) * gc - 0.03 * fine - 0.02 * fine2 - 0.06 * pores - 0.06 * flecks;

  float st = smoothstep(0.62, 0.8, fbm(wp * 0.22 + 11.0)) * smoothstep(0.55, 0.75, vnoise(wp * 0.05 + 3.0));
  base = mix(base, base * vec3(0.90, 0.76, 0.64), st * 0.5);
  base *= 0.86 + 0.26 * fbm(wp * 0.09 + 3.0);

  float seam = min(pv, pw - pv);
  float seam2 = min(su, segL - su);
  float sm = smoothstep(0.0, 0.03, seam) * mix(0.72, 1.0, smoothstep(0.0, 0.03, seam2));
  base *= mix(0.86, 1.0, sm);

  bump = vec2(fine2 - 0.5, fine - 0.5) * 0.03;
  spec = (0.55 + 0.45 * fine) * (1.0 - 0.6 * pores) * mix(1.0, 0.4, 1.0 - sm);
  return base;
}

// Warm sunlit studio + sunlit window + leafy sky reflection environment aligned with uL
  vec3 envMap(vec3 d) {
  float up = d.y;
  float lumScale = clamp(length(uSunCol) * 0.58, 0.08, 1.15);
  vec3 col = mix(vec3(0.18, 0.11, 0.07), vec3(0.88, 0.78, 0.68), smoothstep(-0.28, 0.28, up)) * lumScale;
  col = mix(col, uSunCol * 0.72, smoothstep(0.45, 0.95, up));

  vec3 Lh = normalize(vec3(uL.x, 0.0, uL.z));
  vec2 dh = normalize(d.xz + vec2(1e-5, 0.0));
  float ca = dot(dh, Lh.xz);
  float sa = dh.x * Lh.z - dh.y * Lh.x;
  float a = atan(sa, ca);
  float el = asin(clamp(d.y, -1.0, 1.0));

  float win = (1.0 - smoothstep(0.84, 0.92, abs(a))) * smoothstep(0.02, 0.07, el) * (1.0 - smoothstep(0.98, 1.06, el));
  float mull = smoothstep(0.012, 0.02, abs(fract(a * 1.6 + 0.5) - 0.5)) * smoothstep(0.01, 0.018, abs(el - 0.55));
  vec3 sky = mix(uSunCol * 1.9, uSunCol * vec3(1.1, 1.35, 1.75), smoothstep(0.1, 0.9, el));
  col = mix(col, sky * mull, win);

  float sd = max(dot(d, uL), 0.0);
  col += uSunCol * (min(2200.0 * pow(sd, 6000.0), 220.0) + 9.0 * pow(sd, 85.0) + 1.15 * pow(sd, 8.0));
  return col;
}

vec3 shadeTable(vec3 pl3, vec3 rd, bool full) {
  vec2 gl = pl3.xz;
  vec2 wp = gl + vGlassW;
  float rho = length(gl);
  vec3 Lt = lightAtLocal(gl);
  vec2 bump = vec2(0.0);
  float spec = 0.5;
  vec3 alb = full ? wood(wp, bump, spec) : vec3(0.155, 0.072, 0.036);

  float ao = 1.0 - 0.28 * exp(-max(rho - uG.x, 0.0) / 0.5) - 0.14 * exp(-max(rho - uG.x, 0.0) / 3.0);
  if (rho < uG.x) ao = 0.82;
  vec3 amb = vec3(0.28, 0.18, 0.11) * ao;
  if (rho < uG.x) {
    Lt += vec3(0.58, 0.52, 0.42) * uSinEl * (1.0 - smoothstep(uG.x - 0.6, uG.x, rho));
  }
  vec3 col = alb * uSunI * (uSunCol * Lt + amb);
  if (full) {
    vec3 n = normalize(vec3(-bump.x, 1.0, -bump.y));
    vec3 r = reflect(rd, n);
    float F = 0.04 + 0.96 * pow(1.0 - max(dot(-rd, n), 0.0), 5.0);
    vec3 e = min(envMap(r), vec3(28.0));
    col += e * F * 0.38 * spec * vec3(1.0, 0.94, 0.86);
    vec3 hv = normalize(uL - rd);
    float nh = max(dot(n, hv), 0.0);
    col += uSunCol * uSunI * Lt * (0.04 * pow(nh, 60.0) + 0.20 * pow(nh, 800.0)) * spec;
  }
  return col;
}

vec3 envOrTable(vec3 pl, vec3 d) {
  if (d.y < -0.01) {
    float t = -pl.y / d.y;
    vec3 p = pl + d * t;
    return shadeTable(p, d, false);
  }
  return envMap(d);
}

// 10-bounce analytical multi-medium ray tracer (Air <-> Glass <-> Water <-> Cavity)
vec3 traceCam(vec3 o, vec3 d) {
  int m = M_AIR;
  vec3 thr = vec3(1.0);
  vec3 acc = vec3(0.0);
  for (int k = 0; k < 10; k++) {
    float t;
    int sid = nextEvent(o, d, m, t);
    if (sid == 0) {
      if (m == M_AIR) {
        acc += thr * envMap(d);
      } else {
        acc += thr * envOrTable(o, d) * 0.6;
      }
      return acc;
    }
    vec3 p = o + d * t;
    if (m == M_GLASS) thr *= exp(-t * vec3(0.05, 0.018, 0.03));
    if (m == M_WATER) thr *= exp(-t * vec3(0.012, 0.004, 0.003));
    if (sid == 3 && m == M_GLASS) {
      thr *= 1.0 - 0.6 * fresnelU(-d.y, 1.517);
    }
    if (sid == 3) {
      acc += thr * shadeTable(p, d, m == M_AIR || k < 6);
      return acc;
    }
    vec3 n;
    int m2;
    int kind = iface(p, sid, m, n, m2);
    if (kind == 1) {
      m = m2;
      o = p + d * 2e-3;
      continue;
    }
    float n1 = (m == M_GLASS) ? 1.517 : ((m == M_WATER) ? 1.333 : 1.0);
    float n2 = (m2 == M_GLASS) ? 1.517 : ((m2 == M_WATER) ? 1.333 : 1.0);
    vec3 nn = dot(d, n) < 0.0 ? n : -n;
    float ci = -dot(d, nn);
    float eta = n1 / n2;
    float F = fresnelU(ci, eta);
    vec3 rdR = reflect(d, nn);
    vec3 td = refract(d, nn, eta);
    if (dot(td, td) < 0.5) {
      d = rdR;
      o = p + nn * 2e-3;
      continue;
    }
    vec3 rc = (m == M_AIR) ? envOrTable(p, rdR) : envOrTable(p, rdR) * 0.85;
    acc += thr * F * rc;
    thr *= (1.0 - F);
    d = td;
    o = p - nn * 2e-3;
    m = m2;
  }
  acc += thr * envOrTable(o, d) * 0.7;
  return acc;
}

vec3 acesFilmic(vec3 x) {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}

void main() {
  vec3 lo = vLocalCam * 10.0;
  vec3 rd = normalize(vLocalPos - vLocalCam);

  float tb;
  int s0 = nextEvent(lo, rd, M_AIR, tb);
  if (s0 == 0 || s0 == 3) discard;

#ifdef GLASS_SUPERSAMPLE
  // 3x supersampling across glass & rim for crisp highlights and smooth anti-aliased edges
  vec3 drx = dFdx(rd);
  vec3 dry = dFdy(rd);
  vec3 rd2 = normalize(rd + drx * 0.45 - dry * 0.35);
  vec3 rd3 = normalize(rd - drx * 0.35 + dry * 0.45);

  vec3 c1 = min(traceCam(lo, rd), vec3(60.0));
  vec3 c2 = min(traceCam(lo, rd2), vec3(60.0));
  vec3 c3 = min(traceCam(lo, rd3), vec3(60.0));
  vec3 c = (c1 + c2 + c3) / 3.0;
#else
  vec3 c = min(traceCam(lo, rd), vec3(60.0));
#endif

  // Exposure & ACES filmic tone mapping harmonized with Three.js ACESFilmicToneMapping + sRGB
  float expo = 0.86;
  c *= expo * vec3(1.03, 0.99, 0.93);
  vec3 t = acesFilmic(c);
  t = pow(t, vec3(1.0 / 2.2));
  t = mix(t, t * t * (3.0 - 2.0 * t), 0.12);

  fragColor = vec4(t, 1.0);
}
`;

function createPhotonGridGeometry(n: number): THREE.BufferGeometry {
  const vertexCount = n * n;
  const positions = new Float32Array(vertexCount * 3);
  let p = 0;
  for (let j = 0; j < n; j++) {
    const v = j / (n - 1);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      positions[p++] = u;
      positions[p++] = v;
      positions[p++] = 0;
    }
  }

  const quadCount = (n - 1) * (n - 1);
  const indices = new Uint32Array(quadCount * 6);
  let k = 0;
  for (let j = 0; j < n - 1; j++) {
    for (let i = 0; i < n - 1; i++) {
      const a = j * n + i;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      indices[k++] = a;
      indices[k++] = b;
      indices[k++] = d;
      indices[k++] = a;
      indices[k++] = d;
      indices[k++] = c;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  return geo;
}

function createCausticRenderTarget(
  rtSize: number,
  useHalfFloat: boolean,
): THREE.WebGLRenderTarget {
  return new THREE.WebGLRenderTarget(rtSize, rtSize, {
    type: useHalfFloat ? THREE.HalfFloatType : THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });
}

export function buildGlassWithCaustics(
  sunDirection: THREE.Vector3,
  qualityTier: "low" | "high" = "high",
): GlassWithCaustics {
  const isLow = qualityTier === "low";
  const PHOTON_N = isLow ? 56 : 80;
  const RT_SIZE = isLow ? 384 : 512;
  const PHOTON_INTERVAL_SEC = isLow ? 1 / 12 : 1 / 20;

  const group = new THREE.Group();
  group.name = "SunlitWaterGlass";

  const L = sunDirection.clone().normalize();
  const sinEl = Math.max(0.18, L.y);
  const lh = Math.max(Math.hypot(L.x, L.z), 1e-4);
  const sdX = -L.x / lh;
  const sdZ = -L.z / lh;
  const tanEl = sinEl / lh;
  const slen = H_CM / tanEl;
  const domSizeCm = Math.max(28.0, slen * 1.3 + 2.0 * R1_CM + 7.0);
  const domCenterDist = slen * 0.4;
  const domCx = sdX * domCenterDist;
  const domCz = sdZ * domCenterDist;
  const texelCm = domSizeCm / RT_SIZE;

  // Orthonormal photon basis perpendicular to sun direction L
  const up = new THREE.Vector3(0, 1, 0);
  const su = new THREE.Vector3().crossVectors(L, up).normalize();
  const sv = new THREE.Vector3().crossVectors(su, L).normalize();
  const svh = Math.hypot(sv.x, sv.z);
  const vmin = Math.min(-R0_CM * svh, H_CM * sv.y - R1_CM * svh) - 0.08;
  const vmax = H_CM * sv.y + R1_CM * svh + 0.08;
  const umax = R1_CM + 0.08;

  // Warm late-afternoon sunlight color scaled gently by elevation
  const elT = Math.max(0, Math.min(1, (Math.asin(sinEl) - 0.27) / 0.68));
  const sunCol = new THREE.Vector3(1.0, 0.83 + 0.09 * elT, 0.62 + 0.2 * elT);

  // Offscreen render targets for Pass 1 (photon splatting + separable sun-size blur)
  let rtA = createCausticRenderTarget(RT_SIZE, true);
  let rtB = createCausticRenderTarget(RT_SIZE, true);
  let lscale = 1.0;
  let checkedFloatSupport = false;

  const uG = new THREE.Vector4(R0_CM, R1_CM, H_CM, WALL_T_CM);
  const uG2 = new THREE.Vector4(BASE_T_CM, WATER_H_CM, 0.0, 0.0);
  const uTilt = new THREE.Vector2(0.0, 0.0);
  const uDom = new THREE.Vector4(domCx, domCz, domSizeCm, lscale);
  const uSrc = new THREE.Vector4(-umax, vmin, umax, vmax);

  // ---- Pass 1A: Photon Splatting Scene
  const photonGeo = createPhotonGridGeometry(PHOTON_N);
  const photonMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VS_PHOTON,
    fragmentShader: FS_PHOTON,
    uniforms: {
      uG: { value: uG },
      uG2: { value: uG2 },
      uTilt: { value: uTilt },
      uProc: { value: 0.0046 },
      uTime: { value: 0.0 },
      uL: { value: L },
      uWavy: { value: 1.0 },
      uRot: { value: 0.4 },
      uPhot: { value: 1 },
      uSu: { value: su },
      uSv: { value: sv },
      uSrc: { value: uSrc },
      uDom: { value: uDom },
      uNg: { value: 1.517 },
      uNw: { value: 1.333 },
      uMode: { value: 0 },
      uTexelArea: { value: texelCm * texelCm },
      uScale: { value: lscale * 1.6 },
      uChannelMask: { value: new THREE.Vector3(1, 1, 1) },
    },
    side: THREE.DoubleSide,
    depthTest: false,
    depthWrite: false,
    transparent: true,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });

  const photonMesh = new THREE.Mesh(photonGeo, photonMat);
  photonMesh.frustumCulled = false;
  const photonScene = new THREE.Scene();
  photonScene.add(photonMesh);

  // ---- Pass 1B: Separable Variable Blur Scene
  const quadGeo = new THREE.PlaneGeometry(1, 1);
  const blurMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VS_FULLSCREEN,
    fragmentShader: FS_BLUR,
    uniforms: {
      uTex: { value: rtA.texture },
      uDir: { value: new THREE.Vector2(1 / RT_SIZE, 0) },
      uDom: { value: uDom },
      uTexelCm: { value: texelCm },
      uR0: { value: R0_CM },
      uChroma: { value: 1.0 },
    },
    depthTest: false,
    depthWrite: false,
  });
  const blurQuad = new THREE.Mesh(quadGeo, blurMat);
  blurQuad.frustumCulled = false;
  const blurScene = new THREE.Scene();
  blurScene.add(blurQuad);

  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // ---- Desk Caustic & Shadow Projection Planes (in Three.js units)
  const domSizeUnits = domSizeCm * UNIT_PER_CM;
  const deskPlaneGeo = new THREE.PlaneGeometry(domSizeUnits, domSizeUnits);
  deskPlaneGeo.rotateX(-Math.PI / 2);

  const deskShadowMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VS_DESK_PLANE,
    fragmentShader: FS_DESK_SHADOW,
    uniforms: {
      uG: { value: uG },
      uG2: { value: uG2 },
      uTilt: { value: uTilt },
      uProc: { value: 0.0 },
      uTime: { value: 0.0 },
      uL: { value: L },
      uWavy: { value: 0.0 },
      uRot: { value: 0.0 },
      uPhot: { value: 0 },
      uDom: { value: uDom },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
  });

  const deskShadowMesh = new THREE.Mesh(deskPlaneGeo, deskShadowMat);
  deskShadowMesh.position.set(
    domCx * UNIT_PER_CM,
    0.0018,
    domCz * UNIT_PER_CM,
  );
  deskShadowMesh.renderOrder = 0;
  group.add(deskShadowMesh);

  const deskCausticsMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: VS_DESK_PLANE,
    fragmentShader: FS_DESK_CAUSTICS,
    uniforms: {
      uCausticTex: { value: rtA.texture },
      uDom: { value: uDom },
      uSunCol: { value: sunCol },
      uSinEl: { value: sinEl },
      uDappleFactor: { value: 1.0 },
      uTime: { value: 0.0 },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
  });

  const deskCausticsMesh = new THREE.Mesh(deskPlaneGeo, deskCausticsMat);
  deskCausticsMesh.position.set(
    domCx * UNIT_PER_CM,
    0.0026,
    domCz * UNIT_PER_CM,
  );
  deskCausticsMesh.renderOrder = 1;
  group.add(deskCausticsMesh);

  // ---- Pass 2: Analytical Multi-Bounce Ray-Traced Glass + Water + Meniscus
  const padUnits = 0.032;
  const boundH = H_CM * UNIT_PER_CM + padUnits;
  const glassBoundGeo = new THREE.CylinderGeometry(
    R1_CM * UNIT_PER_CM + padUnits,
    R0_CM * UNIT_PER_CM + padUnits,
    boundH,
    48,
    1,
    false,
  );
  glassBoundGeo.translate(0, boundH * 0.5, 0);

  const glassRayMat = new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3,
    defines: isLow ? {} : { GLASS_SUPERSAMPLE: 1 },
    vertexShader: VS_GLASS,
    fragmentShader: FS_GLASS,
    uniforms: {
      uG: { value: uG },
      uG2: { value: uG2 },
      uTilt: { value: uTilt },
      uProc: { value: 0.0046 },
      uTime: { value: 0.0 },
      uL: { value: L },
      uWavy: { value: 0.45 },
      uRot: { value: 0.4 },
      uPhot: { value: 0 },
      uCausticTex: { value: rtA.texture },
      uDom: { value: uDom },
      uSunCol: { value: sunCol },
      uSunI: { value: 2.25 },
      uSinEl: { value: sinEl },
      uDappleFactor: { value: 1.0 },
    },
    side: THREE.FrontSide,
    transparent: true,
    depthTest: true,
    depthWrite: true,
  });

  const glassMesh = new THREE.Mesh(glassBoundGeo, glassRayMat);
  glassMesh.renderOrder = 5;
  group.add(glassMesh);

  // Dispersive RGB refractive indices (Red, Green, Blue) for glass & water
  const dispersivePasses: readonly {
    readonly ng: number;
    readonly nw: number;
    readonly mask: readonly [number, number, number];
  }[] = [
    { ng: 1.509, nw: 1.326, mask: [1, 0, 0] },
    { ng: 1.517, nw: 1.333, mask: [0, 1, 0] },
    { ng: 1.529, nw: 1.343, mask: [0, 0, 1] },
  ];

  const prevClearColor = new THREE.Color();
  let lastPhotonTime = -1;
  let causticsAsleep = false;

  const ensureRenderTargetSupport = (renderer: THREE.WebGLRenderer): void => {
    if (checkedFloatSupport) return;
    checkedFloatSupport = true;
    const gl = renderer.getContext();
    const floatOk = Boolean(
      gl.getExtension("EXT_color_buffer_float") ||
        gl.getExtension("EXT_color_buffer_half_float"),
    );
    if (!floatOk) {
      rtA.dispose();
      rtB.dispose();
      rtA = createCausticRenderTarget(RT_SIZE, false);
      rtB = createCausticRenderTarget(RT_SIZE, false);
      lscale = 1 / 12;
      uDom.w = lscale;
      const scaleU = photonMat.uniforms["uScale"];
      if (scaleU) scaleU.value = lscale * 1.6;
      const deskTexU = deskCausticsMat.uniforms["uCausticTex"];
      if (deskTexU) deskTexU.value = rtA.texture;
      const glassTexU = glassRayMat.uniforms["uCausticTex"];
      if (glassTexU) glassTexU.value = rtA.texture;
    }
  };

  const renderPhotonCaustics = (renderer: THREE.WebGLRenderer): void => {
    const prevTarget = renderer.getRenderTarget();
    const prevAutoClear = renderer.autoClear;
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    renderer.autoClear = false;
    renderer.setRenderTarget(rtA);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, false, false);

    const ngU = photonMat.uniforms["uNg"];
    const nwU = photonMat.uniforms["uNw"];
    const modeU = photonMat.uniforms["uMode"];
    const wavyU = photonMat.uniforms["uWavy"];
    const maskU = photonMat.uniforms["uChannelMask"];

    // 3 additive RGB wavelength passes for authentic chromatic dispersion
    if (modeU) modeU.value = 0;
    if (wavyU) wavyU.value = 1.0;
    for (const pass of dispersivePasses) {
      if (ngU) ngU.value = pass.ng;
      if (nwU) nwU.value = pass.nw;
      if (maskU) {
        (maskU.value as THREE.Vector3).set(
          pass.mask[0],
          pass.mask[1],
          pass.mask[2],
        );
      }
      renderer.render(photonScene, orthoCam);
    }

    // 1 subtle outer-wall reflected caustic crescent pass
    if (modeU) modeU.value = 1;
    if (wavyU) wavyU.value = 0.25;
    if (ngU) ngU.value = 1.518;
    if (nwU) nwU.value = 1.3335;
    if (maskU) (maskU.value as THREE.Vector3).set(1, 1, 1);
    renderer.render(photonScene, orthoCam);

    // Separable variable blur (horizontal rtA -> rtB, vertical rtB -> rtA)
    const blurTexU = blurMat.uniforms["uTex"];
    const blurDirU = blurMat.uniforms["uDir"];
    const blurChromaU = blurMat.uniforms["uChroma"];

    if (blurTexU) blurTexU.value = rtA.texture;
    if (blurDirU) (blurDirU.value as THREE.Vector2).set(1 / RT_SIZE, 0);
    if (blurChromaU) blurChromaU.value = 1.0;
    renderer.setRenderTarget(rtB);
    renderer.clear(true, false, false);
    renderer.render(blurScene, orthoCam);

    if (blurTexU) blurTexU.value = rtB.texture;
    if (blurDirU) (blurDirU.value as THREE.Vector2).set(0, 1 / RT_SIZE);
    if (blurChromaU) blurChromaU.value = 0.78;
    renderer.setRenderTarget(rtA);
    renderer.clear(true, false, false);
    renderer.render(blurScene, orthoCam);

    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAutoClear;
    renderer.setClearColor(prevClearColor, prevClearAlpha);
  };

  const BASE_SUN_INTENSITY = 2.25;
  const baseDomSizeCm = domSizeCm;
  const nextLightScratch = new THREE.Vector3();

  const updateLightDirection = (seascape: SeascapeState): boolean => {
    nextLightScratch.set(
      seascape.keyLightDir[0],
      Math.max(0.18, seascape.keyLightDir[1]),
      seascape.keyLightDir[2],
    ).normalize();

    const moved = L.distanceToSquared(nextLightScratch) > 4e-6;
    if (moved) {
      L.copy(nextLightScratch);
      const nextSinEl = Math.max(0.18, L.y);
      const nextLh = Math.max(Math.hypot(L.x, L.z), 1e-4);
      const nextSdX = -L.x / nextLh;
      const nextSdZ = -L.z / nextLh;
      const nextTanEl = nextSinEl / nextLh;
      const nextSlen = H_CM / nextTanEl;
      const nextDomSizeCm = Math.max(28.0, Math.min(72.0, nextSlen * 1.3 + 2.0 * R1_CM + 7.0));
      const nextDomCenterDist = nextSlen * 0.4;
      const nextDomCx = nextSdX * nextDomCenterDist;
      const nextDomCz = nextSdZ * nextDomCenterDist;
      const nextTexelCm = nextDomSizeCm / RT_SIZE;

      su.crossVectors(L, up).normalize();
      sv.crossVectors(su, L).normalize();
      const nextSvh = Math.hypot(sv.x, sv.z);
      const nextVmin = Math.min(-R0_CM * nextSvh, H_CM * sv.y - R1_CM * nextSvh) - 0.08;
      const nextVmax = H_CM * sv.y + R1_CM * nextSvh + 0.08;

      uSrc.set(-umax, nextVmin, umax, nextVmax);
      uDom.x = nextDomCx;
      uDom.y = nextDomCz;
      uDom.z = nextDomSizeCm;

      const areaU = photonMat.uniforms["uTexelArea"];
      if (areaU) areaU.value = nextTexelCm * nextTexelCm;
      const blurCmU = blurMat.uniforms["uTexelCm"];
      if (blurCmU) blurCmU.value = nextTexelCm;
      const deskSinElU = deskCausticsMat.uniforms["uSinEl"];
      if (deskSinElU) deskSinElU.value = nextSinEl;
      const glassSinElU = glassRayMat.uniforms["uSinEl"];
      if (glassSinElU) glassSinElU.value = nextSinEl;

      const planeScale = nextDomSizeCm / baseDomSizeCm;
      deskShadowMesh.position.set(nextDomCx * UNIT_PER_CM, 0.0018, nextDomCz * UNIT_PER_CM);
      deskCausticsMesh.position.set(nextDomCx * UNIT_PER_CM, 0.0026, nextDomCz * UNIT_PER_CM);
      deskShadowMesh.scale.set(planeScale, 1, planeScale);
      deskCausticsMesh.scale.set(planeScale, 1, planeScale);
    }

    // Track diurnal key light color & intensity (sunlight -> sunset -> subtle moonlight)
    const dirScale = Math.min(1.15, seascape.keyLightIntensity / 3.1);
    sunCol.set(
      seascape.keyLightColor[0] * (0.28 + 0.78 * dirScale),
      seascape.keyLightColor[1] * (0.28 + 0.78 * dirScale),
      seascape.keyLightColor[2] * (0.28 + 0.78 * dirScale),
    );
    return moved;
  };

  const update = (
    renderer: THREE.WebGLRenderer,
    elapsedSec: number,
    sunTransmission = 1.0,
    seascape?: SeascapeState,
  ): void => {
    ensureRenderTargetSupport(renderer);

    const lightMoved = seascape ? updateLightDirection(seascape) : false;
    const gustBoost = seascape ? 0.75 + 0.65 * seascape.gustStrength : 1.0;

    const tx = Number.isFinite(sunTransmission)
      ? Math.max(0.2, Math.min(1.5, sunTransmission))
      : 1.0;

    // Subtle organic micro-slosh coupled to coastal breeze gusts
    const sloshAmp = 0.0042 * gustBoost;
    const tiltX =
      sloshAmp *
      (Math.sin(elapsedSec * 1.15) + 0.5 * Math.sin(elapsedSec * 2.1 + 1.2));
    const tiltZ =
      sloshAmp *
      (Math.sin(elapsedSec * 0.95 + 0.8) +
        0.5 * Math.sin(elapsedSec * 1.85 + 2.5));
    uTilt.set(tiltX, tiltZ);

    const glassTimeU = glassRayMat.uniforms["uTime"];
    if (glassTimeU) glassTimeU.value = elapsedSec;
    const deskTimeU = deskCausticsMat.uniforms["uTime"];
    if (deskTimeU) deskTimeU.value = elapsedSec;

    const causticVis = seascape
      ? Math.max(0.08, Math.min(1.15, seascape.keyLightIntensity / 3.0))
      : 1.0;
    const deskDappleU = deskCausticsMat.uniforms["uDappleFactor"];
    if (deskDappleU) deskDappleU.value = tx * causticVis;
    const glassDappleU = glassRayMat.uniforms["uDappleFactor"];
    if (glassDappleU) glassDappleU.value = tx * causticVis;
    const glassSunIU = glassRayMat.uniforms["uSunI"];
    if (glassSunIU) {
      glassSunIU.value =
        BASE_SUN_INTENSITY * (0.35 + 0.65 * tx) * (0.28 + 0.72 * causticVis);
    }

    const isNightCaustics = Boolean(seascape && seascape.keyLightIntensity < 0.12);
    if (isNightCaustics) {
      if (!causticsAsleep) {
        causticsAsleep = true;
        const prevTarget = renderer.getRenderTarget();
        const prevAutoClear = renderer.autoClear;
        renderer.getClearColor(prevClearColor);
        const prevClearAlpha = renderer.getClearAlpha();
        renderer.autoClear = false;
        renderer.setRenderTarget(rtA);
        renderer.setClearColor(0x000000, 0);
        renderer.clear(true, false, false);
        renderer.setRenderTarget(prevTarget);
        renderer.autoClear = prevAutoClear;
        renderer.setClearColor(prevClearColor, prevClearAlpha);
      }
      deskCausticsMesh.visible = false;
    } else {
      deskCausticsMesh.visible = true;
      const wokeUp = causticsAsleep;
      causticsAsleep = false;
      if (
        wokeUp ||
        lightMoved ||
        lastPhotonTime < 0 ||
        elapsedSec - lastPhotonTime >= PHOTON_INTERVAL_SEC ||
        elapsedSec < lastPhotonTime
      ) {
        lastPhotonTime = elapsedSec;
        const photonTimeU = photonMat.uniforms["uTime"];
        if (photonTimeU) photonTimeU.value = elapsedSec;
        renderPhotonCaustics(renderer);
      }
    }
  };

  const dispose = (): void => {
    rtA.dispose();
    rtB.dispose();
    photonGeo.dispose();
    photonMat.dispose();
    quadGeo.dispose();
    blurMat.dispose();
    deskPlaneGeo.dispose();
    deskShadowMat.dispose();
    deskCausticsMat.dispose();
    glassBoundGeo.dispose();
    glassRayMat.dispose();
  };

  return {
    group,
    get causticTexture(): THREE.Texture {
      return rtA.texture;
    },
    update,
    dispose,
  };
}

// Deterministic pseudo-random hash for procedural oiled-oak wood grain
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
        const ringCoord =
          (v + warpV) * 44.0 +
          nLow * 6.5 +
          Math.sin(u * Math.PI * 2 + pOffset) * 0.8;
        const ringWave = 0.5 + 0.5 * Math.sin(ringCoord * Math.PI);
        const ringSharp = Math.pow(ringWave, 1.65);

        // Fine oak open-grain pores & medullary flecks
        const poreNoise = valueNoise2(u * 90.0 + pOffset * 3.0, v * 320.0);
        const pore = poreNoise > 0.78 ? (poreNoise - 0.78) * 2.2 : 0;
        const fleck =
          valueNoise2(u * 14.0, v * 28.0 + pOffset) > 0.72 ? 0.045 : 0;

        // Warm oiled-oak palette harmonized with glass shader wood()
        const grainMix = ringSharp * 0.72 + nFine * 0.28;
        let r = (184 + grainMix * 42 + fleck * 28 - pore * 38) * pTone;
        let g = (138 + grainMix * 36 + fleck * 22 - pore * 34) * pTone;
        let b = (92 + grainMix * 26 + fleck * 14 - pore * 26) * pTone;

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
              (0.46 +
                (1 - ringSharp) * 0.14 +
                pore * 0.24 +
                (1 - seamFactor) * 0.22) *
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
              (0.55 +
                ringSharp * 0.22 -
                pore * 0.35 -
                (1 - seamFactor) * 0.42) *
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
