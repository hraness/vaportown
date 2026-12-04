import * as THREE from "three";

export interface DappledStudioEnvironment {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

// ===========================================================================
// Open-Air California Coastal Architectural Studio Geometry
//   - Off-white limewash/Venetian plaster back & right window walls
//   - NO ceiling (open & airy from above)
//   - Open left side (x < -5.8) transitioning seamlessly to the ocean deck
//   - Large-format honed limestone/travertine stone floor
//   - Rich dark Persian area rug beneath the walnut desk
// ===========================================================================
const FLOOR_Y = -2.35;
const WALL_TOP_Y = 4.8;
const WALL_HEIGHT = WALL_TOP_Y - FLOOR_Y; // 7.15

const BACK_WALL_Z = -4.2;
const LEFT_OPEN_X = -5.8;
const RIGHT_WALL_X = 5.8;
const WALL_THICKNESS = 0.28;
const FLOOR_Z_MIN = -4.4;
const FLOOR_Z_MAX = 6.5;

// Expansive Floor-to-Ceiling Picture Window in the right wall (x = +5.8)
const WIN_Z_MIN = -3.5;
const WIN_Z_MAX = 3.5;
const WIN_Y_MIN = -1.5;
const WIN_Y_MAX = 4.4;
const WIN_Z_CENTER = (WIN_Z_MIN + WIN_Z_MAX) * 0.5; // 0.0
const WIN_Y_CENTER = (WIN_Y_MIN + WIN_Y_MAX) * 0.5; // 1.45
const WIN_WIDTH = WIN_Z_MAX - WIN_Z_MIN; // 7.0
const WIN_HEIGHT = WIN_Y_MAX - WIN_Y_MIN; // 5.9
const TRANSOM_Y = 3.25;
const MULLION_Z_1 = -1.16;
const MULLION_Z_2 = 1.16;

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
// 1. Museum-Grade Warm Off-White Limewash / Venetian Plaster (1024 x 1024)
//    Palette: #eee8dd .. #e3dcd0, hand-troweled tonal clouds & mineral grain
// ---------------------------------------------------------------------------
function createLimewashPlasterTextures(): PBRSurfaceTextures {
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

  const rCanvas = document.createElement("canvas");
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext("2d");

  const rand = mulberry32(41907);

  if (aCtx && bCtx && rCtx) {
    // Base luminous warm off-white plaster (#e9e2d6)
    aCtx.fillStyle = "#e9e2d6";
    aCtx.fillRect(0, 0, w, h);

    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    // Matte roughness base (~0.90 -> 230/255)
    rCtx.fillStyle = "#e5e5e5";
    rCtx.fillRect(0, 0, w, h);

    // Layer 1: Broad organic hand-troweled limewash tonal clouds
    for (let i = 0; i < 110; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const rx = 90 + rand() * 210;
      const ry = 55 + rand() * 145;
      const rot = (rand() - 0.5) * 0.9;
      const light = rand() > 0.46;

      // Wrap across edges for seamless tiling
      for (const ox of [-w, 0, w]) {
        for (const oy of [-h, 0, h]) {
          if (
            cx + ox + rx < 0 ||
            cx + ox - rx > w ||
            cy + oy + ry < 0 ||
            cy + oy - ry > h
          ) {
            continue;
          }

          aCtx.save();
          aCtx.translate(cx + ox, cy + oy);
          aCtx.rotate(rot);
          aCtx.scale(1, ry / rx);
          const grad = aCtx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx);
          if (light) {
            grad.addColorStop(0, "rgba(242, 237, 227, 0.22)");
            grad.addColorStop(0.55, "rgba(238, 232, 221, 0.10)");
            grad.addColorStop(1, "rgba(233, 226, 214, 0)");
          } else {
            grad.addColorStop(0, "rgba(218, 210, 196, 0.20)");
            grad.addColorStop(0.55, "rgba(227, 220, 208, 0.09)");
            grad.addColorStop(1, "rgba(233, 226, 214, 0)");
          }
          aCtx.fillStyle = grad;
          aCtx.beginPath();
          aCtx.arc(0, 0, rx, 0, Math.PI * 2);
          aCtx.fill();
          aCtx.restore();

          // Corresponding gentle trowel elevation in bump map
          bCtx.save();
          bCtx.translate(cx + ox, cy + oy);
          bCtx.rotate(rot);
          bCtx.scale(1, ry / rx);
          const bGrad = bCtx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
          bGrad.addColorStop(
            0,
            light ? "rgba(156, 156, 156, 0.14)" : "rgba(104, 104, 104, 0.14)",
          );
          bGrad.addColorStop(1, "rgba(128, 128, 128, 0)");
          bCtx.fillStyle = bGrad;
          bCtx.beginPath();
          bCtx.arc(0, 0, rx, 0, Math.PI * 2);
          bCtx.fill();
          bCtx.restore();

          // Subtle matte sheen variation (burnished plaster patches)
          rCtx.save();
          rCtx.translate(cx + ox, cy + oy);
          rCtx.rotate(rot);
          rCtx.scale(1, ry / rx);
          const rGrad = rCtx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
          rGrad.addColorStop(
            0,
            light ? "rgba(212, 212, 212, 0.18)" : "rgba(244, 244, 244, 0.16)",
          );
          rGrad.addColorStop(1, "rgba(229, 229, 229, 0)");
          rCtx.fillStyle = rGrad;
          rCtx.beginPath();
          rCtx.arc(0, 0, rx, 0, Math.PI * 2);
          rCtx.fill();
          rCtx.restore();
        }
      }
    }

    // Layer 2: Delicate sweeping Venetian trowel arcs
    for (let i = 0; i < 180; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 36 + rand() * 88;
      const ang = -0.6 + rand() * 1.2;
      const bright = rand() > 0.5;

      aCtx.strokeStyle = bright
        ? `rgba(246, 241, 232, ${(0.06 + rand() * 0.08).toFixed(3)})`
        : `rgba(206, 197, 183, ${(0.05 + rand() * 0.08).toFixed(3)})`;
      aCtx.lineWidth = 4 + rand() * 10;
      aCtx.lineCap = "round";
      aCtx.beginPath();
      aCtx.moveTo(x, y);
      aCtx.quadraticCurveTo(
        x + Math.cos(ang) * len * 0.5,
        y + Math.sin(ang) * len * 0.5 - 6,
        x + Math.cos(ang) * len,
        y + Math.sin(ang) * len,
      );
      aCtx.stroke();

      bCtx.strokeStyle = bright
        ? "rgba(154, 154, 154, 0.16)"
        : "rgba(104, 104, 104, 0.16)";
      bCtx.lineWidth = 2.5 + rand() * 5;
      bCtx.beginPath();
      bCtx.moveTo(x, y);
      bCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      bCtx.stroke();
    }

    // Layer 3: Fine mineral limestone micro-grain
    for (let i = 0; i < 14000; i++) {
      const gx = rand() * w;
      const gy = rand() * h;
      const bright = rand() > 0.5;
      aCtx.fillStyle = bright
        ? "rgba(250, 246, 238, 0.14)"
        : "rgba(186, 177, 162, 0.12)";
      aCtx.fillRect(gx, gy, 1.5, 1.5);

      bCtx.fillStyle = bright
        ? "rgba(170, 170, 170, 0.22)"
        : "rgba(92, 92, 92, 0.22)";
      bCtx.fillRect(gx, gy, 1.5, 1.5);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.4, 1.5);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.4, 1.5);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.4, 1.5);
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

// ---------------------------------------------------------------------------
// 2. Large-Format Honed Warm Limestone / Travertine Stone Tiles (1024 x 1024)
//    Palette: #c8c0b4 .. #b4ab9e, organic veins, hairline recessed grout joints
// ---------------------------------------------------------------------------
function createHonedStoneFloorTextures(): PBRSurfaceTextures {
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

  const rCanvas = document.createElement("canvas");
  rCanvas.width = w;
  rCanvas.height = h;
  const rCtx = rCanvas.getContext("2d");

  const rand = mulberry32(88317);

  if (aCtx && bCtx && rCtx) {
    aCtx.fillStyle = "#beb6a9";
    aCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = "#888888";
    bCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = "#c8c8c8";
    rCtx.fillRect(0, 0, w, h);

    const tilesX = 4;
    const tilesY = 4;
    const tileW = w / tilesX;
    const tileH = h / tilesY;

    for (let ty = 0; ty < tilesY; ty++) {
      for (let tx = 0; tx < tilesX; tx++) {
        const x0 = Math.round(tx * tileW);
        const y0 = Math.round(ty * tileH);
        const tw = Math.round((tx + 1) * tileW) - x0;
        const th = Math.round((ty + 1) * tileH) - y0;

        // Subtle warm greige-stone tile-to-tile tonal variation (#b4ab9e .. #c8c0b4)
        const tone = (rand() - 0.5) * 18;
        const baseR = Math.round(191 + tone);
        const baseG = Math.round(183 + tone * 0.94);
        const baseB = Math.round(170 + tone * 0.88);
        aCtx.fillStyle = `rgb(${baseR},${baseG},${baseB})`;
        aCtx.fillRect(x0, y0, tw, th);

        // Per-tile honed matte roughness variation (~0.74..0.84)
        const rough = Math.round(196 + (rand() - 0.5) * 24);
        rCtx.fillStyle = `rgb(${rough},${rough},${rough})`;
        rCtx.fillRect(x0, y0, tw, th);

        // Clip sedimentary clouds & travertine veins to each slab
        aCtx.save();
        aCtx.beginPath();
        aCtx.rect(x0 + 2, y0 + 2, tw - 4, th - 4);
        aCtx.clip();

        // Soft sedimentary mineral clouds
        for (let c = 0; c < 12; c++) {
          const cx = x0 + rand() * tw;
          const cy = y0 + rand() * th;
          const crx = 34 + rand() * 72;
          const cry = 18 + rand() * 44;
          const warm = rand() > 0.48;
          aCtx.save();
          aCtx.translate(cx, cy);
          aCtx.rotate((rand() - 0.5) * 0.5);
          aCtx.scale(1, cry / crx);
          const cGrad = aCtx.createRadialGradient(0, 0, 2, 0, 0, crx);
          cGrad.addColorStop(
            0,
            warm ? "rgba(214, 206, 194, 0.24)" : "rgba(162, 153, 140, 0.22)",
          );
          cGrad.addColorStop(1, "rgba(190, 182, 169, 0)");
          aCtx.fillStyle = cGrad;
          aCtx.beginPath();
          aCtx.arc(0, 0, crx, 0, Math.PI * 2);
          aCtx.fill();
          aCtx.restore();
        }

        // Organic travertine linear veins
        const veinAngle = (rand() - 0.5) * 0.28;
        const veinCount = 7 + Math.floor(rand() * 6);
        for (let v = 0; v < veinCount; v++) {
          const vy = y0 + 10 + rand() * (th - 20);
          const dark = rand() > 0.36;
          aCtx.strokeStyle = dark
            ? `rgba(146, 137, 124, ${(0.12 + rand() * 0.16).toFixed(3)})`
            : `rgba(222, 215, 204, ${(0.14 + rand() * 0.16).toFixed(3)})`;
          aCtx.lineWidth = 1.0 + rand() * 3.2;
          aCtx.beginPath();
          aCtx.moveTo(x0, vy);
          for (let px = x0; px <= x0 + tw; px += 24) {
            const dx = px - x0;
            const drift =
              dx * veinAngle +
              Math.sin(dx * 0.032 + v * 1.7) * 5.0 +
              Math.cos(dx * 0.075 + v) * 1.8;
            aCtx.lineTo(px, vy + drift);
          }
          aCtx.stroke();
        }

        // Fine natural limestone speckles & honed micro-pits
        for (let p = 0; p < 160; p++) {
          const px = x0 + 3 + rand() * (tw - 6);
          const py = y0 + 3 + rand() * (th - 6);
          const dark = rand() > 0.42;
          aCtx.fillStyle = dark
            ? "rgba(138, 129, 116, 0.22)"
            : "rgba(226, 220, 210, 0.20)";
          aCtx.fillRect(px, py, 1.5 + rand() * 2.5, 1.2 + rand() * 1.5);

          if (dark && rand() < 0.45) {
            bCtx.fillStyle = "rgba(96, 96, 96, 0.35)";
            bCtx.fillRect(px, py, 2, 1.4);
          }
        }

        aCtx.restore();
      }
    }

    // Crisp hairline recessed grout joints between slabs
    const groutW = 3;
    aCtx.fillStyle = "rgba(136, 128, 117, 0.85)";
    bCtx.fillStyle = "#2e2e2e";
    rCtx.fillStyle = "#f2f2f2";

    for (let tx = 0; tx < tilesX; tx++) {
      const gx = Math.round(tx * tileW);
      aCtx.fillRect(gx, 0, groutW, h);
      bCtx.fillRect(gx, 0, groutW, h);
      rCtx.fillRect(gx, 0, groutW, h);
    }
    for (let ty = 0; ty < tilesY; ty++) {
      const gy = Math.round(ty * tileH);
      aCtx.fillRect(0, gy, w, groutW);
      bCtx.fillRect(0, gy, w, groutW);
      rCtx.fillRect(0, gy, w, groutW);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2.4, 2.2);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2.4, 2.2);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2.4, 2.2);
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

// ---------------------------------------------------------------------------
// 3. Intricate Heritage Dark Persian Area Rug (1024 x 1024) + Fringe Texture
//    Deep oxblood/burgundy (#461519..#5b1d22), midnight navy (#151f33),
//    antique muted gold (#b6904f), faded sage (#5c6c56), warm ivory (#dfd3bc)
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

    // Helper: draw an 8-petal Persian floral rosette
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

    // Helper: draw scalloped diamond shape (medallion or inner star)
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
        // Diamond superellipse with subtle ogee scalloped lobes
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

    // Outer midnight-navy selvedge
    aCtx.strokeStyle = NAVY;
    aCtx.lineWidth = bOuter * 2;
    aCtx.strokeRect(bOuter, bOuter, w - bOuter * 2, h - bOuter * 2);

    // Outer gold guard band
    aCtx.strokeStyle = GOLD_SOFT;
    aCtx.lineWidth = 18;
    aCtx.strokeRect(
      (bOuter + bGuard1) * 0.5 + 8,
      (bOuter + bGuard1) * 0.5 + 8,
      w - (bOuter + bGuard1 + 16),
      h - (bOuter + bGuard1 + 16),
    );

    // Wide midnight-navy main floral border
    const mainMid = (bGuard1 + bMain) * 0.5;
    const mainThick = bMain - bGuard1;
    aCtx.strokeStyle = NAVY;
    aCtx.lineWidth = mainThick;
    aCtx.strokeRect(mainMid, mainMid, w - mainMid * 2, h - mainMid * 2);

    // Crisp ivory & antique-gold framing lines around main border
    for (const inset of [bGuard1, bMain]) {
      aCtx.strokeStyle = IVORY;
      aCtx.lineWidth = 3.5;
      aCtx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    }

    // Inner gold & faded-sage guard band
    const g2Mid = (bMain + bGuard2) * 0.5;
    aCtx.strokeStyle = GOLD_SOFT;
    aCtx.lineWidth = bGuard2 - bMain;
    aCtx.strokeRect(g2Mid, g2Mid, w - g2Mid * 2, h - g2Mid * 2);

    aCtx.strokeStyle = NAVY;
    aCtx.lineWidth = 6;
    aCtx.strokeRect(fieldPad - 8, fieldPad - 8, w - (fieldPad - 8) * 2, h - (fieldPad - 8) * 2);

    aCtx.strokeStyle = GOLD;
    aCtx.lineWidth = 2.5;
    aCtx.strokeRect(fieldPad, fieldPad, w - fieldPad * 2, h - fieldPad * 2);

    // Repeating lotus rosettes & undulating gold vines inside main navy border
    const drawBorderTrack = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      count: number,
    ): void => {
      const dx = (x2 - x1) / count;
      const dy = (y2 - y1) / count;
      const nx = -dy / Math.hypot(dx, dy);
      const ny = dx / Math.hypot(dx, dy);

      // Undulating vine stem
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

    // Small ivory-and-oxblood diamond beads along inner guard band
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

    // 3. Clip inner oxblood field for corner spandrels, botanical vines & central medallion
    aCtx.save();
    aCtx.beginPath();
    aCtx.rect(fieldPad, fieldPad, w - fieldPad * 2, h - fieldPad * 2);
    aCtx.clip();

    // Subtle botanical Herati diamond lattice & corner-to-center vines on the oxblood field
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

        // Small botanical blossom at each lattice node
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

    // 4. Ornate Midnight-Navy Corner Spandrels (4 quadrants)
    const spandrelR = 165;
    const corners: Array<[number, number]> = [
      [fieldPad, fieldPad],
      [w - fieldPad, fieldPad],
      [fieldPad, h - fieldPad],
      [w - fieldPad, h - fieldPad],
    ];
    for (const [cx, cy] of corners) {
      drawScallopedDiamond(cx, cy, spandrelR, spandrelR, NAVY, GOLD, 5);
      drawScallopedDiamond(cx, cy, spandrelR * 0.72, spandrelR * 0.72, NAVY_SOFT, IVORY, 2.5);
      drawRosette(
        cx + (cx < w * 0.5 ? 54 : -54),
        cy + (cy < h * 0.5 ? 54 : -54),
        22,
        OXBLOOD_LIGHT,
        GOLD,
        IVORY,
      );
    }

    // 5. Ornate Central Midnight-Navy Diamond Medallion + Pendants
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Pendants extending along X (rug's long axis)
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

    // Main layered medallion
    drawScallopedDiamond(cx, cy, 206, 178, NAVY, IVORY, 5);
    drawScallopedDiamond(cx, cy, 192, 164, NAVY, GOLD, 3.5);
    drawScallopedDiamond(cx, cy, 134, 114, OXBLOOD_DARK, GOLD, 3.5);
    drawScallopedDiamond(cx, cy, 82, 70, NAVY_SOFT, IVORY, 2.5);

    // Radial floral sprigs inside the central medallion
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rx = cx + Math.cos(ang) * 146;
      const ry = cy + Math.sin(ang) * 124;
      drawRosette(rx, ry, 18, i % 2 === 0 ? SAGE : GOLD_SOFT, IVORY, NAVY);
    }
    drawRosette(cx, cy, 42, GOLD, IVORY, OXBLOOD_DARK);
    drawRosette(cx, cy, 18, OXBLOOD_MID, GOLD, IVORY);

    aCtx.restore();

    // 6. Tactile woven wool pile grain (warp/weft micro-knots) & subtle vintage patina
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
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

// Subtle hand-knotted cream wool fringe tassels along the left & right ends of the Persian rug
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
    const strands = 96;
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
// 4. Warm Oiled Walnut Texture (for MCM Background Credenza)
// ---------------------------------------------------------------------------
function createWalnutTimberTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(99103);

  if (ctx) {
    ctx.fillStyle = "#3c2416";
    ctx.fillRect(0, 0, w, h);

    for (let y = 0; y < h; y++) {
      const wave = Math.sin(y * 0.16) * 5 + Math.sin(y * 0.45) * 2.5;
      const shade = Math.round(wave + (rand() - 0.5) * 7);
      const r = Math.max(0, Math.min(255, 62 + shade));
      const g = Math.max(0, Math.min(255, 38 + Math.round(shade * 0.72)));
      const b = Math.max(0, Math.min(255, 24 + Math.round(shade * 0.52)));
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillRect(0, y, w, 1);
    }

    ctx.fillStyle = "rgba(20, 10, 5, 0.22)";
    for (let i = 0; i < 220; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const len = 18 + rand() * 54;
      ctx.fillRect(x, y, len, 1);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// ===========================================================================
// Main Architectural Studio Environment Builder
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
  // 1. Materials: Off-White Limewash Plaster, Honed Stone, Dark Bronze, Walnut
  // -------------------------------------------------------------------------
  const plasterTex = createLimewashPlasterTextures();
  trackTex(plasterTex.map);
  trackTex(plasterTex.bumpMap);
  trackTex(plasterTex.roughnessMap);

  const plasterWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: plasterTex.map,
      bumpMap: plasterTex.bumpMap,
      bumpScale: 0.014,
      roughnessMap: plasterTex.roughnessMap,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );

  const stoneTex = createHonedStoneFloorTextures();
  trackTex(stoneTex.map);
  trackTex(stoneTex.bumpMap);
  trackTex(stoneTex.roughnessMap);

  const stoneFloorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTex.map,
      bumpMap: stoneTex.bumpMap,
      bumpScale: 0.012,
      roughnessMap: stoneTex.roughnessMap,
      roughness: 0.82,
      metalness: 0.02,
    }),
  );

  const bronzeFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x26221e,
      roughness: 0.42,
      metalness: 0.62,
    }),
  );

  const darkBronzeRailMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1d1a17,
      roughness: 0.36,
      metalness: 0.72,
    }),
  );

  const walnutTex = trackTex(createWalnutTimberTexture());
  const credenzaWalnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnutTex,
      color: 0x9b6b45,
      roughness: 0.48,
      metalness: 0.04,
    }),
  );

  const credenzaBackMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: walnutTex,
      color: 0x6f4b32,
      roughness: 0.65,
      metalness: 0.02,
    }),
  );

  const brassMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcfa75e,
      roughness: 0.28,
      metalness: 0.86,
    }),
  );

  // -------------------------------------------------------------------------
  // 2. Honed Natural Limestone / Travertine Stone Floor (y = -2.35)
  //    Spans x in [-5.8, +5.8], z in [-4.4, +6.5]
  // -------------------------------------------------------------------------
  const floorW = RIGHT_WALL_X - LEFT_OPEN_X; // 11.6
  const floorD = FLOOR_Z_MAX - FLOOR_Z_MIN; // 10.9
  const floorThickness = 0.16;
  const floorGeo = trackGeo(new THREE.BoxGeometry(floorW, floorThickness, floorD));
  const floorMesh = new THREE.Mesh(floorGeo, stoneFloorMat);
  floorMesh.position.set(
    (LEFT_OPEN_X + RIGHT_WALL_X) * 0.5,
    FLOOR_Y - floorThickness * 0.5,
    (FLOOR_Z_MIN + FLOOR_Z_MAX) * 0.5,
  );
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Refined dark-bronze flush recessed sliding-door threshold track at x = -5.8
  // framing the open architectural transition from stone studio floor to ocean deck
  const trackLen = FLOOR_Z_MAX - BACK_WALL_Z; // 10.7
  const trackCenterZ = (BACK_WALL_Z + FLOOR_Z_MAX) * 0.5;
  const thresholdBaseGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.012, trackLen));
  const thresholdBase = new THREE.Mesh(thresholdBaseGeo, bronzeFrameMat);
  thresholdBase.position.set(LEFT_OPEN_X, FLOOR_Y + 0.002, trackCenterZ);
  thresholdBase.receiveShadow = true;
  group.add(thresholdBase);

  // Twin slim recessed sliding-door runner rails
  const railGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.014, trackLen - 0.04));
  for (const offsetX of [-0.042, 0.042]) {
    const rail = new THREE.Mesh(railGeo, darkBronzeRailMat);
    rail.position.set(LEFT_OPEN_X + offsetX, FLOOR_Y + 0.006, trackCenterZ);
    rail.receiveShadow = true;
    group.add(rail);
  }

  // -------------------------------------------------------------------------
  // 3. Rich Dark Persian Area Rug (y = -2.342, size 6.8 x 4.8)
  //    Centered beneath the walnut desk at x = -0.2, z = -0.4
  // -------------------------------------------------------------------------
  const rugTex = createPersianRugTextures();
  trackTex(rugTex.map);
  trackTex(rugTex.bumpMap);

  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: rugTex.map,
      bumpMap: rugTex.bumpMap,
      bumpScale: 0.016,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );

  const rugW = 6.8;
  const rugD = 4.8;
  const rugH = 0.016;
  const rugX = -0.2;
  const rugZ = -0.4;
  const rugGeo = trackGeo(new THREE.BoxGeometry(rugW, rugH, rugD));
  const rugMesh = new THREE.Mesh(rugGeo, rugMat);
  rugMesh.position.set(rugX, FLOOR_Y + rugH * 0.5, rugZ); // center at -2.342
  rugMesh.receiveShadow = true;
  group.add(rugMesh);

  // Subtle cream woven fringe tassels along the left & right ends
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
  const fringeW = 0.14;
  const fringeGeo = trackGeo(new THREE.PlaneGeometry(fringeW, rugD - 0.06));
  fringeGeo.rotateX(-Math.PI / 2);

  const rightFringe = new THREE.Mesh(fringeGeo, fringeMat);
  rightFringe.position.set(rugX + rugW * 0.5 + fringeW * 0.5 - 0.01, FLOOR_Y + 0.005, rugZ);
  rightFringe.receiveShadow = true;
  group.add(rightFringe);

  const leftFringe = new THREE.Mesh(fringeGeo, fringeMat);
  leftFringe.position.set(rugX - rugW * 0.5 - fringeW * 0.5 + 0.01, FLOOR_Y + 0.005, rugZ);
  leftFringe.rotation.y = Math.PI;
  leftFringe.receiveShadow = true;
  group.add(leftFringe);

  // -------------------------------------------------------------------------
  // 4. Off-White Limewash Plaster Back Wall (z = -4.2, x in [-5.8, +5.8])
  //    NO ceiling, NO left wall (open at x = -5.8 to the coastal ocean deck)
  // -------------------------------------------------------------------------
  const backWallW = RIGHT_WALL_X - LEFT_OPEN_X + WALL_THICKNESS; // extends cleanly to right wall outer edge
  const backWallGeo = trackGeo(
    new THREE.BoxGeometry(backWallW, WALL_HEIGHT, WALL_THICKNESS),
  );
  const backWallMesh = new THREE.Mesh(backWallGeo, plasterWallMat);
  backWallMesh.position.set(
    LEFT_OPEN_X + backWallW * 0.5,
    FLOOR_Y + WALL_HEIGHT * 0.5,
    BACK_WALL_Z - WALL_THICKNESS * 0.5,
  );
  backWallMesh.receiveShadow = true;
  backWallMesh.castShadow = true;
  group.add(backWallMesh);

  // Minimal dark-bronze vertical reveal jamb capping the open left edge of the back wall
  const leftEndJambGeo = trackGeo(
    new THREE.BoxGeometry(0.06, WALL_HEIGHT, WALL_THICKNESS + 0.04),
  );
  const leftEndJamb = new THREE.Mesh(leftEndJambGeo, bronzeFrameMat);
  leftEndJamb.position.set(
    LEFT_OPEN_X - 0.02,
    FLOOR_Y + WALL_HEIGHT * 0.5,
    BACK_WALL_Z - WALL_THICKNESS * 0.5,
  );
  leftEndJamb.receiveShadow = true;
  leftEndJamb.castShadow = true;
  group.add(leftEndJamb);

  // Clean architectural recessed shadow-gap baseboard along the back wall
  const backBaseGeo = trackGeo(
    new THREE.BoxGeometry(RIGHT_WALL_X - LEFT_OPEN_X, 0.09, 0.024),
  );
  const backBase = new THREE.Mesh(backBaseGeo, plasterWallMat);
  backBase.position.set(
    (LEFT_OPEN_X + RIGHT_WALL_X) * 0.5,
    FLOOR_Y + 0.045,
    BACK_WALL_Z + 0.012,
  );
  backBase.receiveShadow = true;
  group.add(backBase);

  // -------------------------------------------------------------------------
  // 5. Off-White Plaster Right Window Wall (x = +5.8) + Sleek Dark-Bronze
  //    Architectural Window Frame & Mullions (NO glass pane blocking shadows!)
  // -------------------------------------------------------------------------
  const wallZMin = BACK_WALL_Z;
  const wallZMax = FLOOR_Z_MAX;
  const wallCenterX = RIGHT_WALL_X + WALL_THICKNESS * 0.5;

  const addRightWallBlock = (
    yMin: number,
    yMax: number,
    zMin: number,
    zMax: number,
  ): void => {
    const h = yMax - yMin;
    const d = zMax - zMin;
    if (h <= 0.001 || d <= 0.001) return;
    const geo = trackGeo(new THREE.BoxGeometry(WALL_THICKNESS, h, d));
    const mesh = new THREE.Mesh(geo, plasterWallMat);
    mesh.position.set(wallCenterX, (yMin + yMax) * 0.5, (zMin + zMax) * 0.5);
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    group.add(mesh);
  };

  // Below sill (FLOOR_Y .. -1.5), above lintel (+4.4 .. +4.8), rear pier, front pier
  addRightWallBlock(FLOOR_Y, WIN_Y_MIN, wallZMin, wallZMax);
  addRightWallBlock(WIN_Y_MAX, WALL_TOP_Y, wallZMin, wallZMax);
  addRightWallBlock(WIN_Y_MIN, WIN_Y_MAX, wallZMin, WIN_Z_MIN);
  addRightWallBlock(WIN_Y_MIN, WIN_Y_MAX, WIN_Z_MAX, wallZMax);

  // Sleek dark-bronze / charcoal architectural window frame & slim mullions (castShadow = true)
  const frameDepth = WALL_THICKNESS + 0.05;
  const frameThick = 0.068;

  // Low dark-bronze window sill
  const sillGeo = trackGeo(
    new THREE.BoxGeometry(WALL_THICKNESS + 0.14, 0.06, WIN_WIDTH + 0.12),
  );
  const sillMesh = new THREE.Mesh(sillGeo, bronzeFrameMat);
  sillMesh.position.set(wallCenterX - 0.03, WIN_Y_MIN + 0.03, WIN_Z_CENTER);
  sillMesh.castShadow = true;
  sillMesh.receiveShadow = true;
  group.add(sillMesh);

  // Top head frame
  const headGeo = trackGeo(
    new THREE.BoxGeometry(frameDepth, frameThick, WIN_WIDTH + 0.04),
  );
  const headMesh = new THREE.Mesh(headGeo, bronzeFrameMat);
  headMesh.position.set(wallCenterX, WIN_Y_MAX - frameThick * 0.5, WIN_Z_CENTER);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  group.add(headMesh);

  // Left & right side jambs
  const sideJambGeo = trackGeo(
    new THREE.BoxGeometry(frameDepth, WIN_HEIGHT, frameThick),
  );
  for (const jz of [WIN_Z_MIN + frameThick * 0.5, WIN_Z_MAX - frameThick * 0.5]) {
    const jamb = new THREE.Mesh(sideJambGeo, bronzeFrameMat);
    jamb.position.set(wallCenterX, WIN_Y_CENTER, jz);
    jamb.castShadow = true;
    jamb.receiveShadow = true;
    group.add(jamb);
  }

  // Two slim vertical dark-bronze mullions dividing the picture window into 3 bays
  const vMullionGeo = trackGeo(
    new THREE.BoxGeometry(0.065, WIN_HEIGHT - frameThick, 0.048),
  );
  for (const mz of [MULLION_Z_1, MULLION_Z_2]) {
    const vm = new THREE.Mesh(vMullionGeo, bronzeFrameMat);
    vm.position.set(RIGHT_WALL_X + WALL_THICKNESS * 0.55, WIN_Y_CENTER, mz);
    vm.castShadow = true;
    vm.receiveShadow = true;
    group.add(vm);
  }

  // Slim clerestory horizontal transom bar at y = +3.25
  const hTransomGeo = trackGeo(
    new THREE.BoxGeometry(0.065, 0.048, WIN_WIDTH - frameThick * 2),
  );
  const hTransom = new THREE.Mesh(hTransomGeo, bronzeFrameMat);
  hTransom.position.set(
    RIGHT_WALL_X + WALL_THICKNESS * 0.55,
    TRANSOM_Y,
    WIN_Z_CENTER,
  );
  hTransom.castShadow = true;
  hTransom.receiveShadow = true;
  group.add(hTransom);

  // -------------------------------------------------------------------------
  // 6. Cozy Background MCM Walnut Credenza / Bookshelf (z = -3.65)
  //    Top surface at y = -0.95 (holds books, vinyl records, ceramic vessel,
  //    plus space at x = -1.2 for the trailing pothos plant from desk-props.ts)
  // -------------------------------------------------------------------------
  {
    const credGroup = new THREE.Group();
    const credX = 0.4; // spans -1.8 .. +2.6 (width = 4.4)
    const credW = 4.4;
    const credD = 0.86;
    const legH = 0.44;
    const bodyH = 0.96; // top at FLOOR_Y + 0.44 + 0.96 = -0.95
    credGroup.position.set(credX, FLOOR_Y, -3.65);
    group.add(credGroup);

    const legOffsets: Array<[number, number, number, number]> = [
      [-credW * 0.44, -credD * 0.36, -0.09, -0.07],
      [credW * 0.44, -credD * 0.36, 0.09, -0.07],
      [-credW * 0.44, credD * 0.36, -0.09, 0.07],
      [credW * 0.44, credD * 0.36, 0.09, 0.07],
    ];
    const credLegGeo = trackGeo(
      new THREE.CylinderGeometry(0.036, 0.022, legH, 12),
    );
    const credFerruleGeo = trackGeo(
      new THREE.CylinderGeometry(0.024, 0.021, 0.07, 12),
    );

    for (const [lx, lz, rz, rx] of legOffsets) {
      const legHolder = new THREE.Group();
      legHolder.position.set(lx, legH * 0.5, lz);
      legHolder.rotation.z = rz;
      legHolder.rotation.x = rx;
      const legMesh = new THREE.Mesh(credLegGeo, credenzaWalnutMat);
      legMesh.castShadow = true;
      legMesh.receiveShadow = true;
      legHolder.add(legMesh);

      const ferrule = new THREE.Mesh(credFerruleGeo, brassMat);
      ferrule.position.y = -legH * 0.5 + 0.035;
      legHolder.add(ferrule);
      credGroup.add(legHolder);
    }

    const boardT = 0.055;
    const topGeo = trackGeo(new THREE.BoxGeometry(credW, boardT, credD));
    const topBoard = new THREE.Mesh(topGeo, credenzaWalnutMat);
    topBoard.position.y = legH + bodyH - boardT * 0.5;
    topBoard.castShadow = true;
    topBoard.receiveShadow = true;
    credGroup.add(topBoard);

    const botBoard = new THREE.Mesh(topGeo, credenzaWalnutMat);
    botBoard.position.y = legH + boardT * 0.5;
    botBoard.castShadow = true;
    botBoard.receiveShadow = true;
    credGroup.add(botBoard);

    const backPanelGeo = trackGeo(
      new THREE.BoxGeometry(credW - 0.06, bodyH - boardT * 2, 0.04),
    );
    const backPanel = new THREE.Mesh(backPanelGeo, credenzaBackMat);
    backPanel.position.set(0, legH + bodyH * 0.5, -credD * 0.5 + 0.04);
    credGroup.add(backPanel);

    const sideBoardGeo = trackGeo(new THREE.BoxGeometry(boardT, bodyH, credD));
    for (const sx of [
      -credW * 0.5 + boardT * 0.5,
      credW * 0.5 - boardT * 0.5,
    ]) {
      const sb = new THREE.Mesh(sideBoardGeo, credenzaWalnutMat);
      sb.position.set(sx, legH + bodyH * 0.5, 0);
      sb.castShadow = true;
      sb.receiveShadow = true;
      credGroup.add(sb);
    }

    const divGeo = trackGeo(
      new THREE.BoxGeometry(0.04, bodyH - boardT * 2, credD - 0.08),
    );
    for (const dx of [-0.82, 0.82]) {
      const div = new THREE.Mesh(divGeo, credenzaWalnutMat);
      div.position.set(dx, legH + bodyH * 0.5, 0);
      credGroup.add(div);
    }

    const midShelfGeo = trackGeo(new THREE.BoxGeometry(1.6, 0.036, credD - 0.1));
    const midShelf = new THREE.Mesh(midShelfGeo, credenzaWalnutMat);
    midShelf.position.set(0, legH + bodyH * 0.52, -0.02);
    credGroup.add(midShelf);

    const doorW = credW * 0.5 - 0.86;
    const doorGeo = trackGeo(
      new THREE.BoxGeometry(doorW, bodyH - boardT * 2 - 0.02, 0.032),
    );
    const pullGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.14, 0.024));
    for (const side of [-1, 1]) {
      const doorX = side * (0.84 + doorW * 0.5);
      const door = new THREE.Mesh(doorGeo, credenzaWalnutMat);
      door.position.set(doorX, legH + bodyH * 0.5, credD * 0.5 - 0.045);
      door.receiveShadow = true;
      credGroup.add(door);

      const pull = new THREE.Mesh(pullGeo, brassMat);
      pull.position.set(
        doorX - side * (doorW * 0.34),
        legH + bodyH * 0.5,
        credD * 0.5 - 0.022,
      );
      credGroup.add(pull);
    }

    // Art & architecture books on center upper shelf
    const bookColors = [
      0xb35c3c, 0xd4b686, 0x3b4d3e, 0x7c4a32, 0xc79248, 0x4b4642, 0x9b543b,
    ];
    const randBooks = mulberry32(64011);
    let bx = -0.72;
    for (let i = 0; i < 11; i++) {
      const bw = 0.055 + randBooks() * 0.045;
      const bh = 0.28 + randBooks() * 0.11;
      const bd = 0.36 + randBooks() * 0.08;
      if (bx + bw > 0.72) break;
      const bGeo = trackGeo(new THREE.BoxGeometry(bw, bh, bd));
      const bMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: bookColors[i % bookColors.length] ?? 0xb35c3c,
          roughness: 0.78,
        }),
      );
      const book = new THREE.Mesh(bGeo, bMat);
      book.position.set(
        bx + bw * 0.5,
        legH + bodyH * 0.52 + 0.018 + bh * 0.5,
        0.04,
      );
      credGroup.add(book);
      bx += bw + 0.012;
    }

    // Leaning vinyl records in center lower bay
    const vinylColors = [
      0xd6c7b0, 0x2f2c2a, 0xa85538, 0xc89a50, 0x3e5147, 0x6b4534,
    ];
    for (let i = 0; i < 8; i++) {
      const vGeo = trackGeo(new THREE.BoxGeometry(0.018, 0.42, 0.44));
      const vMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: vinylColors[i % vinylColors.length] ?? 0x2f2c2a,
          roughness: 0.65,
        }),
      );
      const vMesh = new THREE.Mesh(vGeo, vMat);
      const tilt = i > 5 ? -0.22 - (i - 5) * 0.08 : -0.05;
      vMesh.position.set(-0.62 + i * 0.075, legH + boardT + 0.21, 0.06);
      vMesh.rotation.z = tilt;
      credGroup.add(vMesh);
    }

    // Matte stoneware ceramic vessel on right side of credenza top
    const vasePts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.14, 0),
      new THREE.Vector2(0.22, 0.16),
      new THREE.Vector2(0.21, 0.34),
      new THREE.Vector2(0.11, 0.48),
      new THREE.Vector2(0.125, 0.54),
      new THREE.Vector2(0.105, 0.54),
      new THREE.Vector2(0.09, 0.44),
    ];
    const vaseGeo = trackGeo(new THREE.LatheGeometry(vasePts, 32));
    const vaseMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xd9cbb8,
        roughness: 0.76,
        metalness: 0.0,
      }),
    );
    const vaseMesh = new THREE.Mesh(vaseGeo, vaseMat);
    vaseMesh.position.set(1.42, legH + bodyH, 0.02);
    vaseMesh.castShadow = true;
    vaseMesh.receiveShadow = true;
    credGroup.add(vaseMesh);

    // Horizontal stack of 2 coffee-table art books next to the ceramic vessel
    const artBook1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.065, 0.44)),
      trackMat(
        new THREE.MeshStandardMaterial({ color: 0x3b493f, roughness: 0.8 }),
      ),
    );
    artBook1.position.set(0.68, legH + bodyH + 0.0325, 0.04);
    artBook1.rotation.y = 0.08;
    credGroup.add(artBook1);

    const artBook2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.48, 0.055, 0.38)),
      trackMat(
        new THREE.MeshStandardMaterial({ color: 0xc97f50, roughness: 0.78 }),
      ),
    );
    artBook2.position.set(0.66, legH + bodyH + 0.092, 0.02);
    artBook2.rotation.y = -0.11;
    credGroup.add(artBook2);
  }

  // -------------------------------------------------------------------------
  // 7. Warm Mid-Century Brass & Linen-Drum Floor Lamp (-4.4, -2.35, -3.2)
  // -------------------------------------------------------------------------
  {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-4.4, FLOOR_Y, -3.2);
    group.add(lampGroup);

    const baseGeo = trackGeo(
      new THREE.CylinderGeometry(0.32, 0.35, 0.05, 32),
    );
    const baseMesh = new THREE.Mesh(baseGeo, brassMat);
    baseMesh.position.y = 0.025;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    lampGroup.add(baseMesh);

    const stemH = 3.55;
    const stemGeo = trackGeo(
      new THREE.CylinderGeometry(0.022, 0.032, stemH, 16),
    );
    const stemMesh = new THREE.Mesh(stemGeo, brassMat);
    stemMesh.position.y = 0.05 + stemH * 0.5;
    stemMesh.castShadow = true;
    lampGroup.add(stemMesh);

    const shadeGeo = trackGeo(
      new THREE.CylinderGeometry(0.44, 0.48, 0.68, 36, 1, true),
    );
    const shadeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4e6ce,
        emissive: new THREE.Color(0xffb86c),
        emissiveIntensity: 0.45,
        roughness: 0.88,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );
    const shadeMesh = new THREE.Mesh(shadeGeo, shadeMat);
    shadeMesh.position.y = stemH + 0.14;
    lampGroup.add(shadeMesh);

    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.11, 16, 12));
    const bulbMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe4b5,
      }),
    );
    const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
    bulbMesh.position.y = stemH + 0.12;
    lampGroup.add(bulbMesh);

    // Gentle warm amber PointLight casting a subtle cozy glow onto the plaster corner
    const lampLight = new THREE.PointLight(0xffcb8e, 1.65, 8.5, 1.8);
    lampLight.position.set(0, stemH + 0.1, 0);
    lampGroup.add(lampLight);
  }

  return {
    group,
    update(_elapsedSec: number): void {
      // Static architectural studio; live dappled shadows are cast directly by
      // Three.js's DirectionalLight shadow map through wind-tree.ts and the window mullions.
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
