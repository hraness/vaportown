import * as THREE from "three";

export interface CozyDeskProps {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

interface SwayLeaf {
  readonly pivot: THREE.Object3D;
  readonly baseRotX: number;
  readonly baseRotZ: number;
  readonly phase: number;
  readonly freq: number;
  readonly ampX: number;
  readonly ampZ: number;
}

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

// Notebook cover shape: flat spine on left (-hw), rounded outer corners on right (+hw)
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
    // Warm heather charcoal-taupe wool base (#3a3836)
    aCtx.fillStyle = "#3a3836";
    aCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    // Subtle heather mottling patches
    for (let i = 0; i < 120; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 24 + rand() * 72;
      const light = rand() > 0.5;
      const g = aCtx.createRadialGradient(cx, cy, 2, cx, cy, r);
      g.addColorStop(
        0,
        light ? "rgba(86, 81, 76, 0.14)" : "rgba(38, 36, 34, 0.15)",
      );
      g.addColorStop(1, "rgba(58, 56, 54, 0)");
      aCtx.fillStyle = g;
      aCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Fine directional felted wool fibers (heather flecks + micro-strands)
    for (let i = 0; i < 14000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 3 + rand() * 11;
      const ang = rand() * Math.PI * 2;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;

      const pick = rand();
      if (pick < 0.34) {
        aCtx.strokeStyle = "rgba(116, 108, 99, 0.18)";
        bCtx.strokeStyle = "rgba(182, 182, 182, 0.25)";
      } else if (pick < 0.68) {
        aCtx.strokeStyle = "rgba(42, 40, 38, 0.24)";
        bCtx.strokeStyle = "rgba(92, 92, 92, 0.25)";
      } else {
        aCtx.strokeStyle = "rgba(152, 141, 128, 0.12)";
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

    // Subtle edge darkening vignette
    const vig = aCtx.createRadialGradient(
      w * 0.5,
      h * 0.5,
      Math.min(w, h) * 0.32,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.62,
    );
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, "rgba(18, 16, 15, 0.24)");
    aCtx.fillStyle = vig;
    aCtx.fillRect(0, 0, w, h);

    // Subtle top-stitched perimeter border matching the rounded rectangle
    const inset = 18;
    const cornerR = Math.round((0.14 / 3.6) * w) - 4;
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
    aCtx.strokeStyle = "rgba(148, 138, 126, 0.38)";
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
    // Oat-cream stoneware glaze upper body (#e8e0d2)
    const glazeGrad = aCtx.createLinearGradient(0, 0, 0, size);
    glazeGrad.addColorStop(0.0, "#ece4d7");
    glazeGrad.addColorStop(0.45, "#e6ddd0");
    glazeGrad.addColorStop(0.84, "#dfd4c3");
    glazeGrad.addColorStop(1.0, "#d8cbb8");
    aCtx.fillStyle = glazeGrad;
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    // Subtle potter's wheel horizontal throwing rings
    for (let y = 0; y < size; y++) {
      const ring =
        Math.sin(y * 0.22) * 0.5 +
        Math.sin(y * 0.61 + 1.2) * 0.35 +
        Math.sin(y * 0.08) * 0.4;
      const bv = Math.max(0, Math.min(255, Math.round(128 + ring * 16)));
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, size, 1);

      if (ring > 0.2) {
        aCtx.fillStyle = `rgba(255, 250, 240, ${(ring * 0.03).toFixed(3)})`;
        aCtx.fillRect(0, y, size, 1);
      }
    }

    // Unglazed raw terracotta / buff clay foot band at bottom of UV (y in [0.84*size .. size])
    // Note: in Three.js LatheGeometry, v=0 is first profile point (bottom), v=1 is last (inner floor).
    // Canvas y=size corresponds to v=0!
    // Outer wall goes roughly v = 0.08 .. 0.50; let's paint raw clay band at bottom outer wall (v ~ 0.0..0.16 => canvas y ~ 0.84..1.0)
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

    // Subtle warm glaze rim-break at top outer lip (v ~ 0.48..0.54 => canvas y ~ 0.46..0.52)
    const rimGrad = aCtx.createLinearGradient(0, size * 0.45, 0, size * 0.53);
    rimGrad.addColorStop(0, "rgba(182, 143, 108, 0)");
    rimGrad.addColorStop(0.5, "rgba(176, 138, 104, 0.24)");
    rimGrad.addColorStop(1, "rgba(182, 143, 108, 0)");
    aCtx.fillStyle = rimGrad;
    aCtx.fillRect(0, size * 0.45, size, size * 0.08);

    // Artisanal mineral iron/manganese speckles across stoneware glaze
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
    // Deep rich dark-roast espresso center with warm hazelnut-golden crema ring
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, size * 0.5);
    grad.addColorStop(0.0, "#1c100a");
    grad.addColorStop(0.55, "#26150c");
    grad.addColorStop(0.76, "#4d2b15");
    grad.addColorStop(0.9, "#8a5a32");
    grad.addColorStop(0.97, "#a67648");
    grad.addColorStop(1.0, "#5c391d");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // Subtle micro-foam crema bubbles near rim
    for (let i = 0; i < 360; i++) {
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

    for (let i = 0; i < 1500; i++) {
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

function createBotanicalLeafTextures(): TexturePair {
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
    // Rich deep emerald-olive leaf base
    const grad = aCtx.createLinearGradient(0, size, 0, 0);
    grad.addColorStop(0.0, "#244427");
    grad.addColorStop(0.55, "#2f5730");
    grad.addColorStop(1.0, "#3f6c3a");
    aCtx.fillStyle = grad;
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    // Subtle organic chlorophyll variation
    for (let i = 0; i < 45; i++) {
      const cx = rand() * size;
      const cy = rand() * size;
      const r = 30 + rand() * 80;
      const g = aCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
      g.addColorStop(
        0,
        rand() > 0.5 ? "rgba(86, 128, 68, 0.14)" : "rgba(24, 48, 28, 0.16)",
      );
      g.addColorStop(1, "rgba(47, 87, 48, 0)");
      aCtx.fillStyle = g;
      aCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Pale-sage central midrib (u = 0.5)
    const midGrad = aCtx.createLinearGradient(size * 0.48, 0, size * 0.52, 0);
    midGrad.addColorStop(0, "rgba(138, 168, 108, 0)");
    midGrad.addColorStop(0.5, "rgba(164, 192, 124, 0.72)");
    midGrad.addColorStop(1, "rgba(138, 168, 108, 0)");
    aCtx.fillStyle = midGrad;
    aCtx.fillRect(size * 0.47, 0, size * 0.06, size);

    bCtx.fillStyle = "rgba(210, 210, 210, 0.65)";
    bCtx.fillRect(size * 0.492, 0, size * 0.016, size);

    // Herringbone lateral leaf veins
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

function createSoilTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(60911);

  if (ctx) {
    ctx.fillStyle = "#2f241c";
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 3.0;
      const pick = rand();
      ctx.fillStyle =
        pick < 0.4
          ? "rgba(32, 23, 17, 0.72)"
          : pick < 0.82
            ? "rgba(68, 52, 39, 0.58)"
            : "rgba(138, 118, 96, 0.35)"; // tiny perlite / organic bark flecks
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
    // Warm sand-linen hardcover (#d8ccb8)
    aCtx.fillStyle = "#d8ccb8";
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, size, size);

    // Cross-hatch woven bookcloth linen threads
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

    // Fine horizontal stacked paper sheets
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

  // Outer foot ring + subtle recessed ceramic foot
  pts.push(new THREE.Vector2(0.0001, 0.006));
  pts.push(new THREE.Vector2(baseR - 0.05, 0.006));
  pts.push(new THREE.Vector2(baseR - 0.035, 0.0));
  pts.push(new THREE.Vector2(baseR, 0.0));
  pts.push(new THREE.Vector2(baseR + 0.015, 0.025));

  // Smooth organic wheel-thrown belly up to rim
  const steps = 18;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const y = 0.025 + (height - 0.018 - 0.025) * t;
    const belly = Math.sin(t * Math.PI) * 0.022;
    const r = baseR + 0.015 + (rimR - (baseR + 0.015)) * t + belly;
    pts.push(new THREE.Vector2(r, y));
  }

  // Smooth rounded stoneware lip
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

  // Inner wall down to thick stoneware floor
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

function createFlutedPlanterGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const rBot = 0.36;
  const rTop = 0.455;
  const h = 0.74;
  const wallT = 0.042;

  // Base
  pts.push(new THREE.Vector2(0.0001, 0.0));
  pts.push(new THREE.Vector2(rBot - 0.02, 0.0));
  pts.push(new THREE.Vector2(rBot, 0.022));

  // Tapered fluted outer body
  const bodySteps = 16;
  for (let i = 1; i <= bodySteps; i++) {
    const t = i / bodySteps;
    const y = 0.022 + (h - 0.06 - 0.022) * t;
    const curve = Math.sin(t * Math.PI) * 0.016;
    const r = rBot + (rTop - rBot) * t + curve;
    pts.push(new THREE.Vector2(r, y));
  }

  // Subtle rolled rim collar
  pts.push(new THREE.Vector2(rTop + 0.014, h - 0.045));
  pts.push(new THREE.Vector2(rTop + 0.016, h - 0.015));
  pts.push(new THREE.Vector2(rTop, h));
  pts.push(new THREE.Vector2(rTop - wallT, h));
  pts.push(new THREE.Vector2(rTop - wallT - 0.006, h - 0.18));
  pts.push(new THREE.Vector2(0.0001, h - 0.22));

  const geo = new THREE.LatheGeometry(pts, 96);

  // Modulate outer wall vertices with crisp vertical architectural fluting
  const pos = geo.getAttribute("position");
  const fluteCount = 24;
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      // Apply fluting only to the outer wall between y = 0.06 and y = h - 0.065
      if (r > rBot - 0.03 && y > 0.055 && y < h - 0.06) {
        const yFade =
          Math.min(1, (y - 0.055) / 0.06) *
          Math.min(1, (h - 0.06 - y) / 0.06);
        const angle = Math.atan2(z, x);
        const flute = Math.cos(angle * fluteCount) * 0.011 * yFade;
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
    const v = iv / segsV; // 0 at stem base -> 1 at leaf tip
    // Lush rubber-plant / ficus silhouette: rounded base, broad mid, tapered point
    const widthProfile = Math.sin(Math.pow(v, 0.72) * Math.PI);
    const halfW = maxWidth * 0.5 * widthProfile;

    // Gentle upward then drooping organic arch along length
    const zPos = v * length;
    const yArch = Math.sin(v * Math.PI * 0.86) * arch - v * v * arch * 0.45;

    for (let iu = 0; iu <= segsU; iu++) {
      const u = iu / segsU; // 0..1 across width
      const s = (u - 0.5) * 2.0; // -1..+1
      const xPos = s * halfW;

      // Subtle V-shaped midrib crease + soft downward cup at outer margin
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

// ---------------------------------------------------------------------------
// Main Builder
// ---------------------------------------------------------------------------

export function buildCozyDeskProps(): CozyDeskProps {
  const group = new THREE.Group();
  group.name = "CozyDeskProps";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const swayLeaves: SwayLeaf[] = [];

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

  // =========================================================================
  // 1. Wool Felt Desk Mat (3.60 x 2.48 x 0.014, centered at (-0.32, 0, 0.12))
  //    x in [-2.12, +1.48] so oak wood & water-glass caustics stay richly visible
  // =========================================================================
  {
    const matW = 3.6;
    const matD = 2.48;
    const bevelT = 0.003;
    const matThickness = 0.008; // total height = 0.008 + 2 * 0.003 = 0.014

    const feltShape = createRoundedRectShape(matW, matD, 0.14);
    const feltGeo = trackGeo(
      new THREE.ExtrudeGeometry(feltShape, {
        depth: matThickness,
        bevelEnabled: true,
        bevelThickness: bevelT,
        bevelSize: 0.004,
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
    // Bottom bevel sits at y = 0, top surface at y = 0.014
    feltMesh.position.set(-0.32, bevelT, 0.12);
    feltMesh.castShadow = true;
    feltMesh.receiveShadow = true;
    group.add(feltMesh);
  }

  // =========================================================================
  // 2. Artisanal Speckled Stoneware Coffee Mug + Cork Coaster (-2.54, 0, 0.52)
  // =========================================================================
  {
    const mugGroup = new THREE.Group();
    mugGroup.position.set(-2.54, 0, 0.52);
    mugGroup.rotation.y = -0.58;
    group.add(mugGroup);

    // Natural cork/walnut coaster (r = 0.40, h = 0.025)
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

    // Lathe-turned speckled stoneware mug body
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

    // Ergonomic curved stoneware handle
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
    // Slightly flatten handle cross-section in Z for an ergonomic thumb grip
    handleGeo.scale(1.0, 1.0, 0.72);
    const handleMesh = new THREE.Mesh(handleGeo, mugMat);
    handleMesh.position.y = 0.025;
    handleMesh.castShadow = true;
    handleMesh.receiveShadow = true;
    mugGroup.add(handleMesh);

    // Rich dark-roast espresso / coffee surface with golden crema ring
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
  // 3. Potted Botanical Desk Plant (-2.66, 0, -1.08)
  // =========================================================================
  {
    const plantGroup = new THREE.Group();
    plantGroup.position.set(-2.66, 0, -1.08);
    group.add(plantGroup);

    const sageCeramicMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x8f9c8c,
        roughness: 0.62,
        metalness: 0.0,
        clearcoat: 0.12,
        clearcoatRoughness: 0.46,
      }),
    );

    // Matching matte sage ceramic saucer
    const saucerPts = [
      new THREE.Vector2(0.0001, 0),
      new THREE.Vector2(0.41, 0),
      new THREE.Vector2(0.495, 0.055),
      new THREE.Vector2(0.5, 0.072),
      new THREE.Vector2(0.478, 0.072),
      new THREE.Vector2(0.4, 0.024),
      new THREE.Vector2(0.0001, 0.024),
    ];
    const saucerGeo = trackGeo(new THREE.LatheGeometry(saucerPts, 56));
    saucerGeo.computeVertexNormals();
    const saucerMesh = new THREE.Mesh(saucerGeo, sageCeramicMat);
    saucerMesh.castShadow = true;
    saucerMesh.receiveShadow = true;
    plantGroup.add(saucerMesh);

    // Fluted sage-ceramic planter pot
    const potGeo = trackGeo(createFlutedPlanterGeometry());
    const potMesh = new THREE.Mesh(potGeo, sageCeramicMat);
    potMesh.position.y = 0.024;
    potMesh.castShadow = true;
    potMesh.receiveShadow = true;
    plantGroup.add(potMesh);

    // Organic potting soil mound inside the pot
    const soilTex = trackTex(createSoilTexture());
    const soilGeo = trackGeo(
      new THREE.SphereGeometry(0.415, 32, 14, 0, Math.PI * 2, 0, Math.PI * 0.42),
    );
    soilGeo.scale(1.0, 0.28, 1.0);
    const soilMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: soilTex,
        bumpMap: soilTex,
        bumpScale: 0.025,
        roughness: 0.96,
        metalness: 0.0,
      }),
    );
    const soilMesh = new THREE.Mesh(soilGeo, soilMat);
    soilMesh.position.y = 0.024 + 0.56;
    soilMesh.receiveShadow = true;
    plantGroup.add(soilMesh);

    // Short central woody stems
    const stemMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x3b4d31,
        roughness: 0.72,
        metalness: 0.0,
      }),
    );
    const stalkGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.036, 0.34, 10));
    const stalkMesh = new THREE.Mesh(stalkGeo, stemMat);
    stalkMesh.position.set(0, 0.76, 0);
    stalkMesh.castShadow = true;
    plantGroup.add(stalkMesh);

    // Botanical leaf material (shared across all 16 leaves)
    const leafTex = createBotanicalLeafTextures();
    trackTex(leafTex.map);
    trackTex(leafTex.bumpMap);

    const leafMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: leafTex.map,
        bumpMap: leafTex.bumpMap,
        bumpScale: 0.008,
        roughness: 0.34,
        metalness: 0.0,
        clearcoat: 0.26,
        clearcoatRoughness: 0.32,
        side: THREE.DoubleSide,
      }),
    );

    // 3 reusable curved leaf blade geometries (large lower, medium mid, young upright)
    const leafGeoLarge = trackGeo(createBotanicalLeafGeometry(0.68, 0.36, 0.14));
    const leafGeoMid = trackGeo(createBotanicalLeafGeometry(0.56, 0.31, 0.11));
    const leafGeoSmall = trackGeo(createBotanicalLeafGeometry(0.42, 0.23, 0.08));

    const rand = mulberry32(91337);
    const leafCount = 16;

    for (let i = 0; i < leafCount; i++) {
      // Golden-angle phyllotaxis spiral for natural botanical balance
      const tier = i / (leafCount - 1); // 0 = lower outer, 1 = upper inner
      const azimuth = i * 2.39996 + (rand() - 0.5) * 0.28;
      const stemBaseY = 0.69 + tier * 0.23;
      const stemLen = 0.24 + (1 - tier) * 0.22 + rand() * 0.06;
      const pitch = -0.18 - tier * 0.68 + (rand() - 0.5) * 0.16; // negative rotX lifts leaf tip up

      const pivot = new THREE.Group();
      pivot.position.set(
        Math.cos(azimuth) * 0.022,
        stemBaseY,
        Math.sin(azimuth) * 0.022,
      );
      pivot.rotation.y = azimuth;
      plantGroup.add(pivot);

      const leafCarrier = new THREE.Group();
      leafCarrier.rotation.x = pitch;
      leafCarrier.rotation.z = (rand() - 0.5) * 0.22;
      pivot.add(leafCarrier);

      // Slender curved petiole connecting central stalk to leaf blade
      const petioleCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0.04, stemLen * 0.52),
        new THREE.Vector3(0, 0.02, stemLen),
      ]);
      const petioleGeo = trackGeo(
        new THREE.TubeGeometry(petioleCurve, 8, 0.011 - tier * 0.003, 6, false),
      );
      const petioleMesh = new THREE.Mesh(petioleGeo, stemMat);
      petioleMesh.castShadow = true;
      leafCarrier.add(petioleMesh);

      const chosenGeo =
        tier < 0.38 ? leafGeoLarge : tier < 0.76 ? leafGeoMid : leafGeoSmall;
      const leafScale = 0.88 + rand() * 0.24;
      const blade = new THREE.Mesh(chosenGeo, leafMat);
      blade.position.set(0, 0.018, stemLen - 0.02);
      blade.scale.setScalar(leafScale);
      blade.castShadow = true;
      blade.receiveShadow = true;
      leafCarrier.add(blade);

      swayLeaves.push({
        pivot: leafCarrier,
        baseRotX: leafCarrier.rotation.x,
        baseRotZ: leafCarrier.rotation.z,
        phase: rand() * Math.PI * 2,
        freq: 0.75 + rand() * 0.45,
        ampX: 0.018 + (1 - tier) * 0.014,
        ampZ: 0.014 + rand() * 0.012,
      });
    }
  }

  // =========================================================================
  // 4. Linen Hardcover Notebook + Machined Brass/Black Pen (2.38, 0, -1.02)
  // =========================================================================
  {
    const nbGroup = new THREE.Group();
    nbGroup.position.set(2.38, 0, -1.02);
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

    // Bottom hardcover
    const bottomCover = new THREE.Mesh(coverGeo, linenMat);
    bottomCover.position.y = 0.002;
    bottomCover.castShadow = true;
    bottomCover.receiveShadow = true;
    nbGroup.add(bottomCover);

    // Top hardcover
    const topCover = new THREE.Mesh(coverGeo, linenMat);
    topCover.position.y = coverT + pageH + 0.002;
    topCover.castShadow = true;
    topCover.receiveShadow = true;
    nbGroup.add(topCover);

    // Curved linen spine along the left edge (-nbW/2)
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

    // Recessed cream-white page block with horizontal page-edge lines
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

    // Dark charcoal elastic closure strap around the right side of the notebook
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

    // Woven burgundy bookmark ribbon peeking out from bottom page edge onto desk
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

    // Sleek turned matte-black & brushed-brass pen resting diagonally on the cover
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
    const penBrassMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xc9a55c,
        roughness: 0.28,
        metalness: 0.88,
      }),
    );

    // Main matte-black barrel along Z axis
    const barrelGeo = trackGeo(new THREE.CylinderGeometry(penR, penR * 0.94, 0.88, 20));
    barrelGeo.rotateX(Math.PI / 2);
    const barrelMesh = new THREE.Mesh(barrelGeo, penBlackMat);
    barrelMesh.castShadow = true;
    barrelMesh.receiveShadow = true;
    penGroup.add(barrelMesh);

    // Brushed brass grip collar ring
    const ringGeo = trackGeo(new THREE.CylinderGeometry(penR * 1.02, penR * 1.02, 0.045, 20));
    ringGeo.rotateX(Math.PI / 2);
    const ringMesh = new THREE.Mesh(ringGeo, penBrassMat);
    ringMesh.position.z = 0.42;
    ringMesh.castShadow = true;
    penGroup.add(ringMesh);

    // Tapered brushed-brass conical nib
    const nibGeo = trackGeo(new THREE.ConeGeometry(penR * 0.94, 0.19, 20));
    nibGeo.rotateX(Math.PI / 2);
    const nibMesh = new THREE.Mesh(nibGeo, penBrassMat);
    nibMesh.position.z = 0.535;
    nibMesh.castShadow = true;
    penGroup.add(nibMesh);

    // Brushed-brass tail finial / clicker
    const finialGeo = trackGeo(new THREE.CylinderGeometry(penR * 0.88, penR * 0.98, 0.1, 20));
    finialGeo.rotateX(Math.PI / 2);
    const finialMesh = new THREE.Mesh(finialGeo, penBrassMat);
    finialMesh.position.z = -0.49;
    finialMesh.castShadow = true;
    penGroup.add(finialMesh);

    // Sleek brass pocket clip along top of pen
    const clipGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.008, 0.34));
    const clipMesh = new THREE.Mesh(clipGeo, penBrassMat);
    clipMesh.position.set(0, penR + 0.008, -0.24);
    clipMesh.castShadow = true;
    penGroup.add(clipMesh);

    const clipPostGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.016, 0.022));
    const clipPost = new THREE.Mesh(clipPostGeo, penBrassMat);
    clipPost.position.set(0, penR + 0.002, -0.4);
    penGroup.add(clipPost);
  }

  return {
    group,
    update(elapsedSec: number): void {
      for (let i = 0; i < swayLeaves.length; i++) {
        const leaf = swayLeaves[i];
        if (!leaf) continue;
        const t = elapsedSec * leaf.freq + leaf.phase;
        leaf.pivot.rotation.x =
          leaf.baseRotX +
          Math.sin(t) * leaf.ampX +
          Math.sin(t * 1.85 + 0.7) * leaf.ampX * 0.35;
        leaf.pivot.rotation.z =
          leaf.baseRotZ + Math.cos(t * 0.82) * leaf.ampZ;
      }
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
