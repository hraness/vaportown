import * as THREE from "three";
import type { SeascapeState } from "./seascape-sim.js";

export interface DappledStudioEnvironment {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number, seascape?: SeascapeState) => void;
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
//    0.08-unit dark drainage gaps, fine wood-grain striations, weathered knots,
//    sharp recessed bevel shadows, grain-aligned roughness, brass screws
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
    aCtx.fillStyle = variant === "platform" ? "#140e0a" : "#100e0c";
    aCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = "#101010";
    bCtx.fillRect(0, 0, size, size);

    rCtx.fillStyle = "#f6f6f6";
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
        { xStart: 0, xEnd: buttX - 2, toneShift: (rand() - 0.5) * 22 },
        { xStart: buttX + 2, xEnd: size, toneShift: (rand() - 0.5) * 22 },
      ];

      for (const seg of segments) {
        const sw = seg.xEnd - seg.xStart;
        if (sw <= 0) continue;

        // Platform: warm silver-honey weathered coastal redwood
        // Dock: salt-bleached weathered gray-brown coastal cedar
        const baseR =
          variant === "platform"
            ? Math.round(134 + seg.toneShift)
            : Math.round(110 + seg.toneShift * 0.85);
        const baseG =
          variant === "platform"
            ? Math.round(106 + seg.toneShift * 0.84)
            : Math.round(99 + seg.toneShift * 0.8);
        const baseB =
          variant === "platform"
            ? Math.round(84 + seg.toneShift * 0.68)
            : Math.round(88 + seg.toneShift * 0.72);

        // Crisp plank bevel shadow edges + subtly sunlit center crown
        const grad = aCtx.createLinearGradient(0, y0, 0, y1);
        grad.addColorStop(0.0, `rgb(${baseR - 32}, ${baseG - 26}, ${baseB - 22})`);
        grad.addColorStop(0.035, `rgb(${baseR - 10}, ${baseG - 8}, ${baseB - 7})`);
        grad.addColorStop(0.14, `rgb(${baseR + 6}, ${baseG + 5}, ${baseB + 4})`);
        grad.addColorStop(0.52, `rgb(${baseR + 2}, ${baseG + 1}, ${baseB + 1})`);
        grad.addColorStop(0.88, `rgb(${baseR + 4}, ${baseG + 3}, ${baseB + 2})`);
        grad.addColorStop(0.965, `rgb(${baseR - 12}, ${baseG - 10}, ${baseB - 8})`);
        grad.addColorStop(1.0, `rgb(${baseR - 36}, ${baseG - 28}, ${baseB - 24})`);
        aCtx.fillStyle = grad;
        aCtx.fillRect(seg.xStart, y0, sw, ph);

        // Elevated plank face in bump map with sharper eased chamfer edges
        const bGrad = bCtx.createLinearGradient(0, y0, 0, y1);
        bGrad.addColorStop(0.0, "#383838");
        bGrad.addColorStop(0.03, "#787878");
        bGrad.addColorStop(0.07, "#a6a6a6");
        bGrad.addColorStop(0.5, "#aeaeae");
        bGrad.addColorStop(0.93, "#a4a4a4");
        bGrad.addColorStop(0.97, "#727272");
        bGrad.addColorStop(1.0, "#323232");
        bCtx.fillStyle = bGrad;
        bCtx.fillRect(seg.xStart, y0, sw, ph);

        // Grain-aligned roughness base: smoother foot-worn center, rougher weathered edges
        const centerRough =
          variant === "platform"
            ? Math.round(176 + (rand() - 0.5) * 20)
            : Math.round(196 + (rand() - 0.5) * 20);
        const edgeRough = Math.min(244, centerRough + 36);
        const rGrad = rCtx.createLinearGradient(0, y0, 0, y1);
        rGrad.addColorStop(0.0, `rgb(${edgeRough},${edgeRough},${edgeRough})`);
        rGrad.addColorStop(0.18, `rgb(${centerRough},${centerRough},${centerRough})`);
        rGrad.addColorStop(0.5, `rgb(${centerRough - 10},${centerRough - 10},${centerRough - 10})`);
        rGrad.addColorStop(0.82, `rgb(${centerRough},${centerRough},${centerRough})`);
        rGrad.addColorStop(1.0, `rgb(${edgeRough},${edgeRough},${edgeRough})`);
        rCtx.fillStyle = rGrad;
        rCtx.fillRect(seg.xStart, y0, sw, ph);

        // Clip wood grain & weathering strictly inside this plank segment
        aCtx.save();
        bCtx.save();
        rCtx.save();
        aCtx.beginPath();
        aCtx.rect(seg.xStart, y0, sw, ph);
        aCtx.clip();
        bCtx.beginPath();
        bCtx.rect(seg.xStart, y0, sw, ph);
        bCtx.clip();
        rCtx.beginPath();
        rCtx.rect(seg.xStart, y0, sw, ph);
        rCtx.clip();

        // Sun-bleached coastal silver patina patches
        for (let s = 0; s < 6; s++) {
          const sx = seg.xStart + rand() * sw;
          const sy = y0 + rand() * ph;
          const sr = 32 + rand() * 88;
          const sGrad = aCtx.createRadialGradient(sx, sy, 4, sx, sy, sr);
          sGrad.addColorStop(
            0,
            variant === "platform"
              ? "rgba(184, 172, 156, 0.19)"
              : "rgba(166, 162, 154, 0.25)",
          );
          sGrad.addColorStop(1, "rgba(150, 138, 124, 0)");
          aCtx.fillStyle = sGrad;
          aCtx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);

          const rsGrad = rCtx.createRadialGradient(sx, sy, 4, sx, sy, sr);
          rsGrad.addColorStop(0, "rgba(232, 232, 232, 0.28)");
          rsGrad.addColorStop(1, "rgba(200, 200, 200, 0)");
          rCtx.fillStyle = rsGrad;
          rCtx.fillRect(sx - sr, sy - sr, sr * 2, sr * 2);
        }

        // Long organic redwood/cedar earlywood & latewood grain ribbons
        const phase = rand() * Math.PI * 2;
        const freq = 0.0075 + rand() * 0.0105;
        for (let g = 0; g < 64; g++) {
          const gy = y0 + 2 + rand() * (ph - 4);
          const isDark = rand() > 0.36;
          const lw = 0.6 + rand() * 1.9;
          aCtx.strokeStyle = isDark
            ? `rgba(48, 33, 22, ${(0.11 + rand() * 0.21).toFixed(3)})`
            : `rgba(188, 160, 130, ${(0.08 + rand() * 0.14).toFixed(3)})`;
          aCtx.lineWidth = lw;

          bCtx.strokeStyle = isDark
            ? "rgba(96, 96, 96, 0.38)"
            : "rgba(188, 188, 188, 0.28)";
          bCtx.lineWidth = Math.max(0.8, lw * 0.8);

          // Smoother latewood highlights vs rougher weathered earlywood grooves
          rCtx.strokeStyle = isDark
            ? "rgba(232, 232, 232, 0.34)"
            : "rgba(148, 148, 148, 0.24)";
          rCtx.lineWidth = Math.max(0.9, lw);

          aCtx.beginPath();
          bCtx.beginPath();
          rCtx.beginPath();
          let first = true;
          for (let x = seg.xStart; x <= seg.xEnd; x += 24) {
            const wave =
              Math.sin(x * freq + phase + g * 0.35) * 4.0 +
              Math.sin(x * freq * 2.4 + g) * 1.4;
            const cy = Math.max(y0 + 1, Math.min(y1 - 1, gy + wave));
            if (first) {
              aCtx.moveTo(x, cy);
              bCtx.moveTo(x, cy);
              rCtx.moveTo(x, cy);
              first = false;
            } else {
              aCtx.lineTo(x, cy);
              bCtx.lineTo(x, cy);
              rCtx.lineTo(x, cy);
            }
          }
          aCtx.stroke();
          bCtx.stroke();
          rCtx.stroke();
        }

        // Fine hair-thin longitudinal fiber striations for close-up crispness
        for (let s = 0; s < 120; s++) {
          const sy = y0 + 2 + rand() * (ph - 4);
          const sx = seg.xStart + rand() * sw * 0.7;
          const slen = 45 + rand() * 160;
          const isSilver = rand() > 0.55;
          aCtx.fillStyle = isSilver
            ? "rgba(196, 184, 168, 0.11)"
            : "rgba(42, 28, 18, 0.14)";
          aCtx.fillRect(sx, sy, slen, 0.85);
          bCtx.fillStyle = isSilver
            ? "rgba(182, 182, 182, 0.24)"
            : "rgba(86, 86, 86, 0.28)";
          bCtx.fillRect(sx, sy, slen, 0.85);
        }

        // Subtle weathered silver-brown tight redwood knot with concentric growth rings
        if (rand() < 0.62) {
          const kx = seg.xStart + sw * (0.18 + rand() * 0.64);
          const ky = y0 + ph * (0.24 + rand() * 0.52);
          const krx = 11 + rand() * 14;
          const kry = 4.5 + rand() * 5.5;
          const kRot = (rand() - 0.5) * 0.18;

          aCtx.save();
          aCtx.translate(kx, ky);
          aCtx.rotate(kRot);
          // Outer weathered silver-brown growth rings
          for (let ring = 3; ring >= 1; ring--) {
            const scale = 1.0 + ring * 0.32;
            aCtx.strokeStyle =
              ring === 3
                ? "rgba(164, 152, 138, 0.24)"
                : "rgba(56, 38, 25, 0.30)";
            aCtx.lineWidth = 1.1;
            aCtx.beginPath();
            aCtx.ellipse(0, 0, krx * scale, kry * scale, 0, 0, Math.PI * 2);
            aCtx.stroke();
          }
          // Inner knot core
          aCtx.fillStyle = "rgba(56, 36, 23, 0.48)";
          aCtx.beginPath();
          aCtx.ellipse(0, 0, krx, kry, 0, 0, Math.PI * 2);
          aCtx.fill();
          aCtx.strokeStyle = "rgba(32, 20, 12, 0.52)";
          aCtx.lineWidth = 1.5;
          aCtx.stroke();
          // Tiny weathered check across knot center
          aCtx.strokeStyle = "rgba(24, 15, 9, 0.6)";
          aCtx.lineWidth = 1.0;
          aCtx.beginPath();
          aCtx.moveTo(-krx * 0.65, 0);
          aCtx.lineTo(krx * 0.65, 0.6);
          aCtx.stroke();
          aCtx.restore();

          bCtx.save();
          bCtx.translate(kx, ky);
          bCtx.rotate(kRot);
          bCtx.fillStyle = "rgba(72, 72, 72, 0.55)";
          bCtx.beginPath();
          bCtx.ellipse(0, 0, krx, kry, 0, 0, Math.PI * 2);
          bCtx.fill();
          bCtx.restore();

          rCtx.save();
          rCtx.translate(kx, ky);
          rCtx.rotate(kRot);
          rCtx.fillStyle = "rgba(235, 235, 235, 0.6)";
          rCtx.beginPath();
          rCtx.ellipse(0, 0, krx * 1.15, kry * 1.15, 0, 0, Math.PI * 2);
          rCtx.fill();
          rCtx.restore();
        }

        // Fine weathered longitudinal wood-fiber checks
        for (let f = 0; f < 170; f++) {
          const fx = seg.xStart + rand() * sw;
          const fy = y0 + 3 + rand() * (ph - 6);
          const flen = 10 + rand() * 48;
          aCtx.fillStyle = "rgba(38, 25, 16, 0.21)";
          aCtx.fillRect(fx, fy, flen, 0.95);
          bCtx.fillStyle = "rgba(64, 64, 64, 0.42)";
          bCtx.fillRect(fx, fy, flen, 0.95);
          rCtx.fillStyle = "rgba(242, 242, 242, 0.45)";
          rCtx.fillRect(fx, fy, flen, 1.1);
        }

        aCtx.restore();
        bCtx.restore();
        rCtx.restore();
      }

      // Crisp dark staggered butt-joint seam
      aCtx.fillStyle = "#16100b";
      aCtx.fillRect(buttX - 2, y0, 4, ph);
      bCtx.fillStyle = "#181818";
      bCtx.fillRect(buttX - 2, y0, 4, ph);
      rCtx.fillStyle = "#f4f4f4";
      rCtx.fillRect(buttX - 2, y0, 4, ph);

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
          aCtx.fillStyle = "rgba(28, 18, 12, 0.58)";
          aCtx.beginPath();
          aCtx.arc(sx, sy, 4.2, 0, Math.PI * 2);
          aCtx.fill();

          // Aged brass / weathered bronze screw head
          aCtx.fillStyle = variant === "platform" ? "#9e814d" : "#59544e";
          aCtx.beginPath();
          aCtx.arc(sx, sy, 2.6, 0, Math.PI * 2);
          aCtx.fill();

          bCtx.fillStyle = "#424242";
          bCtx.beginPath();
          bCtx.arc(sx, sy, 3.2, 0, Math.PI * 2);
          bCtx.fill();

          rCtx.fillStyle = "#767676";
          rCtx.beginPath();
          rCtx.arc(sx, sy, 2.6, 0, Math.PI * 2);
          rCtx.fill();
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
// 3. Antique Hand-Knotted Heriz / Tabriz Persian Area Rug (1024 x 1024)
//    Deep oxblood crimson (#461015) field, midnight-indigo (#131b2d) stepped
//    medallion & corner spandrels, muted antique gold (#b9904c), sage-teal,
//    and warm unbleached wool ivory palmettes & multi-band guard borders,
//    subtle antique abrash dye variation, micro-knotted wool pile in albedo,
//    high-frequency bump, and wool-nap roughness maps
// ---------------------------------------------------------------------------
function createPersianRugTextures(): PBRSurfaceTextures {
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

  const rand = mulberry32(60719);

  if (aCtx && bCtx && rCtx) {
    const OXBLOOD_DEEP = "#380c10";
    const OXBLOOD_FIELD = "#461015";
    const OXBLOOD_LIGHT = "#5d1920";
    const INDIGO = "#131b2d";
    const INDIGO_MID = "#1b2740";
    const GOLD = "#b9904c";
    const GOLD_SOFT = "#9c783d";
    const SAGE_TEAL = "#3f635e";
    const SAGE_LIGHT = "#557c74";
    const IVORY = "#dfd2b8";

    // Base bump & wool-nap roughness (matte hand-knotted wool ~0.88..0.95)
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    rCtx.fillStyle = "#e4e4e4";
    rCtx.fillRect(0, 0, w, h);

    const drawPalmette = (
      cx: number,
      cy: number,
      r: number,
      angle: number,
      outerCol: string,
      innerCol: string,
      coreCol: string,
      outlineCol: string,
    ): void => {
      aCtx.save();
      aCtx.translate(cx, cy);
      aCtx.rotate(angle);

      // 5-lobed antique Shah Abbasi palmette crown
      const lobes: ReadonlyArray<readonly [number, number, number, number]> = [
        [0, -r * 0.58, r * 0.34, r * 0.52],
        [-r * 0.44, -r * 0.22, r * 0.28, r * 0.42],
        [r * 0.44, -r * 0.22, r * 0.28, r * 0.42],
        [-r * 0.34, r * 0.28, r * 0.24, r * 0.34],
        [r * 0.34, r * 0.28, r * 0.24, r * 0.34],
      ];
      aCtx.fillStyle = outerCol;
      aCtx.strokeStyle = outlineCol;
      aCtx.lineWidth = 1.25;
      for (const [lx, ly, rx, ry] of lobes) {
        aCtx.beginPath();
        aCtx.ellipse(lx, ly, rx, ry, lx * 0.025, 0, Math.PI * 2);
        aCtx.fill();
        aCtx.stroke();
      }
      aCtx.fillStyle = innerCol;
      aCtx.beginPath();
      aCtx.ellipse(0, -r * 0.06, r * 0.36, r * 0.46, 0, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.stroke();

      aCtx.fillStyle = coreCol;
      aCtx.beginPath();
      aCtx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();

      // Slightly tighter silk-wool sheen on palmette accents
      rCtx.save();
      rCtx.translate(cx, cy);
      rCtx.fillStyle = "rgba(202, 202, 202, 0.45)";
      rCtx.beginPath();
      rCtx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      rCtx.fill();
      rCtx.restore();
    };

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
        aCtx.lineWidth = 1.15;
        aCtx.beginPath();
        aCtx.ellipse(r * 0.56, 0, r * 0.44, r * 0.21, 0, 0, Math.PI * 2);
        aCtx.fill();
        aCtx.stroke();
        aCtx.restore();
      }
      aCtx.fillStyle = coreCol;
      aCtx.beginPath();
      aCtx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
      aCtx.fill();
      aCtx.restore();
    };

    const drawSteppedHerizMedallion = (
      cx: number,
      cy: number,
      rx: number,
      ry: number,
      fill: string,
      stroke: string,
      strokeW: number,
      stepsPerQuad = 7,
    ): void => {
      const tracePath = (ctx: CanvasRenderingContext2D): void => {
        ctx.beginPath();
        const total = stepsPerQuad * 4;
        for (let i = 0; i <= total; i++) {
          const t = (i / total) * Math.PI * 2;
          const c = Math.cos(t);
          const s = Math.sin(t);
          // Stepped Heriz diamond geometry with subtle hand-knotted serrations
          const serration = 1.0 + 0.055 * Math.cos(t * stepsPerQuad * 4);
          const px =
            cx + Math.sign(c) * Math.pow(Math.abs(c), 1.42) * rx * serration;
          const py =
            cy + Math.sign(s) * Math.pow(Math.abs(s), 1.42) * ry * serration;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
      };

      tracePath(aCtx);
      aCtx.fillStyle = fill;
      aCtx.fill();
      aCtx.strokeStyle = stroke;
      aCtx.lineWidth = strokeW;
      aCtx.stroke();

      // Subtle carved/sheared pile edge groove in bump map
      tracePath(bCtx);
      bCtx.strokeStyle = "rgba(88, 88, 88, 0.48)";
      bCtx.lineWidth = strokeW + 1.5;
      bCtx.stroke();
    };

    // 1. Deep oxblood crimson base field (#461015)
    aCtx.fillStyle = OXBLOOD_FIELD;
    aCtx.fillRect(0, 0, w, h);

    // 2. Multi-band Heritage Guard & Main Floral Borders
    const bOuter = 16;
    const bGuard1 = 42;
    const bMain = 128;
    const bGuard2 = 152;
    const fieldPad = 166;

    // Outer midnight-indigo selvage
    aCtx.strokeStyle = INDIGO;
    aCtx.lineWidth = bOuter * 2;
    aCtx.strokeRect(bOuter, bOuter, w - bOuter * 2, h - bOuter * 2);

    // Outer muted antique gold guard band
    const g1Mid = (bOuter + bGuard1) * 0.5 + 4;
    aCtx.strokeStyle = GOLD_SOFT;
    aCtx.lineWidth = bGuard1 - bOuter;
    aCtx.strokeRect(g1Mid, g1Mid, w - g1Mid * 2, h - g1Mid * 2);

    // Subtle reciprocal zig-zag along outer gold guard
    aCtx.strokeStyle = OXBLOOD_DEEP;
    aCtx.lineWidth = 2.0;
    const drawGuardZigZag = (inset: number): void => {
      const step = 18;
      aCtx.beginPath();
      for (let x = inset; x <= w - inset; x += step) {
        aCtx.moveTo(x, inset - 5);
        aCtx.lineTo(x + step * 0.5, inset + 5);
        aCtx.lineTo(x + step, inset - 5);
        aCtx.moveTo(x, h - inset + 5);
        aCtx.lineTo(x + step * 0.5, h - inset - 5);
        aCtx.lineTo(x + step, h - inset + 5);
      }
      for (let y = inset; y <= h - inset; y += step) {
        aCtx.moveTo(inset - 5, y);
        aCtx.lineTo(inset + 5, y + step * 0.5);
        aCtx.lineTo(inset - 5, y + step);
        aCtx.moveTo(w - inset + 5, y);
        aCtx.lineTo(w - inset - 5, y + step * 0.5);
        aCtx.lineTo(w - inset + 5, y + step);
      }
      aCtx.stroke();
    };
    drawGuardZigZag(g1Mid);

    // Wide midnight-indigo main border
    const mainMid = (bGuard1 + bMain) * 0.5;
    const mainThick = bMain - bGuard1;
    aCtx.strokeStyle = INDIGO;
    aCtx.lineWidth = mainThick;
    aCtx.strokeRect(mainMid, mainMid, w - mainMid * 2, h - mainMid * 2);

    // Unbleached wool ivory framing pinstripes
    for (const inset of [bGuard1, bMain]) {
      aCtx.strokeStyle = IVORY;
      aCtx.lineWidth = 3.2;
      aCtx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);

      bCtx.strokeStyle = "rgba(104, 104, 104, 0.42)";
      bCtx.lineWidth = 4.0;
      bCtx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);
    }

    // Inner antique gold floral guard band
    const g2Mid = (bMain + bGuard2) * 0.5;
    aCtx.strokeStyle = GOLD_SOFT;
    aCtx.lineWidth = bGuard2 - bMain;
    aCtx.strokeRect(g2Mid, g2Mid, w - g2Mid * 2, h - g2Mid * 2);

    // Inner indigo & gold field framing lines
    aCtx.strokeStyle = INDIGO;
    aCtx.lineWidth = 6.5;
    aCtx.strokeRect(
      fieldPad - 8,
      fieldPad - 8,
      w - (fieldPad - 8) * 2,
      h - (fieldPad - 8) * 2,
    );

    aCtx.strokeStyle = GOLD;
    aCtx.lineWidth = 2.4;
    aCtx.strokeRect(fieldPad, fieldPad, w - fieldPad * 2, h - fieldPad * 2);

    // Main border scrolling vine + alternating Shah Abbasi palmettes & rosettes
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
      const dirAngle = Math.atan2(dy, dx);

      // Twin interlacing scrolling gold & sage-teal vines
      for (const [phaseShift, col, lw] of [
        [0, GOLD, 2.4],
        [Math.PI, SAGE_LIGHT, 1.8],
      ] as const) {
        aCtx.strokeStyle = col;
        aCtx.lineWidth = lw;
        aCtx.beginPath();
        for (let i = 0; i <= count * 6; i++) {
          const t = i / (count * 6);
          const wave = Math.sin(t * count * Math.PI * 2 + phaseShift) * 18;
          const px = x1 + (x2 - x1) * t + nx * wave;
          const py = y1 + (y2 - y1) * t + ny * wave;
          if (i === 0) aCtx.moveTo(px, py);
          else aCtx.lineTo(px, py);
        }
        aCtx.stroke();
      }

      for (let i = 0; i <= count; i++) {
        const px = x1 + dx * i;
        const py = y1 + dy * i;
        if (i % 2 === 0) {
          drawPalmette(
            px,
            py,
            23,
            dirAngle + Math.PI * 0.5,
            OXBLOOD_LIGHT,
            SAGE_TEAL,
            IVORY,
            GOLD,
          );
        } else {
          drawRosette(px, py, 16, SAGE_TEAL, IVORY, GOLD);
        }
      }
    };

    drawBorderTrack(mainMid, mainMid, w - mainMid, mainMid, 12);
    drawBorderTrack(mainMid, h - mainMid, w - mainMid, h - mainMid, 12);
    drawBorderTrack(mainMid, mainMid, mainMid, h - mainMid, 12);
    drawBorderTrack(w - mainMid, mainMid, w - mainMid, h - mainMid, 12);

    // Inner gold guard diamond-rosette beads
    const beadStep = 22;
    for (let pos = bMain + 14; pos <= w - bMain - 14; pos += beadStep) {
      for (const [bx, by] of [
        [pos, g2Mid],
        [pos, h - g2Mid],
        [g2Mid, pos],
        [w - g2Mid, pos],
      ] as const) {
        aCtx.fillStyle = OXBLOOD_DEEP;
        aCtx.beginPath();
        aCtx.moveTo(bx, by - 5.5);
        aCtx.lineTo(bx + 5.5, by);
        aCtx.lineTo(bx, by + 5.5);
        aCtx.lineTo(bx - 5.5, by);
        aCtx.closePath();
        aCtx.fill();

        aCtx.fillStyle = IVORY;
        aCtx.fillRect(bx - 1.5, by - 1.5, 3, 3);
      }
    }

    // 3. Inner oxblood field: Herati diamond vine lattice, stepped corner spandrels & central medallion
    aCtx.save();
    aCtx.beginPath();
    aCtx.rect(fieldPad, fieldPad, w - fieldPad * 2, h - fieldPad * 2);
    aCtx.clip();

    // Subtle vine trellis & Herati floral lattice
    aCtx.strokeStyle = "rgba(185, 144, 76, 0.36)";
    aCtx.lineWidth = 1.9;
    const latStep = 82;
    for (let gx = fieldPad; gx <= w - fieldPad + latStep; gx += latStep) {
      for (let gy = fieldPad; gy <= h - fieldPad + latStep; gy += latStep) {
        aCtx.beginPath();
        aCtx.moveTo(gx, gy - latStep * 0.5);
        aCtx.lineTo(gx + latStep * 0.5, gy);
        aCtx.lineTo(gx, gy + latStep * 0.5);
        aCtx.lineTo(gx - latStep * 0.5, gy);
        aCtx.closePath();
        aCtx.stroke();

        // Delicate curved Herati leaf tendrils flanking each diamond
        aCtx.strokeStyle = "rgba(85, 124, 116, 0.42)";
        aCtx.lineWidth = 1.6;
        aCtx.beginPath();
        aCtx.arc(gx, gy, latStep * 0.24, 0.2, 1.35);
        aCtx.stroke();
        aCtx.beginPath();
        aCtx.arc(gx, gy, latStep * 0.24, Math.PI + 0.2, Math.PI + 1.35);
        aCtx.stroke();
        aCtx.strokeStyle = "rgba(185, 144, 76, 0.36)";
        aCtx.lineWidth = 1.9;

        drawRosette(gx, gy, 11, SAGE_TEAL, GOLD, INDIGO_MID);
        drawRosette(
          gx + latStep * 0.5,
          gy + latStep * 0.5,
          8.5,
          GOLD_SOFT,
          IVORY,
          OXBLOOD_DEEP,
        );
      }
    }

    // Midnight-indigo stepped corner spandrels
    const spandrelR = 172;
    const corners: ReadonlyArray<readonly [number, number]> = [
      [fieldPad, fieldPad],
      [w - fieldPad, fieldPad],
      [fieldPad, h - fieldPad],
      [w - fieldPad, h - fieldPad],
    ];
    for (const [cx, cy] of corners) {
      drawSteppedHerizMedallion(cx, cy, spandrelR, spandrelR, INDIGO, IVORY, 4.2, 6);
      drawSteppedHerizMedallion(
        cx,
        cy,
        spandrelR * 0.84,
        spandrelR * 0.84,
        INDIGO_MID,
        GOLD,
        2.6,
        6,
      );
      const ox = cx < w * 0.5 ? 58 : -58;
      const oy = cy < h * 0.5 ? 58 : -58;
      drawPalmette(
        cx + ox,
        cy + oy,
        24,
        Math.atan2(oy, ox) + Math.PI * 0.5,
        OXBLOOD_LIGHT,
        SAGE_TEAL,
        IVORY,
        GOLD,
      );
    }

    const cx = w * 0.5;
    const cy = h * 0.5;

    // Twin axial pendants extending from the central Heriz medallion
    for (const dir of [-1, 1]) {
      const px = cx + dir * 244;
      aCtx.strokeStyle = GOLD;
      aCtx.lineWidth = 3.8;
      aCtx.beginPath();
      aCtx.moveTo(cx + dir * 172, cy);
      aCtx.lineTo(px, cy);
      aCtx.stroke();

      drawSteppedHerizMedallion(px, cy, 52, 36, INDIGO, IVORY, 3.2, 4);
      drawSteppedHerizMedallion(px, cy, 38, 25, SAGE_TEAL, GOLD, 2.0, 4);
      drawRosette(px, cy, 14, OXBLOOD_LIGHT, IVORY, GOLD);
    }

    // Central stepped midnight-indigo Heriz / Tabriz medallion
    drawSteppedHerizMedallion(cx, cy, 214, 184, INDIGO, IVORY, 4.8, 8);
    drawSteppedHerizMedallion(cx, cy, 198, 168, INDIGO, GOLD, 3.2, 8);
    drawSteppedHerizMedallion(cx, cy, 142, 120, OXBLOOD_DEEP, GOLD, 3.2, 8);
    drawSteppedHerizMedallion(cx, cy, 92, 78, INDIGO_MID, IVORY, 2.6, 6);
    drawSteppedHerizMedallion(cx, cy, 56, 48, SAGE_TEAL, GOLD, 2.0, 6);

    // Radiating palmettes & rosettes inside the central medallion
    for (let i = 0; i < 8; i++) {
      const ang = (i * Math.PI) / 4;
      const rx = cx + Math.cos(ang) * 150;
      const ry = cy + Math.sin(ang) * 128;
      if (i % 2 === 0) {
        drawPalmette(rx, ry, 21, ang + Math.PI * 0.5, SAGE_TEAL, GOLD_SOFT, IVORY, INDIGO);
      } else {
        drawRosette(rx, ry, 16, GOLD_SOFT, IVORY, INDIGO);
      }
    }
    drawRosette(cx, cy, 38, GOLD, IVORY, OXBLOOD_DEEP);
    drawRosette(cx, cy, 16, OXBLOOD_FIELD, GOLD, IVORY);

    aCtx.restore();

    // 4. Subtle antique abrash dye variation (soft horizontal yarn-batch bands)
    let abY = 0;
    while (abY < h) {
      const bandH = 14 + Math.floor(rand() * 34);
      const shift = rand() - 0.5;
      aCtx.fillStyle =
        shift > 0
          ? `rgba(210, 178, 142, ${(shift * 0.13).toFixed(3)})`
          : `rgba(18, 8, 12, ${(-shift * 0.17).toFixed(3)})`;
      aCtx.fillRect(0, abY, w, bandH);

      // Matching subtle yarn-batch wool sheen variation
      const rShift = shift > 0 ? "rgba(208, 208, 208, 0.16)" : "rgba(246, 246, 246, 0.16)";
      rCtx.fillStyle = rShift;
      rCtx.fillRect(0, abY, w, bandH);
      abY += bandH;
    }

    // 5. Crisp micro-knotted wool pile texture (weft & warp knot grid in albedo, bump & roughness)
    for (let y = 0; y < h; y += 2) {
      const isEven = (y & 2) === 0;
      const shade = Math.round((rand() - 0.5) * 16);
      aCtx.fillStyle =
        shade > 0
          ? `rgba(236, 224, 200, ${(0.02 + shade / 260).toFixed(3)})`
          : `rgba(16, 8, 10, ${(0.03 + -shade / 170).toFixed(3)})`;
      aCtx.fillRect(0, y, w, 1.1);

      // Horizontal weft ridge in bump map
      const bv = isEven ? 156 : 102;
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.68)`;
      bCtx.fillRect(0, y, w, 1.1);

      // Alternating weft wool-nap roughness contrast
      const rv = isEven ? 214 : 244;
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.34)`;
      rCtx.fillRect(0, y, w, 1.1);
    }

    for (let x = 0; x < w; x += 3) {
      const isEven = (x % 6) === 0;
      aCtx.fillStyle = isEven
        ? "rgba(232, 218, 194, 0.04)"
        : "rgba(18, 10, 12, 0.06)";
      aCtx.fillRect(x, 0, 1.1, h);

      // Vertical warp knot ridge in bump map
      const bv = isEven ? 152 : 104;
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.52)`;
      bCtx.fillRect(x, 0, 1.1, h);

      const rv = isEven ? 216 : 242;
      rCtx.fillStyle = `rgba(${rv},${rv},${rv},0.26)`;
      rCtx.fillRect(x, 0, 1.1, h);
    }

    // Individual hand-knotted wool tuft micro-speckles across albedo, bump & roughness
    for (let i = 0; i < 20000; i++) {
      const kx = Math.floor(rand() * (w / 2)) * 2;
      const ky = Math.floor(rand() * (h / 2)) * 2;
      const bright = rand() > 0.48;
      aCtx.fillStyle = bright
        ? "rgba(236, 222, 198, 0.09)"
        : "rgba(14, 8, 10, 0.13)";
      aCtx.fillRect(kx, ky, 2, 2);

      bCtx.fillStyle = bright
        ? "rgba(222, 222, 222, 0.34)"
        : "rgba(52, 52, 52, 0.34)";
      bCtx.fillRect(kx, ky, 2, 2);

      rCtx.fillStyle = bright
        ? "rgba(198, 198, 198, 0.28)"
        : "rgba(248, 248, 248, 0.28)";
      rCtx.fillRect(kx, ky, 2, 2);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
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
      bumpScale: 0.062,
      roughnessMap: platformPlankTex.roughnessMap,
      roughness: 0.95,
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
      bumpScale: 0.066,
      roughnessMap: dockPlankTex.roughnessMap,
      roughness: 0.98,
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

  const darkIronMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x262523,
      roughness: 0.56,
      metalness: 0.72,
    }),
  );

  const hempRopeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb59b72,
      roughness: 0.94,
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
    trackTex(rugTex.roughnessMap);

    const rugMat = trackMat(
      new THREE.MeshStandardMaterial({
        map: rugTex.map,
        bumpMap: rugTex.bumpMap,
        bumpScale: 0.042,
        roughnessMap: rugTex.roughnessMap,
        roughness: 1.0,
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
  //    iron cleats, coiled hemp rope & moored wooden skiff
  // =========================================================================
  let boatGroup: THREE.Group | null = null;
  let dockLanternBulbMat: THREE.MeshBasicMaterial | null = null;
  let dockLanternHaloUniform: { value: number } | null = null;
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

    // Weathered Brass Marine Post Lantern on outer cove dock bollard (-85.2, DOCK_Y + 2.75, DOCK_Z_MAX + 0.45)
    {
      const lanternGroup = new THREE.Group();
      lanternGroup.name = "CoveDockBrassLantern";
      lanternGroup.position.set(-85.2, DOCK_Y + 2.74, DOCK_Z_MAX + 0.45);
      dockGroup.add(lanternGroup);

      const brassCageMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x6e5631,
          roughness: 0.42,
          metalness: 0.72,
        }),
      );
      const bulbMat = trackMat(
        new THREE.MeshBasicMaterial({
          color: new THREE.Color(0x282018),
          toneMapped: false,
        }),
      );
      dockLanternBulbMat = bulbMat;

      const baseFlangeGeo = trackGeo(new THREE.CylinderGeometry(0.36, 0.44, 0.18, 12));
      const baseFlange = new THREE.Mesh(baseFlangeGeo, brassCageMat);
      lanternGroup.add(baseFlange);

      const glassGlobeGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.24, 0.68, 12));
      const glassGlobe = new THREE.Mesh(glassGlobeGeo, bulbMat);
      glassGlobe.position.y = 0.42;
      lanternGroup.add(glassGlobe);

      const hoodGeo = trackGeo(new THREE.ConeGeometry(0.46, 0.34, 12));
      const hood = new THREE.Mesh(hoodGeo, brassCageMat);
      hood.position.y = 0.9;
      lanternGroup.add(hood);

      // Additive warm marine-mist halo + timber-deck amber spill pool (avoids adding a 2nd
      // scene-wide PointLight in Stage 3 that would recompile every PBR shader in Three.js!)
      const haloIntensity = { value: 0.0 };
      dockLanternHaloUniform = haloIntensity;
      const haloMat = trackMat(
        new THREE.ShaderMaterial({
          uniforms: { uGlow: haloIntensity },
          vertexShader: /* glsl */ `
            varying vec2 vUv;
            void main() {
              vUv = uv * 2.0 - 1.0;
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: /* glsl */ `
            uniform float uGlow;
            varying vec2 vUv;
            void main() {
              if (uGlow <= 0.005) discard;
              float r = length(vUv);
              float falloff = exp(-r * r * 3.8) * (1.0 - smoothstep(0.15, 1.0, r));
              gl_FragColor = vec4(vec3(1.0, 0.64, 0.28) * uGlow * falloff, falloff * uGlow);
            }
          `,
          transparent: true,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        }),
      );
      const deckPoolGeo = trackGeo(new THREE.PlaneGeometry(9.0, 9.0));
      deckPoolGeo.rotateX(-Math.PI / 2);
      const deckPool = new THREE.Mesh(deckPoolGeo, haloMat);
      deckPool.position.set(1.6, -2.71, -1.8);
      lanternGroup.add(deckPool);
    }
  }

  // Freeze matrices on all static meshes & groups (everything except the bobbing skiff)
  const isSkiffOrDescendant = (obj: THREE.Object3D): boolean => {
    if (!boatGroup) return false;
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur === boatGroup) return true;
      cur = cur.parent;
    }
    return false;
  };

  group.updateMatrixWorld(true);
  group.traverse((obj) => {
    if (obj === group || isSkiffOrDescendant(obj)) return;
    obj.matrixAutoUpdate = false;
    obj.updateMatrix();
  });

  return {
    group,
    update(elapsedSec: number, seascape?: SeascapeState): void {
      // Tide-, swell-, and wind-coupled motion on the moored wooden skiff + cove dock lantern
      const tideShift = seascape ? seascape.tideOffsetUnits : 0;
      const turb = seascape ? seascape.waterTurbulence : 0.6;
      const windYaw = seascape ? Math.sin(seascape.windAzimuthRad) * 0.045 : 0;
      if (boatGroup) {
        const bobScale = 0.55 + 0.85 * turb;
        boatGroup.position.y =
          boatBaseY +
          tideShift +
          (Math.sin(elapsedSec * 0.85) * 0.11 +
            Math.sin(elapsedSec * 1.42 + 0.8) * 0.035) *
            bobScale;
        boatGroup.rotation.z =
          Math.sin(elapsedSec * 0.72 + 0.5) * 0.022 * bobScale;
        boatGroup.rotation.x =
          Math.sin(elapsedSec * 0.58 + 1.4) * 0.015 * bobScale;
        boatGroup.rotation.y =
          boatBaseYaw + windYaw + Math.sin(elapsedSec * 0.32) * 0.018 * bobScale;
      }

      const beacon = seascape ? seascape.beaconIntensity : 0;
      if (dockLanternBulbMat) {
        const flicker = 0.96 + 0.04 * Math.sin(elapsedSec * 6.3);
        const b = beacon * flicker;
        dockLanternBulbMat.color.setRGB(
          0.16 + b * 2.6,
          0.13 + b * 1.48,
          0.10 + b * 0.58,
        );
      }
      if (dockLanternHaloUniform) {
        dockLanternHaloUniform.value = beacon * 0.65;
      }
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
