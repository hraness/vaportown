import * as THREE from "three";

export interface DappledStudioEnvironment {
  readonly group: THREE.Group;
  readonly update: (elapsedSec: number) => void;
  readonly dispose: () => void;
}

// ===========================================================================
// Spacious California Mid-Century Modern (Sea Ranch / Eichler) Room Geometry
// ===========================================================================
const FLOOR_Y = -2.35;
const CEILING_Y = 5.2;
const ROOM_HEIGHT = CEILING_Y - FLOOR_Y; // 7.55

const BACK_WALL_Z = -4.2;
const LEFT_WALL_X = -6.8;
const RIGHT_WALL_X = 5.8;
const WALL_THICKNESS = 0.28;
const ROOM_FRONT_Z = 9.8;

// Expansive Floor-to-Ceiling MCM Picture Window in the right wall (x = +5.8)
const WIN_Z_MIN = -3.6;
const WIN_Z_MAX = 3.6;
const WIN_Y_MIN = -1.6;
const WIN_Y_MAX = 4.6;
const WIN_Z_CENTER = (WIN_Z_MIN + WIN_Z_MAX) * 0.5; // 0.0
const WIN_Y_CENTER = (WIN_Y_MIN + WIN_Y_MAX) * 0.5; // 1.5
const WIN_WIDTH = WIN_Z_MAX - WIN_Z_MIN; // 7.2
const WIN_HEIGHT = WIN_Y_MAX - WIN_Y_MIN; // 6.2
const TRANSOM_Y = 3.35;
const MULLION_Z_1 = -1.2;
const MULLION_Z_2 = 1.2;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface PBRWoodTextures {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
}

// ---------------------------------------------------------------------------
// 1. Vertical Redwood / Dark Walnut Tongue-and-Groove Wall Slat Paneling
// ---------------------------------------------------------------------------
function createVerticalSlatWallTextures(): PBRWoodTextures {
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

  const rand = mulberry32(314159);

  if (aCtx && bCtx && rCtx) {
    aCtx.fillStyle = "#482b1b";
    aCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = "#888888";
    bCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = "#a8a8a8";
    rCtx.fillRect(0, 0, w, h);

    const plankCount = 16;
    const plankW = w / plankCount;

    for (let p = 0; p < plankCount; p++) {
      const x0 = Math.round(p * plankW);
      const pw = Math.round((p + 1) * plankW) - x0;

      // Rich redwood/walnut plank tonal variation (#3d2417 .. #5a3622)
      const tone = (rand() - 0.5) * 26;
      const baseR = Math.round(76 + tone);
      const baseG = Math.round(45 + tone * 0.62);
      const baseB = Math.round(28 + tone * 0.42);

      // Subtle horizontal plank gradient for beveled tongue-and-groove edge lighting
      const plankGrad = aCtx.createLinearGradient(x0, 0, x0 + pw, 0);
      plankGrad.addColorStop(
        0.0,
        `rgb(${Math.max(18, baseR - 22)}, ${Math.max(10, baseG - 15)}, ${Math.max(6, baseB - 10)})`,
      );
      plankGrad.addColorStop(0.08, `rgb(${baseR + 4}, ${baseG + 2}, ${baseB + 1})`);
      plankGrad.addColorStop(0.5, `rgb(${baseR}, ${baseG}, ${baseB})`);
      plankGrad.addColorStop(0.92, `rgb(${baseR - 5}, ${baseG - 3}, ${baseB - 2})`);
      plankGrad.addColorStop(
        1.0,
        `rgb(${Math.max(16, baseR - 26)}, ${Math.max(9, baseG - 17)}, ${Math.max(5, baseB - 11)})`,
      );
      aCtx.fillStyle = plankGrad;
      aCtx.fillRect(x0, 0, pw, h);

      // Slight roughness variation per plank
      const plankRough = Math.round(156 + (rand() - 0.5) * 32);
      rCtx.fillStyle = `rgb(${plankRough},${plankRough},${plankRough})`;
      rCtx.fillRect(x0, 0, pw, h);

      // Vertical fine wood grain fibers & cathedral streaks
      const phase = rand() * Math.PI * 2;
      const freq = 0.012 + rand() * 0.014;
      for (let i = 0; i < 42; i++) {
        const lx = x0 + 3 + rand() * (pw - 6);
        const dark = rand() > 0.32;
        aCtx.strokeStyle = dark
          ? `rgba(34, 18, 10, ${(0.09 + rand() * 0.16).toFixed(3)})`
          : `rgba(128, 82, 49, ${(0.07 + rand() * 0.11).toFixed(3)})`;
        aCtx.lineWidth = 0.8 + rand() * 2.2;
        aCtx.beginPath();
        aCtx.moveTo(lx, 0);
        for (let y = 0; y <= h; y += 64) {
          const drift = Math.sin(y * freq + phase + i * 0.35) * 2.4;
          aCtx.lineTo(Math.max(x0 + 2, Math.min(x0 + pw - 2, lx + drift)), y);
        }
        aCtx.stroke();

        bCtx.strokeStyle = dark
          ? "rgba(110, 110, 110, 0.28)"
          : "rgba(154, 154, 154, 0.22)";
        bCtx.lineWidth = 1.0;
        bCtx.beginPath();
        bCtx.moveTo(lx, 0);
        bCtx.lineTo(lx, h);
        bCtx.stroke();
      }

      // Subtle wood knot on occasional planks
      if (rand() < 0.28) {
        const kx = x0 + pw * (0.28 + rand() * 0.44);
        const ky = 80 + rand() * (h - 160);
        const krx = 4 + rand() * 5;
        const kry = 12 + rand() * 18;
        aCtx.save();
        aCtx.translate(kx, ky);
        aCtx.scale(1, kry / krx);
        const kGrad = aCtx.createRadialGradient(0, 0, 1, 0, 0, krx);
        kGrad.addColorStop(0, "rgba(26, 13, 7, 0.55)");
        kGrad.addColorStop(0.6, "rgba(44, 24, 14, 0.25)");
        kGrad.addColorStop(1, "rgba(68, 40, 24, 0)");
        aCtx.fillStyle = kGrad;
        aCtx.beginPath();
        aCtx.arc(0, 0, krx, 0, Math.PI * 2);
        aCtx.fill();
        aCtx.restore();
      }

      // Crisp recessed tongue-and-groove vertical shadow groove
      aCtx.fillStyle = "rgba(16, 8, 4, 0.88)";
      aCtx.fillRect(x0, 0, 3, h);
      aCtx.fillStyle = "rgba(145, 94, 58, 0.16)";
      aCtx.fillRect(x0 + 3, 0, 2, h);

      bCtx.fillStyle = "#1a1a1a";
      bCtx.fillRect(x0, 0, 3, h);
      bCtx.fillStyle = "#c8c8c8";
      bCtx.fillRect(x0 + 3, 0, 2, h);

      rCtx.fillStyle = "#f2f2f2";
      rCtx.fillRect(x0, 0, 3, h);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.4, 1.5);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.4, 1.5);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3.4, 1.5);
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

// ---------------------------------------------------------------------------
// 2. Wide Dark Oiled Hardwood Floorboards
// ---------------------------------------------------------------------------
function createHardwoodFloorTextures(): PBRWoodTextures {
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

  const rand = mulberry32(77123);

  if (aCtx && bCtx && rCtx) {
    aCtx.fillStyle = "#3a2417";
    aCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = "#848484";
    bCtx.fillRect(0, 0, w, h);
    rCtx.fillStyle = "#909090";
    rCtx.fillRect(0, 0, w, h);

    const rows = 10;
    const rowH = h / rows;

    for (let r = 0; r < rows; r++) {
      const y0 = Math.round(r * rowH);
      const rh = Math.round((r + 1) * rowH) - y0;
      const jointX = Math.round(((r * 347 + 190) % w));

      const drawBoard = (bx0: number, bw: number): void => {
        const tone = (rand() - 0.5) * 24;
        const rr = Math.round(62 + tone);
        const gg = Math.round(39 + tone * 0.65);
        const bb = Math.round(25 + tone * 0.45);
        aCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
        aCtx.fillRect(bx0, y0, bw, rh);

        const rough = Math.round(126 + (rand() - 0.5) * 34);
        rCtx.fillStyle = `rgb(${rough},${rough},${rough})`;
        rCtx.fillRect(bx0, y0, bw, rh);

        // Flowing horizontal hardwood grain
        for (let i = 0; i < 34; i++) {
          const gy = y0 + 4 + rand() * (rh - 8);
          const dark = rand() > 0.35;
          aCtx.strokeStyle = dark
            ? `rgba(26, 14, 8, ${(0.12 + rand() * 0.16).toFixed(3)})`
            : `rgba(112, 74, 44, ${(0.08 + rand() * 0.12).toFixed(3)})`;
          aCtx.lineWidth = 1.0 + rand() * 2.5;
          aCtx.beginPath();
          aCtx.moveTo(bx0, gy);
          for (let x = bx0; x <= bx0 + bw; x += 64) {
            const wave = Math.sin(x * 0.015 + i) * 2.2;
            aCtx.lineTo(x, Math.max(y0 + 2, Math.min(y0 + rh - 2, gy + wave)));
          }
          aCtx.stroke();
        }
      };

      drawBoard(0, jointX);
      drawBoard(jointX, w - jointX);

      // End-butt seam
      aCtx.fillStyle = "rgba(18, 10, 5, 0.72)";
      aCtx.fillRect(jointX, y0, 2, rh);
      bCtx.fillStyle = "#323232";
      bCtx.fillRect(jointX, y0, 2, rh);

      // Longitudinal board seam
      aCtx.fillStyle = "rgba(16, 9, 4, 0.82)";
      aCtx.fillRect(0, y0, w, 2.5);
      bCtx.fillStyle = "#242424";
      bCtx.fillRect(0, y0, w, 2.5);
      rCtx.fillStyle = "#dcdcdc";
      rCtx.fillRect(0, y0, w, 2.5);
    }
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(3.2, 3.2);
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3.2, 3.2);
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3.2, 3.2);
  roughnessMap.needsUpdate = true;

  return { map, bumpMap, roughnessMap };
}

// ---------------------------------------------------------------------------
// 3. Cozy Plush Mid-Century Woven Area Rug (Oatmeal, Terracotta, Ochre, Charcoal)
// ---------------------------------------------------------------------------
function createMCMWovenRugTextures(): {
  readonly map: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 768;
  const aCanvas = document.createElement("canvas");
  aCanvas.width = w;
  aCanvas.height = h;
  const aCtx = aCanvas.getContext("2d");

  const bCanvas = document.createElement("canvas");
  bCanvas.width = w;
  bCanvas.height = h;
  const bCtx = bCanvas.getContext("2d");

  const rand = mulberry32(50912);

  if (aCtx && bCtx) {
    // Warm oatmeal-cream hand-loomed wool base
    aCtx.fillStyle = "#dfd4c1";
    aCtx.fillRect(0, 0, w, h);
    bCtx.fillStyle = "#808080";
    bCtx.fillRect(0, 0, w, h);

    // Subtle mid-century architectural geometric blocks (burnt terracotta, warm ochre, charcoal-espresso)
    // Outer bound border inset
    const pad = 42;
    aCtx.strokeStyle = "#52463c";
    aCtx.lineWidth = 10;
    aCtx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

    // Inner muted geometric MCM bands & Bauhaus-inspired asymmetric fields
    aCtx.fillStyle = "rgba(176, 93, 58, 0.78)"; // burnt terracotta
    aCtx.fillRect(pad + 22, pad + 22, w * 0.24, h - (pad + 22) * 2);

    aCtx.fillStyle = "rgba(198, 148, 72, 0.62)"; // warm golden ochre
    aCtx.fillRect(w * 0.68, pad + 22, w * 0.24, h * 0.36);

    aCtx.fillStyle = "rgba(62, 54, 48, 0.56)"; // warm charcoal
    aCtx.fillRect(w * 0.68, h * 0.45, w * 0.24, h * 0.44);

    // Subtle crisp oatmeal geometric lines dividing the fields (Moroccan/MCM loom rhythm)
    aCtx.strokeStyle = "rgba(232, 222, 205, 0.85)";
    aCtx.lineWidth = 7;
    for (let x = pad + 80; x < w - pad - 40; x += 116) {
      aCtx.beginPath();
      aCtx.moveTo(x, pad + 18);
      aCtx.lineTo(x, h - pad - 18);
      aCtx.stroke();
    }
    for (let y = pad + 84; y < h - pad - 40; y += 112) {
      aCtx.beginPath();
      aCtx.moveTo(pad + 18, y);
      aCtx.lineTo(w - pad - 18, y);
      aCtx.stroke();
    }

    // Subtle charcoal diamond accents across the oatmeal center
    aCtx.strokeStyle = "rgba(68, 58, 50, 0.42)";
    aCtx.lineWidth = 4;
    for (let gx = w * 0.34; gx <= w * 0.62; gx += 116) {
      for (let gy = pad + 120; gy <= h - pad - 100; gy += 112) {
        aCtx.beginPath();
        aCtx.moveTo(gx, gy - 32);
        aCtx.lineTo(gx + 34, gy);
        aCtx.lineTo(gx, gy + 32);
        aCtx.lineTo(gx - 34, gy);
        aCtx.closePath();
        aCtx.stroke();
      }
    }

    // Tactile woven wool yarn loops & cross-weave texture over entire rug
    for (let y = 0; y < h; y += 4) {
      const shade = Math.round((rand() - 0.5) * 18);
      aCtx.fillStyle =
        shade > 0
          ? `rgba(252, 245, 232, ${(shade / 150).toFixed(3)})`
          : `rgba(52, 42, 34, ${(-shade / 130).toFixed(3)})`;
      aCtx.fillRect(0, y, w, 2);

      const bv = 128 + (y % 8 === 0 ? 28 : -24);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, w, 2);
    }

    for (let x = 0; x < w; x += 6) {
      const bv = 128 + (x % 12 === 0 ? 18 : -16);
      bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.48)`;
      bCtx.fillRect(x, 0, 2, h);
    }

    // Fine wool pile tufts for plushness
    for (let i = 0; i < 9000; i++) {
      const x = rand() * w;
      const y = rand() * h;
      const bright = rand() > 0.5;
      aCtx.fillStyle = bright
        ? "rgba(248, 240, 226, 0.14)"
        : "rgba(48, 38, 30, 0.14)";
      aCtx.fillRect(x, y, 2.2, 2.2);

      bCtx.fillStyle = bright
        ? "rgba(210, 210, 210, 0.28)"
        : "rgba(72, 72, 72, 0.28)";
      bCtx.fillRect(x, y, 2.4, 2.4);
    }

    // Bound woven edge trim
    aCtx.strokeStyle = "#c8b9a0";
    aCtx.lineWidth = 14;
    aCtx.strokeRect(7, 7, w - 14, h - 14);
  }

  const map = new THREE.CanvasTexture(aCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.needsUpdate = true;

  return { map, bumpMap };
}

// ---------------------------------------------------------------------------
// 4. Heavy Douglas-Fir / Walnut Timber Beam & Mullion Texture
// ---------------------------------------------------------------------------
function createDarkTimberTexture(): THREE.CanvasTexture {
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

// ---------------------------------------------------------------------------
// 5. Photorealistic 1024x1024 Procedural California Live Oak / Redwood Tree
//    Genuine recursive-branching dark bark + thousands of fine botanical leaf dabs
//    (deep forest shadow core, sunlit California sage midtones, golden-amber rim)
// ---------------------------------------------------------------------------
function createCaliforniaTreeTexture(
  seed: number,
  variant: "near" | "far",
): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = mulberry32(seed);

  if (ctx) {
    ctx.clearRect(0, 0, size, size);

    interface TwigTip {
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly depth: number;
    }
    const leafAnchors: TwigTip[] = [];

    // Recursive organic gnarled California live-oak / coastal redwood branching
    const drawBranch = (
      x: number,
      y: number,
      angle: number,
      length: number,
      thickness: number,
      depth: number,
    ): void => {
      const segs = 5;
      let cx = x;
      let cy = y;
      let curAng = angle;

      for (let s = 0; s < segs; s++) {
        const t0 = s / segs;
        const t1 = (s + 1) / segs;
        const segLen = length / segs;
        curAng += (rand() - 0.5) * (depth < 2 ? 0.14 : 0.24);
        const nx = cx + Math.cos(curAng) * segLen;
        const ny = cy + Math.sin(curAng) * segLen;
        const w0 = thickness * (1 - t0 * 0.28);

        // Dark shadowed bark core
        ctx.strokeStyle =
          variant === "near"
            ? depth < 2
              ? "#241913"
              : "#2d2018"
            : "#382c24";
        ctx.lineWidth = Math.max(1.2, w0);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(nx, ny);
        ctx.stroke();

        // Warm golden-afternoon bark rim highlight on upper-right sunward side
        if (w0 > 3.2) {
          ctx.strokeStyle =
            variant === "near"
              ? "rgba(116, 86, 58, 0.42)"
              : "rgba(138, 112, 86, 0.28)";
          ctx.lineWidth = Math.max(1.0, w0 * 0.28);
          ctx.beginPath();
          ctx.moveTo(cx + w0 * 0.24, cy - w0 * 0.14);
          ctx.lineTo(nx + w0 * 0.24, ny - w0 * 0.14);
          ctx.stroke();
        }

        // Record mid-branch foliage clusters on outer twigs
        if (depth >= 2 && s >= 2 && rand() < 0.55) {
          leafAnchors.push({
            x: nx,
            y: ny,
            radius: 30 + rand() * 44,
            depth,
          });
        }

        cx = nx;
        cy = ny;
      }

      if (depth >= 4 || length < 22) {
        leafAnchors.push({
          x: cx,
          y: cy,
          radius: 36 + rand() * 52,
          depth,
        });
        return;
      }

      const children = depth === 0 ? 3 : rand() < 0.65 ? 2 : 3;
      for (let c = 0; c < children; c++) {
        const spread =
          children === 2
            ? (c === 0 ? -1 : 1) * (0.34 + rand() * 0.28)
            : (c - 1) * (0.42 + rand() * 0.22);
        const childLen = length * (0.66 + rand() * 0.18);
        const childThick = thickness * (0.62 + rand() * 0.12);
        drawBranch(cx, cy, curAng + spread, childLen, childThick, depth + 1);
      }
    };

    // Paint 2 asymmetric California live-oak / coastal limbs framing the picture window
    // with natural sky gaps in the middle-right so golden sunlight pours into the studio
    if (variant === "near") {
      // Main picturesque gnarled oak rising from lower-left and arching across upper window
      drawBranch(size * 0.18, size * 1.04, -Math.PI * 0.44, 245, 30, 0);
      // Secondary graceful limb reaching in from upper-right edge
      drawBranch(size * 0.96, size * 0.58, -Math.PI * 0.78, 210, 20, 1);
    } else {
      // Distant softer redwood/oak grove across lower & upper-right backdrop
      drawBranch(size * 0.64, size * 1.05, -Math.PI * 0.52, 260, 24, 0);
      drawBranch(size * 0.32, size * 1.05, -Math.PI * 0.48, 220, 18, 1);
      drawBranch(size * 0.88, size * 1.04, -Math.PI * 0.54, 230, 18, 1);
    }

    // Helper: paint one fine pointed botanical leaf dab (NOT a circle or blob!)
    const paintLeafDab = (
      lx: number,
      ly: number,
      len: number,
      wid: number,
      ang: number,
      fillStyle: string,
    ): void => {
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(ang);
      ctx.fillStyle = fillStyle;
      ctx.beginPath();
      ctx.moveTo(-len * 0.5, 0);
      ctx.quadraticCurveTo(0, -wid, len * 0.52, 0);
      ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const shadowPalette =
      variant === "near"
        ? ["#182917", "#1f331c", "#263c21", "#20301b"]
        : ["#2e402a", "#374b32", "#3e5238"];

    const midPalette =
      variant === "near"
        ? ["#385229", "#466331", "#55713a", "#4e6935"]
        : ["#526844", "#627850", "#6e8359"];

    const sunlitPalette =
      variant === "near"
        ? ["#7f9446", "#9aa850", "#b8ba5c", "#d6ca72"]
        : ["#8fa064", "#aab372", "#c6c486"];

    // Pass 1: Deep forest pine/olive core shadow clusters around each twig tip
    for (const anchor of leafAnchors) {
      const count = variant === "near" ? 26 : 22;
      for (let i = 0; i < count; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.pow(rand(), 0.72) * anchor.radius * 1.05;
        const lx = anchor.x + Math.cos(a) * r;
        const ly = anchor.y + Math.sin(a) * r * 0.78 + 5;
        const len = 8 + rand() * 11;
        const wid = 3.2 + rand() * 3.8;
        const ang = a + (rand() - 0.5) * 1.1;
        const col = shadowPalette[Math.floor(rand() * shadowPalette.length)] ?? "#1f331c";
        paintLeafDab(lx, ly, len, wid, ang, col);
      }
    }

    // Pass 2: Warm sunlit California sage & olive midtone botanical clusters
    for (const anchor of leafAnchors) {
      const count = variant === "near" ? 30 : 24;
      for (let i = 0; i < count; i++) {
        const a = rand() * Math.PI * 2;
        const r = Math.pow(rand(), 0.65) * anchor.radius * 1.18;
        const lx = anchor.x + Math.cos(a) * r;
        const ly = anchor.y + Math.sin(a) * r * 0.8 - 2;
        const len = 7 + rand() * 10;
        const wid = 2.6 + rand() * 3.4;
        const ang = a + (rand() - 0.5) * 1.3;
        const col = midPalette[Math.floor(rand() * midPalette.length)] ?? "#466331";
        paintLeafDab(lx, ly, len, wid, ang, col);
      }
    }

    // Pass 3: Luminous translucent golden-amber backlit outer rim leaves
    for (const anchor of leafAnchors) {
      const count = variant === "near" ? 18 : 14;
      for (let i = 0; i < count; i++) {
        // Favor upper & sun-facing rim of each cluster for backlit realism
        const a = -Math.PI * 0.85 + rand() * Math.PI * 1.3;
        const r = (0.45 + rand() * 0.85) * anchor.radius;
        const lx = anchor.x + Math.cos(a) * r + 4;
        const ly = anchor.y + Math.sin(a) * r * 0.76 - 6;
        const len = 6 + rand() * 8.5;
        const wid = 2.2 + rand() * 2.8;
        const ang = a + (rand() - 0.5) * 1.0;
        const col = sunlitPalette[Math.floor(rand() * sunlitPalette.length)] ?? "#9aa850";
        ctx.globalAlpha = 0.78 + rand() * 0.22;
        paintLeafDab(lx, ly, len, wid, ang, col);
      }
    }
    ctx.globalAlpha = 1.0;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// ===========================================================================
// GLSL Shaders: Calm Dappled Sunlight + Golden-Hour California Sky + Tree Sway
// ===========================================================================

const GLSL_NOISE_AND_CANOPY = /* glsl */ `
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
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(13.7, 7.3);
    a *= 0.5;
  }
  return v;
}

float leafClusterLayer(vec2 uv, float scale, float time, float seed, float densityBias) {
  vec2 p = uv * scale;
  vec2 cell = floor(p);
  vec2 f = fract(p);

  float coverage = 0.0;

  for (int dy = -1; dy <= 1; dy++) {
    for (int dx = -1; dx <= 1; dx++) {
      vec2 nb = vec2(float(dx), float(dy));
      vec2 cid = cell + nb;
      vec2 rnd = hash22(cid + seed);
      float presence = hash12(cid * 1.37 + seed * 3.1);
      if (presence < densityBias) continue;

      // Very calm, barely-perceptible afternoon outdoor breeze
      float phase = rnd.x * 6.28318 + cid.x * 0.45 + cid.y * 0.3;
      vec2 sway = vec2(
        sin(time * 0.36 + phase) * 0.022,
        cos(time * 0.28 + phase * 1.1) * 0.014
      );

      vec2 center = nb + 0.18 + rnd * 0.64 + sway;
      vec2 d = f - center;

      float ang = (rnd.y - 0.5) * 3.14159 + sin(time * 0.42 + phase) * 0.03;
      float ca = cos(ang);
      float sa = sin(ang);
      vec2 rd = vec2(ca * d.x - sa * d.y, sa * d.x + ca * d.y);

      float leafLen = 0.36 + rnd.x * 0.22;
      float leafWid = 0.16 + rnd.y * 0.10;
      vec2 q = vec2(rd.x / leafLen, rd.y / (leafWid * (1.0 - 0.28 * abs(rd.x / leafLen))));
      float dist = length(q);
      float leaf = 1.0 - smoothstep(0.62, 1.05, dist);

      coverage = max(coverage, leaf);
    }
  }

  return coverage;
}

// Evaluates architectural picture window beam + organic California tree canopy dapples
float evaluateDappledSun(vec3 worldPos, vec3 sunDir, float time, float surfaceKind) {
  float sx = max(sunDir.x, 0.28);
  float tWin = (5.8 - worldPos.x) / sx;
  vec3 winHit = worldPos + sunDir * tWin;

  float penumbra = clamp(0.10 + max(tWin, 0.0) * 0.024, 0.09, 0.32);

  // Expansive picture window bounds: z in [-3.6, +3.6], y in [-1.6, +4.6]
  float inZ = smoothstep(-3.6 - penumbra, -3.6 + penumbra, winHit.z)
            * (1.0 - smoothstep(3.6 - penumbra, 3.6 + penumbra, winHit.z));
  float inY = smoothstep(-1.6 - penumbra, -1.6 + penumbra, winHit.y)
            * (1.0 - smoothstep(4.6 - penumbra, 4.6 + penumbra, winHit.y));
  float windowBeam = inZ * inY;

  // Architectural bronze/walnut mullions: z = -1.2, z = +1.2, clerestory transom y = 3.35
  float mullionPen = penumbra * 0.65;
  float vMul1 = smoothstep(0.04, 0.04 + mullionPen, abs(winHit.z + 1.2));
  float vMul2 = smoothstep(0.04, 0.04 + mullionPen, abs(winHit.z - 1.2));
  float hMul  = smoothstep(0.038, 0.038 + mullionPen, abs(winHit.y - 3.35));
  float mullions = mix(0.46, 1.0, vMul1 * vMul2 * hMul);

  // Project onto 2 outdoor canopy planes (x = 7.4 and x = 9.6)
  vec3 hitNear = worldPos + sunDir * ((7.4 - worldPos.x) / sx);
  vec3 hitFar  = worldPos + sunDir * ((9.6 - worldPos.x) / sx);

  vec2 warp = vec2(
    fbm(hitNear.zy * 0.55 + vec2(time * 0.016, 0.0)),
    fbm(hitNear.zy * 0.55 + vec2(5.2, time * 0.012))
  ) - 0.5;

  float branchNoise = fbm(hitNear.zy * 0.62 + warp * 0.45 + vec2(1.4, -0.8));
  float branches = smoothstep(0.58, 0.76, branchNoise) * 0.56;

  float leavesNear = leafClusterLayer(hitNear.zy + warp * 0.14, 1.35, time, 1.3, 0.42);
  float leavesFar  = leafClusterLayer(hitFar.zy  + warp * 0.20, 0.92, time * 0.75, 11.7, 0.46);

  float canopyDensity = clamp(
    leavesNear * 0.64 + leavesFar * 0.44 + branches * 0.45,
    0.0,
    1.0
  );

  if (surfaceKind < 0.5) {
    // Desk surface: bright sunlit clearing over water glass & caustics (2.02, 0, 0.48)
    vec2 glassDelta = (worldPos.xz - vec2(1.96, 0.44)) / vec2(1.45, 1.15);
    float glassClear = 1.0 - smoothstep(0.42, 1.32, length(glassDelta));
    canopyDensity *= (1.0 - glassClear * 0.88);

    // Gentle sunlit clarity across center desk
    vec2 heroDelta = (worldPos.xz - vec2(0.1, 0.1)) / vec2(2.7, 1.8);
    float heroSoft = 1.0 - smoothstep(0.55, 1.4, length(heroDelta));
    canopyDensity *= (1.0 - heroSoft * 0.28);
  } else {
    // Dark wood back wall: poetic golden afternoon canopy dapples sweeping across the slats
    float wallBias = smoothstep(-0.5, 3.8, worldPos.y);
    canopyDensity = clamp(canopyDensity * (0.82 + wallBias * 0.25), 0.0, 1.0);
  }

  float canopyLight = 1.0 - canopyDensity * 0.76;
  float roomLight = mix(0.32, 1.0, windowBeam * mullions);
  return clamp(roomLight * canopyLight, 0.0, 1.0);
}
`;

const DAPPLE_VERT = /* glsl */ `
varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const DAPPLE_MULTIPLY_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uSurfaceKind;
uniform float uShadowStrength;

varying vec3 vWorldPos;
varying vec2 vUv;

${GLSL_NOISE_AND_CANOPY}

void main() {
  float sunLight = evaluateDappledSun(vWorldPos, normalize(uSunDir), uTime, uSurfaceKind);

  float fx = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
  float fy = smoothstep(0.0, 0.12, vUv.y) * (1.0 - smoothstep(0.88, 1.0, vUv.y));
  float feather = fx * fy;

  vec3 shadowTint = uSurfaceKind < 0.5
    ? vec3(0.72, 0.71, 0.74)
    : vec3(0.68, 0.66, 0.70);

  float shade = (1.0 - sunLight) * uShadowStrength * feather;
  vec3 multColor = mix(vec3(1.0), shadowTint, clamp(shade, 0.0, 1.0));
  gl_FragColor = vec4(multColor, 1.0);
}
`;

const DAPPLE_ADDITIVE_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uTime;
uniform float uSurfaceKind;
uniform float uWarmthStrength;

varying vec3 vWorldPos;
varying vec2 vUv;

${GLSL_NOISE_AND_CANOPY}

void main() {
  float sunLight = evaluateDappledSun(vWorldPos, normalize(uSunDir), uTime, uSurfaceKind);

  float fx = smoothstep(0.0, 0.14, vUv.x) * (1.0 - smoothstep(0.86, 1.0, vUv.x));
  float fy = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.86, 1.0, vUv.y));
  float feather = fx * fy;

  float sunPool = smoothstep(0.50, 0.94, sunLight);
  vec3 golden = vec3(1.0, 0.84, 0.56) * sunPool * uWarmthStrength * feather;
  gl_FragColor = vec4(golden, 1.0);
}
`;

// Golden-hour California sky + soft coastal hillside ridges in atmospheric haze
const CALIFORNIA_SKY_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const CALIFORNIA_SKY_FRAG = /* glsl */ `
precision highp float;

uniform vec3 uSunDir;
uniform float uTime;

varying vec2 vUv;
varying vec3 vWorldPos;

${GLSL_NOISE_AND_CANOPY}

void main() {
  // Golden peach California horizon (#f4c88c) rising into calm dusty cerulean (#8eb4d4)
  vec3 horizon = vec3(0.957, 0.784, 0.549);
  vec3 midSky  = vec3(0.910, 0.835, 0.735);
  vec3 highSky = vec3(0.557, 0.706, 0.831);

  float h = clamp(vUv.y, 0.0, 1.0);
  vec3 col = mix(horizon, midSky, smoothstep(0.14, 0.46, h));
  col = mix(col, highSky, smoothstep(0.42, 0.92, h));

  // Soft sunlit coastal cirrus clouds
  float cloud = fbm(vec2(vUv.x * 3.4 + uTime * 0.005, vUv.y * 2.6 + 1.2));
  col = mix(col, vec3(1.0, 0.93, 0.82), smoothstep(0.54, 0.82, cloud) * 0.24 * smoothstep(0.28, 0.6, h));

  // Soft golden solar halo
  vec3 viewToSky = normalize(vWorldPos - vec3(0.0, 1.2, 0.0));
  float sunAlign = max(dot(viewToSky, normalize(uSunDir)), 0.0);
  col += vec3(1.0, 0.86, 0.62) * pow(sunAlign, 8.0) * 0.36;
  col += vec3(1.0, 0.94, 0.80) * pow(sunAlign, 36.0) * 0.42;

  // Distant sunlit California coastal mountain ridge in warm atmospheric haze
  float ridgeFar = 0.25 + sin(vUv.x * 4.8 + 0.6) * 0.045 + sin(vUv.x * 11.2) * 0.018 + fbm(vec2(vUv.x * 6.0, 1.5)) * 0.032;
  float farMask = 1.0 - smoothstep(ridgeFar - 0.008, ridgeFar + 0.012, h);
  vec3 farHillCol = mix(vec3(0.56, 0.54, 0.50), vec3(0.76, 0.67, 0.56), smoothstep(0.05, ridgeFar, h));
  col = mix(col, farHillCol, farMask * 0.78);

  // Closer warm eucalyptus-olive foothill ridge
  float ridgeNear = 0.16 + sin(vUv.x * 3.6 + 2.4) * 0.036 + sin(vUv.x * 9.5 + 1.1) * 0.014 + fbm(vec2(vUv.x * 8.5, 4.2)) * 0.025;
  float nearMask = 1.0 - smoothstep(ridgeNear - 0.006, ridgeNear + 0.009, h);
  vec3 nearHillCol = mix(vec3(0.29, 0.33, 0.24), vec3(0.49, 0.48, 0.36), smoothstep(0.0, ridgeNear, h));
  col = mix(col, nearHillCol, nearMask * 0.90);

  gl_FragColor = vec4(col, 1.0);
}
`;

// Calm outdoor tree plane shader with barely-perceptible breeze sway (0.008 amplitude) + depth haze
const TREE_PLANE_VERT = /* glsl */ `
uniform float uTime;
uniform float uPhase;

varying vec2 vUv;

void main() {
  vUv = uv;
  vec3 pos = position;
  // Barely-perceptible calm afternoon outdoor breeze (0.008 amplitude), anchored near trunk base
  float swayWeight = smoothstep(0.15, 0.95, uv.y);
  pos.x += sin(uTime * 0.48 + uv.y * 2.2 + uPhase) * 0.008 * swayWeight;
  pos.y += cos(uTime * 0.36 + uv.x * 1.8 + uPhase) * 0.004 * swayWeight;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
}
`;

const TREE_PLANE_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uMap;
uniform float uTime;
uniform float uPhase;
uniform vec3 uHazeColor;
uniform float uHazeAmount;

varying vec2 vUv;

void main() {
  // Subtle micro-flutter in UV space (0.004 amplitude) for organic leaf shimmer
  float flutter = sin(uTime * 0.55 + vUv.y * 5.0 + vUv.x * 3.0 + uPhase) * 0.003 * smoothstep(0.15, 0.9, vUv.y);
  vec2 uv = clamp(vUv + vec2(flutter, flutter * 0.4), 0.0, 1.0);
  vec4 texel = texture2D(uMap, uv);
  if (texel.a < 0.06) discard;

  // Blend subtle golden California atmospheric haze on distant canopy layer
  vec3 col = mix(texel.rgb, uHazeColor, uHazeAmount);
  gl_FragColor = vec4(col, texel.a);
}
`;

// ===========================================================================
// Main Environment Builder
// ===========================================================================

export function buildDappledStudioEnvironment(
  sunDir: THREE.Vector3,
): DappledStudioEnvironment {
  const group = new THREE.Group();
  group.name = "DappledStudioEnvironment";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];
  const animatedUniforms: Array<{ uTime: { value: number } }> = [];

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

  const normalizedSunDir = sunDir.clone().normalize();

  // -------------------------------------------------------------------------
  // 1. Materials: Dark Walnut/Redwood Wall Slats, Hardwood Floor, Rug, Beams
  // -------------------------------------------------------------------------
  const slatTex = createVerticalSlatWallTextures();
  trackTex(slatTex.map);
  trackTex(slatTex.bumpMap);
  trackTex(slatTex.roughnessMap);

  const backWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: slatTex.map,
      bumpMap: slatTex.bumpMap,
      bumpScale: 0.028,
      roughnessMap: slatTex.roughnessMap,
      roughness: 0.72,
      metalness: 0.02,
    }),
  );

  // Clone texture repeat for left wall & right wall piers
  const sideSlatMap = trackTex(slatTex.map.clone());
  sideSlatMap.repeat.set(3.8, 1.5);
  sideSlatMap.needsUpdate = true;
  const sideSlatBump = trackTex(slatTex.bumpMap.clone());
  sideSlatBump.repeat.set(3.8, 1.5);
  sideSlatBump.needsUpdate = true;

  const sideWallMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sideSlatMap,
      bumpMap: sideSlatBump,
      bumpScale: 0.026,
      roughness: 0.74,
      metalness: 0.02,
    }),
  );

  const floorTex = createHardwoodFloorTextures();
  trackTex(floorTex.map);
  trackTex(floorTex.bumpMap);
  trackTex(floorTex.roughnessMap);

  const floorMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorTex.map,
      bumpMap: floorTex.bumpMap,
      bumpScale: 0.018,
      roughnessMap: floorTex.roughnessMap,
      roughness: 0.56,
      metalness: 0.03,
    }),
  );

  const darkTimberTex = trackTex(createDarkTimberTexture());
  const beamMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: darkTimberTex,
      color: 0x7c5539,
      roughness: 0.66,
      metalness: 0.02,
    }),
  );

  const bronzeFrameMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c221b,
      roughness: 0.42,
      metalness: 0.58,
    }),
  );

  const credenzaWalnutMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: darkTimberTex,
      color: 0x9b6b45,
      roughness: 0.48,
      metalness: 0.04,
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
  // 2. Spacious Hardwood Floor (y = -2.35) + Cozy Woven Mid-Century Area Rug
  // -------------------------------------------------------------------------
  const floorW = RIGHT_WALL_X - LEFT_WALL_X + 1.4; // 14.0
  const floorD = ROOM_FRONT_Z - BACK_WALL_Z + 1.2; // 15.2
  const floorGeo = trackGeo(new THREE.PlaneGeometry(floorW, floorD));
  floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, floorMat);
  floorMesh.position.set(
    (LEFT_WALL_X + RIGHT_WALL_X) * 0.5,
    FLOOR_Y,
    (BACK_WALL_Z + ROOM_FRONT_Z) * 0.5,
  );
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Plush woven mid-century area rug beneath the desk & extending into the room
  const rugTex = createMCMWovenRugTextures();
  trackTex(rugTex.map);
  trackTex(rugTex.bumpMap);

  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: rugTex.map,
      bumpMap: rugTex.bumpMap,
      bumpScale: 0.018,
      roughness: 0.94,
      metalness: 0.0,
    }),
  );
  const rugW = 9.4;
  const rugD = 6.6;
  const rugH = 0.022;
  const rugGeo = trackGeo(new THREE.BoxGeometry(rugW, rugH, rugD));
  const rugMesh = new THREE.Mesh(rugGeo, rugMat);
  rugMesh.position.set(-0.2, FLOOR_Y + rugH * 0.5, 0.35);
  rugMesh.receiveShadow = true;
  group.add(rugMesh);

  // -------------------------------------------------------------------------
  // 3. Back & Left Dark Redwood/Walnut Vertical Slat Walls + Baseboards
  // -------------------------------------------------------------------------
  const backWallW = RIGHT_WALL_X - LEFT_WALL_X + 0.6;
  const backWallGeo = trackGeo(new THREE.PlaneGeometry(backWallW, ROOM_HEIGHT));
  const backWallMesh = new THREE.Mesh(backWallGeo, backWallMat);
  backWallMesh.position.set(
    (LEFT_WALL_X + RIGHT_WALL_X) * 0.5,
    FLOOR_Y + ROOM_HEIGHT * 0.5,
    BACK_WALL_Z,
  );
  backWallMesh.receiveShadow = true;
  group.add(backWallMesh);

  // Back baseboard
  const backBaseGeo = trackGeo(new THREE.BoxGeometry(backWallW, 0.14, 0.05));
  const backBase = new THREE.Mesh(backBaseGeo, beamMat);
  backBase.position.set(
    (LEFT_WALL_X + RIGHT_WALL_X) * 0.5,
    FLOOR_Y + 0.07,
    BACK_WALL_Z + 0.025,
  );
  backBase.receiveShadow = true;
  group.add(backBase);

  // Left vertical-slat wall (x = -6.8)
  const leftWallD = ROOM_FRONT_Z - BACK_WALL_Z + 0.6;
  const leftWallGeo = trackGeo(new THREE.PlaneGeometry(leftWallD, ROOM_HEIGHT));
  leftWallGeo.rotateY(Math.PI / 2);
  const leftWallMesh = new THREE.Mesh(leftWallGeo, sideWallMat);
  leftWallMesh.position.set(
    LEFT_WALL_X,
    FLOOR_Y + ROOM_HEIGHT * 0.5,
    (BACK_WALL_Z + ROOM_FRONT_Z) * 0.5,
  );
  leftWallMesh.receiveShadow = true;
  group.add(leftWallMesh);

  // Left baseboard
  const leftBaseGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.14, leftWallD));
  const leftBase = new THREE.Mesh(leftBaseGeo, beamMat);
  leftBase.position.set(
    LEFT_WALL_X + 0.025,
    FLOOR_Y + 0.07,
    (BACK_WALL_Z + ROOM_FRONT_Z) * 0.5,
  );
  leftBase.receiveShadow = true;
  group.add(leftBase);

  // -------------------------------------------------------------------------
  // 4. Timber Ceiling + Exposed Heavy Douglas-Fir / Walnut Ceiling Beams
  // -------------------------------------------------------------------------
  const ceilingGeo = trackGeo(new THREE.PlaneGeometry(floorW, floorD));
  ceilingGeo.rotateX(Math.PI / 2);
  const ceilingMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: slatTex.map,
      color: 0xc29e7d,
      roughness: 0.78,
      metalness: 0.0,
    }),
  );
  const ceilingMesh = new THREE.Mesh(ceilingGeo, ceilingMat);
  ceilingMesh.position.set(
    (LEFT_WALL_X + RIGHT_WALL_X) * 0.5,
    CEILING_Y,
    (BACK_WALL_Z + ROOM_FRONT_Z) * 0.5,
  );
  group.add(ceilingMesh);

  // Heavy exposed MCM ceiling beams spanning left-to-right (y = 4.48..5.16)
  const beamSpanX = RIGHT_WALL_X - LEFT_WALL_X + 0.4;
  const beamGeo = trackGeo(new THREE.BoxGeometry(beamSpanX, 0.64, 0.28));
  const beamZs = [-3.4, -1.0, 1.4, 3.8, 6.2];
  for (const bz of beamZs) {
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set((LEFT_WALL_X + RIGHT_WALL_X) * 0.5, CEILING_Y - 0.36, bz);
    beam.receiveShadow = true;
    group.add(beam);
  }

  // Longitudinal header beam along back wall & right window head
  const backHeaderGeo = trackGeo(new THREE.BoxGeometry(beamSpanX, 0.34, 0.26));
  const backHeader = new THREE.Mesh(backHeaderGeo, beamMat);
  backHeader.position.set(
    (LEFT_WALL_X + RIGHT_WALL_X) * 0.5,
    CEILING_Y - 0.18,
    BACK_WALL_Z + 0.13,
  );
  group.add(backHeader);

  // -------------------------------------------------------------------------
  // 5. Right Wall (x = +5.8) with Expansive Floor-to-Ceiling Picture Window
  // -------------------------------------------------------------------------
  const wallZMin = BACK_WALL_Z - 0.15;
  const wallZMax = ROOM_FRONT_Z;
  const wallCenterX = RIGHT_WALL_X + WALL_THICKNESS * 0.5;

  const addRightWallBlock = (
    yMin: number,
    yMax: number,
    zMin: number,
    zMax: number,
  ): void => {
    const h = yMax - yMin;
    const d = zMax - zMin;
    const geo = trackGeo(new THREE.BoxGeometry(WALL_THICKNESS, h, d));
    const mesh = new THREE.Mesh(geo, sideWallMat);
    mesh.position.set(wallCenterX, (yMin + yMax) * 0.5, (zMin + zMax) * 0.5);
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    group.add(mesh);
  };

  // Below low sill, above lintel, rear pier, front pier
  addRightWallBlock(FLOOR_Y, WIN_Y_MIN, wallZMin, wallZMax);
  addRightWallBlock(WIN_Y_MAX, CEILING_Y, wallZMin, wallZMax);
  addRightWallBlock(WIN_Y_MIN, WIN_Y_MAX, wallZMin, WIN_Z_MIN);
  addRightWallBlock(WIN_Y_MIN, WIN_Y_MAX, WIN_Z_MAX, wallZMax);

  // Sleek dark-walnut / architectural bronze window frame, low sill & mullions
  const frameDepth = WALL_THICKNESS + 0.06;
  const frameThick = 0.08;

  // Low dark walnut window sill ledge
  const sillGeo = trackGeo(
    new THREE.BoxGeometry(WALL_THICKNESS + 0.22, 0.075, WIN_WIDTH + 0.26),
  );
  const sillMesh = new THREE.Mesh(sillGeo, beamMat);
  sillMesh.position.set(wallCenterX - 0.06, WIN_Y_MIN + 0.03, WIN_Z_CENTER);
  sillMesh.receiveShadow = true;
  group.add(sillMesh);

  // Outer perimeter bronze/walnut jambs
  const headGeo = trackGeo(new THREE.BoxGeometry(frameDepth, frameThick, WIN_WIDTH + 0.04));
  const headMesh = new THREE.Mesh(headGeo, bronzeFrameMat);
  headMesh.position.set(wallCenterX, WIN_Y_MAX - frameThick * 0.5, WIN_Z_CENTER);
  group.add(headMesh);

  const sideJambGeo = trackGeo(new THREE.BoxGeometry(frameDepth, WIN_HEIGHT, frameThick));
  for (const jz of [WIN_Z_MIN + frameThick * 0.5, WIN_Z_MAX - frameThick * 0.5]) {
    const jamb = new THREE.Mesh(sideJambGeo, bronzeFrameMat);
    jamb.position.set(wallCenterX, WIN_Y_CENTER, jz);
    group.add(jamb);
  }

  // Two sleek vertical mullions dividing the picture window into 3 architectural bays
  const vMullionGeo = trackGeo(new THREE.BoxGeometry(0.08, WIN_HEIGHT - frameThick, 0.062));
  for (const mz of [MULLION_Z_1, MULLION_Z_2]) {
    const vm = new THREE.Mesh(vMullionGeo, bronzeFrameMat);
    vm.position.set(RIGHT_WALL_X + WALL_THICKNESS * 0.6, WIN_Y_CENTER, mz);
    group.add(vm);
  }

  // Clerestory horizontal transom bar at y = +3.35
  const hTransomGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.06, WIN_WIDTH - frameThick * 2));
  const hTransom = new THREE.Mesh(hTransomGeo, bronzeFrameMat);
  hTransom.position.set(RIGHT_WALL_X + WALL_THICKNESS * 0.6, TRANSOM_Y, WIN_Z_CENTER);
  group.add(hTransom);

  // Subtle architectural glass pane
  const paneGeo = trackGeo(new THREE.PlaneGeometry(WIN_WIDTH - 0.12, WIN_HEIGHT - 0.12));
  paneGeo.rotateY(-Math.PI / 2);
  const paneMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xfff4e0,
      transparent: true,
      opacity: 0.055,
      roughness: 0.05,
      metalness: 0.0,
      reflectivity: 0.6,
      depthWrite: false,
    }),
  );
  const paneMesh = new THREE.Mesh(paneGeo, paneMat);
  paneMesh.position.set(RIGHT_WALL_X + WALL_THICKNESS * 0.74, WIN_Y_CENTER, WIN_Z_CENTER);
  group.add(paneMesh);

  // -------------------------------------------------------------------------
  // 6. Outside the Picture Window: California Golden-Hour Sky & Realistic Trees
  // -------------------------------------------------------------------------
  const skyUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
  };
  animatedUniforms.push(skyUniforms);

  const skyGeo = trackGeo(new THREE.PlaneGeometry(24.0, 16.5));
  skyGeo.rotateY(-Math.PI / 2);
  const skyMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: CALIFORNIA_SKY_VERT,
      fragmentShader: CALIFORNIA_SKY_FRAG,
      uniforms: skyUniforms,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.position.set(14.5, 2.2, 0.2);
  group.add(skyMesh);

  // 2 depth-separated high-res (1024x1024) procedural botanical tree planes
  const treeNearTex = trackTex(createCaliforniaTreeTexture(20261, "near"));
  const treeFarTex = trackTex(createCaliforniaTreeTexture(48109, "far"));

  const treeConfigs = [
    {
      x: 9.6,
      y: 1.55,
      z: 0.1,
      w: 11.4,
      h: 9.2,
      tex: treeFarTex,
      phase: 2.1,
      hazeColor: new THREE.Color(0xeccba0),
      hazeAmount: 0.22,
      renderOrder: 0,
    },
    {
      x: 7.4,
      y: 1.5,
      z: -0.15,
      w: 9.6,
      h: 8.2,
      tex: treeNearTex,
      phase: 0.4,
      hazeColor: new THREE.Color(0xf0d2a8),
      hazeAmount: 0.06,
      renderOrder: 1,
    },
  ] as const;

  for (const cfg of treeConfigs) {
    const tUniforms = {
      uMap: { value: cfg.tex },
      uTime: { value: 0 },
      uPhase: { value: cfg.phase },
      uHazeColor: { value: cfg.hazeColor },
      uHazeAmount: { value: cfg.hazeAmount },
    };
    animatedUniforms.push(tUniforms);

    const tGeo = trackGeo(new THREE.PlaneGeometry(cfg.w, cfg.h, 8, 8));
    tGeo.rotateY(-Math.PI / 2);
    const tMat = trackMat(
      new THREE.ShaderMaterial({
        vertexShader: TREE_PLANE_VERT,
        fragmentShader: TREE_PLANE_FRAG,
        uniforms: tUniforms,
        transparent: true,
        depthWrite: false,
      }),
    );
    const tMesh = new THREE.Mesh(tGeo, tMat);
    tMesh.position.set(cfg.x, cfg.y, cfg.z);
    tMesh.renderOrder = cfg.renderOrder;
    group.add(tMesh);
  }

  // -------------------------------------------------------------------------
  // 7. Cozy Background MCM Walnut Credenza / Bookshelf (z = -3.65, x = -1.8..+2.6)
  //    Top surface at y = -0.95 (holds books, leaning vinyl records, ceramic vessel,
  //    plus space at x = -1.2 for the trailing pothos plant from desk-props.ts)
  // -------------------------------------------------------------------------
  {
    const credGroup = new THREE.Group();
    const credX = 0.4; // spans -1.8 .. +2.6 (width = 4.4)
    const credW = 4.4;
    const credD = 0.86;
    const legH = 0.44;
    const bodyH = 0.96; // top at FLOOR_Y + 0.44 + 0.96 = -2.35 + 1.40 = -0.95!
    credGroup.position.set(credX, FLOOR_Y, -3.65);
    group.add(credGroup);

    // 4 tapered splayed walnut legs with brass ferrules
    const legOffsets: Array<[number, number, number, number]> = [
      [-credW * 0.44, -credD * 0.36, -0.09, -0.07],
      [credW * 0.44, -credD * 0.36, 0.09, -0.07],
      [-credW * 0.44, credD * 0.36, -0.09, 0.07],
      [credW * 0.44, credD * 0.36, 0.09, 0.07],
    ];
    const credLegGeo = trackGeo(new THREE.CylinderGeometry(0.036, 0.022, legH, 12));
    const credFerruleGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.021, 0.07, 12));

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

    // Main cabinet shell (top, bottom, back, left/right sides)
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

    const backPanelGeo = trackGeo(new THREE.BoxGeometry(credW - 0.06, bodyH - boardT * 2, 0.04));
    const backPanel = new THREE.Mesh(backPanelGeo, beamMat);
    backPanel.position.set(0, legH + bodyH * 0.5, -credD * 0.5 + 0.04);
    credGroup.add(backPanel);

    const sideBoardGeo = trackGeo(new THREE.BoxGeometry(boardT, bodyH, credD));
    for (const sx of [-credW * 0.5 + boardT * 0.5, credW * 0.5 - boardT * 0.5]) {
      const sb = new THREE.Mesh(sideBoardGeo, credenzaWalnutMat);
      sb.position.set(sx, legH + bodyH * 0.5, 0);
      sb.castShadow = true;
      sb.receiveShadow = true;
      credGroup.add(sb);
    }

    // Two internal dividers creating left cabinet, center open bookshelf, right cabinet
    const divGeo = trackGeo(new THREE.BoxGeometry(0.04, bodyH - boardT * 2, credD - 0.08));
    for (const dx of [-0.82, 0.82]) {
      const div = new THREE.Mesh(divGeo, credenzaWalnutMat);
      div.position.set(dx, legH + bodyH * 0.5, 0);
      credGroup.add(div);
    }

    // Mid horizontal shelf in center bay
    const midShelfGeo = trackGeo(new THREE.BoxGeometry(1.6, 0.036, credD - 0.1));
    const midShelf = new THREE.Mesh(midShelfGeo, credenzaWalnutMat);
    midShelf.position.set(0, legH + bodyH * 0.52, -0.02);
    credGroup.add(midShelf);

    // Left & right sliding walnut cabinet doors with recessed brass pulls
    const doorW = credW * 0.5 - 0.86;
    const doorGeo = trackGeo(new THREE.BoxGeometry(doorW, bodyH - boardT * 2 - 0.02, 0.032));
    const pullGeo = trackGeo(new THREE.BoxGeometry(0.035, 0.14, 0.024));
    for (const side of [-1, 1]) {
      const doorX = side * (0.84 + doorW * 0.5);
      const door = new THREE.Mesh(doorGeo, credenzaWalnutMat);
      door.position.set(doorX, legH + bodyH * 0.5, credD * 0.5 - 0.045);
      door.receiveShadow = true;
      credGroup.add(door);

      const pull = new THREE.Mesh(pullGeo, brassMat);
      pull.position.set(doorX - side * (doorW * 0.34), legH + bodyH * 0.5, credD * 0.5 - 0.022);
      credGroup.add(pull);
    }

    // Warm-spined art & architecture books on center upper shelf
    const bookColors = [0xb35c3c, 0xd4b686, 0x3b4d3e, 0x7c4a32, 0xc79248, 0x4b4642, 0x9b543b];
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
      book.position.set(bx + bw * 0.5, legH + bodyH * 0.52 + 0.018 + bh * 0.5, 0.04);
      credGroup.add(book);
      bx += bw + 0.012;
    }

    // Leaning vinyl records in center lower bay
    const vinylColors = [0xd6c7b0, 0x2f2c2a, 0xa85538, 0xc89a50, 0x3e5147, 0x6b4534];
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

    // Decorative matte stoneware ceramic vessel on right side of credenza top (world x ~ +1.85)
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

    // Small horizontal stack of 2 coffee-table art books next to the ceramic vessel
    const artBook1 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.56, 0.065, 0.44)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3b493f, roughness: 0.8 })),
    );
    artBook1.position.set(0.68, legH + bodyH + 0.0325, 0.04);
    artBook1.rotation.y = 0.08;
    credGroup.add(artBook1);

    const artBook2 = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.48, 0.055, 0.38)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0xc97f50, roughness: 0.78 })),
    );
    artBook2.position.set(0.66, legH + bodyH + 0.092, 0.02);
    artBook2.rotation.y = -0.11;
    credGroup.add(artBook2);
  }

  // -------------------------------------------------------------------------
  // 8. Warm Mid-Century Brass & Linen-Drum Floor Lamp (-4.4, y = -2.35, z = -3.2)
  // -------------------------------------------------------------------------
  {
    const lampGroup = new THREE.Group();
    lampGroup.position.set(-4.4, FLOOR_Y, -3.2);
    group.add(lampGroup);

    // Heavy circular brushed-brass base
    const baseGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.35, 0.05, 32));
    const baseMesh = new THREE.Mesh(baseGeo, brassMat);
    baseMesh.position.y = 0.025;
    baseMesh.castShadow = true;
    baseMesh.receiveShadow = true;
    lampGroup.add(baseMesh);

    // Slender tapered brass stem rising to y = 3.55 above floor (world y = +1.20)
    const stemH = 3.55;
    const stemGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.032, stemH, 16));
    const stemMesh = new THREE.Mesh(stemGeo, brassMat);
    stemMesh.position.y = 0.05 + stemH * 0.5;
    stemMesh.castShadow = true;
    lampGroup.add(stemMesh);

    // Warm glowing oatmeal linen drum shade
    const shadeGeo = trackGeo(new THREE.CylinderGeometry(0.44, 0.48, 0.68, 36, 1, true));
    const shadeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xf4e6ce,
        emissive: new THREE.Color(0xffb86c),
        emissiveIntensity: 0.55,
        roughness: 0.88,
        metalness: 0.0,
        side: THREE.DoubleSide,
      }),
    );
    const shadeMesh = new THREE.Mesh(shadeGeo, shadeMat);
    shadeMesh.position.y = stemH + 0.14;
    lampGroup.add(shadeMesh);

    // Warm inner bulb glow sphere
    const bulbGeo = trackGeo(new THREE.SphereGeometry(0.11, 16, 12));
    const bulbMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: 0xffe4b5,
      }),
    );
    const bulbMesh = new THREE.Mesh(bulbGeo, bulbMat);
    bulbMesh.position.y = stemH + 0.12;
    lampGroup.add(bulbMesh);

    // Gentle warm amber PointLight casting cozy glow onto dark wood slats
    const lampLight = new THREE.PointLight(0xffc88a, 3.2, 9.5, 1.5);
    lampLight.position.set(0, stemH + 0.1, 0);
    lampGroup.add(lampLight);
  }

  // -------------------------------------------------------------------------
  // 9. Realistic Dappled Afternoon Sunlight Overlays
  //    (a) Dark walnut desk top (7.16 x 3.16 at y = 0.0012)
  //    (b) Dark redwood/walnut back wall (z = -4.16)
  // -------------------------------------------------------------------------
  const deskOverlayGeo = trackGeo(new THREE.PlaneGeometry(7.16, 3.16));
  deskOverlayGeo.rotateX(-Math.PI / 2);

  const deskMultUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
    uSurfaceKind: { value: 0.0 },
    uShadowStrength: { value: 0.58 },
  };
  animatedUniforms.push(deskMultUniforms);

  const deskMultMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERT,
      fragmentShader: DAPPLE_MULTIPLY_FRAG,
      uniforms: deskMultUniforms,
      transparent: true,
      blending: THREE.MultiplyBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false,
    }),
  );
  const deskMultMesh = new THREE.Mesh(deskOverlayGeo, deskMultMat);
  deskMultMesh.position.set(0, 0.0012, 0);
  deskMultMesh.renderOrder = 1;
  group.add(deskMultMesh);

  const deskAddUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
    uSurfaceKind: { value: 0.0 },
    uWarmthStrength: { value: 0.072 },
  };
  animatedUniforms.push(deskAddUniforms);

  const deskAddMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERT,
      fragmentShader: DAPPLE_ADDITIVE_FRAG,
      uniforms: deskAddUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: false,
    }),
  );
  const deskAddMesh = new THREE.Mesh(deskOverlayGeo, deskAddMat);
  deskAddMesh.position.set(0, 0.0016, 0);
  deskAddMesh.renderOrder = 2;
  group.add(deskAddMesh);

  // Back wood wall dappled sunlight overlays (z = -4.16)
  const wallOverlayGeo = trackGeo(new THREE.PlaneGeometry(11.8, 6.8));

  const wallMultUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
    uSurfaceKind: { value: 1.0 },
    uShadowStrength: { value: 0.54 },
  };
  animatedUniforms.push(wallMultUniforms);

  const wallMultMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERT,
      fragmentShader: DAPPLE_MULTIPLY_FRAG,
      uniforms: wallMultUniforms,
      transparent: true,
      blending: THREE.MultiplyBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      toneMapped: false,
    }),
  );
  const wallMultMesh = new THREE.Mesh(wallOverlayGeo, wallMultMat);
  wallMultMesh.position.set(-0.3, 1.45, BACK_WALL_Z + 0.04);
  wallMultMesh.renderOrder = 1;
  group.add(wallMultMesh);

  const wallAddUniforms = {
    uSunDir: { value: normalizedSunDir.clone() },
    uTime: { value: 0 },
    uSurfaceKind: { value: 1.0 },
    uWarmthStrength: { value: 0.088 },
  };
  animatedUniforms.push(wallAddUniforms);

  const wallAddMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERT,
      fragmentShader: DAPPLE_ADDITIVE_FRAG,
      uniforms: wallAddUniforms,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      toneMapped: false,
    }),
  );
  const wallAddMesh = new THREE.Mesh(wallOverlayGeo, wallAddMat);
  wallAddMesh.position.set(-0.3, 1.45, BACK_WALL_Z + 0.045);
  wallAddMesh.renderOrder = 2;
  group.add(wallAddMesh);

  return {
    group,
    update(elapsedSec: number): void {
      for (let i = 0; i < animatedUniforms.length; i++) {
        const entry = animatedUniforms[i];
        if (entry) {
          entry.uTime.value = elapsedSec;
        }
      }
    },
    dispose(): void {
      for (const geo of geometries) geo.dispose();
      for (const mat of materials) mat.dispose();
      for (const tex of textures) tex.dispose();
    },
  };
}
