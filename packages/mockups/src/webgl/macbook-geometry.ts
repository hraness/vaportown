import * as THREE from "three";
import type { ThemeMode } from "../types.js";

export interface MacBookProAssembly {
  readonly group: THREE.Group;
  readonly screenMat: THREE.MeshBasicMaterial;
  readonly bezelMat: THREE.MeshPhysicalMaterial;
  readonly setThemeMode: (mode: ThemeMode) => void;
  readonly dispose: () => void;
}

// -----------------------------------------------------------------------------
// Exact Apple MacBook Pro 14" (M4) CAD Dimensions
// Scale: 1 Three.js unit = 10 cm = 100 mm
// -----------------------------------------------------------------------------
const BASE_W = 3.126; // 312.6 mm
const BASE_D = 2.212; // 221.2 mm
const BASE_H = 0.112; // 11.2 mm slab unibody base
const BASE_CORNER_R = 0.14; // 14.0 mm corner radius
const BASE_BEVEL_SIZE = 0.008; // tight CNC micro-bevel
const BASE_BEVEL_THICK = 0.009;
const FOOT_H = 0.016; // 1.6 mm low-profile rubber feet
const FOOT_RADIUS = 0.095; // 9.5 mm foot radius

const DECK_TOP_Y = FOOT_H + BASE_H;

const LID_W = 3.122; // 312.2 mm
const LID_H = 2.135; // 213.5 mm
const LID_THICK = 0.043; // 4.3 mm ultra-thin lid
const LID_CORNER_R = 0.138; // 13.8 mm corner radius
const LID_BEVEL = 0.006;
/** 106° open = 16° tilted back from vertical (-0.28 rad) */
const LID_OPEN_ANGLE = -0.28;

// Active 14.2" Liquid Retina XDR display area
const SCREEN_W = 3.021; // 302.1 mm -> 5.05 mm total side bezels
const SCREEN_H = 1.964; // 196.4 mm -> 5.0 mm top bezel, 12.1 mm bottom chin
const TOP_BEZEL_TOTAL = 0.05;
const OUTER_ALUMINUM_RIM = 0.012; // 1.2 mm CNC aluminum perimeter rim

// Keyboard well, speaker grilles, and Force Touch trackpad
const KB_WELL_W = 2.745;
const KB_WELL_D = 1.055;
const KB_WELL_Z = -0.34; // Authentic 24 mm rear bridge, 5.5 mm gap to trackpad

const SPEAKER_W = 0.118;
const SPEAKER_D = 0.94;
const SPEAKER_X = 1.445;

const TRACKPAD_W = 1.3;
const TRACKPAD_D = 0.815;
const TRACKPAD_Z = 0.65; // Authentic 4.85 mm front palm-rest lip clearance

function createRoundedRectShape(
  width: number,
  height: number,
  radius: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(radius, hw, hh);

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

function createNotchShape(
  width: number,
  height: number,
  bottomRadius: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = Math.min(bottomRadius, hw, height * 0.8);

  shape.moveTo(-hw, hh);
  shape.lineTo(hw, hh);
  shape.lineTo(hw, -hh + r);
  shape.quadraticCurveTo(hw, -hh, hw - r, -hh);
  shape.lineTo(-hw + r, -hh);
  shape.quadraticCurveTo(-hw, -hh, -hw, -hh + r);
  shape.lineTo(-hw, hh);
  return shape;
}

function createHdmiTrapezoidShape(width: number, height: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const chamfer = height * 0.34;
  const inset = chamfer * 0.85;

  shape.moveTo(-hw + inset, -hh);
  shape.lineTo(hw - inset, -hh);
  shape.lineTo(hw, -hh + chamfer);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.lineTo(-hw, -hh + chamfer);
  shape.closePath();
  return shape;
}

function createThumbNotchShape(width: number, height: number): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const r = height * 0.55;

  shape.moveTo(-hw, hh);
  shape.lineTo(hw, hh);
  shape.quadraticCurveTo(hw - r * 0.3, -hh, hw - r * 2.2, -hh);
  shape.lineTo(-hw + r * 2.2, -hh);
  shape.quadraticCurveTo(-hw + r * 0.3, -hh, -hw, hh);
  shape.closePath();
  return shape;
}

interface KeyDef {
  readonly label: string;
  readonly subLabel?: string;
  readonly weight: number;
  readonly touchId?: boolean;
  readonly splitArrows?: boolean;
  readonly align?: "left" | "right" | "center";
  readonly homingBar?: boolean;
}

const KEYBOARD_ROWS: readonly (readonly KeyDef[])[] = [
  // Row 0: Full-height Function row + circular Touch ID key
  [
    { label: "esc", weight: 1.5, align: "left" },
    { label: "F1", weight: 1 },
    { label: "F2", weight: 1 },
    { label: "F3", weight: 1 },
    { label: "F4", weight: 1 },
    { label: "F5", weight: 1 },
    { label: "F6", weight: 1 },
    { label: "F7", weight: 1 },
    { label: "F8", weight: 1 },
    { label: "F9", weight: 1 },
    { label: "F10", weight: 1 },
    { label: "F11", weight: 1 },
    { label: "F12", weight: 1 },
    { label: "", weight: 1.0, touchId: true },
  ],
  // Row 1: Number row
  [
    { label: "`", subLabel: "~", weight: 1 },
    { label: "1", subLabel: "!", weight: 1 },
    { label: "2", subLabel: "@", weight: 1 },
    { label: "3", subLabel: "#", weight: 1 },
    { label: "4", subLabel: "$", weight: 1 },
    { label: "5", subLabel: "%", weight: 1 },
    { label: "6", subLabel: "^", weight: 1 },
    { label: "7", subLabel: "&", weight: 1 },
    { label: "8", subLabel: "*", weight: 1 },
    { label: "9", subLabel: "(", weight: 1 },
    { label: "0", subLabel: ")", weight: 1 },
    { label: "-", subLabel: "_", weight: 1 },
    { label: "=", subLabel: "+", weight: 1 },
    { label: "delete", weight: 1.5, align: "right" },
  ],
  // Row 2: QWERTY
  [
    { label: "tab", weight: 1.5, align: "left" },
    { label: "Q", weight: 1 },
    { label: "W", weight: 1 },
    { label: "E", weight: 1 },
    { label: "R", weight: 1 },
    { label: "T", weight: 1 },
    { label: "Y", weight: 1 },
    { label: "U", weight: 1 },
    { label: "I", weight: 1 },
    { label: "O", weight: 1 },
    { label: "P", weight: 1 },
    { label: "[", subLabel: "{", weight: 1 },
    { label: "]", subLabel: "}", weight: 1 },
    { label: "\\", subLabel: "|", weight: 1 },
  ],
  // Row 3: Home row (with tactile homing bars on F and J)
  [
    { label: "caps lock", weight: 1.78, align: "left" },
    { label: "A", weight: 1 },
    { label: "S", weight: 1 },
    { label: "D", weight: 1 },
    { label: "F", weight: 1, homingBar: true },
    { label: "G", weight: 1 },
    { label: "H", weight: 1 },
    { label: "J", weight: 1, homingBar: true },
    { label: "K", weight: 1 },
    { label: "L", weight: 1 },
    { label: ";", subLabel: ":", weight: 1 },
    { label: "'", subLabel: '"', weight: 1 },
    { label: "return", weight: 1.72, align: "right" },
  ],
  // Row 4: Shift row
  [
    { label: "shift", weight: 2.28, align: "left" },
    { label: "Z", weight: 1 },
    { label: "X", weight: 1 },
    { label: "C", weight: 1 },
    { label: "V", weight: 1 },
    { label: "B", weight: 1 },
    { label: "N", weight: 1 },
    { label: "M", weight: 1 },
    { label: ",", subLabel: "<", weight: 1 },
    { label: ".", subLabel: ">", weight: 1 },
    { label: "/", subLabel: "?", weight: 1 },
    { label: "shift", weight: 2.22, align: "right" },
  ],
  // Row 5: Modifiers, spacebar, inverted-T arrow cluster
  [
    { label: "fn", weight: 1.0, align: "left" },
    { label: "control", subLabel: "⌃", weight: 1.0 },
    { label: "option", subLabel: "⌥", weight: 1.0 },
    { label: "command", subLabel: "⌘", weight: 1.25 },
    { label: "", weight: 5.25 },
    { label: "command", subLabel: "⌘", weight: 1.25 },
    { label: "option", subLabel: "⌥", weight: 1.0 },
    { label: "◀", weight: 0.92 },
    { label: "", weight: 0.92, splitArrows: true },
    { label: "▶", weight: 0.91 },
  ],
];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

interface KeyboardTextures {
  readonly colorMap: THREE.CanvasTexture;
  readonly bumpMap: THREE.CanvasTexture;
  readonly roughnessMap: THREE.CanvasTexture;
  readonly dispose: () => void;
}

function createKeyboardTextures(): KeyboardTextures {
  const W = 2048;
  const H = 1024;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bctx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = W;
  roughCanvas.height = H;
  const rctx = roughCanvas.getContext("2d");

  if (ctx && bctx && rctx) {
    // Double-anodized matte-black keyboard deck well
    ctx.fillStyle = "#0e1014";
    ctx.fillRect(0, 0, W, H);

    // Low base height for well floor
    bctx.fillStyle = "#121212";
    bctx.fillRect(0, 0, W, H);

    // Matte-anodized well floor roughness (~0.72)
    rctx.fillStyle = "#b8b8b8";
    rctx.fillRect(0, 0, W, H);

    const padX = 28;
    const padY = 26;
    const gapX = 15;
    const gapY = 16;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;

    // Modern MacBook Pro 14" has a full-height function row
    const rowHeights = [0.95, 1.0, 1.0, 1.0, 1.0, 1.08];
    const totalRowWeight = rowHeights.reduce((acc, v) => acc + v, 0);
    const availH = innerH - gapY * (KEYBOARD_ROWS.length - 1);

    const drawKeycap = (
      x: number,
      y: number,
      w: number,
      h: number,
      label: string,
      subLabel: string | undefined,
      isTouchId: boolean,
      align: "left" | "right" | "center",
      homingBar: boolean,
      fontSizeOverride: number | undefined,
      isModifierRow: boolean,
    ): void => {
      const capRadius = 13;

      // Deep scissor-switch perimeter shadow pocket
      drawRoundedRect(ctx, x - 3, y - 2, w + 6, h + 6, capRadius + 2);
      ctx.fillStyle = "#050608";
      ctx.fill();

      // Sculpted keycap base with subtle top-lit & lower-skirt shading
      const capGrad = ctx.createLinearGradient(x, y, x, y + h);
      capGrad.addColorStop(0.0, "#272a31");
      capGrad.addColorStop(0.08, "#1e2026");
      capGrad.addColorStop(0.5, "#191b20");
      capGrad.addColorStop(0.9, "#15171c");
      capGrad.addColorStop(1.0, "#101216");

      drawRoundedRect(ctx, x, y, w, h, capRadius);
      ctx.fillStyle = capGrad;
      ctx.fill();

      // Subtle concave keycap dish shading in center
      const dishGrad = ctx.createRadialGradient(
        x + w * 0.5,
        y + h * 0.48,
        Math.min(w, h) * 0.08,
        x + w * 0.5,
        y + h * 0.5,
        Math.max(w, h) * 0.56,
      );
      dishGrad.addColorStop(0, "rgba(0, 0, 0, 0.16)");
      dishGrad.addColorStop(0.7, "rgba(0, 0, 0, 0.04)");
      dishGrad.addColorStop(1, "rgba(255, 255, 255, 0.03)");
      drawRoundedRect(ctx, x + 3, y + 3, w - 6, h - 6, capRadius - 2);
      ctx.fillStyle = dishGrad;
      ctx.fill();

      // Crisp micro-bevel top edge highlight
      drawRoundedRect(ctx, x + 1.2, y + 1.2, w - 2.4, h - 2.4, capRadius - 1);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.095)";
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Bump map: raised beveled keycap with sculpted concave dish
      drawRoundedRect(bctx, x, y, w, h, capRadius);
      bctx.fillStyle = "#dadada";
      bctx.fill();
      drawRoundedRect(bctx, x + 5, y + 5, w - 10, h - 10, capRadius - 3);
      bctx.fillStyle = "#c4c4c4";
      bctx.fill();
      drawRoundedRect(bctx, x + 12, y + 12, w - 24, h - 24, Math.max(4, capRadius - 6));
      bctx.fillStyle = "#b4b4b4";
      bctx.fill();

      // Roughness map: satin-smooth keycap top (~0.48), slightly glossier micro-bevel (~0.32)
      drawRoundedRect(rctx, x, y, w, h, capRadius);
      rctx.fillStyle = "#545454";
      rctx.fill();
      drawRoundedRect(rctx, x + 4, y + 4, w - 8, h - 8, capRadius - 2);
      rctx.fillStyle = "#7a7a7a";
      rctx.fill();

      if (isTouchId) {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const ringR = Math.min(w, h) * 0.34;

        // Recessed sapphire-crystal Touch ID sensor
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.fillStyle = "#0b0d11";
        ctx.fill();

        // Fine machined metallic chamfer ring
        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(218, 224, 234, 0.44)";
        ctx.lineWidth = 3.0;
        ctx.stroke();

        // Subtle inner shadow ring
        ctx.beginPath();
        ctx.arc(cx, cy, ringR - 2.5, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(0, 0, 0, 0.6)";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Bump depression for Touch ID sensor
        bctx.beginPath();
        bctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        bctx.fillStyle = "#7c7c7c";
        bctx.fill();

        // Glossy sapphire sensor roughness (~0.18)
        rctx.beginPath();
        rctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        rctx.fillStyle = "#2e2e2e";
        rctx.fill();
        return;
      }

      // Tactile homing bars on F and J
      if (homingBar) {
        const barW = 24;
        const barH = 3.5;
        const bx = x + (w - barW) / 2;
        const by = y + h - 18;
        drawRoundedRect(ctx, bx, by, barW, barH, 1.75);
        ctx.fillStyle = "rgba(235, 240, 248, 0.36)";
        ctx.fill();

        drawRoundedRect(bctx, bx, by, barW, barH, 1.75);
        bctx.fillStyle = "#f4f4f4";
        bctx.fill();
      }

      if (label.length === 0) {
        return;
      }

      const fontFamily =
        '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif';
      ctx.textBaseline = "middle";

      if (isModifierRow && subLabel) {
        // Bottom-row modifier keys: symbol on upper corner, label on bottom
        ctx.font = `500 22px ${fontFamily}`;
        ctx.fillStyle = "rgba(240, 244, 250, 0.82)";
        ctx.textAlign = "right";
        ctx.fillText(subLabel, x + w - 16, y + h * 0.3);

        ctx.font = `500 17px ${fontFamily}`;
        ctx.fillStyle = "rgba(234, 239, 246, 0.72)";
        ctx.textAlign = "center";
        ctx.fillText(label, x + w / 2, y + h * 0.72);
        return;
      }

      if (subLabel) {
        // Dual-legend key (numbers / punctuation)
        ctx.textAlign = "center";
        ctx.font = `500 20px ${fontFamily}`;
        ctx.fillStyle = "rgba(226, 232, 242, 0.66)";
        ctx.fillText(subLabel, x + w / 2, y + h * 0.3);

        ctx.font = `500 26px ${fontFamily}`;
        ctx.fillStyle = "rgba(244, 247, 252, 0.88)";
        ctx.fillText(label, x + w / 2, y + h * 0.68);
        return;
      }

      const isSingleChar = label.length <= 2;
      const fSize = fontSizeOverride ?? (isSingleChar ? 29 : 19);
      ctx.font = `500 ${fSize}px ${fontFamily}`;
      ctx.fillStyle = "rgba(242, 246, 252, 0.84)";

      if (align === "left") {
        ctx.textAlign = "left";
        ctx.fillText(label, x + 16, y + h * 0.72);
      } else if (align === "right") {
        ctx.textAlign = "right";
        ctx.fillText(label, x + w - 16, y + h * 0.72);
      } else {
        ctx.textAlign = "center";
        ctx.fillText(label, x + w / 2, y + h / 2 + 1);
      }
    };

    let curY = padY;
    for (let r = 0; r < KEYBOARD_ROWS.length; r++) {
      const row = KEYBOARD_ROWS[r];
      const rw = rowHeights[r] ?? 1.0;
      if (!row) continue;

      const rowH = (availH * rw) / totalRowWeight;
      const totalKeyWeight = row.reduce((acc, k) => acc + k.weight, 0);
      const availW = innerW - gapX * (row.length - 1);

      let curX = padX;
      for (let c = 0; c < row.length; c++) {
        const key = row[c];
        if (!key) continue;
        const keyW = (availW * key.weight) / totalKeyWeight;

        if (key.splitArrows) {
          const arrowGap = 9;
          const halfH = (rowH - arrowGap) / 2;
          drawKeycap(
            curX,
            curY,
            keyW,
            halfH,
            "▲",
            undefined,
            false,
            "center",
            false,
            17,
            false,
          );
          drawKeycap(
            curX,
            curY + halfH + arrowGap,
            keyW,
            halfH,
            "▼",
            undefined,
            false,
            "center",
            false,
            17,
            false,
          );
        } else if (r === 5 && (key.label === "◀" || key.label === "▶")) {
          const arrowGap = 9;
          const halfH = (rowH - arrowGap) / 2;
          drawKeycap(
            curX,
            curY + halfH + arrowGap,
            keyW,
            halfH,
            key.label,
            undefined,
            false,
            "center",
            false,
            17,
            false,
          );
        } else {
          drawKeycap(
            curX,
            curY,
            keyW,
            rowH,
            key.label,
            key.subLabel,
            key.touchId === true,
            key.align ?? "center",
            key.homingBar === true,
            r === 0 ? 19 : undefined,
            r === 5,
          );
        }

        curX += keyW + gapX;
      }

      curY += rowH + gapY;
    }
  }

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;
  colorMap.needsUpdate = true;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.colorSpace = THREE.NoColorSpace;
  bumpMap.anisotropy = 8;
  bumpMap.needsUpdate = true;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.anisotropy = 8;
  roughnessMap.needsUpdate = true;

  return {
    colorMap,
    bumpMap,
    roughnessMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}

function createSpeakerGrilleTexture(): THREE.CanvasTexture {
  const W = 128;
  const H = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  if (ctx) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(10, 12, 16, 0.78)";
    const cols = 7;
    const rows = 58;
    const stepX = W / (cols + 1);
    const stepY = H / (rows + 1);

    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        // Subtle staggered micro-perforation pattern
        const offsetX = r % 2 === 0 ? stepX * 0.25 : -stepX * 0.25;
        const cx = c * stepX + offsetX;
        const cy = r * stepY;
        ctx.beginPath();
        ctx.arc(cx, cy, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function aluminumPalette(mode: ThemeMode): {
  readonly chassis: number;
  readonly trackpad: number;
  readonly trackpadRim: number;
} {
  if (mode === "dark") {
    // Space Black anodized aluminum
    return {
      chassis: 0x2b2e34,
      trackpad: 0x24272d,
      trackpadRim: 0x181a1f,
    };
  }
  // Silver anodized aluminum
  return {
    chassis: 0xd0d4da,
    trackpad: 0xc5cad1,
    trackpadRim: 0xaab0ba,
  };
}

export function buildMacBookPro(
  screenTexture: THREE.Texture,
  mode: ThemeMode,
): MacBookProAssembly {
  const group = new THREE.Group();
  group.name = "MacBookPro14";

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const palette = aluminumPalette(mode);

  // Shared bead-blasted anodized aluminum
  const aluminumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(palette.chassis),
      metalness: 0.87,
      roughness: 0.25,
      clearcoat: 0.12,
      clearcoatRoughness: 0.3,
      envMapIntensity: 1.1,
    }),
  );

  const darkRecessMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x0d0f13),
      metalness: 0.42,
      roughness: 0.56,
    }),
  );

  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x141518),
      metalness: 0.04,
      roughness: 0.9,
    }),
  );

  const hingeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x121419),
      metalness: 0.3,
      roughness: 0.44,
    }),
  );

  const portMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x08090c),
      metalness: 0.72,
      roughness: 0.34,
    }),
  );

  const portTongueMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x20242c),
      metalness: 0.65,
      roughness: 0.4,
    }),
  );

  // ---------------------------------------------------------------------------
  // 1. CNC Unibody Slab Base (312.6 × 221.2 × 11.2 mm)
  // ---------------------------------------------------------------------------
  const baseShape = createRoundedRectShape(
    BASE_W - BASE_BEVEL_SIZE * 2,
    BASE_D - BASE_BEVEL_SIZE * 2,
    BASE_CORNER_R - BASE_BEVEL_SIZE,
  );
  const baseGeo = trackGeo(
    new THREE.ExtrudeGeometry(baseShape, {
      depth: BASE_H - BASE_BEVEL_THICK * 2,
      bevelEnabled: true,
      bevelThickness: BASE_BEVEL_THICK,
      bevelSize: BASE_BEVEL_SIZE,
      bevelSegments: 5,
      curveSegments: 20,
    }),
  );
  // Extrude along +Y so bottom rests on y = FOOT_H and top deck is at DECK_TOP_Y
  baseGeo.rotateX(-Math.PI / 2);
  baseGeo.translate(0, FOOT_H + BASE_BEVEL_THICK, 0);

  const baseMesh = new THREE.Mesh(baseGeo, aluminumMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 4 low-profile rubber feet with thin machined aluminum outer rings
  const footGeo = trackGeo(
    new THREE.CylinderGeometry(FOOT_RADIUS * 0.94, FOOT_RADIUS, FOOT_H, 28),
  );
  const footRingGeo = trackGeo(
    new THREE.CylinderGeometry(
      FOOT_RADIUS + 0.011,
      FOOT_RADIUS + 0.011,
      0.005,
      28,
    ),
  );
  const footGrooveGeo = trackGeo(
    new THREE.RingGeometry(FOOT_RADIUS + 0.009, FOOT_RADIUS + 0.014, 28),
  );
  footGrooveGeo.rotateX(Math.PI / 2);

  const footOffsets: readonly (readonly [number, number])[] = [
    [-1.24, -0.83],
    [1.24, -0.83],
    [-1.24, 0.83],
    [1.24, 0.83],
  ];
  for (const [fx, fz] of footOffsets) {
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(fx, FOOT_H / 2, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);

    const ring = new THREE.Mesh(footRingGeo, aluminumMat);
    ring.position.set(fx, FOOT_H - 0.001, fz);
    ring.castShadow = true;
    ring.receiveShadow = true;
    group.add(ring);

    const groove = new THREE.Mesh(footGrooveGeo, darkRecessMat);
    groove.position.set(fx, FOOT_H - 0.0005, fz);
    group.add(groove);
  }

  // Front center thumb-lift notch milled into front lip (width = 0.84)
  const thumbNotchW = 0.84;
  const thumbNotchH = 0.032;
  const thumbNotchShape = createThumbNotchShape(thumbNotchW, thumbNotchH);
  const thumbNotchGeo = trackGeo(
    new THREE.ExtrudeGeometry(thumbNotchShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.003,
      bevelSegments: 2,
      curveSegments: 14,
    }),
  );
  const thumbNotchMesh = new THREE.Mesh(thumbNotchGeo, darkRecessMat);
  thumbNotchMesh.position.set(
    0,
    DECK_TOP_Y - thumbNotchH * 0.52,
    BASE_D / 2 - 0.0165,
  );
  thumbNotchMesh.castShadow = true;
  thumbNotchMesh.receiveShadow = true;
  group.add(thumbNotchMesh);

  // Side I/O port recesses on both flanks
  const portY = FOOT_H + BASE_H * 0.5;
  const addPillPort = (
    side: "left" | "right",
    z: number,
    width: number,
    height: number,
    radius: number,
    withInnerTongue = false,
  ): void => {
    const xSign = side === "left" ? -1 : 1;
    const rotY = side === "left" ? -Math.PI / 2 : Math.PI / 2;

    const pShape = createRoundedRectShape(width, height, radius);
    const pGeo = trackGeo(new THREE.ShapeGeometry(pShape, 12));
    const mesh = new THREE.Mesh(pGeo, portMetalMat);
    mesh.position.set(xSign * (BASE_W / 2 + 0.0008), portY, z);
    mesh.rotation.y = rotY;
    group.add(mesh);

    if (withInnerTongue) {
      const tShape = createRoundedRectShape(width * 0.68, height * 0.24, height * 0.12);
      const tGeo = trackGeo(new THREE.ShapeGeometry(tShape, 6));
      const tongue = new THREE.Mesh(tGeo, portTongueMat);
      tongue.position.set(xSign * (BASE_W / 2 + 0.0013), portY, z);
      tongue.rotation.y = rotY;
      group.add(tongue);
    }
  };

  // Left flank (-BASE_W/2): MagSafe 3 + 2× Thunderbolt 4 USB-C + 3.5mm jack
  addPillPort("left", -0.71, 0.135, 0.036, 0.017, true); // MagSafe 3
  addPillPort("left", -0.47, 0.088, 0.028, 0.014, true); // Thunderbolt 4 #1
  addPillPort("left", -0.3, 0.088, 0.028, 0.014, true); // Thunderbolt 4 #2
  addPillPort("left", -0.11, 0.036, 0.036, 0.018, false); // 3.5mm headphone jack

  // Right flank (+BASE_W/2): HDMI trapezoid + Thunderbolt 4 USB-C + SDXC slot
  const hdmiShape = createHdmiTrapezoidShape(0.145, 0.042);
  const hdmiGeo = trackGeo(new THREE.ShapeGeometry(hdmiShape, 8));
  const hdmiMesh = new THREE.Mesh(hdmiGeo, portMetalMat);
  hdmiMesh.position.set(BASE_W / 2 + 0.0008, portY, -0.66);
  hdmiMesh.rotation.y = Math.PI / 2;
  group.add(hdmiMesh);

  const hdmiTongueShape = createRoundedRectShape(0.095, 0.01, 0.004);
  const hdmiTongueGeo = trackGeo(new THREE.ShapeGeometry(hdmiTongueShape, 4));
  const hdmiTongue = new THREE.Mesh(hdmiTongueGeo, portTongueMat);
  hdmiTongue.position.set(BASE_W / 2 + 0.0013, portY + 0.002, -0.66);
  hdmiTongue.rotation.y = Math.PI / 2;
  group.add(hdmiTongue);

  addPillPort("right", -0.42, 0.088, 0.028, 0.014, true); // Thunderbolt 4 #3
  addPillPort("right", -0.16, 0.24, 0.024, 0.008, false); // SDXC card slot

  // ---------------------------------------------------------------------------
  // 2. Recessed Matte-Black Keyboard Well (2.745 × 1.055) + 2048×1024 Maps
  // ---------------------------------------------------------------------------
  const kbTextures = createKeyboardTextures();

  const wellRimShape = createRoundedRectShape(
    KB_WELL_W + 0.014,
    KB_WELL_D + 0.014,
    0.048,
  );
  const wellRimGeo = trackGeo(new THREE.ShapeGeometry(wellRimShape, 14));
  wellRimGeo.rotateX(-Math.PI / 2);
  const wellRimMesh = new THREE.Mesh(wellRimGeo, darkRecessMat);
  wellRimMesh.position.set(0, DECK_TOP_Y + 0.0006, KB_WELL_Z);
  wellRimMesh.receiveShadow = true;
  group.add(wellRimMesh);

  const kbGeo = trackGeo(new THREE.PlaneGeometry(KB_WELL_W, KB_WELL_D));
  kbGeo.rotateX(-Math.PI / 2);
  const kbMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: kbTextures.colorMap,
      bumpMap: kbTextures.bumpMap,
      bumpScale: 0.016,
      roughnessMap: kbTextures.roughnessMap,
      roughness: 0.85,
      metalness: 0.1,
    }),
  );
  const kbMesh = new THREE.Mesh(kbGeo, kbMat);
  kbMesh.position.set(0, DECK_TOP_Y + 0.0016, KB_WELL_Z);
  kbMesh.castShadow = true;
  kbMesh.receiveShadow = true;
  group.add(kbMesh);

  // Tightly flanking laser-microperforated speaker grilles (0.118 × 0.94 at x = ±1.445)
  const speakerTex = createSpeakerGrilleTexture();
  const speakerMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: speakerTex,
      transparent: true,
      roughness: 0.65,
      metalness: 0.2,
      depthWrite: false,
    }),
  );
  const speakerGeo = trackGeo(new THREE.PlaneGeometry(SPEAKER_W, SPEAKER_D));
  speakerGeo.rotateX(-Math.PI / 2);
  for (const sx of [-SPEAKER_X, SPEAKER_X]) {
    const grille = new THREE.Mesh(speakerGeo, speakerMat);
    grille.position.set(sx, DECK_TOP_Y + 0.0011, KB_WELL_Z);
    grille.receiveShadow = true;
    group.add(grille);
  }

  // ---------------------------------------------------------------------------
  // 3. Force Touch Glass Trackpad (1.30 × 0.815)
  // ---------------------------------------------------------------------------
  const tpRimShape = createRoundedRectShape(
    TRACKPAD_W + 0.016,
    TRACKPAD_D + 0.016,
    0.044,
  );
  const tpRimGeo = trackGeo(new THREE.ShapeGeometry(tpRimShape, 14));
  tpRimGeo.rotateX(-Math.PI / 2);
  const tpRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.trackpadRim),
      metalness: 0.78,
      roughness: 0.34,
    }),
  );
  const tpRimMesh = new THREE.Mesh(tpRimGeo, tpRimMat);
  tpRimMesh.position.set(0, DECK_TOP_Y + 0.0006, TRACKPAD_Z);
  tpRimMesh.receiveShadow = true;
  group.add(tpRimMesh);

  const tpShape = createRoundedRectShape(TRACKPAD_W, TRACKPAD_D, 0.038);
  const tpGeo = trackGeo(new THREE.ShapeGeometry(tpShape, 14));
  tpGeo.rotateX(-Math.PI / 2);
  const tpMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(palette.trackpad),
      metalness: 0.18,
      roughness: 0.18,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      envMapIntensity: 0.75,
    }),
  );
  const tpMesh = new THREE.Mesh(tpGeo, tpMat);
  tpMesh.position.set(0, DECK_TOP_Y + 0.0015, TRACKPAD_Z);
  tpMesh.receiveShadow = true;
  group.add(tpMesh);

  // ---------------------------------------------------------------------------
  // 4. Recessed Matte-Black Clutch Hinge Barrel + Rear Thermal Vent Slot
  // ---------------------------------------------------------------------------
  const hingeY = DECK_TOP_Y - 0.005;
  const hingeZ = -BASE_D / 2 + 0.062;

  const hingeGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 2.08, 24));
  hingeGeo.rotateZ(Math.PI / 2);
  const hingeMesh = new THREE.Mesh(hingeGeo, hingeMat);
  hingeMesh.position.set(0, hingeY, hingeZ);
  hingeMesh.castShadow = true;
  hingeMesh.receiveShadow = true;
  group.add(hingeMesh);

  const ventGeo = trackGeo(new THREE.BoxGeometry(2.18, 0.016, 0.036));
  const ventMesh = new THREE.Mesh(ventGeo, darkRecessMat);
  ventMesh.position.set(0, DECK_TOP_Y - 0.025, -BASE_D / 2 + 0.022);
  ventMesh.castShadow = true;
  ventMesh.receiveShadow = true;
  group.add(ventMesh);

  // ---------------------------------------------------------------------------
  // 5. Ultra-Thin Display Lid (312.2 × 213.5 × 4.3 mm, Hinged at 106°)
  // ---------------------------------------------------------------------------
  const lidPivot = new THREE.Group();
  lidPivot.name = "DisplayLidPivot";
  lidPivot.position.set(0, hingeY + 0.009, hingeZ);
  lidPivot.rotation.x = LID_OPEN_ANGLE;
  group.add(lidPivot);

  const lidCenterY = LID_H / 2 + 0.016;

  // CNC aluminum lid outer shell
  const lidShape = createRoundedRectShape(
    LID_W - LID_BEVEL * 2,
    LID_H - LID_BEVEL * 2,
    LID_CORNER_R - LID_BEVEL,
  );
  const lidGeo = trackGeo(
    new THREE.ExtrudeGeometry(lidShape, {
      depth: LID_THICK - LID_BEVEL * 2,
      bevelEnabled: true,
      bevelThickness: LID_BEVEL,
      bevelSize: LID_BEVEL,
      bevelSegments: 4,
      curveSegments: 20,
    }),
  );
  // Front face of lid shell sits at z = 0
  lidGeo.translate(0, lidCenterY, -LID_THICK + LID_BEVEL);

  const lidMesh = new THREE.Mesh(lidGeo, aluminumMat);
  lidMesh.castShadow = true;
  lidMesh.receiveShadow = true;
  lidPivot.add(lidMesh);

  // Thin perimeter rubber display gasket inside aluminum outer rim
  const gasketShape = createRoundedRectShape(
    LID_W - OUTER_ALUMINUM_RIM * 1.7,
    LID_H - OUTER_ALUMINUM_RIM * 1.7,
    LID_CORNER_R - OUTER_ALUMINUM_RIM * 0.85,
  );
  const gasketGeo = trackGeo(new THREE.ShapeGeometry(gasketShape, 18));
  const gasketMesh = new THREE.Mesh(gasketGeo, rubberMat);
  gasketMesh.position.set(0, lidCenterY, 0.0009);
  lidPivot.add(gasketMesh);

  // Low-glare matte-satin black glass bezel (1.2 mm aluminum rim exposed around edge)
  const bezelShape = createRoundedRectShape(
    LID_W - OUTER_ALUMINUM_RIM * 2,
    LID_H - OUTER_ALUMINUM_RIM * 2,
    LID_CORNER_R - OUTER_ALUMINUM_RIM,
  );
  const bezelGeo = trackGeo(new THREE.ShapeGeometry(bezelShape, 18));
  const bezelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x08090c),
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.15,
      clearcoatRoughness: 0.32,
      envMapIntensity: 0.25,
    }),
  );
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.position.set(0, lidCenterY, 0.0018);
  bezelMesh.castShadow = true;
  bezelMesh.receiveShadow = true;
  lidPivot.add(bezelMesh);

  // Glare-free Liquid Retina XDR active screen (exact 0.050 top, 0.121 chin, 0.0505 sides)
  const screenCenterY =
    lidCenterY + LID_H / 2 - TOP_BEZEL_TOTAL - SCREEN_H / 2;
  const screenGeo = trackGeo(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H));
  const screenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: screenTexture,
      toneMapped: false,
    }),
  );
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, screenCenterY, 0.003);
  screenMesh.castShadow = false;
  screenMesh.receiveShadow = false;
  lidPivot.add(screenMesh);

  // Top-center camera notch (0.335 × 0.068) with rounded bottom corners
  const notchW = 0.335;
  const notchH = 0.068;
  const notchShape = createNotchShape(notchW, notchH, 0.02);
  const notchGeo = trackGeo(new THREE.ShapeGeometry(notchShape, 10));
  const notchMesh = new THREE.Mesh(notchGeo, bezelMat);
  notchMesh.position.set(
    0,
    screenCenterY + SCREEN_H / 2 - notchH / 2 + 0.002,
    0.0042,
  );
  notchMesh.castShadow = false;
  notchMesh.receiveShadow = false;
  lidPivot.add(notchMesh);

  // Dark sapphire FaceTime camera lens + subtle green LED off-dot
  const lensY = screenCenterY + SCREEN_H / 2 - notchH * 0.48;
  const lensHousingGeo = trackGeo(new THREE.CircleGeometry(0.013, 20));
  const lensHousingMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0b101d),
      roughness: 0.12,
      metalness: 0.3,
      clearcoat: 0.55,
      clearcoatRoughness: 0.1,
      envMapIntensity: 0.35,
    }),
  );
  const lensHousingMesh = new THREE.Mesh(lensHousingGeo, lensHousingMat);
  lensHousingMesh.position.set(0, lensY, 0.0049);
  lidPivot.add(lensHousingMesh);

  const lensCoreGeo = trackGeo(new THREE.CircleGeometry(0.0075, 18));
  const lensCoreMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0d1b36),
      roughness: 0.06,
      metalness: 0.45,
      clearcoat: 0.85,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.55,
    }),
  );
  const lensCoreMesh = new THREE.Mesh(lensCoreGeo, lensCoreMat);
  lensCoreMesh.position.set(0, lensY, 0.0053);
  lidPivot.add(lensCoreMesh);

  const ledGeo = trackGeo(new THREE.CircleGeometry(0.0036, 12));
  const ledMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x0b1f12),
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  const ledMesh = new THREE.Mesh(ledGeo, ledMat);
  ledMesh.position.set(0.028, lensY, 0.0051);
  lidPivot.add(ledMesh);

  const setThemeMode = (nextMode: ThemeMode): void => {
    const next = aluminumPalette(nextMode);
    aluminumMat.color.setHex(next.chassis);
    tpMat.color.setHex(next.trackpad);
    tpRimMat.color.setHex(next.trackpadRim);
  };

  const dispose = (): void => {
    kbTextures.dispose();
    speakerTex.dispose();
    for (const g of geometries) {
      g.dispose();
    }
    for (const m of materials) {
      m.dispose();
    }
  };

  return {
    group,
    screenMat,
    bezelMat,
    setThemeMode,
    dispose,
  };
}
