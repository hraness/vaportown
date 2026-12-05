import * as THREE from "three";
import type { SeascapeState } from "./seascape-sim.js";

export interface CozyDeskProps {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape?: SeascapeState) => void;
  readonly dispose: () => void;
}

// ===========================================================================
// True 1:1 Real-World Scale Desk & Coastal Platform Props
//   Scale contract: 1 Three.js unit = 10 cm = 0.1 m
//   Anchored 1:1 to MacBook Air 13.6" (3.041 x 2.150 units = 30.4 x 21.5 cm)
//   Desktop surface flush at y = 0.0; timber observation platform at y = -7.4
// ===========================================================================
const PLATFORM_Y = -7.4;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number,
): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(radius, hw, hh);
  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return shape;
}

function createNotebookCoverShape(
  width: number,
  height: number,
  outerRadius: number,
): THREE.Shape {
  const hw = width * 0.5;
  const hh = height * 0.5;
  const r = Math.min(outerRadius, hw, hh);
  const sr = 0.025;
  const shape = new THREE.Shape();
  shape.moveTo(-hw + sr, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + sr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - sr);
  shape.lineTo(-hw, -hh + sr);
  shape.quadraticCurveTo(-hw, -hh, -hw + sr, -hh);
  return shape;
}

function normalizeExtrudeTopUVs(
  geo: THREE.BufferGeometry,
  width: number,
  height: number,
): void {
  const pos = geo.getAttribute("position");
  const uv = geo.getAttribute("uv");
  if (!pos || !uv) return;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, x / width + 0.5, y / height + 0.5);
  }
  uv.needsUpdate = true;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures
// ---------------------------------------------------------------------------

interface TexturePair {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
}

interface PBRTextureTriplet {
  readonly map: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
}

// Rich oiled dark walnut wood grain (512 x 512) for the true-scale MCM desk
// Features bookmatched boards, arched cathedral figure, open walnut wood pores,
// micro-bump pore detail, and satin-oiled grain vs matte-pore roughness contrast
function createDarkWalnutDeskTextures(): PBRTextureTriplet {
  const w = 512;
  const h = 512;

  const aCanvas = document.createElement("canvas");
  aCanvas.width = w;
  aCanvas.height = h;
  const aCtx = aCanvas.getContext("2d");

  const rCanvas = document.createElement("canvas");
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext("2d");

  const bCanvas = document.createElement("canvas");
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext("2d");

  const rand = mulberry32(82107);

  if (aCtx && rCtx && bCtx) {
    aCtx.fillStyle = "#563522";
    aCtx.fillRect(0, 0, w, h);
    // Satin-oiled base roughness (~0.42 before material multiplier)
    rCtx.fillStyle = "#6c6c6c";
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = "#848484";
    bCtx.fillRect(0, 0, w, h);

    // 6 wide bookmatched solid American walnut boards
    const boardCount = 6;
    const boardH = h / boardCount;

    for (let b = 0; b < boardCount; b++) {
      const y0 = Math.round(b * boardH);
      const bh = Math.round((b + 1) * boardH) - y0;

      const tone = (rand() - 0.5) * 20;
      const baseR = Math.round(90 + tone);
      const baseG = Math.round(57 + tone * 0.68);
      const baseB = Math.round(36 + tone * 0.48);

      const grad = aCtx.createLinearGradient(0, y0, 0, y0 + bh);
      grad.addColorStop(0, `rgb(${baseR - 9}, ${baseG - 6}, ${baseB - 4})`);
      grad.addColorStop(0.5, `rgb(${baseR + 6}, ${baseG + 4}, ${baseB + 2})`);
      grad.addColorStop(1, `rgb(${baseR - 7}, ${baseG - 5}, ${baseB - 3})`);
      aCtx.fillStyle = grad;
      aCtx.fillRect(0, y0, w, bh);

      // Subtle per-board satin oil sheen variation (0.37..0.46)
      const roughVal = Math.round(106 + (rand() - 0.5) * 20);
      rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rCtx.fillRect(0, y0, w, bh);

      // Clip cathedral grain & pores cleanly to this board
      aCtx.save();
      bCtx.save();
      rCtx.save();
      aCtx.beginPath();
      aCtx.rect(0, y0, w, bh);
      aCtx.clip();
      bCtx.beginPath();
      bCtx.rect(0, y0, w, bh);
      bCtx.clip();
      rCtx.beginPath();
      rCtx.rect(0, y0, w, bh);
      rCtx.clip();

      // Bookmatched arched cathedral wood-grain figure (nested heartwood rings)
      const cathCount = 2;
      for (let c = 0; c < cathCount; c++) {
        const cx = (0.22 + c * 0.54 + (rand() - 0.5) * 0.14) * w;
        const cy = y0 + bh * (0.35 + rand() * 0.3);
        const maxRx = 90 + rand() * 70;
        const maxRy = bh * (0.42 + rand() * 0.25);
        for (let ring = 1; ring <= 12; ring++) {
          const t = ring / 12;
          const isDarkRing = ring % 2 === 0;
          aCtx.strokeStyle = isDarkRing
            ? `rgba(34, 18, 10, ${(0.14 + (1 - t) * 0.16).toFixed(3)})`
            : `rgba(148, 98, 60, ${(0.08 + (1 - t) * 0.10).toFixed(3)})`;
          aCtx.lineWidth = 0.8 + rand() * 1.1;
          aCtx.beginPath();
          aCtx.ellipse(cx, cy, maxRx * t, maxRy * t, 0, 0, Math.PI * 2);
          aCtx.stroke();

          bCtx.strokeStyle = isDarkRing
            ? "rgba(104, 104, 104, 0.28)"
            : "rgba(154, 154, 154, 0.20)";
          bCtx.lineWidth = 0.8;
          bCtx.beginPath();
          bCtx.ellipse(cx, cy, maxRx * t, maxRy * t, 0, 0, Math.PI * 2);
          bCtx.stroke();

          // Satin oiled smooth latewood vs slightly more matte earlywood bands
          rCtx.strokeStyle = isDarkRing
            ? "rgba(86, 86, 86, 0.32)"
            : "rgba(134, 134, 134, 0.24)";
          rCtx.lineWidth = 1.1;
          rCtx.beginPath();
          rCtx.ellipse(cx, cy, maxRx * t, maxRy * t, 0, 0, Math.PI * 2);
          rCtx.stroke();
        }
      }

      // Flowing walnut grain ribbons
      const phase = rand() * Math.PI * 2;
      const freq = 0.0136 + rand() * 0.016;
      for (let i = 0; i < 44; i++) {
        const gy = y0 + 1 + rand() * (bh - 2);
        const isDark = rand() > 0.34;
        const lw = 0.6 + rand() * 1.4;
        aCtx.strokeStyle = isDark
          ? `rgba(36, 19, 10, ${(0.12 + rand() * 0.22).toFixed(3)})`
          : `rgba(152, 102, 64, ${(0.09 + rand() * 0.14).toFixed(3)})`;
        aCtx.lineWidth = lw;

        bCtx.strokeStyle = isDark
          ? "rgba(100, 100, 100, 0.32)"
          : "rgba(156, 156, 156, 0.22)";
        bCtx.lineWidth = Math.max(0.6, lw * 0.75);

        rCtx.strokeStyle = isDark
          ? "rgba(84, 84, 84, 0.30)"
          : "rgba(128, 128, 128, 0.22)";
        rCtx.lineWidth = Math.max(0.8, lw);

        aCtx.beginPath();
        bCtx.beginPath();
        rCtx.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const wave =
            Math.sin(x * freq + phase + i * 0.28) * 3.0 +
            Math.sin(x * freq * 2.3 + i) * 1.0;
          const clampedY = Math.max(y0 + 1, Math.min(y0 + bh - 1, gy + wave));
          if (x === 0) {
            aCtx.moveTo(x, clampedY);
            bCtx.moveTo(x, clampedY);
            rCtx.moveTo(x, clampedY);
          } else {
            aCtx.lineTo(x, clampedY);
            bCtx.lineTo(x, clampedY);
            rCtx.lineTo(x, clampedY);
          }
        }
        aCtx.stroke();
        bCtx.stroke();
        rCtx.stroke();
      }

      // Fine open American walnut wood pores (recessed micro-bump + distinctly matte roughness)
      for (let p = 0; p < 220; p++) {
        const px = rand() * w;
        const py = y0 + 1 + rand() * (bh - 2);
        const plen = 3 + rand() * 13;
        const ph = 0.6 + rand() * 0.5;
        aCtx.fillStyle = `rgba(26, 13, 6, ${(0.20 + rand() * 0.20).toFixed(2)})`;
        aCtx.fillRect(px, py, plen, ph);

        // Sharp recessed pore channel in bump map
        bCtx.fillStyle = "rgba(48, 48, 48, 0.58)";
        bCtx.fillRect(px, py, plen, ph);

        // Matte open pore contrast against satin-oiled wood surface
        rCtx.fillStyle = "rgba(218, 218, 218, 0.68)";
        rCtx.fillRect(px, py, plen, ph + 0.3);
      }

      aCtx.restore();
      bCtx.restore();
      rCtx.restore();

      // Subtle hairline glue-joint seam between solid walnut boards
      if (b > 0) {
        aCtx.fillStyle = "rgba(28, 14, 7, 0.50)";
        aCtx.fillRect(0, y0, w, 1.0);
        bCtx.fillStyle = "rgba(68, 68, 68, 0.70)";
        bCtx.fillRect(0, y0, w, 1.0);
        rCtx.fillStyle = "rgba(186, 186, 186, 0.65)";
        rCtx.fillRect(0, y0, w, 1.0);
      }
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, roughnessMap, bumpMap };
}

function createWoolFeltTextures(): PBRTextureTriplet {
  const w = 512;
  const h = 512;

  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  const rand = mulberry32(10733);

  // Periodic wrap helper so every cloud, pore, and curved wool fiber tiles seamlessly
  const drawWrapped = (
    x: number,
    y: number,
    pad: number,
    fn: (ox: number, oy: number) => void,
  ): void => {
    const oxList = [0];
    if (x - pad < 0) oxList.push(w);
    else if (x + pad > w) oxList.push(-w);

    const oyList = [0];
    if (y - pad < 0) oyList.push(h);
    else if (y + pad > h) oyList.push(-h);

    for (const ox of oxList) {
      for (const oy of oyList) {
        fn(ox, oy);
      }
    }
  };

  if (aCtx && rCtx && bCtx) {
    // Rich deep heather charcoal merino wool base
    aCtx.fillStyle = "#2d2b2a";
    aCtx.fillRect(0, 0, w, h);

    // Base wool nap roughness (~0.91 -> 232; fibers range 0.80..0.98)
    rCtx.fillStyle = "rgb(232, 232, 232)";
    rCtx.fillRect(0, 0, w, h);

    // Mid-low neutral felt matrix height
    bCtx.fillStyle = "#7a7a7a";
    bCtx.fillRect(0, 0, w, h);

    // Soft seamlessly-wrapped carded wool tonal mottling
    for (let i = 0; i < 72; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 18 + rand() * 44;
      const light = rand() > 0.48;
      drawWrapped(cx, cy, r + 2, (ox, oy) => {
        const px = cx + ox;
        const py = cy + oy;
        const ag = aCtx.createRadialGradient(px, py, 2, px, py, r);
        ag.addColorStop(
          0,
          light ? "rgba(68, 64, 60, 0.16)" : "rgba(24, 22, 21, 0.18)",
        );
        ag.addColorStop(1, "rgba(45, 43, 42, 0)");
        aCtx.fillStyle = ag;
        aCtx.fillRect(px - r, py - r, r * 2, r * 2);

        const bg = bCtx.createRadialGradient(px, py, 2, px, py, r);
        bg.addColorStop(
          0,
          light ? "rgba(156, 156, 156, 0.16)" : "rgba(92, 92, 92, 0.16)",
        );
        bg.addColorStop(1, "rgba(122, 122, 122, 0)");
        bCtx.fillStyle = bg;
        bCtx.fillRect(px - r, py - r, r * 2, r * 2);
      });
    }

    // Dark recessed felted pore pits between interlocking wool bundles
    for (let i = 0; i < 480; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const rx = 0.9 + rand() * 1.9;
      const ry = 0.7 + rand() * 1.5;
      const rot = rand() * Math.PI;
      const alpha = (0.34 + rand() * 0.24).toFixed(2);
      drawWrapped(x, y, Math.max(rx, ry) + 2, (ox, oy) => {
        aCtx.fillStyle = `rgba(18, 17, 16, ${alpha})`;
        aCtx.beginPath();
        aCtx.ellipse(x + ox, y + oy, rx, ry, rot, 0, Math.PI * 2);
        aCtx.fill();

        bCtx.fillStyle = "rgba(28, 28, 28, 0.68)";
        bCtx.beginPath();
        bCtx.ellipse(x + ox, y + oy, rx * 1.05, ry * 1.05, rot, 0, Math.PI * 2);
        bCtx.fill();

        // Deep felt pores are ultra-matte (~0.98 -> 250)
        rCtx.fillStyle = "rgba(250, 250, 250, 0.85)";
        rCtx.beginPath();
        rCtx.ellipse(x + ox, y + oy, rx * 1.15, ry * 1.15, rot, 0, Math.PI * 2);
        rCtx.fill();
      });
    }

    aCtx.lineCap = "round";
    bCtx.lineCap = "round";
    rCtx.lineCap = "round";

    // Thousands of interlocking curved felted merino wool fibers
    for (let i = 0; i < 6400; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 3.2 + rand() * 8.6;
      const ang = rand() * Math.PI * 2;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;
      // Organic perpendicular bow for genuine curved wool strands
      const bend = (rand() - 0.5) * len * 0.68;
      const cx = x + dx * 0.5 - Math.sin(ang) * bend;
      const cy = y + dy * 0.5 + Math.cos(ang) * bend;
      const x2 = x + dx;
      const y2 = y + dy;
      const pad = len + Math.abs(bend) + 2;

      const pick = rand();
      let aStyle: string;
      let bStyle: string;
      let rStyle: string;
      if (pick < 0.30) {
        // Deep charcoal under-fiber (#2b2a29 / shadow)
        aStyle =
          rand() > 0.45
            ? "rgba(43, 42, 41, 0.48)"
            : "rgba(26, 25, 24, 0.46)";
        bStyle = "rgba(74, 74, 74, 0.46)";
        rStyle = "rgba(244, 244, 244, 0.56)"; // ~0.96
      } else if (pick < 0.66) {
        // Warm slate merino body fiber (#3c3a38)
        aStyle =
          rand() > 0.5
            ? "rgba(60, 58, 56, 0.46)"
            : "rgba(74, 71, 68, 0.42)";
        bStyle = "rgba(188, 188, 188, 0.48)";
        rStyle = "rgba(216, 216, 216, 0.52)"; // ~0.85
      } else if (pick < 0.88) {
        // Mid heather charcoal-taupe strand
        aStyle = "rgba(92, 87, 82, 0.36)";
        bStyle = "rgba(222, 222, 222, 0.52)";
        rStyle = "rgba(210, 210, 210, 0.54)"; // ~0.82
      } else {
        // Subtle heather oatmeal merino flecks (#66615b & warm oat highlights)
        aStyle =
          rand() > 0.38
            ? "rgba(102, 97, 91, 0.42)"
            : "rgba(142, 134, 123, 0.32)";
        bStyle = "rgba(246, 246, 246, 0.58)";
        rStyle = "rgba(204, 204, 204, 0.60)"; // ~0.80 on raised fibers
      }

      const lwA = 0.55 + rand() * 0.68;
      const lwB = 0.65 + rand() * 0.65;
      const lwR = 0.8 + rand() * 0.6;

      drawWrapped(x, y, pad, (ox, oy) => {
        aCtx.strokeStyle = aStyle;
        aCtx.lineWidth = lwA;
        aCtx.beginPath();
        aCtx.moveTo(x + ox, y + oy);
        aCtx.quadraticCurveTo(cx + ox, cy + oy, x2 + ox, y2 + oy);
        aCtx.stroke();

        bCtx.strokeStyle = bStyle;
        bCtx.lineWidth = lwB;
        bCtx.beginPath();
        bCtx.moveTo(x + ox, y + oy);
        bCtx.quadraticCurveTo(cx + ox, cy + oy, x2 + ox, y2 + oy);
        bCtx.stroke();

        rCtx.strokeStyle = rStyle;
        rCtx.lineWidth = lwR;
        rCtx.beginPath();
        rCtx.moveTo(x + ox, y + oy);
        rCtx.quadraticCurveTo(cx + ox, cy + oy, x2 + ox, y2 + oy);
        rCtx.stroke();
      });
    }

    // Crisp top-nap micro-fuzz wisps for close-up tactile relief
    for (let i = 0; i < 1600; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 1.6 + rand() * 3.8;
      const ang = rand() * Math.PI * 2;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;
      const bend = (rand() - 0.5) * len * 0.75;
      const cx = x + dx * 0.5 - Math.sin(ang) * bend;
      const cy = y + dy * 0.5 + Math.cos(ang) * bend;
      const x2 = x + dx;
      const y2 = y + dy;
      const isHighlight = rand() > 0.45;
      const aStyle = isHighlight
        ? "rgba(118, 111, 103, 0.28)"
        : "rgba(30, 28, 27, 0.34)";
      const bStyle = isHighlight
        ? "rgba(252, 252, 252, 0.52)"
        : "rgba(54, 54, 54, 0.46)";

      drawWrapped(x, y, len + 2, (ox, oy) => {
        aCtx.strokeStyle = aStyle;
        aCtx.lineWidth = 0.55;
        aCtx.beginPath();
        aCtx.moveTo(x + ox, y + oy);
        aCtx.quadraticCurveTo(cx + ox, cy + oy, x2 + ox, y2 + oy);
        aCtx.stroke();

        bCtx.strokeStyle = bStyle;
        bCtx.lineWidth = 0.6;
        bCtx.beginPath();
        bCtx.moveTo(x + ox, y + oy);
        bCtx.quadraticCurveTo(cx + ox, cy + oy, x2 + ox, y2 + oy);
        bCtx.stroke();
      });
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.5, 2.5);
  map.anisotropy = 8;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3.5, 2.5);
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.5, 2.5);
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, roughnessMap, bumpMap };
}

// Non-tiled razor-sharp recessed perimeter stitch groove ribbon along a 2D shape (mapped to XZ)
function createStitchGrooveGeometry(
  shape: THREE.Shape,
  halfWidth: number,
  segments: number,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segments; i++) {
    const u = (i % segments) / segments;
    const pt = shape.getPointAt(u);
    const tan = shape.getTangentAt(u);
    // 2D (x, y) -> 3D (x, 0, -y); outward normal in XZ is (tan.y, 0, tan.x)
    const nx = tan.y;
    const nz = tan.x;
    const len = Math.hypot(nx, nz) || 1;
    const ox = (nx / len) * halfWidth;
    const oz = (nz / len) * halfWidth;

    const px = pt.x;
    const pz = -pt.y;

    // Inner then outer vertex
    positions.push(px - ox, 0, pz - oz);
    normals.push(0, 1, 0);
    positions.push(px + ox, 0, pz + oz);
    normals.push(0, 1, 0);

    if (i < segments) {
      const base = i * 2;
      indices.push(base, base + 1, base + 3);
      indices.push(base, base + 3, base + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geo.setIndex(indices);
  return geo;
}

// Non-tiled raised 3D saddle-stitch thread dashes merged into one BufferGeometry
function createSaddleStitchDashesGeometry(
  shape: THREE.Shape,
  pitch: number,
  dashLen: number,
  halfWidth: number,
  ridgeHeight: number,
): THREE.BufferGeometry {
  const totalLen = shape.getLength();
  const count = Math.max(16, Math.round(totalLen / pitch));
  const halfDu = (dashLen * 0.5) / totalLen;
  const crownDu = halfDu * 0.58;

  const positions: number[] = [];
  const indices: number[] = [];

  const samplePair = (
    uRaw: number,
    y: number,
    hw: number,
  ): [number, number, number, number, number, number] => {
    const u = ((uRaw % 1) + 1) % 1;
    const pt = shape.getPointAt(u);
    const tan = shape.getTangentAt(u);
    const nx = tan.y;
    const nz = tan.x;
    const len = Math.hypot(nx, nz) || 1;
    const ox = (nx / len) * hw;
    const oz = (nz / len) * hw;
    const px = pt.x;
    const pz = -pt.y;
    return [px - ox, y, pz - oz, px + ox, y, pz + oz];
  };

  for (let i = 0; i < count; i++) {
    const uMid = (i + 0.5) / count;
    const base = i * 8;

    const r0 = samplePair(uMid - halfDu, 0, halfWidth * 0.72);
    const r1 = samplePair(uMid - crownDu, ridgeHeight, halfWidth);
    const r2 = samplePair(uMid + crownDu, ridgeHeight, halfWidth);
    const r3 = samplePair(uMid + halfDu, 0, halfWidth * 0.72);

    positions.push(...r0, ...r1, ...r2, ...r3);

    // 3 quads along the stitch arch (dip-in -> crown -> dip-out)
    for (let s = 0; s < 3; s++) {
      const a = base + s * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createStonewareMugTextures(): TexturePair {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  const rand = mulberry32(55219);

  if (aCtx && bCtx) {
    const glazeGrad = aCtx.createLinearGradient(0, 0, 0, size);
    glazeGrad.addColorStop(0.0, "#ece4d7");
    glazeGrad.addColorStop(0.45, "#e6ddd0");
    glazeGrad.addColorStop(0.84, "#dfd4c3");
    glazeGrad.addColorStop(1.0, "#d8cbb8");
    aCtx.fillStyle = glazeGrad;
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y++) {
      const ring =
        Math.sin(y * 0.22) * 0.5 +
        Math.sin(y * 0.61 + 1.2) * 0.35 +
        Math.sin(y * 0.08) * 0.4;
      const bv = Math.max(0, Math.min(255, Math.round(128 + ring * 16)));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, size, 1);
    }

    // Raw terracotta clay foot band
    aCtx.beginPath();
    const glazeLineY = size * 0.84;
    aCtx.moveTo(0, size);
    aCtx.lineTo(0, glazeLineY);
    for (let x = 0; x <= size; x += 8) {
      const wave =
        Math.sin((x / size) * Math.PI * 6) * 4.5 +
        Math.sin((x / size) * Math.PI * 14 + 1.1) * 2.0;
      aCtx.lineTo(x, glazeLineY + wave);
    }
    aCtx.lineTo(size, size);
    aCtx.closePath();

    const clayGrad = aCtx.createLinearGradient(0, glazeLineY, 0, size);
    clayGrad.addColorStop(0, "#b88c6c");
    clayGrad.addColorStop(0.5, "#aa7e5f");
    clayGrad.addColorStop(1, "#9d7255");
    aCtx.fillStyle = clayGrad;
    aCtx.fill();

    // Mineral iron speckles
    for (let i = 0; i < 1600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.5 + rand() * 1.4;
      const dark = rand() > 0.25;
      aCtx.fillStyle = dark
        ? `rgba(74, 58, 46, ${(0.22 + rand() * 0.45).toFixed(2)})`
        : `rgba(148, 118, 92, ${(0.18 + rand() * 0.3).toFixed(2)})`;
      aCtx.beginPath();
      aCtx.arc(x, y, r, 0, Math.PI * 2);
      aCtx.fill();

      bCtx.fillStyle = "rgba(96, 96, 96, 0.45)";
      bCtx.beginPath();
      bCtx.arc(x, y, r * 0.85, 0, Math.PI * 2);
      bCtx.fill();
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createCoffeeCremaTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(71042);

  if (ctx) {
    const cx = size * 0.5;
    const cy = size * 0.5;
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.5);
    grad.addColorStop(0.0, "#1c100a");
    grad.addColorStop(0.55, "#26150c");
    grad.addColorStop(0.76, "#4d2b15");
    grad.addColorStop(0.9, "#8a5a32");
    grad.addColorStop(0.97, "#a67648");
    grad.addColorStop(1.0, "#5c391d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 320; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = size * (0.36 + rand() * 0.13);
      const x = cx + Math.cos(ang) * dist;
      const y = cy + Math.sin(ang) * dist;
      const r = 0.6 + rand() * 1.6;
      ctx.fillStyle = `rgba(196, 152, 102, ${(0.12 + rand() * 0.24).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createCorkCoasterTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(31921);

  if (ctx) {
    ctx.fillStyle = "#b0885c";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 1400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 2 + rand() * 7;
      const h = 1.5 + rand() * 5;
      const pick = rand();
      ctx.fillStyle =
        pick < 0.35
          ? "rgba(136, 98, 60, 0.45)"
          : pick < 0.72
            ? "rgba(198, 160, 114, 0.42)"
            : "rgba(92, 62, 36, 0.35)";
      ctx.fillRect(x, y, w, h);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createLinenCoverTextures(): TexturePair {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  const rand = mulberry32(28841);

  if (aCtx && bCtx) {
    aCtx.fillStyle = "#d8ccb8";
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 3) {
      const shade = Math.round((rand() - 0.5) * 14);
      aCtx.fillStyle = `rgba(${208 + shade}, ${196 + shade}, ${176 + shade}, 0.42)`;
      aCtx.fillRect(0, y, size, 1.4);

      const bv = 128 + (y % 6 === 0 ? 22 : -18);
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.55)`;
      bCtx.fillRect(0, y, size, 1.4);
    }

    for (let x = 0; x < size; x += 3) {
      const shade = Math.round((rand() - 0.5) * 14);
      aCtx.fillStyle = `rgba(${198 + shade}, ${186 + shade}, ${166 + shade}, 0.34)`;
      aCtx.fillRect(x, 0, 1.4, size);

      const bv = 128 + (x % 6 === 0 ? 18 : -16);
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.48)`;
      bCtx.fillRect(x, 0, 1.4, size);
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.2, 2.8);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.2, 2.8);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createPageEdgesTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(49102);

  if (ctx) {
    ctx.fillStyle = "#f4eee2";
    ctx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y += 2) {
      const tone = 216 + Math.round((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${tone}, ${tone - 6}, ${tone - 15})`;
      ctx.fillRect(0, y, w, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// Custom Procedural Geometries (1:1 Real-World Scale)
// ---------------------------------------------------------------------------

// True-scale artisanal mug: height = 0.95 (9.5 cm), radius = 0.41 (8.2 cm dia)
function createStonewareMugGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const baseR = 0.365;
  const bellyR = 0.41;
  const rimR = 0.402;
  const height = 0.95;
  const wallT = 0.042;

  pts.push(new THREE.Vector2(0.0001, 0.008));
  pts.push(new THREE.Vector2(baseR - 0.06, 0.008));
  pts.push(new THREE.Vector2(baseR - 0.042, 0.0));
  pts.push(new THREE.Vector2(baseR, 0.0));
  pts.push(new THREE.Vector2(baseR + 0.018, 0.032));

  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const y = 0.032 + (height - 0.022 - 0.032) * t;
    const belly = Math.sin(t * Math.PI) * 0.028;
    const r = baseR + 0.018 + (rimR - (baseR + 0.018)) * t + belly;
    pts.push(new THREE.Vector2(r, y));
  }

  const lipMid = rimR - wallT * 0.5;
  const lipR = wallT * 0.5;
  const lipCenterY = height - lipR;
  for (let i = 0; i <= 8; i++) {
    const a = (Math.PI * i) / 8;
    pts.push(
      new THREE.Vector2(
        lipMid + Math.cos(a) * lipR,
        lipCenterY + Math.sin(a) * lipR,
      ),
    );
  }

  const innerFloorY = 0.095;
  for (let i = 10; i >= 1; i--) {
    const t = i / 10;
    const y = innerFloorY + (height - 0.026 - innerFloorY) * t;
    const r =
      bellyR - wallT - 0.028 * (1 - t) + Math.sin(t * Math.PI) * 0.018;
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(0.0001, innerFloorY));

  const geo = new THREE.LatheGeometry(pts, 56);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Main Builder (ALL Desk Props 100% Stationary & Matrix-Frozen!)
// ---------------------------------------------------------------------------

export function buildCozyDeskProps(): CozyDeskProps {
  const group = new THREE.Group();
  group.name = "CozyDeskProps";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  // Shared PBR materials
  const walnutTex = createDarkWalnutDeskTextures();
  trackTex(walnutTex.map);
  trackTex(walnutTex.roughnessMap);
  trackTex(walnutTex.bumpMap);

  const walnutDeskMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: walnutTex.map,
      roughnessMap: walnutTex.roughnessMap,
      bumpMap: walnutTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.78,
      metalness: 0.03,
      clearcoat: 0.24,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.78,
    }),
  );

  const walnutLegMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnutTex.map,
      color: 0xd4b296,
      roughness: 0.52,
      metalness: 0.03,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfa75e,
      roughness: 0.26,
      metalness: 0.88,
    }),
  );

  // =========================================================================
  // 1. TRUE-SCALE MID-CENTURY DARK WALNUT DESK
  //    14.8 x 7.2 x 0.38 (148 cm x 72 cm x 3.8 cm), top flush at y = 0.0
  //    Height 7.4 units (74 cm) down to PLATFORM_Y = -7.4
  // =========================================================================
  {
    const deskGroup = new THREE.Group();
    deskGroup.name = "MCMWalnutDesk";
    group.add(deskGroup);

    const deskW = 14.8;
    const deskD = 7.2;
    const deskT = 0.38;
    const bevelT = 0.042;
    const coreT = deskT - bevelT * 2; // 0.296 -> total thickness 0.38

    const topShape = createRoundedRectShape(
      deskW - bevelT * 2,
      deskD - bevelT * 2,
      0.16,
    );
    const desktopGeo = trackGeo(
      new THREE.ExtrudeGeometry(topShape, {
        depth: coreT,
        bevelEnabled: true,
        bevelThickness: bevelT,
        bevelSize: bevelT,
        bevelSegments: 3,
        curveSegments: 14,
      }),
    );
    normalizeExtrudeTopUVs(desktopGeo, deskW, deskD);
    desktopGeo.rotateX(-Math.PI / 2);

    const desktopMesh = new THREE.Mesh(desktopGeo, walnutDeskMat);
    // Top bevel sits at y = coreT + bevelT; shift by -(deskT - bevelT) so top is flush at y = 0.0
    desktopMesh.position.y = -(deskT - bevelT);
    desktopMesh.castShadow = true;
    desktopMesh.receiveShadow = true;
    deskGroup.add(desktopMesh);

    // Recessed slim MCM walnut apron (height = 0.85) with 2 brushed-brass drawer pulls
    const apronW = deskW - 1.5; // 13.3
    const apronD = deskD - 1.3; // 5.9
    const apronH = 0.85;
    const apronGeo = trackGeo(new THREE.BoxGeometry(apronW, apronH, apronD));
    const apronMesh = new THREE.Mesh(apronGeo, walnutLegMat);
    apronMesh.position.set(0, -deskT - apronH * 0.5 + 0.01, 0);
    apronMesh.castShadow = true;
    apronMesh.receiveShadow = true;
    deskGroup.add(apronMesh);

    // Understated brushed-brass drawer pulls on the front apron
    const pullBarGeo = trackGeo(new THREE.BoxGeometry(0.92, 0.085, 0.09));
    const pullStandGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.08, 0.14));
    for (const px of [-3.65, 3.65]) {
      const pullY = -deskT - apronH * 0.52;
      const pullZ = apronD * 0.5;
      const bar = new THREE.Mesh(pullBarGeo, brassMat);
      bar.position.set(px, pullY, pullZ + 0.12);
      bar.castShadow = true;
      deskGroup.add(bar);

      for (const ox of [-0.34, 0.34]) {
        const stand = new THREE.Mesh(pullStandGeo, brassMat);
        stand.position.set(px + ox, pullY, pullZ + 0.05);
        deskGroup.add(stand);
      }
    }

    // 4 sleek splayed tapered walnut legs descending cleanly to PLATFORM_Y (-7.4)
    // with solid brushed-brass ferrules
    const legTopY = -deskT - 0.04;
    const legBotY = PLATFORM_Y;
    const legCorners: ReadonlyArray<{
      readonly top: readonly [number, number, number];
      readonly bot: readonly [number, number, number];
    }> = [
      { top: [-6.35, legTopY, -2.65], bot: [-6.88, legBotY, -3.05] },
      { top: [6.35, legTopY, -2.65], bot: [6.88, legBotY, -3.05] },
      { top: [-6.35, legTopY, 2.65], bot: [-6.88, legBotY, 3.05] },
      { top: [6.35, legTopY, 2.65], bot: [6.88, legBotY, 3.05] },
    ];

    const upVec = new THREE.Vector3(0, 1, 0);
    for (const corner of legCorners) {
      const pTop = new THREE.Vector3(...corner.top);
      const pBot = new THREE.Vector3(...corner.bot);
      const diff = pTop.clone().sub(pBot);
      const len = diff.length();
      const mid = pBot.clone().addScaledVector(diff, 0.5);
      const quat = new THREE.Quaternion().setFromUnitVectors(
        upVec,
        diff.clone().normalize(),
      );

      const legHolder = new THREE.Group();
      legHolder.position.copy(mid);
      legHolder.quaternion.copy(quat);

      const legGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.115, len, 20));
      const legMesh = new THREE.Mesh(legGeo, walnutLegMat);
      legMesh.castShadow = true;
      legMesh.receiveShadow = true;
      legHolder.add(legMesh);

      const ferruleH = 0.52;
      const ferruleGeo = trackGeo(
        new THREE.CylinderGeometry(0.128, 0.112, ferruleH, 20),
      );
      const ferruleMesh = new THREE.Mesh(ferruleGeo, brassMat);
      ferruleMesh.position.y = -len * 0.5 + ferruleH * 0.5;
      legHolder.add(ferruleMesh);

      deskGroup.add(legHolder);
    }
  }

  // =========================================================================
  // 2. HYPER-TACTILE MERINO WOOL FELT DESK MAT
  //    3.22 x 2.58 x 0.04 (32.2 x 25.8 cm), centered at (0, 0, 0.15)
  //    x in [-1.61, +1.61] -> leaves bare dark walnut at x < -1.61 so the
  //    glasslight water tumbler at (-1.94, 0, -0.15) sits cleanly on walnut!
  // =========================================================================
  {
    const matGroup = new THREE.Group();
    matGroup.name = "MerinoWoolFeltMat";
    matGroup.position.set(0, 0, 0.15);
    group.add(matGroup);

    const matW = 3.22;
    const matD = 2.58;
    const bevelT = 0.008;
    const bevelSize = 0.01;
    const matCoreT = 0.024; // 0.024 + 2 * 0.008 = 0.04 exact total height
    const cornerR = 0.2;

    const feltShape = createRoundedRectShape(
      matW - bevelSize * 2,
      matD - bevelSize * 2,
      cornerR,
    );
    const feltGeo = trackGeo(
      new THREE.ExtrudeGeometry(feltShape, {
        depth: matCoreT,
        bevelEnabled: true,
        bevelThickness: bevelT,
        bevelSize,
        bevelSegments: 3,
        curveSegments: 16,
      }),
    );
    normalizeExtrudeTopUVs(feltGeo, matW, matD);
    feltGeo.rotateX(-Math.PI / 2);

    const feltTex = createWoolFeltTextures();
    trackTex(feltTex.map);
    trackTex(feltTex.roughnessMap);
    trackTex(feltTex.bumpMap);

    const feltMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: feltTex.map,
        roughnessMap: feltTex.roughnessMap,
        bumpMap: feltTex.bumpMap,
        bumpScale: 0.034,
        roughness: 1.0,
        metalness: 0.0,
      }),
    );

    const feltMesh = new THREE.Mesh(feltGeo, feltMat);
    feltMesh.position.y = bevelT;
    feltMesh.castShadow = true;
    feltMesh.receiveShadow = true;
    matGroup.add(feltMesh);

    // Non-tiled razor-sharp saddle-stitched perimeter border (groove + raised thread dashes)
    const stitchInset = 0.075;
    const stitchShape = createRoundedRectShape(
      matW - stitchInset * 2,
      matD - stitchInset * 2,
      Math.max(0.06, cornerR - stitchInset),
    );
    const matTopY = matCoreT + bevelT * 2; // 0.04

    const grooveGeo = trackGeo(
      createStitchGrooveGeometry(stitchShape, 0.0075, 160),
    );
    const grooveMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x161514,
        roughness: 0.98,
        metalness: 0.0,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    );
    const grooveMesh = new THREE.Mesh(grooveGeo, grooveMat);
    grooveMesh.position.y = matTopY + 0.0006;
    grooveMesh.receiveShadow = true;
    matGroup.add(grooveMesh);

    const stitchGeo = trackGeo(
      createSaddleStitchDashesGeometry(
        stitchShape,
        0.064,
        0.036,
        0.0042,
        0.0028,
      ),
    );
    const stitchMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x91887d,
        roughness: 0.86,
        metalness: 0.0,
      }),
    );
    const stitchMesh = new THREE.Mesh(stitchGeo, stitchMat);
    stitchMesh.position.y = matTopY + 0.0008;
    stitchMesh.receiveShadow = true;
    matGroup.add(stitchMesh);
  }

  // =========================================================================
  // 3. ARTISANAL SPECKLED STONEWARE COFFEE MUG + CORK COASTER (+2.26, 0, 0.18)
  //    True-scale: 0.95 tall (9.5 cm), 0.41 radius (8.2 cm dia),
  //    resting on a 0.52-radius cork coaster peeking on the right flank
  // =========================================================================
  {
    const mugGroup = new THREE.Group();
    mugGroup.name = "StonewareCoffeeMug";
    mugGroup.position.set(2.26, 0, 0.18);
    mugGroup.rotation.y = 0.62;
    group.add(mugGroup);

    const coasterH = 0.045;
    const coasterPts = [
      new THREE.Vector2(0.0001, 0),
      new THREE.Vector2(0.51, 0),
      new THREE.Vector2(0.52, 0.01),
      new THREE.Vector2(0.52, coasterH - 0.01),
      new THREE.Vector2(0.51, coasterH),
      new THREE.Vector2(0.0001, coasterH),
    ];
    const coasterGeo = trackGeo(new THREE.LatheGeometry(coasterPts, 48));
    coasterGeo.computeVertexNormals();

    const corkTex = trackTex(createCorkCoasterTexture());
    const coasterMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: corkTex,
        bumpMap: corkTex,
        bumpScale: 0.008,
        roughness: 0.88,
        metalness: 0.0,
      }),
    );

    const coasterMesh = new THREE.Mesh(coasterGeo, coasterMat);
    coasterMesh.castShadow = true;
    coasterMesh.receiveShadow = true;
    mugGroup.add(coasterMesh);

    const mugGeo = trackGeo(createStonewareMugGeometry());
    const stonewareTex = createStonewareMugTextures();
    trackTex(stonewareTex.map);
    trackTex(stonewareTex.bumpMap);

    const mugMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: stonewareTex.map,
        bumpMap: stonewareTex.bumpMap,
        bumpScale: 0.007,
        roughness: 0.54,
        metalness: 0.0,
        clearcoat: 0.18,
        clearcoatRoughness: 0.42,
      }),
    );

    const mugBody = new THREE.Mesh(mugGeo, mugMat);
    mugBody.position.y = coasterH;
    mugBody.castShadow = true;
    mugBody.receiveShadow = true;
    mugGroup.add(mugBody);

    // Ergonomic curved stoneware handle
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.39, 0.74, 0),
      new THREE.Vector3(0.58, 0.74, 0),
      new THREE.Vector3(0.66, 0.54, 0),
      new THREE.Vector3(0.585, 0.28, 0),
      new THREE.Vector3(0.38, 0.24, 0),
    ]);
    const handleGeo = trackGeo(
      new THREE.TubeGeometry(handleCurve, 28, 0.048, 16, false),
    );
    handleGeo.scale(1.0, 1.0, 0.72);
    const handleMesh = new THREE.Mesh(handleGeo, mugMat);
    handleMesh.position.y = coasterH;
    handleMesh.castShadow = true;
    handleMesh.receiveShadow = true;
    mugGroup.add(handleMesh);

    // Rich dark coffee / crema surface inside the mug
    const coffeeTex = trackTex(createCoffeeCremaTexture());
    const coffeeGeo = trackGeo(new THREE.CircleGeometry(0.368, 48));
    coffeeGeo.rotateX(-Math.PI / 2);

    const coffeeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: coffeeTex,
        roughness: 0.08,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
      }),
    );
    const coffeeMesh = new THREE.Mesh(coffeeGeo, coffeeMat);
    coffeeMesh.position.y = coasterH + 0.77;
    coffeeMesh.receiveShadow = true;
    mugGroup.add(coffeeMesh);
  }

  // Delicate translucent rising coffee steam curl above the stoneware mug (+2.26, 0.84, 0.18),
  // drifting subtly in the live coastal breeze and backlit by sun or Liquid Retina glow!
  const steamTime = { value: 0 };
  const steamWind = { value: new THREE.Vector2(0.85, 0.25) };
  const steamTint = { value: new THREE.Color(0xfff0dc) };
  const steamOpacity = { value: 0.24 };
  {
    const steamGeo = trackGeo(new THREE.PlaneGeometry(0.72, 1.08, 8, 16));
    const steamMat = trackMat(
      new THREE.ShaderMaterial({
        vertexShader: /* glsl */ `
          uniform float uTime;
          uniform vec2 uWind;
          varying vec2 vUv;
          void main() {
            vUv = uv;
            // Billboard horizontally toward camera while curling upward in world space
            float h = uv.y;
            vec3 worldBase = vec3(2.26, 0.96, 0.18);
            vec3 toCam = normalize(cameraPosition - worldBase);
            vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
            float curl = sin(h * 5.2 - uTime * 1.45) * 0.085 * h
                       + cos(h * 8.4 - uTime * 2.1) * 0.035 * h;
            vec3 wp = worldBase
                    + right * ((uv.x - 0.5) * (0.48 + h * 0.42) + curl)
                    + vec3(0.0, h * 1.05, 0.0)
                    + vec3(uWind.x, 0.0, uWind.y) * (h * h * 0.16);
            gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform float uTime;
          uniform vec3 uSteamTint;
          uniform float uOpacity;
          varying vec2 vUv;

          float h21(vec2 p) {
            p = fract(p * vec2(127.1, 311.7));
            p += dot(p, p + 34.5);
            return fract(p.x * p.y);
          }
          float n2(vec2 p) {
            vec2 i = floor(p);
            vec2 f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x),
                       mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
          }

          void main() {
            float xCentered = (vUv.x - 0.5) * 2.0;
            float wispA = n2(vec2(vUv.x * 3.8 + sin(vUv.y * 4.0 - uTime * 0.9) * 0.45, vUv.y * 3.2 - uTime * 0.72));
            float wispB = n2(vec2(vUv.x * 7.2 - cos(vUv.y * 5.5 - uTime * 1.2) * 0.35, vUv.y * 5.8 - uTime * 1.15));
            float plume = smoothstep(0.34, 0.78, wispA * 0.65 + wispB * 0.35);
            float radial = exp(-xCentered * xCentered * (3.2 - vUv.y * 1.4));
            float vertEnv = smoothstep(0.0, 0.16, vUv.y) * pow(1.0 - vUv.y, 1.45);
            float alpha = plume * radial * vertEnv * uOpacity;
            if (alpha < 0.003) discard;
            gl_FragColor = vec4(uSteamTint * alpha, alpha);
          }
        `,
        uniforms: {
          uTime: steamTime,
          uWind: steamWind,
          uSteamTint: steamTint,
          uOpacity: steamOpacity,
        },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        toneMapped: false,
      }),
    );
    const steamMesh = new THREE.Mesh(steamGeo, steamMat);
    steamMesh.name = "CoffeeMugSteamWisps";
    steamMesh.frustumCulled = false;
    steamMesh.renderOrder = 4;
    group.add(steamMesh);
  }

  // =========================================================================
  // 4. A5 LINEN HARDCOVER NOTEBOOK + MACHINED BRASS/BLACK PEN (-3.65, 0, -0.75)
  //    True-scale A5: 2.10 x 1.48 x 0.18 (21 x 14.8 x 1.8 cm),
  //    positioned further left so it never crowds the water glass or blocks sunset light
  // =========================================================================
  {
    const nbGroup = new THREE.Group();
    nbGroup.name = "A5LinenNotebook";
    nbGroup.position.set(-3.65, 0, -0.75);
    nbGroup.rotation.y = 0.24;
    group.add(nbGroup);

    const nbW = 1.48; // 14.8 cm
    const nbD = 2.1; // 21.0 cm
    const nbH = 0.18; // 1.8 cm
    const coverT = 0.024;
    const pageH = nbH - coverT * 2; // 0.132

    const linenTex = createLinenCoverTextures();
    trackTex(linenTex.map);
    trackTex(linenTex.bumpMap);

    const linenMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: linenTex.map,
        bumpMap: linenTex.bumpMap,
        bumpScale: 0.008,
        roughness: 0.88,
        metalness: 0.0,
      }),
    );

    const coverShape = createNotebookCoverShape(nbW, nbD, 0.09);
    const coverGeo = trackGeo(
      new THREE.ExtrudeGeometry(coverShape, {
        depth: coverT,
        bevelEnabled: true,
        bevelThickness: 0.004,
        bevelSize: 0.004,
        bevelSegments: 2,
        curveSegments: 12,
      }),
    );
    normalizeExtrudeTopUVs(coverGeo, nbW, nbD);
    coverGeo.rotateX(-Math.PI / 2);

    const bottomCover = new THREE.Mesh(coverGeo, linenMat);
    bottomCover.position.y = 0.004;
    bottomCover.castShadow = true;
    bottomCover.receiveShadow = true;
    nbGroup.add(bottomCover);

    const topCover = new THREE.Mesh(coverGeo, linenMat);
    topCover.position.y = coverT + pageH + 0.004;
    topCover.castShadow = true;
    topCover.receiveShadow = true;
    nbGroup.add(topCover);

    const spineGeo = trackGeo(
      new THREE.CylinderGeometry(
        nbH * 0.5,
        nbH * 0.5,
        nbD,
        16,
        1,
        false,
        Math.PI,
        Math.PI,
      ),
    );
    spineGeo.rotateX(Math.PI / 2);
    const spineMesh = new THREE.Mesh(spineGeo, linenMat);
    spineMesh.position.set(-nbW * 0.5 + 0.006, nbH * 0.5, 0);
    spineMesh.castShadow = true;
    spineMesh.receiveShadow = true;
    nbGroup.add(spineMesh);

    const pageTex = trackTex(createPageEdgesTexture());
    const pageEdgeMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: pageTex,
        roughness: 0.86,
        metalness: 0.0,
      }),
    );
    const pageShape = createNotebookCoverShape(nbW - 0.06, nbD - 0.07, 0.07);
    const pageGeo = trackGeo(
      new THREE.ExtrudeGeometry(pageShape, {
        depth: pageH,
        bevelEnabled: false,
        curveSegments: 10,
      }),
    );
    pageGeo.rotateX(-Math.PI / 2);
    const pageMesh = new THREE.Mesh(pageGeo, pageEdgeMat);
    pageMesh.position.set(-0.012, coverT + 0.004, 0);
    pageMesh.castShadow = true;
    pageMesh.receiveShadow = true;
    nbGroup.add(pageMesh);

    // Elastic closure strap
    const strapMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2d2b29,
        roughness: 0.85,
        metalness: 0.0,
      }),
    );
    const strapGeo = trackGeo(new THREE.BoxGeometry(0.08, nbH + 0.012, nbD + 0.018));
    const strapMesh = new THREE.Mesh(strapGeo, strapMat);
    strapMesh.position.set(nbW * 0.34, nbH * 0.5 + 0.004, 0);
    strapMesh.castShadow = true;
    strapMesh.receiveShadow = true;
    nbGroup.add(strapMesh);

    // Burgundy ribbon bookmark
    const ribbonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.11, nbH * 0.45, nbD * 0.44),
      new THREE.Vector3(0.13, nbH * 0.32, nbD * 0.54),
      new THREE.Vector3(0.2, 0.022, nbD * 0.66),
      new THREE.Vector3(0.32, 0.008, nbD * 0.78),
    ]);
    const ribbonGeo = trackGeo(
      new THREE.TubeGeometry(ribbonCurve, 20, 0.024, 6, false),
    );
    ribbonGeo.scale(1.0, 0.18, 1.0);
    const ribbonMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x8b463d,
        roughness: 0.82,
        metalness: 0.0,
      }),
    );
    const ribbonMesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    ribbonMesh.castShadow = true;
    ribbonMesh.receiveShadow = true;
    nbGroup.add(ribbonMesh);

    // True-scale machined brushed-brass & matte-black pen (~14.2 cm long)
    const penGroup = new THREE.Group();
    const penR = 0.052;
    penGroup.position.set(-0.05, nbH + penR + 0.006, 0.05);
    penGroup.rotation.y = 0.52;
    nbGroup.add(penGroup);

    const penBlackMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x222224,
        roughness: 0.4,
        metalness: 0.48,
      }),
    );

    const barrelGeo = trackGeo(new THREE.CylinderGeometry(penR, penR * 0.94, 1.05, 20));
    barrelGeo.rotateX(Math.PI / 2);
    const barrelMesh = new THREE.Mesh(barrelGeo, penBlackMat);
    barrelMesh.castShadow = true;
    barrelMesh.receiveShadow = true;
    penGroup.add(barrelMesh);

    const ringGeo = trackGeo(
      new THREE.CylinderGeometry(penR * 1.03, penR * 1.03, 0.06, 20),
    );
    ringGeo.rotateX(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, brassMat);
    ringMesh.position.z = 0.5;
    ringMesh.castShadow = true;
    penGroup.add(ringMesh);

    const nibGeo = trackGeo(new THREE.ConeGeometry(penR * 0.94, 0.25, 20));
    nibGeo.rotateX(Math.PI / 2);
    const nibMesh = new THREE.Mesh(nibGeo, brassMat);
    nibMesh.position.z = 0.65;
    nibMesh.castShadow = true;
    penGroup.add(nibMesh);

    const finialGeo = trackGeo(
      new THREE.CylinderGeometry(penR * 0.88, penR * 0.98, 0.14, 20),
    );
    finialGeo.rotateX(Math.PI / 2);
    const finialMesh = new THREE.Mesh(finialGeo, brassMat);
    finialMesh.position.z = -0.59;
    finialMesh.castShadow = true;
    penGroup.add(finialMesh);

    const clipGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.012, 0.44));
    const clipMesh = new THREE.Mesh(clipGeo, brassMat);
    clipMesh.position.set(0, penR + 0.012, -0.28);
    clipMesh.castShadow = true;
    penGroup.add(clipMesh);

    const clipPostGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.024, 0.032));
    const clipPost = new THREE.Mesh(clipPostGeo, brassMat);
    clipPost.position.set(0, penR + 0.004, -0.49);
    penGroup.add(clipPost);
  }

  // Freeze matrices on all static desk prop meshes & groups
  group.updateMatrixWorld(true);
  group.traverse((obj) => {
    if (obj === group) return;
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();
  });

  return {
    group,
    update(elapsedSec: number, seascape?: SeascapeState): void {
      steamTime.value = elapsedSec;
      if (seascape) {
        steamWind.value.set(seascape.windDirXZ[0], seascape.windDirXZ[1]);
        // Backlit golden steam at sunset, crisp white at noon, subtle cool-lit wisp at night
        const night = seascape.nightFactor;
        const gold = seascape.goldenHourFactor;
        steamTint.value.setRGB(
          0.55 + (1 - night) * 0.45 + gold * 0.25,
          0.60 + (1 - night) * 0.36 + gold * 0.08,
          0.72 + (1 - night) * 0.26 - gold * 0.12,
        );
        steamOpacity.value = 0.24 + 0.16 * (1 - night * 0.35);
      }
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
