import * as THREE from "three";

export interface CozyDeskProps {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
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

function createWoolFeltTextures(): TexturePair {
  const w = 512;
  const h = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = w;
  albedoCanvas.height = h;
  const aCtx = albedoCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  const rand = mulberry32(10733);

  if (aCtx && bCtx) {
    aCtx.fillStyle = "#2b2928";
    aCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    // Soft carded wool tonal mottling
    for (let i = 0; i < 80; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 14 + rand() * 44;
      const light = rand() > 0.5;
      const g = aCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(
        0,
        light ? "rgba(68, 65, 62, 0.14)" : "rgba(24, 22, 21, 0.16)",
      );
      g.addColorStop(1, "rgba(43, 41, 40, 0)");
      aCtx.fillStyle = g;
      aCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Subtle underlying felted cross-weave tooth in bump map
    for (let y = 0; y < h; y += 3) {
      const bv = y % 6 === 0 ? 138 : 118;
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.22)`;
      bCtx.fillRect(0, y, w, 1.0);
    }
    for (let x = 0; x < w; x += 3) {
      const bv = x % 6 === 0 ? 136 : 120;
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.18)`;
      bCtx.fillRect(x, 0, 1.0, h);
    }

    // Multi-scale heather wool fibers (calibrated for fast 512x512 generation)
    for (let i = 0; i < 5500; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 1.6 + rand() * 6.0;
      const ang = rand() * Math.PI * 2;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;

      const pick = rand();
      if (pick < 0.34) {
        aCtx.strokeStyle = "rgba(96, 91, 86, 0.21)";
        bCtx.strokeStyle = "rgba(190, 190, 190, 0.28)";
      } else if (pick < 0.68) {
        aCtx.strokeStyle = "rgba(28, 26, 25, 0.28)";
        bCtx.strokeStyle = "rgba(82, 82, 82, 0.28)";
      } else if (pick < 0.90) {
        aCtx.strokeStyle = "rgba(138, 130, 122, 0.15)";
        bCtx.strokeStyle = "rgba(212, 212, 212, 0.24)";
      } else {
        // Occasional warm oat-heather merino fleck
        aCtx.strokeStyle = "rgba(176, 165, 148, 0.16)";
        bCtx.strokeStyle = "rgba(226, 226, 226, 0.26)";
      }
      aCtx.lineWidth = 0.5 + rand() * 0.55;
      aCtx.beginPath();
      aCtx.moveTo(x, y);
      aCtx.lineTo(x + dx, y + dy);
      aCtx.stroke();

      bCtx.lineWidth = 0.65;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + dx, y + dy);
      bCtx.stroke();
    }

    // Crisp top-stitched perimeter border with recessed stitch channel
    const inset = 12;
    const cornerR = Math.round((0.24 / 4.6) * w) - 2;
    const drawRoundedStroke = (ctx: CanvasRenderingContext2D): void => {
      const x0 = inset;
      const y0 = inset;
      const rw = w - inset * 2;
      const rh = h - inset * 2;
      ctx.beginPath();
      ctx.moveTo(x0 + cornerR, y0);
      ctx.lineTo(x0 + rw - cornerR, y0);
      ctx.quadraticCurveTo(x0 + rw, y0, x0 + rw, y0 + cornerR);
      ctx.lineTo(x0 + rw, y0 + rh - cornerR);
      ctx.quadraticCurveTo(x0 + rw, y0 + rh, x0 + rw - cornerR, y0 + rh);
      ctx.lineTo(x0 + cornerR, y0 + rh);
      ctx.quadraticCurveTo(x0, y0 + rh, x0, y0 + rh - cornerR);
      ctx.lineTo(x0, y0 + cornerR);
      ctx.quadraticCurveTo(x0, y0, x0 + cornerR, y0);
      ctx.closePath();
      ctx.stroke();
    };

    // Subtle recessed stitch groove
    aCtx.save();
    aCtx.lineWidth = 2.2;
    aCtx.strokeStyle = "rgba(18, 16, 15, 0.36)";
    drawRoundedStroke(aCtx);
    aCtx.restore();

    bCtx.save();
    bCtx.lineWidth = 2.6;
    bCtx.strokeStyle = "rgba(68, 68, 68, 0.58)";
    drawRoundedStroke(bCtx);
    bCtx.restore();

    // Raised crisp lock-stitch thread dashes
    aCtx.save();
    aCtx.setLineDash([5.0, 3.0]);
    aCtx.lineWidth = 1.1;
    aCtx.strokeStyle = "rgba(154, 145, 134, 0.48)";
    drawRoundedStroke(aCtx);
    aCtx.restore();

    bCtx.save();
    bCtx.setLineDash([5.0, 3.0]);
    bCtx.lineWidth = 1.4;
    bCtx.strokeStyle = "rgba(232, 232, 232, 0.72)";
    drawRoundedStroke(bCtx);
    bCtx.restore();
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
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
  // 2. TRUE-SCALE WOOL FELT DESK MAT
  //    4.6 x 3.4 x 0.04 (46 x 34 cm), centered at (+1.25, 0, 0.15)
  //    x in [-1.05, +3.55] -> leaves bare dark walnut exposed on LEFT (x < -1.05)
  //    for the glasslight water tumbler (-1.65, 0, 0.35) right in the hero view!
  // =========================================================================
  {
    const matW = 4.6;
    const matD = 3.4;
    const bevelT = 0.008;
    const matCoreT = 0.024; // 0.024 + 2 * 0.008 = 0.04 exact total height!

    const feltShape = createRoundedRectShape(matW, matD, 0.24);
    const feltGeo = trackGeo(
      new THREE.ExtrudeGeometry(feltShape, {
        depth: matCoreT,
        bevelEnabled: true,
        bevelThickness: bevelT,
        bevelSize: 0.01,
        bevelSegments: 3,
        curveSegments: 16,
      }),
    );
    normalizeExtrudeTopUVs(feltGeo, matW, matD);
    feltGeo.rotateX(-Math.PI / 2);

    const feltTex = createWoolFeltTextures();
    trackTex(feltTex.map);
    trackTex(feltTex.bumpMap);

    const feltMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: feltTex.map,
        bumpMap: feltTex.bumpMap,
        bumpScale: 0.016,
        roughness: 0.95,
        metalness: 0.0,
      }),
    );

    const feltMesh = new THREE.Mesh(feltGeo, feltMat);
    feltMesh.position.set(1.25, bevelT, 0.15);
    feltMesh.castShadow = true;
    feltMesh.receiveShadow = true;
    group.add(feltMesh);
  }

  // =========================================================================
  // 3. ARTISANAL SPECKLED STONEWARE COFFEE MUG + CORK COASTER (+4.55, 0, 0.95)
  //    True-scale: 0.95 tall (9.5 cm), 0.41 radius (8.2 cm dia),
  //    resting on a 0.52-radius cork coaster to the right of the felt mat
  // =========================================================================
  {
    const mugGroup = new THREE.Group();
    mugGroup.name = "StonewareCoffeeMug";
    mugGroup.position.set(4.55, 0, 0.95);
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

  // =========================================================================
  // 4. A5 LINEN HARDCOVER NOTEBOOK + MACHINED BRASS/BLACK PEN (-3.85, 0, -0.55)
  //    True-scale A5: 2.10 x 1.48 x 0.18 (21 x 14.8 x 1.8 cm),
  //    positioned further left so it never crowds the water glass or blocks sunset light
  // =========================================================================
  {
    const nbGroup = new THREE.Group();
    nbGroup.name = "A5LinenNotebook";
    nbGroup.position.set(-3.85, 0, -0.55);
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
    // ZERO desk movement: all desk props stay 100% stationary.
    update(_elapsedSec: number): void {
      // intentional no-op
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
