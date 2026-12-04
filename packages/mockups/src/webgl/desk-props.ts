import * as THREE from "three";

export interface CozyDeskProps {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

const FLOOR_Y = -2.35;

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
  const sr = 0.015;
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

// Rich oiled dark walnut wood grain (#5e3d28 espresso-walnut) for the MCM desk
function createDarkWalnutDeskTextures(): PBRTextureTriplet {
  const w = 1024;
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
    // Warm oiled espresso-walnut base (#5e3d28)
    aCtx.fillStyle = "#5e3d28";
    aCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = "#8e8e8e";
    rCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    // 5 wide bookmatched solid-walnut desktop boards
    const boardCount = 5;
    const boardH = h / boardCount;

    for (let b = 0; b < boardCount; b++) {
      const y0 = Math.round(b * boardH);
      const bh = Math.round((b + 1) * boardH) - y0;

      const tone = (rand() - 0.5) * 18;
      const baseR = Math.round(96 + tone);
      const baseG = Math.round(62 + tone * 0.68);
      const baseB = Math.round(40 + tone * 0.48);

      const grad = aCtx.createLinearGradient(0, y0, 0, y0 + bh);
      grad.addColorStop(0, `rgb(${baseR - 8}, ${baseG - 5}, ${baseB - 3})`);
      grad.addColorStop(0.5, `rgb(${baseR + 4}, ${baseG + 3}, ${baseB + 2})`);
      grad.addColorStop(1, `rgb(${baseR - 6}, ${baseG - 4}, ${baseB - 2})`);
      aCtx.fillStyle = grad;
      aCtx.fillRect(0, y0, w, bh);

      const roughVal = Math.round(132 + (rand() - 0.5) * 26);
      rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
      rCtx.fillRect(0, y0, w, bh);

      // Flowing walnut cathedral grain ribbons
      const phase = rand() * Math.PI * 2;
      const freq = 0.008 + rand() * 0.008;
      for (let i = 0; i < 48; i++) {
        const gy = y0 + 2 + rand() * (bh - 4);
        const isDark = rand() > 0.34;
        aCtx.strokeStyle = isDark
          ? `rgba(42, 23, 13, ${(0.14 + rand() * 0.22).toFixed(3)})`
          : `rgba(146, 98, 62, ${(0.10 + rand() * 0.14).toFixed(3)})`;
        aCtx.lineWidth = 0.9 + rand() * 2.6;
        aCtx.beginPath();
        aCtx.moveTo(0, gy);
        for (let x = 0; x <= w; x += 32) {
          const wave =
            Math.sin(x * freq + phase + i * 0.28) * 5.2 +
            Math.sin(x * freq * 2.3 + i) * 1.8;
          const clampedY = Math.max(y0 + 1, Math.min(y0 + bh - 1, gy + wave));
          aCtx.lineTo(x, clampedY);
        }
        aCtx.stroke();

        bCtx.strokeStyle = isDark
          ? "rgba(104, 104, 104, 0.32)"
          : "rgba(148, 148, 148, 0.24)";
        bCtx.lineWidth = 1.0;
        bCtx.beginPath();
        bCtx.moveTo(0, gy);
        bCtx.lineTo(w, gy);
        bCtx.stroke();
      }

      // Fine open walnut wood pores
      for (let p = 0; p < 220; p++) {
        const px = rand() * w;
        const py = y0 + 3 + rand() * (bh - 6);
        const plen = 8 + rand() * 28;
        aCtx.fillStyle = "rgba(32, 17, 9, 0.22)";
        aCtx.fillRect(px, py, plen, 1.1);
        bCtx.fillStyle = "rgba(74, 74, 74, 0.42)";
        bCtx.fillRect(px, py, plen, 1.1);
      }

      // Subtle hairline glue-joint seam between solid walnut boards
      if (b > 0) {
        aCtx.fillStyle = "rgba(34, 18, 10, 0.45)";
        aCtx.fillRect(0, y0, w, 1.5);
        bCtx.fillStyle = "rgba(86, 86, 86, 0.65)";
        bCtx.fillRect(0, y0, w, 1.5);
      }
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { map, roughnessMap, bumpMap };
}

function createWoolFeltTextures(): TexturePair {
  const w = 1024;
  const h = 704;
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
    // Sleek dark-charcoal wool felt (#2d2b2a)
    aCtx.fillStyle = "#2d2b2a";
    aCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    for (let i = 0; i < 110; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 24 + rand() * 72;
      const light = rand() > 0.5;
      const g = aCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(
        0,
        light ? "rgba(68, 65, 62, 0.14)" : "rgba(28, 26, 25, 0.16)",
      );
      g.addColorStop(1, "rgba(45, 43, 42, 0)");
      aCtx.fillStyle = g;
      aCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    for (let i = 0; i < 12000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 3 + rand() * 11;
      const ang = rand() * Math.PI * 2;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;

      const pick = rand();
      if (pick < 0.34) {
        aCtx.strokeStyle = "rgba(96, 91, 86, 0.18)";
        bCtx.strokeStyle = "rgba(182, 182, 182, 0.25)";
      } else if (pick < 0.68) {
        aCtx.strokeStyle = "rgba(32, 30, 29, 0.24)";
        bCtx.strokeStyle = "rgba(92, 92, 92, 0.25)";
      } else {
        aCtx.strokeStyle = "rgba(132, 125, 118, 0.12)";
        bCtx.strokeStyle = "rgba(204, 204, 204, 0.2)";
      }
      aCtx.lineWidth = 0.7 + rand() * 0.7;
      aCtx.beginPath();
      aCtx.moveTo(x, y);
      aCtx.lineTo(x + dx, y + dy);
      aCtx.stroke();

      bCtx.lineWidth = 0.9;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + dx, y + dy);
      bCtx.stroke();
    }

    // Top-stitched perimeter border
    const inset = 18;
    const cornerR = Math.round((0.14 / 3.55) * w) - 4;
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

    aCtx.save();
    aCtx.setLineDash([7, 5]);
    aCtx.lineWidth = 1.6;
    aCtx.strokeStyle = "rgba(136, 128, 118, 0.36)";
    drawRoundedStroke(aCtx);
    aCtx.restore();

    bCtx.save();
    bCtx.setLineDash([7, 5]);
    bCtx.lineWidth = 2.0;
    bCtx.strokeStyle = "rgba(218, 218, 218, 0.55)";
    drawRoundedStroke(bCtx);
    bCtx.restore();
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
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

    // Mineral speckles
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

function createBotanicalLeafTextures(
  baseDark = "#213f23",
  baseMid = "#2d542d",
  baseTip = "#3e6b38",
): TexturePair {
  const size = 512;
  const albedoCanvas = document.createElement("canvas");
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const aCtx = albedoCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext("2d");

  const rand = mulberry32(84112);

  if (aCtx && bCtx) {
    const grad = aCtx.createLinearGradient(0, size, 0, 0);
    grad.addColorStop(0.0, baseDark);
    grad.addColorStop(0.55, baseMid);
    grad.addColorStop(1.0, baseTip);
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 45; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 30 + rand() * 80;
      const g = aCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(
        0,
        rand() > 0.5 ? "rgba(92, 134, 72, 0.14)" : "rgba(20, 44, 24, 0.16)",
      );
      g.addColorStop(1, "rgba(45, 84, 45, 0)");
      aCtx.fillStyle = g;
      aCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Central midrib
    const midGrad = aCtx.createLinearGradient(size * 0.48, 0, size * 0.52, 0);
    midGrad.addColorStop(0, "rgba(138, 168, 108, 0)");
    midGrad.addColorStop(0.5, "rgba(164, 192, 124, 0.72)");
    midGrad.addColorStop(1, "rgba(138, 168, 108, 0)");
    aCtx.fillStyle = midGrad;
    aCtx.fillRect(size * 0.47, 0, size * 0.06, size);

    bCtx.fillStyle = "rgba(210, 210, 210, 0.65)";
    bCtx.fillRect(size * 0.492, 0, size * 0.016, size);

    // Herringbone lateral veins
    const numPairs = 14;
    for (let i = 1; i <= numPairs; i++) {
      const t = i / (numPairs + 1);
      const yStart = size * (1 - t * 0.92);
      const yEnd = yStart - size * 0.095;

      for (const dir of [-1, 1]) {
        const x0 = size * 0.5;
        const xMid = x0 + dir * size * 0.24;
        const x1 = x0 + dir * size * 0.46;

        aCtx.strokeStyle = "rgba(136, 168, 104, 0.34)";
        aCtx.lineWidth = 2.2 - t * 0.8;
        aCtx.beginPath();
        aCtx.moveTo(x0, yStart);
        aCtx.quadraticCurveTo(xMid, yStart - size * 0.03, x1, yEnd);
        aCtx.stroke();

        bCtx.strokeStyle = "rgba(168, 168, 168, 0.45)";
        bCtx.lineWidth = 2.0;
        bCtx.beginPath();
        bCtx.moveTo(x0, yStart);
        bCtx.quadraticCurveTo(xMid, yStart - size * 0.03, x1, yEnd);
        bCtx.stroke();
      }
    }
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

// Variegated Sansevieria (Snake Plant) horizontal mottled-band texture with chartreuse margin
function createSnakePlantLeafTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(33901);

  if (ctx) {
    ctx.fillStyle = "#2b4d2b";
    ctx.fillRect(0, 0, w, h);

    // Horizontal silvery-sage marbling bands characteristic of Sansevieria
    for (let y = 0; y < h; y += 14) {
      const bandH = 6 + rand() * 8;
      ctx.fillStyle =
        rand() > 0.4
          ? `rgba(116, 148, 104, ${(0.22 + rand() * 0.26).toFixed(2)})`
          : `rgba(28, 52, 28, ${(0.3 + rand() * 0.25).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= w; x += 24) {
        ctx.lineTo(x, y + Math.sin(x * 0.06 + y * 0.05) * 4);
      }
      ctx.lineTo(w, y + bandH);
      ctx.lineTo(0, y + bandH);
      ctx.closePath();
      ctx.fill();
    }

    // Warm yellow-chartreuse variegated borders on both edges
    const leftEdge = ctx.createLinearGradient(0, 0, w * 0.14, 0);
    leftEdge.addColorStop(0, "#b8ba54");
    leftEdge.addColorStop(0.6, "#8fa046");
    leftEdge.addColorStop(1, "rgba(43, 77, 43, 0)");
    ctx.fillStyle = leftEdge;
    ctx.fillRect(0, 0, w * 0.14, h);

    const rightEdge = ctx.createLinearGradient(w, 0, w * 0.86, 0);
    rightEdge.addColorStop(0, "#b8ba54");
    rightEdge.addColorStop(0.6, "#8fa046");
    rightEdge.addColorStop(1, "rgba(43, 77, 43, 0)");
    ctx.fillStyle = rightEdge;
    ctx.fillRect(w * 0.86, 0, w * 0.14, h);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Woven seagrass basket texture for the left-back floor planter
function createSeagrassBasketTextures(): TexturePair {
  const size = 512;
  const aCanvas = document.createElement("canvas");
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext("2d");

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d");

  const rand = mulberry32(44712);

  if (aCtx && bCtx) {
    aCtx.fillStyle = "#b59262";
    aCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    const rowH = 16;
    for (let row = 0; row < size / rowH; row++) {
      const y = row * rowH;
      const tone = (rand() - 0.5) * 24;
      aCtx.fillStyle = `rgb(${Math.round(182 + tone)}, ${Math.round(146 + tone * 0.85)}, ${Math.round(98 + tone * 0.65)})`;
      aCtx.fillRect(0, y, size, rowH - 2);

      // Diagonal braided reed strokes
      for (let x = 0; x < size; x += 12) {
        const dir = row % 2 === 0 ? 1 : -1;
        aCtx.strokeStyle = "rgba(104, 74, 38, 0.34)";
        aCtx.lineWidth = 2.2;
        aCtx.beginPath();
        aCtx.moveTo(x, y + 1);
        aCtx.lineTo(x + dir * 10, y + rowH - 3);
        aCtx.stroke();

        bCtx.strokeStyle = "rgba(215, 215, 215, 0.55)";
        bCtx.lineWidth = 3.0;
        bCtx.beginPath();
        bCtx.moveTo(x, y + 1);
        bCtx.lineTo(x + dir * 10, y + rowH - 3);
        bCtx.stroke();
      }

      // Horizontal coil seam
      aCtx.fillStyle = "rgba(74, 50, 24, 0.55)";
      aCtx.fillRect(0, y + rowH - 2, size, 2);
      bCtx.fillStyle = "#282828";
      bCtx.fillRect(0, y + rowH - 2, size, 2);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createSoilTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(60911);

  if (ctx) {
    ctx.fillStyle = "#2b2018";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2200; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 3.0;
      const pick = rand();
      ctx.fillStyle =
        pick < 0.4
          ? "rgba(28, 19, 14, 0.72)"
          : pick < 0.82
            ? "rgba(64, 48, 35, 0.58)"
            : "rgba(138, 118, 96, 0.35)";
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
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
// Custom Procedural Geometries
// ---------------------------------------------------------------------------

function createStonewareMugGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const baseR = 0.285;
  const bellyR = 0.335;
  const rimR = 0.322;
  const height = 0.72;
  const wallT = 0.032;

  pts.push(new THREE.Vector2(0.0001, 0.006));
  pts.push(new THREE.Vector2(baseR - 0.05, 0.006));
  pts.push(new THREE.Vector2(baseR - 0.035, 0.0));
  pts.push(new THREE.Vector2(baseR, 0.0));
  pts.push(new THREE.Vector2(baseR + 0.015, 0.025));

  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const y = 0.025 + (height - 0.018 - 0.025) * t;
    const belly = Math.sin(t * Math.PI) * 0.022;
    const r = baseR + 0.015 + (rimR - (baseR + 0.015)) * t + belly;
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

  const innerFloorY = 0.075;
  for (let i = 10; i >= 1; i--) {
    const t = i / 10;
    const y = innerFloorY + (height - 0.02 - innerFloorY) * t;
    const r =
      bellyR - wallT - 0.025 * (1 - t) + Math.sin(t * Math.PI) * 0.014;
    pts.push(new THREE.Vector2(r, y));
  }
  pts.push(new THREE.Vector2(0.0001, innerFloorY));

  const geo = new THREE.LatheGeometry(pts, 56);
  geo.computeVertexNormals();
  return geo;
}

function createFlutedPlanterGeometry(
  rBot = 0.36,
  rTop = 0.455,
  h = 0.74,
  fluteCount = 24,
  fluteAmp = 0.011,
): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const wallT = Math.max(0.032, rTop * 0.09);

  pts.push(new THREE.Vector2(0.0001, 0.0));
  pts.push(new THREE.Vector2(rBot - 0.02, 0.0));
  pts.push(new THREE.Vector2(rBot, 0.022));

  const bodySteps = 16;
  for (let i = 1; i <= bodySteps; i++) {
    const t = i / bodySteps;
    const y = 0.022 + (h - 0.06 - 0.022) * t;
    const curve = Math.sin(t * Math.PI) * (rTop * 0.035);
    const r = rBot + (rTop - rBot) * t + curve;
    pts.push(new THREE.Vector2(r, y));
  }

  pts.push(new THREE.Vector2(rTop + 0.014, h - 0.045));
  pts.push(new THREE.Vector2(rTop + 0.016, h - 0.015));
  pts.push(new THREE.Vector2(rTop, h));
  pts.push(new THREE.Vector2(rTop - wallT, h));
  pts.push(new THREE.Vector2(rTop - wallT - 0.006, h - h * 0.24));
  pts.push(new THREE.Vector2(0.0001, h - h * 0.3));

  const geo = new THREE.LatheGeometry(pts, 96);

  const pos = geo.getAttribute("position");
  if (pos && fluteCount > 0 && fluteAmp > 0) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > rBot - 0.03 && y > 0.055 && y < h - 0.06) {
        const yFade =
          Math.min(1, (y - 0.055) / 0.06) *
          Math.min(1, (h - 0.06 - y) / 0.06);
        const angle = Math.atan2(z, x);
        const flute = Math.cos(angle * fluteCount) * fluteAmp * yFade;
        const scale = (r + flute) / r;
        pos.setX(i, x * scale);
        pos.setZ(i, z * scale);
      }
    }
    pos.needsUpdate = true;
  }

  geo.computeVertexNormals();
  return geo;
}

function createBotanicalLeafGeometry(
  length: number,
  maxWidth: number,
  arch: number,
  heartBase = false,
): THREE.BufferGeometry {
  const segsU = 8;
  const segsV = 14;
  const vertCount = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uvIdx = 0;

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    const widthProfile = heartBase
      ? Math.sin(Math.pow(v, 0.56) * Math.PI) * (1.0 + 0.16 * (1 - v))
      : Math.sin(Math.pow(v, 0.72) * Math.PI);
    const halfW = maxWidth * 0.5 * widthProfile;

    const zPos = v * length;
    const yArch = Math.sin(v * Math.PI * 0.86) * arch - v * v * arch * 0.45;

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const s = (u - 0.5) * 2.0;
      const xPos = s * halfW;

      const midribFold = Math.abs(s) * 0.028 * widthProfile;
      const edgeCurl = -(s * s) * 0.014 * widthProfile;
      const wave = Math.sin(v * Math.PI * 3.0) * Math.abs(s) * 0.005;

      positions[pIdx++] = xPos;
      positions[pIdx++] = yArch + midribFold + edgeCurl + wave;
      positions[pIdx++] = zPos;

      uvs[uvIdx++] = u;
      uvs[uvIdx++] = v;
    }
  }

  const stride = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Upright sword-shaped Sansevieria (Snake Plant) leaf with subtle organic twist
function createSnakeSwordGeometry(
  height: number,
  maxWidth: number,
  twist: number,
  lean: number,
): THREE.BufferGeometry {
  const segsU = 4;
  const segsV = 14;
  const vertCount = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uvIdx = 0;

  for (let iv = 0; iv <= segsV; iv++) {
    const v = iv / segsV;
    // Taper gently from broad lower-mid body to sharp sword tip
    const widthProfile = Math.sin(Math.pow(v, 0.58) * Math.PI) * 0.85 + (1 - v) * 0.22;
    const halfW = maxWidth * 0.5 * Math.min(1, widthProfile) * (1 - Math.pow(v, 4));
    const yPos = v * height;
    const ang = v * twist;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);
    const zLean = v * v * lean;

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU;
      const s = (u - 0.5) * 2.0;
      const localX = s * halfW;
      const localZ = -(s * s) * 0.018 * (1 - v * 0.5);

      positions[pIdx++] = localX * ca - localZ * sa;
      positions[pIdx++] = yPos;
      positions[pIdx++] = localX * sa + localZ * ca + zLean;

      uvs[uvIdx++] = u;
      uvs[uvIdx++] = v;
    }
  }

  const stride = segsU + 1;
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ---------------------------------------------------------------------------
// Main Builder (ALL Indoor Plants 100% Stationary!)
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

  // Shared materials across desk & plants
  const walnutTex = createDarkWalnutDeskTextures();
  trackTex(walnutTex.map);
  trackTex(walnutTex.roughnessMap);
  trackTex(walnutTex.bumpMap);

  const walnutDeskMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: walnutTex.map,
      roughnessMap: walnutTex.roughnessMap,
      bumpMap: walnutTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.52,
      metalness: 0.03,
      clearcoat: 0.18,
      clearcoatRoughness: 0.34,
      envMapIntensity: 0.72,
    }),
  );

  const walnutLegMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnutTex.map,
      color: 0xd4b296,
      roughness: 0.54,
      metalness: 0.03,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfa75e,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );

  const soilTex = trackTex(createSoilTexture());
  const soilMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: soilTex,
      bumpMap: soilTex,
      bumpScale: 0.024,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const stemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b492d,
      roughness: 0.76,
      metalness: 0.0,
    }),
  );

  const woodyBarkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4f3c2b,
      roughness: 0.84,
      metalness: 0.0,
    }),
  );

  const leafTex = createBotanicalLeafTextures();
  trackTex(leafTex.map);
  trackTex(leafTex.bumpMap);

  const emeraldLeafMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: leafTex.map,
      bumpMap: leafTex.bumpMap,
      bumpScale: 0.008,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.24,
      clearcoatRoughness: 0.32,
      side: THREE.DoubleSide,
    }),
  );

  // =========================================================================
  // 1. Mid-Century Modern Solid Dark Walnut Desk (7.2 x 3.2 x 0.14, top y = 0)
  //    with recessed slim apron, drawer pulls, and 4 splayed tapered legs to y = -2.35
  // =========================================================================
  {
    const deskGroup = new THREE.Group();
    deskGroup.name = "MCMWalnutDesk";
    group.add(deskGroup);

    const deskW = 7.2;
    const deskD = 3.2;
    const deskT = 0.14;
    const bevelT = 0.016;
    const coreT = deskT - bevelT * 2; // 0.108, total height = 0.14

    const topShape = createRoundedRectShape(deskW - bevelT * 2, deskD - bevelT * 2, 0.075);
    const desktopGeo = trackGeo(
      new THREE.ExtrudeGeometry(topShape, {
        depth: coreT,
        bevelEnabled: true,
        bevelThickness: bevelT,
        bevelSize: bevelT,
        bevelSegments: 3,
        curveSegments: 12,
      }),
    );
    normalizeExtrudeTopUVs(desktopGeo, deskW, deskD);
    desktopGeo.rotateX(-Math.PI / 2);

    const desktopMesh = new THREE.Mesh(desktopGeo, walnutDeskMat);
    // ExtrudeGeometry rotated -PI/2 has bottom bevel at y = -bevelT and top bevel at y = coreT + bevelT.
    // To place top surface flush at y = 0.0, shift by -(coreT + bevelT) = -(deskT - bevelT).
    desktopMesh.position.y = -(deskT - bevelT);
    desktopMesh.castShadow = true;
    desktopMesh.receiveShadow = true;
    deskGroup.add(desktopMesh);

    // Recessed slim MCM walnut apron & subtle under-desk drawer fascia
    const apronW = deskW - 0.72;
    const apronD = deskD - 0.54;
    const apronH = 0.14;
    const apronGeo = trackGeo(new THREE.BoxGeometry(apronW, apronH, apronD));
    const apronMesh = new THREE.Mesh(apronGeo, walnutLegMat);
    apronMesh.position.set(0, -deskT - apronH * 0.5 + 0.005, 0);
    apronMesh.castShadow = true;
    apronMesh.receiveShadow = true;
    deskGroup.add(apronMesh);

    // Two sleek recessed brushed-brass drawer pulls on front apron
    const pullGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.022, 0.024));
    for (const px of [-1.85, 1.85]) {
      const pull = new THREE.Mesh(pullGeo, brassMat);
      pull.position.set(px, -deskT - apronH * 0.5, apronD * 0.5 + 0.012);
      deskGroup.add(pull);
    }

    // 4 sleek splayed tapered walnut legs with brushed-brass ferrules extending to FLOOR_Y (-2.35)
    const legTopY = -deskT - 0.02;
    const legBotY = FLOOR_Y;
    const legCorners: Array<{
      top: [number, number, number];
      bot: [number, number, number];
    }> = [
      { top: [-3.12, legTopY, -1.2], bot: [-3.34, legBotY, -1.36] },
      { top: [3.12, legTopY, -1.2], bot: [3.34, legBotY, -1.36] },
      { top: [-3.12, legTopY, 1.2], bot: [-3.34, legBotY, 1.36] },
      { top: [3.12, legTopY, 1.2], bot: [3.34, legBotY, 1.36] },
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

      const legGeo = trackGeo(new THREE.CylinderGeometry(0.068, 0.036, len, 18));
      const legMesh = new THREE.Mesh(legGeo, walnutLegMat);
      legMesh.castShadow = true;
      legMesh.receiveShadow = true;
      legHolder.add(legMesh);

      // Brushed-brass MCM foot ferrule at bottom of leg
      const ferruleH = 0.14;
      const ferruleGeo = trackGeo(
        new THREE.CylinderGeometry(0.04, 0.035, ferruleH, 18),
      );
      const ferruleMesh = new THREE.Mesh(ferruleGeo, brassMat);
      ferruleMesh.position.y = -len * 0.5 + ferruleH * 0.5;
      legHolder.add(ferruleMesh);

      deskGroup.add(legHolder);
    }
  }

  // =========================================================================
  // 2. Dark-Charcoal Wool Felt Desk Mat (3.55 x 2.38 x 0.012, (-0.32, 0, 0.12))
  //    x in [-2.095, +1.455] leaving bare oiled walnut exposed for glass caustics
  // =========================================================================
  {
    const matW = 3.55;
    const matD = 2.38;
    const bevelT = 0.0025;
    const matThickness = 0.007; // total height = 0.007 + 2 * 0.0025 = 0.012

    const feltShape = createRoundedRectShape(matW, matD, 0.13);
    const feltGeo = trackGeo(
      new THREE.ExtrudeGeometry(feltShape, {
        depth: matThickness,
        bevelEnabled: true,
        bevelThickness: bevelT,
        bevelSize: 0.0035,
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
        bumpScale: 0.008,
        roughness: 0.94,
        metalness: 0.0,
      }),
    );

    const feltMesh = new THREE.Mesh(feltGeo, feltMat);
    feltMesh.position.set(-0.32, bevelT, 0.12);
    feltMesh.castShadow = true;
    feltMesh.receiveShadow = true;
    group.add(feltMesh);
  }

  // =========================================================================
  // 3. Artisanal Speckled Stoneware Coffee Mug + Cork Coaster (-2.45, 0, 0.55)
  // =========================================================================
  {
    const mugGroup = new THREE.Group();
    mugGroup.position.set(-2.45, 0, 0.55);
    mugGroup.rotation.y = -0.58;
    group.add(mugGroup);

    const coasterPts = [
      new THREE.Vector2(0.0001, 0),
      new THREE.Vector2(0.39, 0),
      new THREE.Vector2(0.4, 0.006),
      new THREE.Vector2(0.4, 0.02),
      new THREE.Vector2(0.39, 0.025),
      new THREE.Vector2(0.0001, 0.025),
    ];
    const coasterGeo = trackGeo(new THREE.LatheGeometry(coasterPts, 48));
    coasterGeo.computeVertexNormals();

    const corkTex = trackTex(createCorkCoasterTexture());
    const coasterMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: corkTex,
        bumpMap: corkTex,
        bumpScale: 0.006,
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
        bumpScale: 0.005,
        roughness: 0.54,
        metalness: 0.0,
        clearcoat: 0.18,
        clearcoatRoughness: 0.42,
      }),
    );

    const mugBody = new THREE.Mesh(mugGeo, mugMat);
    mugBody.position.y = 0.025;
    mugBody.castShadow = true;
    mugBody.receiveShadow = true;
    mugGroup.add(mugBody);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.31, 0.56, 0),
      new THREE.Vector3(0.45, 0.56, 0),
      new THREE.Vector3(0.51, 0.41, 0),
      new THREE.Vector3(0.455, 0.22, 0),
      new THREE.Vector3(0.3, 0.19, 0),
    ]);
    const handleGeo = trackGeo(
      new THREE.TubeGeometry(handleCurve, 28, 0.036, 16, false),
    );
    handleGeo.scale(1.0, 1.0, 0.72);
    const handleMesh = new THREE.Mesh(handleGeo, mugMat);
    handleMesh.position.y = 0.025;
    handleMesh.castShadow = true;
    handleMesh.receiveShadow = true;
    mugGroup.add(handleMesh);

    const coffeeTex = trackTex(createCoffeeCremaTexture());
    const coffeeGeo = trackGeo(new THREE.CircleGeometry(0.294, 48));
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
    coffeeMesh.position.y = 0.025 + 0.58;
    coffeeMesh.receiveShadow = true;
    mugGroup.add(coffeeMesh);
  }

  // =========================================================================
  // 4. Linen Hardcover Notebook + Brushed-Brass Pen (2.35, 0, -0.92)
  // =========================================================================
  {
    const nbGroup = new THREE.Group();
    nbGroup.position.set(2.35, 0, -0.92);
    nbGroup.rotation.y = -0.22;
    group.add(nbGroup);

    const nbW = 1.12;
    const nbH = 0.095;
    const nbD = 1.52;
    const coverT = 0.014;
    const pageH = nbH - coverT * 2;

    const linenTex = createLinenCoverTextures();
    trackTex(linenTex.map);
    trackTex(linenTex.bumpMap);

    const linenMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: linenTex.map,
        bumpMap: linenTex.bumpMap,
        bumpScale: 0.006,
        roughness: 0.88,
        metalness: 0.0,
      }),
    );

    const coverShape = createNotebookCoverShape(nbW, nbD, 0.065);
    const coverGeo = trackGeo(
      new THREE.ExtrudeGeometry(coverShape, {
        depth: coverT,
        bevelEnabled: true,
        bevelThickness: 0.002,
        bevelSize: 0.002,
        bevelSegments: 2,
        curveSegments: 12,
      }),
    );
    normalizeExtrudeTopUVs(coverGeo, nbW, nbD);
    coverGeo.rotateX(-Math.PI / 2);

    const bottomCover = new THREE.Mesh(coverGeo, linenMat);
    bottomCover.position.y = 0.002;
    bottomCover.castShadow = true;
    bottomCover.receiveShadow = true;
    nbGroup.add(bottomCover);

    const topCover = new THREE.Mesh(coverGeo, linenMat);
    topCover.position.y = coverT + pageH + 0.002;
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
    spineMesh.position.set(-nbW * 0.5 + 0.004, nbH * 0.5, 0);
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
    const pageShape = createNotebookCoverShape(nbW - 0.045, nbD - 0.05, 0.05);
    const pageGeo = trackGeo(
      new THREE.ExtrudeGeometry(pageShape, {
        depth: pageH,
        bevelEnabled: false,
        curveSegments: 10,
      }),
    );
    pageGeo.rotateX(-Math.PI / 2);
    const pageMesh = new THREE.Mesh(pageGeo, pageEdgeMat);
    pageMesh.position.set(-0.008, coverT + 0.002, 0);
    pageMesh.castShadow = true;
    pageMesh.receiveShadow = true;
    nbGroup.add(pageMesh);

    const strapMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x2d2b29,
        roughness: 0.85,
        metalness: 0.0,
      }),
    );
    const strapGeo = trackGeo(new THREE.BoxGeometry(0.056, nbH + 0.008, nbD + 0.012));
    const strapMesh = new THREE.Mesh(strapGeo, strapMat);
    strapMesh.position.set(nbW * 0.34, nbH * 0.5 + 0.002, 0);
    strapMesh.castShadow = true;
    strapMesh.receiveShadow = true;
    nbGroup.add(strapMesh);

    const ribbonCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08, nbH * 0.45, nbD * 0.44),
      new THREE.Vector3(0.09, nbH * 0.32, nbD * 0.54),
      new THREE.Vector3(0.14, 0.016, nbD * 0.66),
      new THREE.Vector3(0.22, 0.005, nbD * 0.78),
    ]);
    const ribbonGeo = trackGeo(
      new THREE.TubeGeometry(ribbonCurve, 20, 0.016, 6, false),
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

    // Machined brushed-brass & matte-black pen resting diagonally on cover
    const penGroup = new THREE.Group();
    const penR = 0.031;
    penGroup.position.set(-0.04, nbH + penR + 0.003, 0.04);
    penGroup.rotation.y = 0.52;
    nbGroup.add(penGroup);

    const penBlackMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x222224,
        roughness: 0.4,
        metalness: 0.48,
      }),
    );

    const barrelGeo = trackGeo(new THREE.CylinderGeometry(penR, penR * 0.94, 0.88, 20));
    barrelGeo.rotateX(Math.PI / 2);
    const barrelMesh = new THREE.Mesh(barrelGeo, penBlackMat);
    barrelMesh.castShadow = true;
    barrelMesh.receiveShadow = true;
    penGroup.add(barrelMesh);

    const ringGeo = trackGeo(new THREE.CylinderGeometry(penR * 1.02, penR * 1.02, 0.045, 20));
    ringGeo.rotateX(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, brassMat);
    ringMesh.position.z = 0.42;
    ringMesh.castShadow = true;
    penGroup.add(ringMesh);

    const nibGeo = trackGeo(new THREE.ConeGeometry(penR * 0.94, 0.19, 20));
    nibGeo.rotateX(Math.PI / 2);
    const nibMesh = new THREE.Mesh(nibGeo, brassMat);
    nibMesh.position.z = 0.535;
    nibMesh.castShadow = true;
    penGroup.add(nibMesh);

    const finialGeo = trackGeo(new THREE.CylinderGeometry(penR * 0.88, penR * 0.98, 0.1, 20));
    finialGeo.rotateX(Math.PI / 2);
    const finialMesh = new THREE.Mesh(finialGeo, brassMat);
    finialMesh.position.z = -0.49;
    finialMesh.castShadow = true;
    penGroup.add(finialMesh);

    const clipGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.008, 0.34));
    const clipMesh = new THREE.Mesh(clipGeo, brassMat);
    clipMesh.position.set(0, penR + 0.008, -0.24);
    clipMesh.castShadow = true;
    penGroup.add(clipMesh);

    const clipPostGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.016, 0.022));
    const clipPost = new THREE.Mesh(clipPostGeo, brassMat);
    clipPost.position.set(0, penR + 0.002, -0.4);
    penGroup.add(clipPost);
  }

  // =========================================================================
  // 5. HOUSE PLANT #1 (Desk): Compact Rubber Plant / Pilea (-2.55, 0, -0.95)
  //    Matte stoneware pot — 100% STILL!
  // =========================================================================
  {
    const plantGroup = new THREE.Group();
    plantGroup.position.set(-2.55, 0, -0.95);
    group.add(plantGroup);

    const stonewarePotMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xd8cec0,
        roughness: 0.74,
        metalness: 0.0,
        clearcoat: 0.08,
        clearcoatRoughness: 0.55,
      }),
    );

    const saucerPts = [
      new THREE.Vector2(0.0001, 0),
      new THREE.Vector2(0.36, 0),
      new THREE.Vector2(0.43, 0.048),
      new THREE.Vector2(0.435, 0.062),
      new THREE.Vector2(0.415, 0.062),
      new THREE.Vector2(0.35, 0.022),
      new THREE.Vector2(0.0001, 0.022),
    ];
    const saucerGeo = trackGeo(new THREE.LatheGeometry(saucerPts, 48));
    saucerGeo.computeVertexNormals();
    const saucerMesh = new THREE.Mesh(saucerGeo, stonewarePotMat);
    saucerMesh.castShadow = true;
    saucerMesh.receiveShadow = true;
    plantGroup.add(saucerMesh);

    const potGeo = trackGeo(createFlutedPlanterGeometry(0.31, 0.39, 0.62, 22, 0.009));
    const potMesh = new THREE.Mesh(potGeo, stonewarePotMat);
    potMesh.position.y = 0.022;
    potMesh.castShadow = true;
    potMesh.receiveShadow = true;
    plantGroup.add(potMesh);

    const soilGeo = trackGeo(
      new THREE.SphereGeometry(0.355, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    );
    soilGeo.scale(1.0, 0.28, 1.0);
    const soilMesh = new THREE.Mesh(soilGeo, soilMat);
    soilMesh.position.y = 0.022 + 0.46;
    soilMesh.receiveShadow = true;
    plantGroup.add(soilMesh);

    const stalkGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.032, 0.28, 10));
    const stalkMesh = new THREE.Mesh(stalkGeo, stemMat);
    stalkMesh.position.set(0, 0.63, 0);
    stalkMesh.castShadow = true;
    plantGroup.add(stalkMesh);

    const leafGeoLarge = trackGeo(createBotanicalLeafGeometry(0.58, 0.32, 0.12));
    const leafGeoMid = trackGeo(createBotanicalLeafGeometry(0.48, 0.27, 0.095));
    const leafGeoSmall = trackGeo(createBotanicalLeafGeometry(0.36, 0.20, 0.07));

    const rand = mulberry32(91337);
    const leafCount = 16;

    for (let i = 0; i < leafCount; i++) {
      const tier = i / (leafCount - 1);
      const azimuth = i * 2.39996 + (rand() - 0.5) * 0.28;
      const stemBaseY = 0.58 + tier * 0.20;
      const stemLen = 0.20 + (1 - tier) * 0.18 + rand() * 0.05;
      const pitch = -0.18 - tier * 0.68 + (rand() - 0.5) * 0.16;

      const pivot = new THREE.Group();
      pivot.position.set(
        Math.cos(azimuth) * 0.02,
        stemBaseY,
        Math.sin(azimuth) * 0.02,
      );
      pivot.rotation.y = azimuth;
      plantGroup.add(pivot);

      const leafCarrier = new THREE.Group();
      leafCarrier.rotation.x = pitch;
      leafCarrier.rotation.z = (rand() - 0.5) * 0.22;
      pivot.add(leafCarrier);

      const petioleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.035, stemLen * 0.52),
        new THREE.Vector3(0, 0.018, stemLen),
      ]);
      const petioleGeo = trackGeo(
        new THREE.TubeGeometry(petioleCurve, 8, 0.01 - tier * 0.0025, 6, false),
      );
      const petioleMesh = new THREE.Mesh(petioleGeo, stemMat);
      petioleMesh.castShadow = true;
      leafCarrier.add(petioleMesh);

      const chosenGeo =
        tier < 0.38 ? leafGeoLarge : tier < 0.76 ? leafGeoMid : leafGeoSmall;
      const blade = new THREE.Mesh(chosenGeo, emeraldLeafMat);
      blade.position.set(0, 0.016, stemLen - 0.02);
      blade.scale.setScalar(0.88 + rand() * 0.22);
      blade.castShadow = true;
      blade.receiveShadow = true;
      leafCarrier.add(blade);
    }
  }

  // =========================================================================
  // 6. HOUSE PLANT #2 (Floor, Right-Back Window): Tall Fiddle-Leaf Fig / Monstera
  //    at (4.1, -2.35, -2.2) in a fluted terracotta pot on a walnut MCM dowel stand
  //    20 sculpted veined emerald leaves rising gracefully into the window light!
  // =========================================================================
  {
    const figGroup = new THREE.Group();
    figGroup.position.set(4.1, FLOOR_Y, -2.2);
    group.add(figGroup);

    // Mid-century walnut dowel plant stand (4 vertical legs + crossed stretcher)
    const standR = 0.58;
    const standH = 0.68;
    const legGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.028, standH, 12));
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const leg = new THREE.Mesh(legGeo, walnutLegMat);
      leg.position.set(Math.cos(ang) * standR, standH * 0.5, Math.sin(ang) * standR);
      leg.castShadow = true;
      leg.receiveShadow = true;
      figGroup.add(leg);
    }

    const stretcherGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.026, standR * 2.04, 12));
    stretcherGeo.rotateZ(Math.PI / 2);
    for (let i = 0; i < 2; i++) {
      const bar = new THREE.Mesh(stretcherGeo, walnutLegMat);
      bar.position.y = 0.28;
      bar.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
      bar.castShadow = true;
      figGroup.add(bar);
    }

    // Fluted warm terracotta pot resting on the dowel stand
    const terracottaMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xb86544,
        roughness: 0.82,
        metalness: 0.0,
      }),
    );
    const potY = 0.30;
    const potH = 0.96;
    const potGeo = trackGeo(createFlutedPlanterGeometry(0.46, 0.56, potH, 28, 0.015));
    const potMesh = new THREE.Mesh(potGeo, terracottaMat);
    potMesh.position.y = potY;
    potMesh.castShadow = true;
    potMesh.receiveShadow = true;
    figGroup.add(potMesh);

    const figSoilGeo = trackGeo(
      new THREE.SphereGeometry(0.51, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42),
    );
    figSoilGeo.scale(1.0, 0.24, 1.0);
    const figSoil = new THREE.Mesh(figSoilGeo, soilMat);
    figSoil.position.y = potY + potH - 0.22;
    figGroup.add(figSoil);

    // 3 organic curved woody trunks/stems rising gracefully toward the window
    const trunkSpecs = [
      [
        new THREE.Vector3(0, potY + potH - 0.22, 0),
        new THREE.Vector3(-0.08, potY + potH + 0.65, 0.06),
        new THREE.Vector3(-0.18, potY + potH + 1.55, 0.14),
        new THREE.Vector3(-0.12, potY + potH + 2.35, 0.08),
      ],
      [
        new THREE.Vector3(0.06, potY + potH - 0.22, -0.04),
        new THREE.Vector3(0.22, potY + potH + 0.52, -0.14),
        new THREE.Vector3(0.32, potY + potH + 1.32, -0.18),
        new THREE.Vector3(0.28, potY + potH + 1.98, -0.12),
      ],
      [
        new THREE.Vector3(-0.06, potY + potH - 0.22, 0.05),
        new THREE.Vector3(-0.24, potY + potH + 0.42, 0.24),
        new THREE.Vector3(-0.36, potY + potH + 1.02, 0.34),
      ],
    ];

    const trunkCurves = trunkSpecs.map((pts) => new THREE.CatmullRomCurve3(pts));
    for (let tIdx = 0; tIdx < trunkCurves.length; tIdx++) {
      const curve = trunkCurves[tIdx];
      if (!curve) continue;
      const r = tIdx === 0 ? 0.048 : tIdx === 1 ? 0.038 : 0.03;
      const trunkGeo = trackGeo(new THREE.TubeGeometry(curve, 18, r, 10, false));
      const trunkMesh = new THREE.Mesh(trunkGeo, woodyBarkMat);
      trunkMesh.castShadow = true;
      trunkMesh.receiveShadow = true;
      figGroup.add(trunkMesh);
    }

    // 20 large sculpted fiddle-leaf / monstera leaves distributed naturally along the 3 trunks
    const figLeafLarge = trackGeo(createBotanicalLeafGeometry(0.96, 0.56, 0.20));
    const figLeafMed = trackGeo(createBotanicalLeafGeometry(0.78, 0.46, 0.16));
    const randFig = mulberry32(61904);

    for (let i = 0; i < 20; i++) {
      const curveIdx = i < 9 ? 0 : i < 15 ? 1 : 2;
      const curve = trunkCurves[curveIdx];
      if (!curve) continue;
      const localIdx = curveIdx === 0 ? i : curveIdx === 1 ? i - 9 : i - 15;
      const localCount = curveIdx === 0 ? 9 : curveIdx === 1 ? 6 : 5;
      const t = 0.28 + (localIdx / Math.max(1, localCount - 1)) * 0.72;
      const anchor = curve.getPoint(Math.min(1, t));

      const azimuth = i * 2.39996 + (randFig() - 0.5) * 0.35;
      const pitch = -0.15 - (t * 0.52) + (randFig() - 0.5) * 0.22;

      const pivot = new THREE.Group();
      pivot.position.copy(anchor);
      pivot.rotation.y = azimuth;
      figGroup.add(pivot);

      const carrier = new THREE.Group();
      carrier.rotation.x = pitch;
      carrier.rotation.z = (randFig() - 0.5) * 0.24;
      pivot.add(carrier);

      const petLen = 0.18 + (1 - t) * 0.14;
      const petGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.016, petLen, 6));
      petGeo.rotateX(Math.PI / 2);
      const petMesh = new THREE.Mesh(petGeo, stemMat);
      petMesh.position.z = petLen * 0.5;
      carrier.add(petMesh);

      const bladeGeo = i % 3 === 0 ? figLeafMed : figLeafLarge;
      const blade = new THREE.Mesh(bladeGeo, emeraldLeafMat);
      blade.position.set(0, 0.01, petLen - 0.02);
      blade.scale.setScalar(0.85 + randFig() * 0.3);
      blade.castShadow = true;
      blade.receiveShadow = true;
      carrier.add(blade);
    }
  }

  // =========================================================================
  // 7. HOUSE PLANT #3 (Floor, Left-Back): Lush Floor Snake Plant & Rubber Foliage
  //    at (-3.8, -2.35, -2.4) in a woven seagrass basket planter — 100% STILL!
  // =========================================================================
  {
    const snakeGroup = new THREE.Group();
    snakeGroup.position.set(-3.8, FLOOR_Y, -2.4);
    group.add(snakeGroup);

    const basketTex = createSeagrassBasketTextures();
    trackTex(basketTex.map);
    trackTex(basketTex.bumpMap);

    const basketMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: basketTex.map,
        bumpMap: basketTex.bumpMap,
        bumpScale: 0.024,
        roughness: 0.9,
        metalness: 0.0,
      }),
    );

    const basketH = 0.88;
    const basketGeo = trackGeo(createFlutedPlanterGeometry(0.46, 0.56, basketH, 0, 0));
    const basketMesh = new THREE.Mesh(basketGeo, basketMat);
    basketMesh.castShadow = true;
    basketMesh.receiveShadow = true;
    snakeGroup.add(basketMesh);

    const bSoilGeo = trackGeo(
      new THREE.SphereGeometry(0.51, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
    );
    bSoilGeo.scale(1.0, 0.22, 1.0);
    const bSoil = new THREE.Mesh(bSoilGeo, soilMat);
    bSoil.position.y = basketH - 0.22;
    snakeGroup.add(bSoil);

    const snakeLeafTex = trackTex(createSnakePlantLeafTexture());
    const snakeLeafMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: snakeLeafTex,
        roughness: 0.42,
        metalness: 0.0,
        clearcoat: 0.16,
        clearcoatRoughness: 0.38,
        side: THREE.DoubleSide,
      }),
    );

    const randSnake = mulberry32(73219);
    const swordCount = 15;
    for (let i = 0; i < swordCount; i++) {
      const ring = i < 6 ? 0.11 : 0.28;
      const ang = i * 2.39996 + (randSnake() - 0.5) * 0.3;
      const h = (i < 6 ? 1.55 : 1.15) + randSnake() * 0.52;
      const w = 0.16 + randSnake() * 0.06;
      const twist = (randSnake() - 0.5) * 0.95;
      const lean = 0.06 + randSnake() * 0.18;

      const swordGeo = trackGeo(createSnakeSwordGeometry(h, w, twist, lean));
      const sword = new THREE.Mesh(swordGeo, snakeLeafMat);
      sword.position.set(
        Math.cos(ang) * ring,
        basketH - 0.24,
        Math.sin(ang) * ring,
      );
      sword.rotation.y = ang;
      sword.castShadow = true;
      sword.receiveShadow = true;
      snakeGroup.add(sword);
    }
  }

  // =========================================================================
  // 8. HOUSE PLANT #4 (Credenza Top): Trailing Pothos Plant (-1.2, -0.95, -3.55)
  //    Matte cream ceramic pot with cascading vine stems & heart-shaped leaves!
  //    100% STILL!
  // =========================================================================
  {
    const pothosGroup = new THREE.Group();
    pothosGroup.position.set(-1.2, -0.95, -3.55);
    group.add(pothosGroup);

    const creamPotMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe6dccb,
        roughness: 0.72,
        metalness: 0.0,
      }),
    );

    const pPotH = 0.40;
    const pPotGeo = trackGeo(createFlutedPlanterGeometry(0.22, 0.29, pPotH, 0, 0));
    const pPot = new THREE.Mesh(pPotGeo, creamPotMat);
    pPot.castShadow = true;
    pPot.receiveShadow = true;
    pothosGroup.add(pPot);

    const pSoilGeo = trackGeo(
      new THREE.SphereGeometry(0.26, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
    );
    pSoilGeo.scale(1.0, 0.22, 1.0);
    const pSoil = new THREE.Mesh(pSoilGeo, soilMat);
    pSoil.position.y = pPotH - 0.10;
    pothosGroup.add(pSoil);

    const pothosLeafTex = createBotanicalLeafTextures("#294f28", "#3a6e34", "#558b42");
    trackTex(pothosLeafTex.map);
    trackTex(pothosLeafTex.bumpMap);

    const pothosLeafMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: pothosLeafTex.map,
        bumpMap: pothosLeafTex.bumpMap,
        bumpScale: 0.006,
        roughness: 0.36,
        metalness: 0.0,
        clearcoat: 0.22,
        clearcoatRoughness: 0.34,
        side: THREE.DoubleSide,
      }),
    );

    const heartLeafGeo = trackGeo(createBotanicalLeafGeometry(0.28, 0.22, 0.055, true));
    const randPothos = mulberry32(41822);

    // Lush crown of 10 upright/arching leaves around pot rim
    for (let i = 0; i < 10; i++) {
      const ang = i * 2.39996;
      const leaf = new THREE.Mesh(heartLeafGeo, pothosLeafMat);
      leaf.position.set(
        Math.cos(ang) * 0.10,
        pPotH - 0.02 + randPothos() * 0.08,
        Math.sin(ang) * 0.10,
      );
      leaf.rotation.y = ang;
      leaf.rotation.x = -0.35 + randPothos() * 0.5;
      leaf.scale.setScalar(0.8 + randPothos() * 0.35);
      leaf.castShadow = true;
      pothosGroup.add(leaf);
    }

    // 5 cascading vine stems draping gracefully over the front & sides of the credenza
    const vineSpecs = [
      [
        new THREE.Vector3(0.05, pPotH - 0.04, 0.12),
        new THREE.Vector3(0.14, pPotH + 0.04, 0.34),
        new THREE.Vector3(0.22, 0.08, 0.44),
        new THREE.Vector3(0.16, -0.34, 0.46),
        new THREE.Vector3(0.24, -0.78, 0.44),
      ],
      [
        new THREE.Vector3(-0.08, pPotH - 0.04, 0.12),
        new THREE.Vector3(-0.22, pPotH + 0.03, 0.35),
        new THREE.Vector3(-0.30, 0.05, 0.45),
        new THREE.Vector3(-0.24, -0.42, 0.47),
        new THREE.Vector3(-0.32, -0.92, 0.45),
      ],
      [
        new THREE.Vector3(0.0, pPotH - 0.04, 0.16),
        new THREE.Vector3(0.02, pPotH + 0.02, 0.38),
        new THREE.Vector3(-0.04, -0.02, 0.47),
        new THREE.Vector3(0.05, -0.48, 0.48),
      ],
      [
        new THREE.Vector3(-0.14, pPotH - 0.04, 0.02),
        new THREE.Vector3(-0.34, pPotH + 0.02, 0.14),
        new THREE.Vector3(-0.46, 0.08, 0.28),
        new THREE.Vector3(-0.52, -0.36, 0.36),
      ],
      [
        new THREE.Vector3(0.14, pPotH - 0.04, 0.04),
        new THREE.Vector3(0.36, pPotH + 0.02, 0.18),
        new THREE.Vector3(0.46, 0.12, 0.34),
        new THREE.Vector3(0.50, -0.24, 0.42),
      ],
    ];

    for (const pts of vineSpecs) {
      const vineCurve = new THREE.CatmullRomCurve3(pts);
      const vineGeo = trackGeo(new THREE.TubeGeometry(vineCurve, 16, 0.01, 6, false));
      const vineMesh = new THREE.Mesh(vineGeo, stemMat);
      pothosGroup.add(vineMesh);

      const leavesAlongVine = 5;
      for (let k = 1; k <= leavesAlongVine; k++) {
        const t = k / (leavesAlongVine + 0.3);
        const pos = vineCurve.getPoint(t);
        const blade = new THREE.Mesh(heartLeafGeo, pothosLeafMat);
        blade.position.copy(pos);
        blade.rotation.y = (k % 2 === 0 ? 1 : -1) * 0.65 + (randPothos() - 0.5) * 0.4;
        blade.rotation.x = 0.55 + randPothos() * 0.55;
        blade.scale.setScalar(0.68 + (1 - t * 0.3) * 0.32);
        blade.castShadow = true;
        pothosGroup.add(blade);
      }
    }
  }

  return {
    group,
    // ZERO indoor plant movement: indoor house plants stay 100% still.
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
