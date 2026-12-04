import * as THREE from "three";

export interface DappledStudioEnvironment {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

// ===========================================================================
// 360° Open-Air California Coastal Island Observation Platform,
// Timber Cove Stairs & Weathered Boat Dock
//   Scale contract: 1 Three.js unit = 10 cm = 0.1 m
//   - Main Observation Platform: 46 x 36 units (4.6 m x 3.6 m), top y = -7.4
//     centered at (0, -7.4, -2.0) -> x in [-23, +23], z in [-20, +16]
//   - Timber Stairs: 18 cedar treads descending from (-23, -7.4, -4)
//     to cove dock at (-52, -24.8, -2)
//   - Cove Boat Dock: x in [-86, -52], z in [-8.5, +4.5], top y = -24.8
//     over calm cove water at OCEAN_Y = -28.0, with moored 24 x 8.5 skiff
// ===========================================================================
const PLATFORM_Y = -7.4;
const PLATFORM_W = 46.0;
const PLATFORM_D = 36.0;
const PLATFORM_CX = 0.0;
const PLATFORM_CZ = -2.0;
const PLATFORM_X_MIN = PLATFORM_CX - PLATFORM_W * 0.5; // -23.0
const PLATFORM_X_MAX = PLATFORM_CX + PLATFORM_W * 0.5; // +23.0
const PLATFORM_Z_MIN = PLATFORM_CZ - PLATFORM_D * 0.5; // -20.0
const PLATFORM_Z_MAX = PLATFORM_CZ + PLATFORM_D * 0.5; // +16.0

const DOCK_Y = -24.8;
const OCEAN_Y = -28.0;
const DOCK_X_START = -52.0;
const DOCK_X_END = -86.0;
const DOCK_Z_MIN = -8.5;
const DOCK_Z_MAX = 4.5;
const DOCK_LEN = DOCK_X_START - DOCK_X_END; // 34.0
const DOCK_W = DOCK_Z_MAX - DOCK_Z_MIN; // 13.0
const DOCK_CX = (DOCK_X_START + DOCK_X_END) * 0.5; // -69.0
const DOCK_CZ = (DOCK_Z_MIN + DOCK_Z_MAX) * 0.5; // -2.0

// 6 architectural planks per 9.0-unit tile -> exact 1.5-unit (15 cm) plank width
const PLANK_TILE_WORLD_SIZE = 9.0;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PBRSurfaceTextures {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
}

// ---------------------------------------------------------------------------
// 1. Weathered Coastal Redwood / Cedar Architectural Deck Planks (1024 x 1024)
//    6 planks per tile (9.0 world units per tile -> exact 1.5-unit plank width),
//    0.08-unit dark drainage gaps, silver-honey grain, brass screws, butt joints
// ---------------------------------------------------------------------------
function createWeatheredRedwoodPlankTextures(
  repeatX: number,
  repeatY: number,
  variant: "platform" | "dock",
): PBRSurfaceTextures {
  const size = 1024;
  const aCanvas = document.createElement("canvas");
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext("2d");

  const bCanvas = document.createElement("canvas");
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext("2d");

  const rCanvas = document.createElement("canvas");
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext("2d");

  const rand = mulberry32(variant === "platform" ? 51923 : 78431);

  if (aCtx && bCtx && rCtx) {
    // Deep recessed shadow gap background
    aCtx.fillStyle = variant === "platform" ? "#1a130e" : "#141210";
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#181818";
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = "#f2f2f2";
    rCtx.fillRect(0, 0, size, size);

    const planksPerTile = 6;
    const pitchPx = size / planksPerTile; // ~170.67 px per 1.5-unit plank
    // 0.08 world units out of 9.0 -> ~9.1 px dark drainage gap
    const gapPx = Math.max(8, Math.round((0.08 / PLANK_TILE_WORLD_SIZE) * size));

    for (let p = 0; p < planksPerTile; p++) {
      const y0 = Math.round(p * pitchPx);
      const y1 = Math.round((p + 1) * pitchPx) - gapPx;
      const ph = y1 - y0;

      // Staggered butt joint along X so planks read like real milled lumber
      const buttX = Math.round((0.18 + ((p * 0.37 + rand() * 0.16) % 0.68)) * size);
      const segments: ReadonlyArray<{ xStart: number; xEnd: number; toneShift: number }> = [
        { xStart: 0, xEnd: buttX - 2, toneShift: (rand() - 0.5) * 20 },
        { xStart: buttX + 2, xEnd: size, toneShift: (rand() - 0.5) * 20 },
      ];

      for (const seg of segments) {
        const sw = seg.xEnd - seg.xStart;
        if (sw <= 0) continue;

        // Platform: warm silver-honey weathered coastal redwood
        // Dock: salt-bleached weathered gray-brown coastal cedar
        const baseR =
          variant === "platform"
            ? Math.round(136 + seg.toneShift)
            : Math.round(112 + seg.toneShift * 0.85);
        const baseG =
          variant === "platform"
            ? Math.round(108 + seg.toneShift * 0.84)
            : Math.round(101 + seg.toneShift * 0.8);
        const baseB =
          variant === "platform"
            ? Math.round(86 + seg.toneShift * 0.68)
            : Math.round(90 + seg.toneShift * 0.72);

        const grad = aCtx.createLinearGradient(0, y0, 0, y1);
        grad.addColorStop(0.0, `rgb(${baseR - 14}, ${baseG - 12}, ${baseB - 10})`);
        grad.addColorStop(0.14, `rgb(${baseR + 5}, ${baseG + 4}, ${baseB + 3})`);
        grad.addColorStop(0.55, `rgb(${baseR}, ${baseG}, ${baseB})`);
        grad.addColorStop(0.88, `rgb(${baseR + 3}, ${baseG + 2}, ${baseB + 2})`);
        grad.addColorStop(1.0, `rgb(${baseR - 16}, ${baseG - 13}, ${baseB - 11})`);
        aCtx.fillStyle = grad;
        aCtx.fillRect(seg.xStart, y0, sw, ph);

        // Elevated plank face in bump map with subtle eased chamfer edges
        const bGrad = bCtx.createLinearGradient(0, y0, 0, y1);
        bGrad.addColorStop(0.0, "#626262");
        bGrad.addColorStop(0.06, "#9a9a9a");
        bGrad.addColorStop(0.94, "#9a9a9a");
        bGrad.addColorStop(1.0, "#5c5c5c");
        bCtx.fillStyle = bGrad;
        bCtx.fillRect(seg.xStart, y0, sw, ph);

        const roughVal =
          variant === "platform"
            ? Math.round(188 + (rand() - 0.5) * 26)
            : Math.round(212 + (rand() - 0.5) * 24);
        rCtx.fillStyle = `rgb(${roughVal},${roughVal},${roughVal})`;
        rCtx.fillRect(seg.xStart, y0, sw, ph);

        // Clip wood grain & weathering strictly inside this plank segment
        aCtx.save();
        aCtx.beginPath();
        aCtx.rect(seg.xStart, y0, sw, ph);
        aCtx.clip();

        // Sun-bleached coastal silver patina patches
        for (let s = 0; s < 5; s++) {
          const sx = seg.xStart + rand() * sw;
          const sy = y0 + rand() * ph;
          const sr = 35 + rand() * 85;
          const sGrad = aCtx.createRadialGradient(sx, sy, 4, sx, sy, sr);
          sGrad.addColorStop(
            0,
            variant === "platform"
              ? "rgba(182, 168, 150, 0.18)"
              : "rgba(164, 160, 152, 0.24)",
          );
          sGrad.addColorStop(1, "rgba(150, 138, 124, 0)");
          aCtx.fillStyle = sGrad;
          aCtx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
        }

        // Long organic redwood/cedar grain lines
        const phase = rand() * Math.PI * 2;
        const freq = 0.008 + rand() * 0.01;
        for (let g = 0; g < 36; g++) {
          const gy = y0 + 2 + rand() * (ph - 4);
          const isDark = rand() > 0.36;
          aCtx.strokeStyle = isDark
            ? `rgba(54, 38, 26, ${(0.12 + rand() * 0.20).toFixed(3)})`
            : `rgba(186, 156, 124, ${(0.09 + rand() * 0.14).toFixed(3)})`;
          aCtx.lineWidth = 0.8 + rand() * 2.4;
          aCtx.beginPath();
          aCtx.moveTo(seg.xStart, gy);
          for (let x = seg.xStart; x <= seg.xEnd; x += 28) {
            const wave =
              Math.sin(x * freq + phase + g * 0.35) * 4.2 +
              Math.sin(x * freq * 2.4 + g) * 1.6;
            const cy = Math.max(y0 + 1, Math.min(y1 - 1, gy + wave));
            aCtx.lineTo(x, cy);
          }
          aCtx.stroke();

          bCtx.strokeStyle = isDark
            ? "rgba(110, 110, 110, 0.34)"
            : "rgba(176, 176, 176, 0.26)";
          bCtx.lineWidth = 1.1;
          bCtx.beginPath();
          bCtx.moveTo(seg.xStart, gy);
          bCtx.lineTo(seg.xEnd, gy);
          bCtx.stroke();
        }

        // Occasional subtle tight redwood knot
        if (rand() < 0.55) {
          const kx = seg.xStart + sw * (0.2 + rand() * 0.6);
          const ky = y0 + ph * (0.25 + rand() * 0.5);
          const krx = 12 + rand() * 14;
          const kry = 5 + rand() * 6;
          aCtx.save();
          aCtx.translate(kx, ky);
          aCtx.fillStyle = "rgba(62, 40, 26, 0.42)";
          aCtx.beginPath();
          aCtx.ellipse(0, 0, krx, kry, (rand() - 0.5) * 0.2, 0, Math.PI * 2);
          aCtx.fill();
          aCtx.strokeStyle = "rgba(42, 26, 16, 0.35)";
          aCtx.lineWidth = 1.6;
          aCtx.stroke();
          aCtx.restore();
        }

        // Fine weathered longitudinal wood-fiber checks
        for (let f = 0; f < 140; f++) {
          const fx = seg.xStart + rand() * sw;
          const fy = y0 + 3 + rand() * (ph - 6);
          const flen = 12 + rand() * 44;
          aCtx.fillStyle = "rgba(44, 30, 20, 0.18)";
          aCtx.fillRect(fx, fy, flen, 1.0);
          bCtx.fillStyle = "rgba(80, 80, 80, 0.36)";
          bCtx.fillRect(fx, fy, flen, 1.0);
        }

        aCtx.restore();
      }

      // Crisp dark staggered butt-joint seam
      aCtx.fillStyle = "#1c140f";
      aCtx.fillRect(buttX - 2, y0, 4, ph);
      bCtx.fillStyle = "#222222";
      bCtx.fillRect(buttX - 2, y0, 4, ph);

      // Subtle paired brass deck screw dots (near butt joint & joist bays)
      const screwXs = [
        buttX - 18,
        buttX + 18,
        (buttX + size * 0.5) % size,
      ];
      for (const sxRaw of screwXs) {
        const sx = ((sxRaw % size) + size) % size;
        for (const sy of [y0 + ph * 0.22, y0 + ph * 0.78]) {
          // Slight dark countersink halo
          aCtx.fillStyle = "rgba(32, 22, 14, 0.55)";
          aCtx.beginPath();
          aCtx.arc(sx, sy, 4.2, 0, Math.PI * 2);
          aCtx.fill();

          // Aged brass / weathered bronze screw head
          aCtx.fillStyle = variant === "platform" ? "#9e814d" : "#59544e";
          aCtx.beginPath();
          aCtx.arc(sx, sy, 2.7, 0, Math.PI * 2);
          aCtx.fill();

          bCtx.fillStyle = "#484848";
          bCtx.beginPath();
          bCtx.arc(sx, sy, 3.2, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeatX, repeatY);
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(repeatX, repeatY);
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(repeatX, repeatY);
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

// ---------------------------------------------------------------------------
// 2. Weathered Timber Beam / Piling Texture (with optional wet barnacle zone)
// ---------------------------------------------------------------------------
function createTimberTexture(withWetBarnacleZone: boolean): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(withWetBarnacleZone ? 90217 : 44819);

  if (ctx) {
    if (withWetBarnacleZone) {
      // Dry silver-brown top -> dark wet tidal band -> greenish-dark barnacle base
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, "#756a5d");
      grad.addColorStop(0.36, "#665a4e");
      grad.addColorStop(0.50, "#383129");
      grad.addColorStop(0.64, "#242b23");
      grad.addColorStop(1.0, "#19211b");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else {
      ctx.fillStyle = "#6e5642";
      ctx.fillRect(0, 0, w, h);
    }

    // Vertical wood grain fibers
    for (let x = 0; x < w; x += 2) {
      const shade = Math.round((rand() - 0.5) * 26);
      ctx.fillStyle =
        shade > 0
          ? `rgba(185, 166, 144, ${(shade / 160).toFixed(3)})`
          : `rgba(28, 20, 14, ${(-shade / 120).toFixed(3)})`;
      ctx.fillRect(x, 0, 1.8, h);
    }

    // Deep vertical seasoning checks
    for (let i = 0; i < 28; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const clen = 45 + rand() * 140;
      ctx.fillStyle = "rgba(22, 16, 12, 0.35)";
      ctx.fillRect(cx, cy, 1.4, clen);
    }

    if (withWetBarnacleZone) {
      // Pale crusty coastal barnacles clustered in the tidal zone (y in 48%..82%)
      for (let i = 0; i < 420; i++) {
        const bx = rand() * w;
        const by = h * (0.48 + rand() * 0.36);
        const br = 1.4 + rand() * 3.4;
        ctx.fillStyle =
          rand() > 0.3
            ? `rgba(198, 194, 178, ${(0.35 + rand() * 0.45).toFixed(2)})`
            : `rgba(72, 92, 64, ${(0.35 + rand() * 0.35).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
      }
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
// 3. Oatmeal Woven Outdoor Linen Texture (Lounge Chair Cushions & Floor Lamp)
// ---------------------------------------------------------------------------
function createOatmealLinenTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(61429);

  if (ctx) {
    ctx.fillStyle = "#dfd5c3";
    ctx.fillRect(0, 0, size, size);

    for (let y = 0; y < size; y += 3) {
      const tone = Math.round((rand() - 0.5) * 16);
      ctx.fillStyle = `rgba(${214 + tone}, ${202 + tone}, ${184 + tone}, 0.48)`;
      ctx.fillRect(0, y, size, 1.5);
    }
    for (let x = 0; x < size; x += 3) {
      const tone = Math.round((rand() - 0.5) * 16);
      ctx.fillStyle = `rgba(${200 + tone}, ${189 + tone}, ${171 + tone}, 0.38)`;
      ctx.fillRect(x, 0, 1.5, size);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 4. Intricate Heritage Dark Persian Area Rug (1024 x 1024) + Fringe Texture
//    Deep oxblood/burgundy, midnight navy medallion & corner spandrels,
//    antique gold & warm ivory floral borders, woven wool pile bump map
// ---------------------------------------------------------------------------
function createPersianRugTextures(): {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 1024;

  const aCanvas = document.createElement("canvas");
  aCanvas.width = w;
  aCanvas.height = h;
  const aCtx = aCanvas.getContext("2d");

  const bCanvas = document.createElement("canvas");
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext("2d");

  const rand = mulberry32(60719);

  if (aCtx && bCtx) {
    const OXBLOOD_DARK = "#461519";
    const OXBLOOD_MID = "#561a1f";
    const OXBLOOD_LIGHT = "#642127";
    const NAVY = "#151f33";
    const NAVY_SOFT = "#1e2c45";
    const GOLD = "#b6904f";
    const GOLD_SOFT = "#9b7840";
    const SAGE = "#5b6b55";
    const IVORY = "#dfd3bc";

    const drawRosette = (
      cx: number,
      cy: number,
      r: number,
      petalCol: string,
      coreCol: string,
      outlineCol: string,
    ): void => {
      aCtx.save();
      aCtx.translate(cx, cy);
      for (let i = 0; i < 8; i++) {
        aCtx.save();
        aCtx.rotate((i * Math.PI) / 4);
        aCtx.fillStyle = petalCol;
        aCtx.strokeStyle = outlineCol;
        aCtx.lineWidth = 1.2;
        aCtx.beginPath();
        aCtx.ellipse(r * 0.55, 0, r * 0.45, r * 0.22, 0, 0, Math.PI * 2);
        aCtx.fill();
        aCtx.stroke();
        aCtx.restore();
      }
      aCtx.fillStyle = coreCol;
      aCtx.beginPath();
      aCtx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();
    };

    const drawScallopedDiamond = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      fill: string,
      stroke: string,
      strokeW: number,
    ): void => {
      aCtx.save();
      aCtx.translate(cx, cy);
      aCtx.beginPath();
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * Math.PI * 2;
        const c = Math.cos(t);
        const s = Math.sin(t);
        const lobe = 1.0 + 0.045 * Math.cos(t * 16);
        const px = Math.sign(c) * Math.pow(Math.abs(c), 1.35) * rx * lobe;
        const py = Math.sign(s) * Math.pow(Math.abs(s), 1.35) * ry * lobe;
        if (i === 0) aCtx.moveTo(px, py);
        else aCtx.lineTo(px, py);
      }
      aCtx.closePath();
      aCtx.fillStyle = fill;
      aCtx.fill();
      aCtx.strokeStyle = stroke;
      aCtx.lineWidth = strokeW;
      aCtx.stroke();
      aCtx.restore();
    };

    // 1. Deep oxblood/burgundy base field with subtle hand-dyed abrash bands
    aCtx.fillStyle = OXBLOOD_MID;
    aCtx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y += 6) {
      const wave = Math.sin(y * 0.025) * 0.5 + 0.5;
      aCtx.fillStyle =
        wave > 0.5
          ? `rgba(98, 30, 36, ${(0.08 + (wave - 0.5) * 0.16).toFixed(3)})`
          : `rgba(52, 14, 18, ${(0.08 + (0.5 - wave) * 0.18).toFixed(3)})`;
      aCtx.fillRect(0, y, w, 6);
    }

    // 2. Multi-band Heritage Guard & Main Floral Borders
    const bOuter = 18;
    const bGuard1 = 36;
    const bMain = 118;
    const bGuard2 = 140;
    const fieldPad = 154;

    aCtx.strokeStyle = NAVY;
    aCtx.lineWidth = bOuter * 2;
    aCtx.strokeRect(bOuter, bOuter, w - bOuter * 2, h - bOuter * 2);

    aCtx.strokeStyle = GOLD_SOFT;
    aCtx.lineWidth = 18;
    aCtx.strokeRect(
      (bOuter + bGuard1) * 0.5 + 8,
      (bOuter + bGuard1) * 0.5 + 8,
      w - (bOuter + bGuard1 + 16),
      h - (bOuter + bGuard1 + 16),
    );

    const mainMid = (bGuard1 + bMain) * 0.5;
    const mainThick = bMain - bGuard1;
    aCtx.strokeStyle = NAVY;
    aCtx.lineWidth = mainThick;
    aCtx.strokeRect(mainMid, mainMid, w - mainMid * 2, h - mainMid * 2);

    for (const inset of [bGuard1, bMain]) {
      aCtx.strokeStyle = IVORY;
      aCtx.lineWidth = 3.5;
      aCtx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    }

    const g2Mid = (bMain + bGuard2) * 0.5;
    aCtx.strokeStyle = GOLD_SOFT;
    aCtx.lineWidth = bGuard2 - bMain;
    aCtx.strokeRect(g2Mid, g2Mid, w - g2Mid * 2, h - g2Mid * 2);

    aCtx.strokeStyle = NAVY;
    aCtx.lineWidth = 6;
    aCtx.strokeRect(
      fieldPad - 8,
      fieldPad - 8,
      w - (fieldPad - 8) * 2,
      h - (fieldPad - 8) * 2,
    );

    aCtx.strokeStyle = GOLD;
    aCtx.lineWidth = 2.5;
    aCtx.strokeRect(fieldPad, fieldPad, w - fieldPad * 2, h - fieldPad * 2);

    const drawBorderTrack = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      count: number,
    ): void => {
      const dx = (x2 - x1) / count;
      const dy = (y2 - y1) / count;
      const segLen = Math.hypot(dx, dy);
      const nx = -dy / segLen;
      const ny = dx / segLen;

      aCtx.strokeStyle = GOLD;
      aCtx.lineWidth = 2.6;
      aCtx.beginPath();
      for (let i = 0; i <= count * 4; i++) {
        const t = i / (count * 4);
        const wave = Math.sin(t * count * Math.PI * 2) * 16;
        const px = x1 + (x2 - x1) * t + nx * wave;
        const py = y1 + (y2 - y1) * t + ny * wave;
        if (i === 0) aCtx.moveTo(px, py);
        else aCtx.lineTo(px, py);
      }
      aCtx.stroke();

      for (let i = 0; i <= count; i++) {
        const px = x1 + dx * i;
        const py = y1 + dy * i;
        const alt = i % 2 === 0;
        drawRosette(
          px,
          py,
          alt ? 21 : 15,
          alt ? OXBLOOD_LIGHT : SAGE,
          alt ? GOLD : IVORY,
          GOLD,
        );
      }
    };

    drawBorderTrack(mainMid, mainMid, w - mainMid, mainMid, 12);
    drawBorderTrack(mainMid, h - mainMid, w - mainMid, h - mainMid, 12);
    drawBorderTrack(mainMid, mainMid, mainMid, h - mainMid, 12);
    drawBorderTrack(w - mainMid, mainMid, w - mainMid, h - mainMid, 12);

    const beadStep = 24;
    for (let pos = bMain + 12; pos <= w - bMain - 12; pos += beadStep) {
      for (const [bx, by] of [
        [pos, g2Mid],
        [pos, h - g2Mid],
        [g2Mid, pos],
        [w - g2Mid, pos],
      ] as const) {
        aCtx.fillStyle = OXBLOOD_DARK;
        aCtx.beginPath();
        aCtx.moveTo(bx, by - 5);
        aCtx.lineTo(bx + 5, by);
        aCtx.lineTo(bx, by + 5);
        aCtx.lineTo(bx - 5, by);
        aCtx.closePath();
        aCtx.fill();

        aCtx.fillStyle = IVORY;
        aCtx.fillRect(bx - 1.5, by - 1.5, 3, 3);
      }
    }

    // 3. Inner oxblood field: Herati diamond lattice, corner spandrels & central medallion
    aCtx.save();
    aCtx.beginPath();
    aCtx.rect(fieldPad, fieldPad, w - fieldPad * 2, h - fieldPad * 2);
    aCtx.clip();

    aCtx.strokeStyle = "rgba(182, 144, 79, 0.34)";
    aCtx.lineWidth = 2.0;
    const latStep = 86;
    for (let gx = fieldPad; gx <= w - fieldPad + latStep; gx += latStep) {
      for (let gy = fieldPad; gy <= h - fieldPad + latStep; gy += latStep) {
        aCtx.beginPath();
        aCtx.moveTo(gx, gy - latStep * 0.5);
        aCtx.lineTo(gx + latStep * 0.5, gy);
        aCtx.lineTo(gx, gy + latStep * 0.5);
        aCtx.lineTo(gx - latStep * 0.5, gy);
        aCtx.closePath();
        aCtx.stroke();

        drawRosette(gx, gy, 11, SAGE, GOLD, NAVY_SOFT);
        drawRosette(
          gx + latStep * 0.5,
          gy + latStep * 0.5,
          9,
          GOLD_SOFT,
          IVORY,
          OXBLOOD_DARK,
        );
      }
    }

    const spandrelR = 165;
    const corners: ReadonlyArray<readonly [number, number]> = [
      [fieldPad, fieldPad],
      [w - fieldPad, fieldPad],
      [fieldPad, h - fieldPad],
      [w - fieldPad, h - fieldPad],
    ];
    for (const [cx, cy] of corners) {
      drawScallopedDiamond(cx, cy, spandrelR, spandrelR, NAVY, GOLD, 5);
      drawScallopedDiamond(
        cx,
        cy,
        spandrelR * 0.72,
        spandrelR * 0.72,
        NAVY_SOFT,
        IVORY,
        2.5,
      );
      drawRosette(
        cx + (cx < w * 0.5 ? 54 : -54),
        cy + (cy < h * 0.5 ? 54 : -54),
        22,
        OXBLOOD_LIGHT,
        GOLD,
        IVORY,
      );
    }

    const cx = w * 0.5;
    const cy = h * 0.5;

    for (const dir of [-1, 1]) {
      const px = cx + dir * 238;
      aCtx.strokeStyle = GOLD;
      aCtx.lineWidth = 4;
      aCtx.beginPath();
      aCtx.moveTo(cx + dir * 165, cy);
      aCtx.lineTo(px, cy);
      aCtx.stroke();

      drawScallopedDiamond(px, cy, 48, 34, NAVY, GOLD, 3.5);
      drawRosette(px, cy, 16, OXBLOOD_LIGHT, IVORY, GOLD);
    }

    drawScallopedDiamond(cx, cy, 206, 178, NAVY, IVORY, 5);
    drawScallopedDiamond(cx, cy, 192, 164, NAVY, GOLD, 3.5);
    drawScallopedDiamond(cx, cy, 134, 114, OXBLOOD_DARK, GOLD, 3.5);
    drawScallopedDiamond(cx, cy, 82, 70, NAVY_SOFT, IVORY, 2.5);

    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rx = cx + Math.cos(ang) * 146;
      const ry = cy + Math.sin(ang) * 124;
      drawRosette(rx, ry, 18, i % 2 === 0 ? SAGE : GOLD_SOFT, IVORY, NAVY);
    }
    drawRosette(cx, cy, 42, GOLD, IVORY, OXBLOOD_DARK);
    drawRosette(cx, cy, 18, OXBLOOD_MID, GOLD, IVORY);

    aCtx.restore();

    // 4. Tactile woven wool pile grain & bump map
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y += 3) {
      const shade = Math.round((rand() - 0.5) * 18);
      aCtx.fillStyle =
        shade > 0
          ? `rgba(235, 222, 196, ${(shade / 240).toFixed(3)})`
          : `rgba(18, 10, 12, ${(-shade / 160).toFixed(3)})`;
      aCtx.fillRect(0, y, w, 1.5);

      const bv = 128 + (y % 6 === 0 ? 26 : -22);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, w, 1.5);
    }

    for (let x = 0; x < w; x += 4) {
      const bv = 128 + (x % 8 === 0 ? 18 : -16);
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.42)`;
      bCtx.fillRect(x, 0, 1.5, h);
    }

    for (let i = 0; i < 12000; i++) {
      const kx = rand() * w;
      const ky = rand() * h;
      const bright = rand() > 0.5;
      aCtx.fillStyle = bright
        ? "rgba(232, 218, 194, 0.08)"
        : "rgba(18, 10, 12, 0.12)";
      aCtx.fillRect(kx, ky, 2, 2);

      bCtx.fillStyle = bright
        ? "rgba(205, 205, 205, 0.28)"
        : "rgba(65, 65, 65, 0.28)";
      bCtx.fillRect(kx, ky, 2.2, 2.2);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

function createRugFringeTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(33901);

  if (ctx) {
    ctx.clearRect(0, 0, w, h);
    const strands = 112;
    const step = h / strands;
    for (let i = 0; i < strands; i++) {
      const y = i * step + step * 0.5;
      const len = w * (0.72 + rand() * 0.26);
      const tone = Math.round(212 + (rand() - 0.5) * 24);
      ctx.strokeStyle = `rgb(${tone}, ${Math.round(tone * 0.95)}, ${Math.round(tone * 0.85)})`;
      ctx.lineWidth = 1.6 + rand() * 1.1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.quadraticCurveTo(
        len * 0.5,
        y + (rand() - 0.5) * 2.2,
        len,
        y + (rand() - 0.5) * 2.8,
      );
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------------------
// 5. Handcrafted Coastal Rowboat / Skiff Parametric Hull Geometry
//    24.0 units long (2.4 m) along X, 8.5 units wide (0.85 m) along Z,
//    height ~3.4 units with pointed bow (+X), graceful sheer, transom stern (-X)
// ---------------------------------------------------------------------------
function createRowboatHullGeometry(
  length: number,
  beam: number,
  depth: number,
): THREE.BufferGeometry {
  const segsU = 28; // along length (-0.5..+0.5)
  const segsV = 16; // across girth (port gunwale -> keel -> starboard gunwale)
  const vertCount = (segsU + 1) * (segsV + 1);
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  let pIdx = 0;
  let uvIdx = 0;

  for (let iu = 0; iu <= segsU; iu++) {
    const u = iu / segsU; // 0 = stern (-L/2), 1 = bow (+L/2)
    const x = (u - 0.5) * length;

    // Graceful coastal dory/skiff beam profile: transom width ~0.52 at stern,
    // widest at u = 0.48, tapering smoothly to a fine pointed bow at u = 1
    let halfBeam: number;
    if (u < 0.5) {
      const t = u / 0.5;
      halfBeam = beam * 0.5 * (0.52 + 0.48 * Math.sin(t * Math.PI * 0.5));
    } else {
      const t = (u - 0.5) / 0.5;
      halfBeam = beam * 0.5 * Math.pow(Math.cos(t * Math.PI * 0.5), 0.78);
    }

    // Sheer rises gracefully toward bow and gently at stern
    const sheerLift = 0.65 * Math.pow(u, 2.2) + 0.28 * Math.pow(1 - u, 2.0);
    // Rocker curves keel upward slightly at ends
    const keelLift = 0.45 * Math.pow(Math.abs(u - 0.48) * 2.0, 2.4);

    for (let iv = 0; iv <= segsV; iv++) {
      const v = iv / segsV; // 0 = port gunwale, 0.5 = keel, 1 = starboard gunwale
      const s = (v - 0.5) * 2.0; // -1..+1
      const absS = Math.abs(s);

      // Soft flared dory hull cross-section
      const z = Math.sign(s) * Math.pow(absS, 0.72) * halfBeam;
      const y = keelLift + Math.pow(absS, 1.55) * (depth + sheerLift - keelLift);

      positions[pIdx++] = x;
      positions[pIdx++] = y;
      positions[pIdx++] = z;

      uvs[uvIdx++] = u;
      uvs[uvIdx++] = v;
    }
  }

  const stride = segsV + 1;
  for (let iu = 0; iu < segsU; iu++) {
    for (let iv = 0; iv < segsV; iv++) {
      const a = iu * stride + iv;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, b, c);
      indices.push(b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ===========================================================================
// Main Coastal Island Platform, Timber Stairs & Cove Dock Builder
// ===========================================================================
export function buildDappledStudioEnvironment(
  _sunDir: THREE.Vector3,
): DappledStudioEnvironment {
  const group = new THREE.Group();
  group.name = "DappledStudioEnvironment";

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

  // -------------------------------------------------------------------------
  // Shared Architectural Coastal Materials
  // -------------------------------------------------------------------------
  const platformPlankTex = createWeatheredRedwoodPlankTextures(
    PLATFORM_W / PLANK_TILE_WORLD_SIZE, // 46 / 9.0 -> 1:1 grain aspect
    PLATFORM_D / PLANK_TILE_WORLD_SIZE, // 36 / 9.0 = 4.0 -> 24 planks @ 1.5 units each!
    "platform",
  );
  trackTex(platformPlankTex.map);
  trackTex(platformPlankTex.bumpMap);
  trackTex(platformPlankTex.roughnessMap);

  const platformDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: platformPlankTex.map,
      bumpMap: platformPlankTex.bumpMap,
      bumpScale: 0.055,
      roughnessMap: platformPlankTex.roughnessMap,
      roughness: 0.84,
      metalness: 0.02,
    }),
  );

  // Dock planks run transversely across Z (1.5 units wide along X):
  // rotate texture 90 deg or use repeat (DOCK_W / 9.0, DOCK_LEN / 9.0) on rotated top plane
  const dockPlankTex = createWeatheredRedwoodPlankTextures(
    DOCK_W / PLANK_TILE_WORLD_SIZE, // 13 / 9.0 along plank length (Z)
    DOCK_LEN / PLANK_TILE_WORLD_SIZE, // 34 / 9.0 across plank widths (X) -> 1.5 units/plank!
    "dock",
  );
  trackTex(dockPlankTex.map);
  trackTex(dockPlankTex.bumpMap);
  trackTex(dockPlankTex.roughnessMap);

  const dockDeckMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dockPlankTex.map,
      bumpMap: dockPlankTex.bumpMap,
      bumpScale: 0.06,
      roughnessMap: dockPlankTex.roughnessMap,
      roughness: 0.88,
      metalness: 0.01,
    }),
  );

  const timberTex = trackTex(createTimberTexture(false));
  const weatheredCedarMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: timberTex,
      color: 0xa9927c,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );

  const warmTeakMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: timberTex,
      color: 0xb98a5e,
      roughness: 0.62,
      metalness: 0.04,
    }),
  );

  const dockPilingTex = trackTex(createTimberTexture(true));
  const dockPilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: dockPilingTex,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  const stainlessCableMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc8ced4,
      roughness: 0.28,
      metalness: 0.88,
    }),
  );

  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262523,
      roughness: 0.56,
      metalness: 0.72,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfa75e,
      roughness: 0.28,
      metalness: 0.86,
    }),
  );

  const hempRopeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb59b72,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const oatmealLinenTex = trackTex(createOatmealLinenTexture());
  const oatmealLinenMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: oatmealLinenTex,
      roughness: 0.92,
      metalness: 0.0,
    }),
  );

  // =========================================================================
  // 1. MAIN OBSERVATION PLATFORM (46 x 36 units, top at PLATFORM_Y = -7.4)
  //    Centered at (0, -7.4, -2.0) -> x in [-23, +23], z in [-20, +16]
  // =========================================================================
  {
    const platformGroup = new THREE.Group();
    platformGroup.name = "IslandObservationPlatform";
    group.add(platformGroup);

    const deckT = 0.46;
    const deckGeo = trackGeo(new THREE.BoxGeometry(PLATFORM_W, deckT, PLATFORM_D));
    const deckMesh = new THREE.Mesh(deckGeo, platformDeckMat);
    deckMesh.position.set(PLATFORM_CX, PLATFORM_Y - deckT * 0.5, PLATFORM_CZ);
    deckMesh.receiveShadow = true;
    deckMesh.castShadow = true;
    platformGroup.add(deckMesh);

    // Heavy timber perimeter rim joists (height = 1.6)
    const rimH = 1.6;
    const rimT = 0.72;
    const rimCenterY = PLATFORM_Y - rimH * 0.5 - 0.02;

    const rimFBGeo = trackGeo(new THREE.BoxGeometry(PLATFORM_W + rimT * 2, rimH, rimT));
    for (const rz of [PLATFORM_Z_MIN - rimT * 0.5 + 0.04, PLATFORM_Z_MAX + rimT * 0.5 - 0.04]) {
      const rim = new THREE.Mesh(rimFBGeo, weatheredCedarMat);
      rim.position.set(PLATFORM_CX, rimCenterY, rz);
      rim.castShadow = true;
      rim.receiveShadow = true;
      platformGroup.add(rim);
    }

    const rimLRGeo = trackGeo(new THREE.BoxGeometry(rimT, rimH, PLATFORM_D));
    for (const rx of [PLATFORM_X_MIN - rimT * 0.5 + 0.04, PLATFORM_X_MAX + rimT * 0.5 - 0.04]) {
      const rim = new THREE.Mesh(rimLRGeo, weatheredCedarMat);
      rim.position.set(rx, rimCenterY, PLATFORM_CZ);
      rim.castShadow = true;
      rim.receiveShadow = true;
      platformGroup.add(rim);
    }

    // Heavy under-deck cross beams & girders
    const girderH = 1.25;
    const girderW = 0.85;
    const girderGeo = trackGeo(new THREE.BoxGeometry(PLATFORM_W - 1.2, girderH, girderW));
    for (const gz of [-17.5, -6.5, 4.5, 13.8]) {
      const girder = new THREE.Mesh(girderGeo, weatheredCedarMat);
      girder.position.set(PLATFORM_CX, PLATFORM_Y - deckT - girderH * 0.5 - 0.35, gz);
      girder.castShadow = true;
      girder.receiveShadow = true;
      platformGroup.add(girder);
    }

    const joistGeo = trackGeo(new THREE.BoxGeometry(0.55, 0.95, PLATFORM_D - 1.0));
    for (const jx of [-19.5, -10.0, 0.0, 10.0, 19.5]) {
      const joist = new THREE.Mesh(joistGeo, weatheredCedarMat);
      joist.position.set(jx, PLATFORM_Y - deckT - 0.48, PLATFORM_CZ);
      joist.castShadow = true;
      platformGroup.add(joist);
    }

    // Weathered cedar pilings (radius = 0.65) descending from y = -7.4 down to y = -20.0
    const pilingTopY = PLATFORM_Y - 0.2;
    const pilingBotY = -20.0;
    const pilingH = pilingTopY - pilingBotY;
    const pilingGeo = trackGeo(new THREE.CylinderGeometry(0.65, 0.68, pilingH, 16));
    const collarGeo = trackGeo(new THREE.CylinderGeometry(0.72, 0.72, 0.42, 16));

    const pilingXs = [-20.5, -7.0, 7.0, 20.5];
    const pilingZs = [-17.5, -2.0, 13.8];
    for (const px of pilingXs) {
      for (const pz of pilingZs) {
        const piling = new THREE.Mesh(pilingGeo, weatheredCedarMat);
        piling.position.set(px, pilingBotY + pilingH * 0.5, pz);
        piling.castShadow = true;
        piling.receiveShadow = true;
        platformGroup.add(piling);

        const collar = new THREE.Mesh(collarGeo, darkIronMat);
        collar.position.set(px, PLATFORM_Y - 1.45, pz);
        platformGroup.add(collar);
      }
    }

    // -----------------------------------------------------------------------
    // Rich Dark Persian Area Rug (26 x 18 units, centered at (0, -7.36, 0))
    // -----------------------------------------------------------------------
    const rugTex = createPersianRugTextures();
    trackTex(rugTex.map);
    trackTex(rugTex.bumpMap);

    const rugMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: rugTex.map,
        bumpMap: rugTex.bumpMap,
        bumpScale: 0.032,
        roughness: 0.94,
        metalness: 0.0,
      }),
    );

    const rugW = 26.0;
    const rugD = 18.0;
    const rugH = 0.08;
    const rugGeo = trackGeo(new THREE.BoxGeometry(rugW, rugH, rugD));
    const rugMesh = new THREE.Mesh(rugGeo, rugMat);
    rugMesh.position.set(0.0, -7.36, 0.0);
    rugMesh.receiveShadow = true;
    platformGroup.add(rugMesh);

    const fringeTex = trackTex(createRugFringeTexture());
    const fringeMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: fringeTex,
        transparent: true,
        alphaTest: 0.25,
        roughness: 0.95,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );
    const fringeW = 0.65;
    const fringeGeo = trackGeo(new THREE.PlaneGeometry(fringeW, rugD - 0.16));
    fringeGeo.rotateX(-Math.PI / 2);

    const rightFringe = new THREE.Mesh(fringeGeo, fringeMat);
    rightFringe.position.set(rugW * 0.5 + fringeW * 0.5 - 0.04, PLATFORM_Y + 0.02, 0.0);
    rightFringe.receiveShadow = true;
    platformGroup.add(rightFringe);

    const leftFringe = new THREE.Mesh(fringeGeo, fringeMat);
    leftFringe.position.set(-rugW * 0.5 - fringeW * 0.5 + 0.04, PLATFORM_Y + 0.02, 0.0);
    leftFringe.rotation.y = Math.PI;
    leftFringe.receiveShadow = true;
    platformGroup.add(leftFringe);

    // -----------------------------------------------------------------------
    // Low Minimalist Weathered-Cedar & Stainless-Cable Guardrail
    //   Rear cliff edge: z = -19.6 (x in [-22.6, +22.6])
    //   Left cliff edge: x = -22.6 (z in [-19.6, -8.0] and [0.0, +15.6])
    //   Leaves an open 8-unit stair entry at z in [-8, 0]!
    // -----------------------------------------------------------------------
    const railH = 8.4; // 84 cm minimalist low architectural coastal guardrail
    const postW = 0.62;
    const postGeo = trackGeo(new THREE.BoxGeometry(postW, railH, postW));
    const postBaseGeo = trackGeo(new THREE.BoxGeometry(0.86, 0.22, 0.86));

    const addGuardrailSegment = (
      x1: number,
      z1: number,
      x2: number,
      z2: number,
      postCount: number,
    ): void => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const segLen = Math.hypot(dx, dz);
      const midX = (x1 + x2) * 0.5;
      const midZ = (z1 + z2) * 0.5;
      const yaw = Math.atan2(-dz, dx);

      // Vertical cedar posts with dark iron base shoes
      for (let i = 0; i < postCount; i++) {
        const t = postCount > 1 ? i / (postCount - 1) : 0;
        const px = x1 + dx * t;
        const pz = z1 + dz * t;

        const post = new THREE.Mesh(postGeo, weatheredCedarMat);
        post.position.set(px, PLATFORM_Y + railH * 0.5, pz);
        post.castShadow = true;
        post.receiveShadow = true;
        platformGroup.add(post);

        const shoe = new THREE.Mesh(postBaseGeo, darkIronMat);
        shoe.position.set(px, PLATFORM_Y + 0.11, pz);
        platformGroup.add(shoe);
      }

      // Wide weathered-cedar cap rail
      const capGeo = trackGeo(new THREE.BoxGeometry(segLen + postW * 1.1, 0.34, 0.92));
      const capMesh = new THREE.Mesh(capGeo, weatheredCedarMat);
      capMesh.position.set(midX, PLATFORM_Y + railH + 0.17, midZ);
      capMesh.rotation.y = yaw;
      capMesh.castShadow = true;
      capMesh.receiveShadow = true;
      platformGroup.add(capMesh);

      // 5 horizontal tensioned stainless-steel cables
      const cableGeo = trackGeo(new THREE.CylinderGeometry(0.038, 0.038, segLen, 8));
      cableGeo.rotateZ(Math.PI / 2);
      const cableHeights = [1.4, 2.8, 4.2, 5.6, 7.0];
      for (const ch of cableHeights) {
        const cable = new THREE.Mesh(cableGeo, stainlessCableMat);
        cable.position.set(midX, PLATFORM_Y + ch, midZ);
        cable.rotation.y = yaw;
        platformGroup.add(cable);
      }
    };

    // Rear cliff guardrail (z = -19.6)
    addGuardrailSegment(-22.6, -19.6, 22.6, -19.6, 7);
    // Back-left cliff guardrail (x = -22.6, z from -19.6 to -8.0)
    addGuardrailSegment(-22.6, -19.6, -22.6, -8.0, 3);
    // Front-left cliff guardrail (x = -22.6, z from 0.0 to +15.6)
    addGuardrailSegment(-22.6, 0.0, -22.6, 15.6, 3);

    // -----------------------------------------------------------------------
    // Mid-Century Teak & Oatmeal-Linen Outdoor Lounge Chair + Low Cedar Side Table
    //   Chair: 7.8 x 7.5 units, seat height 4.0 units (40 cm) at (-14.5, -7.4, -12.0)
    //   Angled toward the sunset ocean (-X)
    // -----------------------------------------------------------------------
    {
      const chairGroup = new THREE.Group();
      chairGroup.name = "CoastalLoungeChair";
      chairGroup.position.set(-14.5, PLATFORM_Y, -12.0);
      chairGroup.rotation.y = -2.28; // angled out toward the golden sunset ocean
      platformGroup.add(chairGroup);

      const chairW = 7.8;
      const chairD = 7.5;
      const armH = 5.4;

      // Splayed teak side A-frames & legs (left & right)
      const sideXs = [-chairW * 0.5 + 0.36, chairW * 0.5 - 0.36];
      const legGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.16, 4.9, 14));
      const backLegGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.16, 5.3, 14));
      const armGeo = trackGeo(new THREE.BoxGeometry(0.56, 0.32, chairD - 0.4));
      const sideRailGeo = trackGeo(new THREE.BoxGeometry(0.42, 0.52, chairD - 0.9));

      for (const sx of sideXs) {
        // Front leg
        const fLeg = new THREE.Mesh(legGeo, warmTeakMat);
        fLeg.position.set(sx, 2.45, chairD * 0.36);
        fLeg.rotation.x = 0.09;
        fLeg.castShadow = true;
        fLeg.receiveShadow = true;
        chairGroup.add(fLeg);

        // Rear splayed leg
        const rLeg = new THREE.Mesh(backLegGeo, warmTeakMat);
        rLeg.position.set(sx, 2.55, -chairD * 0.34);
        rLeg.rotation.x = -0.18;
        rLeg.castShadow = true;
        rLeg.receiveShadow = true;
        chairGroup.add(rLeg);

        // Side seat rail
        const sRail = new THREE.Mesh(sideRailGeo, warmTeakMat);
        sRail.position.set(sx, 2.75, 0.0);
        sRail.rotation.x = -0.07;
        sRail.castShadow = true;
        chairGroup.add(sRail);

        // Sculpted teak armrest
        const arm = new THREE.Mesh(armGeo, warmTeakMat);
        arm.position.set(sx, armH, 0.1);
        arm.rotation.x = -0.04;
        arm.castShadow = true;
        arm.receiveShadow = true;
        chairGroup.add(arm);
      }

      // Slatted teak seat deck & backrest frame
      const slatGeo = trackGeo(new THREE.BoxGeometry(chairW - 1.0, 0.22, 0.72));
      for (let i = 0; i < 6; i++) {
        const slat = new THREE.Mesh(slatGeo, warmTeakMat);
        slat.position.set(0, 2.72 + (i - 2.5) * 0.05, -2.2 + i * 0.98);
        slat.castShadow = true;
        chairGroup.add(slat);
      }

      const backPostGeo = trackGeo(new THREE.BoxGeometry(0.36, 4.9, 0.38));
      for (const sx of sideXs) {
        const bp = new THREE.Mesh(backPostGeo, warmTeakMat);
        bp.position.set(sx, 5.1, -chairD * 0.36);
        bp.rotation.x = -0.24;
        bp.castShadow = true;
        chairGroup.add(bp);
      }

      const backTopRailGeo = trackGeo(new THREE.BoxGeometry(chairW - 0.6, 0.42, 0.32));
      const backTopRail = new THREE.Mesh(backTopRailGeo, warmTeakMat);
      backTopRail.position.set(0, 7.3, -chairD * 0.42);
      backTopRail.rotation.x = -0.24;
      backTopRail.castShadow = true;
      chairGroup.add(backTopRail);

      // Plush oatmeal-linen seat cushion (top surface at y = 4.0 = 40 cm!)
      const seatCushionH = 1.2;
      const seatCushionGeo = trackGeo(
        new THREE.BoxGeometry(chairW - 1.25, seatCushionH, chairD - 1.35),
      );
      const seatCushion = new THREE.Mesh(seatCushionGeo, oatmealLinenMat);
      seatCushion.position.set(0, 4.0 - seatCushionH * 0.5, 0.22);
      seatCushion.rotation.x = -0.05;
      seatCushion.castShadow = true;
      seatCushion.receiveShadow = true;
      chairGroup.add(seatCushion);

      // Plush reclined oatmeal-linen back cushion
      const backCushionGeo = trackGeo(
        new THREE.BoxGeometry(chairW - 1.35, 3.85, 1.15),
      );
      const backCushion = new THREE.Mesh(backCushionGeo, oatmealLinenMat);
      backCushion.position.set(0, 5.75, -chairD * 0.28);
      backCushion.rotation.x = -0.24;
      backCushion.castShadow = true;
      backCushion.receiveShadow = true;
      chairGroup.add(backCushion);

      // Low round cedar side table beside the lounge chair
      const tableGroup = new THREE.Group();
      tableGroup.name = "CedarSideTable";
      tableGroup.position.set(-19.2, PLATFORM_Y, -15.0);
      platformGroup.add(tableGroup);

      const tableH = 4.1;
      const tableR = 2.15;
      const tableTopGeo = trackGeo(new THREE.CylinderGeometry(tableR, tableR * 0.96, 0.34, 32));
      const tableTop = new THREE.Mesh(tableTopGeo, warmTeakMat);
      tableTop.position.y = tableH - 0.17;
      tableTop.castShadow = true;
      tableTop.receiveShadow = true;
      tableGroup.add(tableTop);

      const tableLegGeo = trackGeo(new THREE.CylinderGeometry(0.18, 0.12, tableH - 0.2, 12));
      for (let i = 0; i < 3; i++) {
        const ang = (i * Math.PI * 2) / 3 + 0.4;
        const tLeg = new THREE.Mesh(tableLegGeo, warmTeakMat);
        tLeg.position.set(
          Math.cos(ang) * (tableR * 0.62),
          (tableH - 0.2) * 0.5,
          Math.sin(ang) * (tableR * 0.62),
        );
        tLeg.rotation.z = -Math.cos(ang) * 0.08;
        tLeg.rotation.x = Math.sin(ang) * 0.08;
        tLeg.castShadow = true;
        tLeg.receiveShadow = true;
        tableGroup.add(tLeg);
      }

      // Small stoneware tea vessel resting on the cedar side table
      const vesselGeo = trackGeo(new THREE.CylinderGeometry(0.42, 0.36, 0.85, 20));
      const vesselMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xd9cbb8,
          roughness: 0.78,
          metalness: 0.0,
        }),
      );
      const vessel = new THREE.Mesh(vesselGeo, vesselMat);
      vessel.position.set(0.35, tableH + 0.425, -0.25);
      vessel.castShadow = true;
      vessel.receiveShadow = true;
      tableGroup.add(vessel);
    }

    // -----------------------------------------------------------------------
    // Warm Architectural Brass & Linen Coastal Floor Lantern / Lamp
    //   15.5 units tall (1.55 m) at (+16.5, -7.4, -12.5)
    //   Gentle warm amber PointLight (distance = 36, decay = 1.6)
    // -----------------------------------------------------------------------
    {
      const lampGroup = new THREE.Group();
      lampGroup.name = "CoastalFloorLantern";
      lampGroup.position.set(16.5, PLATFORM_Y, -12.5);
      platformGroup.add(lampGroup);

      // Heavy brushed-brass plinth base
      const baseGeo = trackGeo(new THREE.CylinderGeometry(1.55, 1.72, 0.26, 36));
      const baseMesh = new THREE.Mesh(baseGeo, brassMat);
      baseMesh.position.y = 0.13;
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      lampGroup.add(baseMesh);

      // Slender tapered architectural brass stem
      const stemH = 12.1;
      const stemGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.16, stemH, 16));
      const stemMesh = new THREE.Mesh(stemGeo, brassMat);
      stemMesh.position.y = 0.26 + stemH * 0.5;
      stemMesh.castShadow = true;
      lampGroup.add(stemMesh);

      // Warm linen coastal lantern shade (total lamp height = 15.5 units = 1.55 m)
      const shadeH = 3.15;
      const shadeCenterY = 15.5 - shadeH * 0.5; // 13.925, top at 15.5
      const shadeGeo = trackGeo(
        new THREE.CylinderGeometry(1.95, 2.15, shadeH, 40, 1, true),
      );
      const shadeMat = trackMat(
        new THREE.MeshStandardMaterial({
          map: oatmealLinenTex,
          color: 0xf6e8d2,
          emissive: new THREE.Color(0xffb463),
          emissiveIntensity: 0.52,
          roughness: 0.88,
          metalness: 0.0,
          side: THREE.DoubleSide,
        }),
      );
      const shadeMesh = new THREE.Mesh(shadeGeo, shadeMat);
      shadeMesh.position.y = shadeCenterY;
      lampGroup.add(shadeMesh);

      // Top & bottom architectural brass trim rings on lantern shade
      const topRingGeo = trackGeo(new THREE.TorusGeometry(1.95, 0.06, 10, 40));
      topRingGeo.rotateX(Math.PI / 2);
      const topRing = new THREE.Mesh(topRingGeo, brassMat);
      topRing.position.y = 15.5;
      lampGroup.add(topRing);

      const botRingGeo = trackGeo(new THREE.TorusGeometry(2.15, 0.06, 10, 40));
      botRingGeo.rotateX(Math.PI / 2);
      const botRing = new THREE.Mesh(botRingGeo, brassMat);
      botRing.position.y = 15.5 - shadeH;
      lampGroup.add(botRing);

      // Warm glowing filament bulb inside
      const bulbGeo = trackGeo(new THREE.SphereGeometry(0.45, 16, 12));
      const bulbMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xffe4b5 }));
      const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
      bulbMesh.position.y = shadeCenterY - 0.1;
      lampGroup.add(bulbMesh);

      // Gentle warm amber PointLight (distance = 36, decay = 1.6)
      const lampLight = new THREE.PointLight(0xffc988, 2.2, 36, 1.6);
      lampLight.position.set(0, shadeCenterY, 0);
      lampGroup.add(lampLight);
    }
  }

  // =========================================================================
  // 2. WEATHERED WOODEN TIMBER STAIRS DESCENDING TO COVE DOCK
  //    From (-23, -7.4, -4) down to (-52, -24.8, -2)
  //    18 solid weathered cedar treads (width 7.5, depth 2.6, riser ~0.97),
  //    twin heavy timber stringers, landing posts & timber/rope handrail
  // =========================================================================
  {
    const stairsGroup = new THREE.Group();
    stairsGroup.name = "CoastalTimberStairs";
    group.add(stairsGroup);

    const numSteps = 18;
    const stairStartX = -23.0;
    const stairEndX = -52.0;
    const stairStartY = PLATFORM_Y; // -7.4
    const stairEndY = DOCK_Y; // -24.8
    const stairStartZ = -4.0;
    const stairEndZ = -2.0;

    const treadW = 7.5; // 75 cm wide coastal stair treads
    const treadD = 2.6;
    const treadT = 0.42;

    const stairPoint = (t: number): THREE.Vector3 => {
      const x = stairStartX + (stairEndX - stairStartX) * t;
      const y = stairStartY + (stairEndY - stairStartY) * t;
      // Subtle organic curve hugging the coastal rock slope
      const z = stairStartZ + (stairEndZ - stairStartZ) * t + Math.sin(t * Math.PI) * 0.65;
      return new THREE.Vector3(x, y, z);
    };

    const treadGeo = trackGeo(new THREE.BoxGeometry(treadD, treadT, treadW));
    for (let i = 0; i < numSteps; i++) {
      const t = (i + 0.5) / numSteps;
      const p = stairPoint(t);
      const pNext = stairPoint(Math.min(1, t + 0.02));
      const yaw = Math.atan2(-(pNext.z - p.z), -(pNext.x - p.x));

      const tread = new THREE.Mesh(treadGeo, weatheredCedarMat);
      tread.position.set(p.x, p.y - treadT * 0.5, p.z);
      tread.rotation.y = yaw;
      tread.castShadow = true;
      tread.receiveShadow = true;
      stairsGroup.add(tread);
    }

    // Twin heavy timber stringers running beneath left & right edges of treads
    const stringerPtsLeft: THREE.Vector3[] = [];
    const stringerPtsRight: THREE.Vector3[] = [];
    const handrailPtsLeft: THREE.Vector3[] = [];
    const handrailPtsRight: THREE.Vector3[] = [];
    const midRopePtsLeft: THREE.Vector3[] = [];
    const midRopePtsRight: THREE.Vector3[] = [];

    const stairRailH = 8.4;
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const p = stairPoint(t);
      stringerPtsLeft.push(new THREE.Vector3(p.x, p.y - 0.85, p.z + treadW * 0.42));
      stringerPtsRight.push(new THREE.Vector3(p.x, p.y - 0.85, p.z - treadW * 0.42));

      handrailPtsLeft.push(new THREE.Vector3(p.x, p.y + stairRailH, p.z + treadW * 0.5));
      handrailPtsRight.push(new THREE.Vector3(p.x, p.y + stairRailH, p.z - treadW * 0.5));

      midRopePtsLeft.push(new THREE.Vector3(p.x, p.y + stairRailH * 0.5, p.z + treadW * 0.5));
      midRopePtsRight.push(new THREE.Vector3(p.x, p.y + stairRailH * 0.5, p.z - treadW * 0.5));
    }

    const buildCurvedTimber = (
      pts: THREE.Vector3[],
      radius: number,
      mat: THREE.Material,
    ): void => {
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = trackGeo(new THREE.TubeGeometry(curve, 24, radius, 10, false));
      const mesh = new THREE.Mesh(geo, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      stairsGroup.add(mesh);
    };

    buildCurvedTimber(stringerPtsLeft, 0.58, weatheredCedarMat);
    buildCurvedTimber(stringerPtsRight, 0.58, weatheredCedarMat);
    buildCurvedTimber(handrailPtsLeft, 0.24, weatheredCedarMat);
    buildCurvedTimber(handrailPtsRight, 0.24, weatheredCedarMat);
    buildCurvedTimber(midRopePtsLeft, 0.14, hempRopeMat);
    buildCurvedTimber(midRopePtsRight, 0.14, hempRopeMat);

    // Vertical cedar landing posts at top, mid, and bottom (+ under-stair rock pilings)
    const stairPostGeo = trackGeo(new THREE.BoxGeometry(0.68, stairRailH + 1.2, 0.68));
    const stairSupportGeo = trackGeo(new THREE.CylinderGeometry(0.5, 0.55, 11.0, 12));

    for (const t of [0.0, 0.33, 0.67, 1.0]) {
      const p = stairPoint(t);
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(stairPostGeo, weatheredCedarMat);
        post.position.set(
          p.x,
          p.y + stairRailH * 0.5 - 0.3,
          p.z + side * (treadW * 0.5),
        );
        post.castShadow = true;
        post.receiveShadow = true;
        stairsGroup.add(post);

        if (t > 0.05 && t < 0.95) {
          const support = new THREE.Mesh(stairSupportGeo, weatheredCedarMat);
          support.position.set(p.x, p.y - 6.0, p.z + side * (treadW * 0.42));
          support.castShadow = true;
          stairsGroup.add(support);
        }
      }
    }
  }

  // =========================================================================
  // 3. WEATHERED COASTAL BOAT DOCK / PIER (DOCK_Y = -24.8, OCEAN_Y = -28.0)
  //    x in [-86, -52], z in [-8.5, +4.5] (34 x 13 units = 3.4 m x 1.3 m)
  //    1.5-unit wide weathered gray-brown cedar planks, wet-line pilings to -34,
  //    iron cleats, coiled hemp rope, glowing lantern post & moored skiff
  // =========================================================================
  let boatGroup: THREE.Group | null = null;
  const boatBaseY = -27.7;
  const boatBaseYaw = 0.08;

  {
    const dockGroup = new THREE.Group();
    dockGroup.name = "CoastalCoveDock";
    group.add(dockGroup);

    // Dock deck slab: rotate top plane so planks run crosswise along Z (1.5 units wide along X)
    const dockT = 0.42;
    const dockTopGeo = trackGeo(new THREE.PlaneGeometry(DOCK_W, DOCK_LEN));
    dockTopGeo.rotateX(-Math.PI / 2);
    dockTopGeo.rotateY(Math.PI / 2); // now spans X = DOCK_LEN (34), Z = DOCK_W (13)
    const dockTopMesh = new THREE.Mesh(dockTopGeo, dockDeckMat);
    dockTopMesh.position.set(DOCK_CX, DOCK_Y, DOCK_CZ);
    dockTopMesh.receiveShadow = true;
    dockGroup.add(dockTopMesh);

    // Solid dock under-body & perimeter timber fascia stringers
    const dockCoreGeo = trackGeo(new THREE.BoxGeometry(DOCK_LEN - 0.1, dockT, DOCK_W - 0.1));
    const dockCore = new THREE.Mesh(dockCoreGeo, weatheredCedarMat);
    dockCore.position.set(DOCK_CX, DOCK_Y - dockT * 0.5 - 0.02, DOCK_CZ);
    dockCore.castShadow = true;
    dockCore.receiveShadow = true;
    dockGroup.add(dockCore);

    const fasciaH = 1.25;
    const fasciaLongGeo = trackGeo(new THREE.BoxGeometry(DOCK_LEN + 0.5, fasciaH, 0.55));
    for (const fz of [DOCK_Z_MIN - 0.18, DOCK_Z_MAX + 0.18]) {
      const f = new THREE.Mesh(fasciaLongGeo, weatheredCedarMat);
      f.position.set(DOCK_CX, DOCK_Y - fasciaH * 0.5 - 0.05, fz);
      f.castShadow = true;
      f.receiveShadow = true;
      dockGroup.add(f);
    }

    const fasciaEndGeo = trackGeo(new THREE.BoxGeometry(0.55, fasciaH, DOCK_W + 0.7));
    const fEnd = new THREE.Mesh(fasciaEndGeo, weatheredCedarMat);
    fEnd.position.set(DOCK_X_END - 0.18, DOCK_Y - fasciaH * 0.5 - 0.05, DOCK_CZ);
    fEnd.castShadow = true;
    dockGroup.add(fEnd);

    // Barnacle / wet-line darkened timber pilings descending to y = -34.0
    const dockPilingTopY = DOCK_Y + 2.5; // -22.3 (bollard tops rising above dock)
    const dockPilingBotY = -34.0;
    const dockPilingH = dockPilingTopY - dockPilingBotY; // 11.7
    const dockPilingGeo = trackGeo(
      new THREE.CylinderGeometry(0.7, 0.76, dockPilingH, 16),
    );
    const pilingCapGeo = trackGeo(new THREE.CylinderGeometry(0.58, 0.7, 0.24, 16));
    const ropeWrapGeo = trackGeo(new THREE.TorusGeometry(0.75, 0.11, 8, 20));
    ropeWrapGeo.rotateX(Math.PI / 2);

    const dockPilingXs = [-54.0, -64.5, -75.0, -85.2];
    const dockPilingZs = [DOCK_Z_MIN - 0.45, DOCK_Z_MAX + 0.45];

    for (const px of dockPilingXs) {
      for (const pz of dockPilingZs) {
        const piling = new THREE.Mesh(dockPilingGeo, dockPilingMat);
        piling.position.set(px, dockPilingBotY + dockPilingH * 0.5, pz);
        piling.castShadow = true;
        piling.receiveShadow = true;
        dockGroup.add(piling);

        const cap = new THREE.Mesh(pilingCapGeo, weatheredCedarMat);
        cap.position.set(px, dockPilingTopY + 0.12, pz);
        dockGroup.add(cap);

        // Hemp rope turns around the outer mooring bollards
        if (px < -70) {
          for (let r = 0; r < 3; r++) {
            const wrap = new THREE.Mesh(ropeWrapGeo, hempRopeMat);
            wrap.position.set(px, DOCK_Y + 1.15 + r * 0.22, pz);
            dockGroup.add(wrap);
          }
        }
      }
    }

    // Cast-iron mooring cleats along the dock edges
    const cleatBaseGeo = trackGeo(new THREE.BoxGeometry(1.15, 0.16, 0.42));
    const cleatPostGeo = trackGeo(new THREE.BoxGeometry(0.28, 0.34, 0.24));
    const cleatHornGeo = trackGeo(new THREE.BoxGeometry(1.65, 0.18, 0.28));

    const cleatPositions: ReadonlyArray<readonly [number, number]> = [
      [-60.0, DOCK_Z_MAX - 0.7],
      [-72.0, DOCK_Z_MAX - 0.7],
      [-82.0, DOCK_Z_MAX - 0.7],
      [-68.0, DOCK_Z_MIN + 0.7],
      [-82.0, DOCK_Z_MIN + 0.7],
    ];
    for (const [cx, cz] of cleatPositions) {
      const cGroup = new THREE.Group();
      cGroup.position.set(cx, DOCK_Y + 0.08, cz);
      const base = new THREE.Mesh(cleatBaseGeo, darkIronMat);
      cGroup.add(base);
      for (const ox of [-0.26, 0.26]) {
        const post = new THREE.Mesh(cleatPostGeo, darkIronMat);
        post.position.set(ox, 0.22, 0);
        cGroup.add(post);
      }
      const horn = new THREE.Mesh(cleatHornGeo, darkIronMat);
      horn.position.y = 0.44;
      horn.castShadow = true;
      cGroup.add(horn);
      dockGroup.add(cGroup);
    }

    // Coiled hemp mooring rope resting neatly on the dock
    const coilPts: THREE.Vector3[] = [];
    const turns = 4.2;
    const coilSteps = 80;
    for (let i = 0; i <= coilSteps; i++) {
      const t = i / coilSteps;
      const ang = t * turns * Math.PI * 2;
      const r = 0.42 + t * 1.15;
      coilPts.push(new THREE.Vector3(Math.cos(ang) * r, 0.12 + (1 - t) * 0.06, Math.sin(ang) * r));
    }
    const coilCurve = new THREE.CatmullRomCurve3(coilPts);
    const coilGeo = trackGeo(new THREE.TubeGeometry(coilCurve, 80, 0.12, 8, false));
    const coilMesh = new THREE.Mesh(coilGeo, hempRopeMat);
    coilMesh.position.set(-77.5, DOCK_Y, 1.8);
    coilMesh.castShadow = true;
    coilMesh.receiveShadow = true;
    dockGroup.add(coilMesh);

    // -----------------------------------------------------------------------
    // Warm Glowing Timber Dock Lantern Post (y = -24.8 to -14.5)
    // -----------------------------------------------------------------------
    {
      const lanternGroup = new THREE.Group();
      lanternGroup.name = "DockLanternPost";
      lanternGroup.position.set(-84.2, DOCK_Y, -7.2);
      dockGroup.add(lanternGroup);

      const postH = 10.3; // -24.8 + 10.3 = -14.5
      const lpGeo = trackGeo(new THREE.BoxGeometry(0.75, postH, 0.75));
      const lpMesh = new THREE.Mesh(lpGeo, weatheredCedarMat);
      lpMesh.position.y = postH * 0.5;
      lpMesh.castShadow = true;
      lpMesh.receiveShadow = true;
      lanternGroup.add(lpMesh);

      // Angled timber bracket arm extending over the dock
      const armGeo = trackGeo(new THREE.BoxGeometry(0.38, 0.38, 2.4));
      const armMesh = new THREE.Mesh(armGeo, weatheredCedarMat);
      armMesh.position.set(0, postH - 0.55, 1.1);
      armMesh.castShadow = true;
      lanternGroup.add(armMesh);

      // Coastal dark-iron & warm amber glass lantern housing
      const lanY = postH - 1.65;
      const lanZ = 2.05;

      const capGeo = trackGeo(new THREE.ConeGeometry(0.95, 0.65, 6));
      const capMesh = new THREE.Mesh(capGeo, darkIronMat);
      capMesh.position.set(0, lanY + 0.9, lanZ);
      lanternGroup.add(capMesh);

      const glassGeo = trackGeo(new THREE.CylinderGeometry(0.62, 0.52, 1.35, 12));
      const glassMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xffd599,
          emissive: new THREE.Color(0xffaa4c),
          emissiveIntensity: 1.45,
          roughness: 0.3,
          metalness: 0.0,
        }),
      );
      const glassMesh = new THREE.Mesh(glassGeo, glassMat);
      glassMesh.position.set(0, lanY, lanZ);
      lanternGroup.add(glassMesh);

      const bottomCapGeo = trackGeo(new THREE.CylinderGeometry(0.58, 0.42, 0.24, 6));
      const bottomCap = new THREE.Mesh(bottomCapGeo, darkIronMat);
      bottomCap.position.set(0, lanY - 0.75, lanZ);
      lanternGroup.add(bottomCap);

      // Soft warm amber PointLight illuminating the dock planks & cove water
      const dockLight = new THREE.PointLight(0xffbc6e, 2.5, 34, 1.6);
      dockLight.position.set(0, lanY, lanZ);
      lanternGroup.add(dockLight);
    }

    // -----------------------------------------------------------------------
    // Handcrafted Wooden Coastal Rowboat / Skiff (24 x 8.5 units = 2.4 m dinghy)
    //   Moored gently beside the dock at (-72, -27.7, +11.5)
    // -----------------------------------------------------------------------
    {
      const skiff = new THREE.Group();
      skiff.name = "CoastalWoodenSkiff";
      skiff.position.set(-72.0, boatBaseY, 11.5);
      skiff.rotation.y = boatBaseYaw;
      dockGroup.add(skiff);
      boatGroup = skiff;

      const boatL = 24.0;
      const boatBeam = 8.5;
      const boatDepth = 3.2;

      const hullMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0xe6dfd2, // weathered coastal cream-white painted wood hull
          roughness: 0.68,
          metalness: 0.03,
          side: THREE.DoubleSide,
        }),
      );
      const hullStripeMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x3b5249, // coastal sea-pine trim accent
          roughness: 0.62,
          metalness: 0.04,
        }),
      );

      const hullGeo = trackGeo(createRowboatHullGeometry(boatL, boatBeam, boatDepth));
      const hullMesh = new THREE.Mesh(hullGeo, hullMat);
      hullMesh.castShadow = true;
      hullMesh.receiveShadow = true;
      skiff.add(hullMesh);

      // Transom stern panel closing the aft end (x = -boatL * 0.5)
      const transomGeo = trackGeo(new THREE.BoxGeometry(0.32, boatDepth * 0.92, boatBeam * 0.54));
      const transom = new THREE.Mesh(transomGeo, warmTeakMat);
      transom.position.set(-boatL * 0.495, boatDepth * 0.56, 0);
      transom.rotation.z = 0.14;
      transom.castShadow = true;
      skiff.add(transom);

      // Varnished cedar gunwales (port & starboard curved rub-rails)
      for (const side of [-1, 1]) {
        const gunwalePts: THREE.Vector3[] = [];
        for (let i = 0; i <= 16; i++) {
          const u = i / 16;
          const x = (u - 0.5) * boatL;
          const halfB =
            u < 0.5
              ? boatBeam * 0.5 * (0.52 + 0.48 * Math.sin((u / 0.5) * Math.PI * 0.5))
              : boatBeam * 0.5 * Math.pow(Math.cos(((u - 0.5) / 0.5) * Math.PI * 0.5), 0.78);
          const sheer = 0.65 * Math.pow(u, 2.2) + 0.28 * Math.pow(1 - u, 2.0);
          gunwalePts.push(new THREE.Vector3(x, boatDepth + sheer, side * halfB));
        }
        const gCurve = new THREE.CatmullRomCurve3(gunwalePts);
        const gGeo = trackGeo(new THREE.TubeGeometry(gCurve, 28, 0.22, 8, false));
        const gMesh = new THREE.Mesh(gGeo, warmTeakMat);
        gMesh.castShadow = true;
        skiff.add(gMesh);

        // Subtle dark sea-pine shear stripe just below gunwale
        const stripePts = gunwalePts.map(
          (pt) => new THREE.Vector3(pt.x, pt.y - 0.42, pt.z * 0.985),
        );
        const sCurve = new THREE.CatmullRomCurve3(stripePts);
        const sGeo = trackGeo(new THREE.TubeGeometry(sCurve, 24, 0.12, 6, false));
        const sMesh = new THREE.Mesh(sGeo, hullStripeMat);
        skiff.add(sMesh);
      }

      // 3 cedar thwart benches (stern, midship, bow)
      const benchSpecs: ReadonlyArray<{ x: number; w: number; d: number; y: number }> = [
        { x: -9.0, w: 5.4, d: 2.2, y: 2.35 },
        { x: -0.6, w: 7.4, d: 2.0, y: 2.2 },
        { x: 7.2, w: 4.8, d: 2.2, y: 2.45 },
      ];
      for (const b of benchSpecs) {
        const bGeo = trackGeo(new THREE.BoxGeometry(b.d, 0.26, b.w));
        const bench = new THREE.Mesh(bGeo, warmTeakMat);
        bench.position.set(b.x, b.y, 0);
        bench.castShadow = true;
        bench.receiveShadow = true;
        skiff.add(bench);
      }

      // Interior cedar floorboards / duckboards
      const floorBoardGeo = trackGeo(new THREE.BoxGeometry(15.5, 0.16, 0.68));
      for (const fz of [-1.2, -0.4, 0.4, 1.2]) {
        const fb = new THREE.Mesh(floorBoardGeo, weatheredCedarMat);
        fb.position.set(-0.8, 0.72, fz);
        fb.receiveShadow = true;
        skiff.add(fb);
      }

      // Pair of handcrafted wooden oars tucked neatly inside the rowboat
      const oarShaftGeo = trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 14.5, 10));
      oarShaftGeo.rotateZ(Math.PI / 2);
      const oarBladeGeo = trackGeo(new THREE.BoxGeometry(4.2, 0.1, 0.85));

      for (const side of [-1, 1]) {
        const oarGroup = new THREE.Group();
        oarGroup.position.set(-1.0, 2.55, side * 1.45);
        oarGroup.rotation.y = side * 0.08;
        const shaft = new THREE.Mesh(oarShaftGeo, warmTeakMat);
        shaft.castShadow = true;
        oarGroup.add(shaft);
        const blade = new THREE.Mesh(oarBladeGeo, warmTeakMat);
        blade.position.set(-6.4, 0, 0);
        blade.castShadow = true;
        oarGroup.add(blade);
        skiff.add(oarGroup);
      }

      // Mooring rope connecting dock cleat (-60, DOCK_Y, +3.8) to skiff bow
      const moorCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(-60.0, DOCK_Y + 0.35, DOCK_Z_MAX - 0.7),
        new THREE.Vector3(-59.6, OCEAN_Y + 1.5, 7.6),
        new THREE.Vector3(-60.2, boatBaseY + 3.4, 10.6),
      ]);
      const moorGeo = trackGeo(new THREE.TubeGeometry(moorCurve, 20, 0.1, 8, false));
      const moorRope = new THREE.Mesh(moorGeo, hempRopeMat);
      moorRope.castShadow = true;
      dockGroup.add(moorRope);
    }
  }

  return {
    group,
    update(elapsedSec: number): void {
      // Very subtle gentle cove bobbing on the moored wooden skiff
      if (boatGroup) {
        boatGroup.position.y =
          boatBaseY +
          Math.sin(elapsedSec * 0.85) * 0.11 +
          Math.sin(elapsedSec * 1.42 + 0.8) * 0.035;
        boatGroup.rotation.z = Math.sin(elapsedSec * 0.72 + 0.5) * 0.02;
        boatGroup.rotation.x = Math.sin(elapsedSec * 0.58 + 1.4) * 0.013;
        boatGroup.rotation.y = boatBaseYaw + Math.sin(elapsedSec * 0.32) * 0.016;
      }
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
