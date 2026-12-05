import { VAPOR_FONT_FAMILY } from "@vaportown/ui/typography";
import * as THREE from "three";
import type { ThemeMode } from "../types.js";

export interface MacBookProAssembly {
  readonly group: THREE.Group;
  readonly screenMat: THREE.MeshBasicMaterial;
  readonly bezelMat: THREE.MeshPhysicalMaterial;
  readonly setThemeMode: (mode: ThemeMode) => void;
  readonly setLighting: (
    keyboardBacklight: number,
    screenGlowIntensity: number,
    screenTintHex: string,
  ) => void;
  readonly dispose: () => void;
}

export type MacBookAirAssembly = MacBookProAssembly;

// -----------------------------------------------------------------------------
// Exact Apple MacBook Air 13.6" (M3/M4) CAD Dimensions
// Scale: 1 Three.js unit = 10 cm = 100 mm
// Closed height: 11.3 mm (0.113 units)
// -----------------------------------------------------------------------------
const BASE_W = 3.041; // 304.1 mm
const BASE_D = 2.15; // 215.0 mm
const BASE_H = 0.074; // 7.4 mm razor-thin unibody base
const BASE_CORNER_R = 0.135; // 13.5 mm corner radius
const BASE_BEVEL_SIZE = 0.006; // crisp CNC micro-bevel
const BASE_BEVEL_THICK = 0.007;
const FOOT_H = 0.009; // 0.9 mm low-profile rubber feet
const FOOT_RADIUS = 0.088; // 8.8 mm foot radius

const DECK_TOP_Y = FOOT_H + BASE_H;

const LID_W = 3.038; // 303.8 mm
const LID_H = 2.085; // 208.5 mm
const LID_THICK = 0.036; // 3.6 mm wafer-thin aluminum lid
const LID_CORNER_R = 0.134; // 13.4 mm corner radius
const LID_BEVEL = 0.005;
/** 106° open = 16° tilted back from vertical (-0.28 rad) */
const LID_OPEN_ANGLE = -0.28;

// Active 13.6" Liquid Retina display area (rounded screen corners)
const SCREEN_W = 2.942; // 294.2 mm -> 4.8 mm razor-thin side bezels
const SCREEN_H = 1.912; // 191.2 mm -> 4.8 mm top bezel, 12.5 mm bottom chin
const TOP_BEZEL_TOTAL = 0.048;
const SCREEN_TOP_CORNER_R = 0.072; // unmistakably rounded top screen corners
const SCREEN_BOTTOM_CORNER_R = 0.036; // smooth rounded bottom screen corners
const OUTER_ALUMINUM_RIM = 0.011; // 1.1 mm CNC aluminum perimeter rim

// Minimalist MacBook Air deck: Magic Keyboard well + Force Touch trackpad
// (No flanking speaker grilles — four-speaker system is hidden inside the hinge)
const KB_WELL_W = 2.68;
const KB_WELL_D = 1.01;
const KB_WELL_Z = -0.32;

const TRACKPAD_W = 1.22;
const TRACKPAD_D = 0.77;
const TRACKPAD_Z = 0.62;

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

function createRoundedScreenShape(
  width: number,
  height: number,
  topRadius: number,
  bottomRadius: number,
): THREE.Shape {
  const shape = new THREE.Shape();
  const hw = width / 2;
  const hh = height / 2;
  const tr = Math.min(topRadius, hw, hh);
  const br = Math.min(bottomRadius, hw, hh);

  shape.moveTo(-hw + br, -hh);
  shape.lineTo(hw - br, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + br);
  shape.lineTo(hw, hh - tr);
  shape.quadraticCurveTo(hw, hh, hw - tr, hh);
  shape.lineTo(-hw + tr, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - tr);
  shape.lineTo(-hw, -hh + br);
  shape.quadraticCurveTo(-hw, -hh, -hw + br, -hh);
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
  readonly emissiveMap: THREE.CanvasTexture;
  readonly dispose: () => void;
}

function createKeyboardTextures(): KeyboardTextures {
  const W = 2048;
  const H = 1024;

  const legends: Array<() => void> = [];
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

  const emissiveCanvas = document.createElement("canvas");
  emissiveCanvas.width = W;
  emissiveCanvas.height = H;
  const ectx = emissiveCanvas.getContext("2d");

  const legendCanvas = document.createElement("canvas");
  legendCanvas.width = W;
  legendCanvas.height = H;
  const lctx = legendCanvas.getContext("2d");

  if (ctx && bctx && rctx && ectx) {
    // Double-anodized matte-black keyboard deck well
    ctx.fillStyle = "#0e1014";
    ctx.fillRect(0, 0, W, H);

    // Low base height for well floor
    bctx.fillStyle = "#121212";
    bctx.fillRect(0, 0, W, H);

    // Matte-anodized well floor roughness (~0.72)
    rctx.fillStyle = "#b8b8b8";
    rctx.fillRect(0, 0, W, H);

    // Pure black baseline emissive map (opaque aluminum deck & keycap tops block LED light)
    ectx.fillStyle = "#000000";
    ectx.fillRect(0, 0, W, H);

    const padX = 28;
    const padY = 26;
    const gapX = 15;
    const gapY = 16;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;

    // Modern MacBook Air 13.6" has a full-height function row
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

      // Emissive underlit scissor-switch skirt halo:
      // 1) Multi-pass concentric translucent strokes (avoids 200+ slow 2D canvas shadowBlur passes!)
      drawRoundedRect(ectx, x - 2.0, y - 2.0, w + 4.0, h + 4.0, capRadius + 2);
      ectx.strokeStyle = "rgba(176, 208, 255, 0.24)";
      ectx.lineWidth = 5.2;
      ectx.stroke();

      drawRoundedRect(ectx, x - 0.6, y - 0.6, w + 1.2, h + 1.2, capRadius);
      ectx.strokeStyle = "rgba(206, 228, 255, 0.72)";
      ectx.lineWidth = 2.4;
      ectx.stroke();

      // 2) Opaque double-shot / painted matte-black keycap top surface blocks light except laser-etched legends!
      drawRoundedRect(
        ectx,
        x + 2.3,
        y + 2.3,
        w - 4.6,
        h - 4.6,
        Math.max(2, capRadius - 2),
      );
      ectx.fillStyle = "#000000";
      ectx.fill();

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

      // Tactile homing bars on F and J (subtle backlit edge translucency)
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

        drawRoundedRect(ectx, bx, by, barW, barH, 1.75);
        ectx.fillStyle = "rgba(214, 232, 255, 0.58)";
        ectx.fill();
      }

      // Subtle Apple caps-lock micro-pinhole indicator on left corner
      if (label === "caps lock") {
        ctx.beginPath();
        ctx.arc(x + 19, y + 20, 2.6, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(180, 195, 205, 0.28)";
        ctx.fill();
      }

      if (label.length === 0) {
        return;
      }

      legends.push(() => {
        if (!lctx) return;
        lctx.textBaseline = "middle";

        if (isModifierRow && subLabel) {
          // Bottom-row modifier keys: symbol on upper corner, label on bottom
          lctx.font = `500 22px ${VAPOR_FONT_FAMILY}`;
          lctx.fillStyle = "rgba(240, 244, 250, 0.86)";
          lctx.textAlign = "right";
          lctx.fillText(subLabel, x + w - 16, y + h * 0.3);

          lctx.font = `500 17px ${VAPOR_FONT_FAMILY}`;
          lctx.fillStyle = "rgba(234, 239, 246, 0.78)";
          lctx.textAlign = "center";
          lctx.fillText(label, x + w / 2, y + h * 0.72);
          return;
        }

        if (subLabel) {
          // Dual-legend key (numbers / punctuation)
          lctx.textAlign = "center";
          lctx.font = `500 20px ${VAPOR_FONT_FAMILY}`;
          lctx.fillStyle = "rgba(226, 232, 242, 0.74)";
          lctx.fillText(subLabel, x + w / 2, y + h * 0.3);

          lctx.font = `500 26px ${VAPOR_FONT_FAMILY}`;
          lctx.fillStyle = "rgba(244, 247, 252, 0.92)";
          lctx.fillText(label, x + w / 2, y + h * 0.68);
          return;
        }

        const isSingleChar = label.length <= 2;
        const fSize = fontSizeOverride ?? (isSingleChar ? 29 : 19);
        lctx.font = `500 ${fSize}px ${VAPOR_FONT_FAMILY}`;
        lctx.fillStyle = "rgba(242, 246, 252, 0.88)";

        if (align === "left") {
          lctx.textAlign = "left";
          lctx.fillText(label, x + 16, y + h * 0.72);
        } else if (align === "right") {
          lctx.textAlign = "right";
          lctx.fillText(label, x + w - 16, y + h * 0.72);
        } else {
          lctx.textAlign = "center";
          lctx.fillText(label, x + w / 2, y + h / 2 + 1);
        }
      });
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

  const emissiveMap = new THREE.CanvasTexture(emissiveCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.anisotropy = 8;
  emissiveMap.needsUpdate = true;

  // The keyboard is a one-shot GPU texture. Rasterize legends after the face
  // loads so a cold visit cannot bake a fallback into the rest of the session.
  let disposed = false;
  const paintLegends = () => {
    if (disposed) return;
    for (const draw of legends) draw();
    legends.length = 0;
    if (ctx && typeof ctx.drawImage === "function") {
      ctx.drawImage(legendCanvas, 0, 0);
    }
    if (ectx && typeof ectx.drawImage === "function") {
      ectx.globalAlpha = 0.45;
      ectx.drawImage(legendCanvas, -1.6, 0);
      ectx.drawImage(legendCanvas, 1.6, 0);
      ectx.drawImage(legendCanvas, 0, -1.6);
      ectx.drawImage(legendCanvas, 0, 1.6);
      ectx.globalAlpha = 1.0;
      ectx.drawImage(legendCanvas, 0, 0);
    }
    colorMap.needsUpdate = true;
    emissiveMap.needsUpdate = true;
  };
  void document.fonts.load(`400 22px ${VAPOR_FONT_FAMILY}`).then(paintLegends, paintLegends);

  return {
    colorMap,
    bumpMap,
    roughnessMap,
    emissiveMap,
    dispose: () => {
      disposed = true;
      legends.length = 0;
      colorMap.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
      emissiveMap.dispose();
    },
  };
}

function aluminumPalette(mode: ThemeMode): {
  readonly chassis: number;
  readonly trackpad: number;
  readonly trackpadRim: number;
} {
  if (mode === "dark") {
    // Space Gray / Midnight-inspired sleek anodized aluminum
    return {
      chassis: 0x2d3139,
      trackpad: 0x252931,
      trackpadRim: 0x191c22,
    };
  }
  // Starlight-Silver anodized aluminum
  return {
    chassis: 0xd6d9df,
    trackpad: 0xcbd0d7,
    trackpadRim: 0xb1b6c0,
  };
}

export function buildMacBookPro(
  screenTexture: THREE.Texture,
  mode: ThemeMode,
): MacBookProAssembly {
  const group = new THREE.Group();
  group.name = "MacBookAir13";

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
  // 1. Razor-Thin CNC Unibody Slab Base (304.1 × 215.0 × 7.4 mm)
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

  // 4 ultra-low-profile dark rubber feet with thin machined aluminum outer rings
  const footGeo = trackGeo(
    new THREE.CylinderGeometry(FOOT_RADIUS * 0.94, FOOT_RADIUS, FOOT_H, 28),
  );
  const footRingGeo = trackGeo(
    new THREE.CylinderGeometry(
      FOOT_RADIUS + 0.01,
      FOOT_RADIUS + 0.01,
      0.003,
      28,
    ),
  );
  const footGrooveGeo = trackGeo(
    new THREE.RingGeometry(FOOT_RADIUS + 0.008, FOOT_RADIUS + 0.013, 28),
  );
  footGrooveGeo.rotateX(Math.PI / 2);

  const footOffsets: readonly (readonly [number, number])[] = [
    [-1.2, -0.8],
    [1.2, -0.8],
    [-1.2, 0.8],
    [1.2, 0.8],
  ];
  for (const [fx, fz] of footOffsets) {
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(fx, FOOT_H / 2, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);

    const ring = new THREE.Mesh(footRingGeo, aluminumMat);
    ring.position.set(fx, FOOT_H - 0.0008, fz);
    ring.castShadow = true;
    ring.receiveShadow = true;
    group.add(ring);

    const groove = new THREE.Mesh(footGrooveGeo, darkRecessMat);
    groove.position.set(fx, FOOT_H - 0.0004, fz);
    group.add(groove);
  }

  // Subtle front center crescent thumb-lift notch milled into front lip (width = 0.78)
  const thumbNotchW = 0.78;
  const thumbNotchH = 0.022;
  const thumbNotchShape = createThumbNotchShape(thumbNotchW, thumbNotchH);
  const thumbNotchGeo = trackGeo(
    new THREE.ExtrudeGeometry(thumbNotchShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
      curveSegments: 14,
    }),
  );
  const thumbNotchMesh = new THREE.Mesh(thumbNotchGeo, darkRecessMat);
  thumbNotchMesh.position.set(
    0,
    DECK_TOP_Y - thumbNotchH * 0.5,
    BASE_D / 2 - 0.0145,
  );
  thumbNotchMesh.castShadow = true;
  thumbNotchMesh.receiveShadow = true;
  group.add(thumbNotchMesh);

  // Minimalist MacBook Air I/O port recesses on both flanks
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
      const tShape = createRoundedRectShape(
        width * 0.68,
        height * 0.24,
        height * 0.12,
      );
      const tGeo = trackGeo(new THREE.ShapeGeometry(tShape, 6));
      const tongue = new THREE.Mesh(tGeo, portTongueMat);
      tongue.position.set(xSign * (BASE_W / 2 + 0.0013), portY, z);
      tongue.rotation.y = rotY;
      group.add(tongue);
    }
  };

  // Left flank (-BASE_W/2): MagSafe 3 + 2× Thunderbolt / USB-C
  addPillPort("left", -0.68, 0.13, 0.028, 0.013, true); // MagSafe 3
  addPillPort("left", -0.46, 0.086, 0.024, 0.012, true); // Thunderbolt #1
  addPillPort("left", -0.3, 0.086, 0.024, 0.012, true); // Thunderbolt #2

  // Right flank (+BASE_W/2): 3.5mm headphone jack ONLY
  addPillPort("right", -0.66, 0.032, 0.032, 0.016, false); // 3.5mm headphone jack

  // ---------------------------------------------------------------------------
  // 2. Recessed Matte-Black Magic Keyboard Well (2.68 × 1.01) + 2048×1024 Maps
  // ---------------------------------------------------------------------------
  const kbTextures = createKeyboardTextures();

  const wellRimShape = createRoundedRectShape(
    KB_WELL_W + 0.014,
    KB_WELL_D + 0.014,
    0.046,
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
      bumpScale: 0.015,
      roughnessMap: kbTextures.roughnessMap,
      roughness: 0.85,
      metalness: 0.1,
      emissive: new THREE.Color(0xdbeafe),
      emissiveMap: kbTextures.emissiveMap,
      emissiveIntensity: 0.05,
    }),
  );
  const kbMesh = new THREE.Mesh(kbGeo, kbMat);
  kbMesh.position.set(0, DECK_TOP_Y + 0.0015, KB_WELL_Z);
  kbMesh.castShadow = true;
  kbMesh.receiveShadow = true;
  group.add(kbMesh);

  // ---------------------------------------------------------------------------
  // 3. Sleek Force Touch Glass Trackpad (1.22 × 0.77)
  // ---------------------------------------------------------------------------
  const tpRimShape = createRoundedRectShape(
    TRACKPAD_W + 0.014,
    TRACKPAD_D + 0.014,
    0.042,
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

  const tpShape = createRoundedRectShape(TRACKPAD_W, TRACKPAD_D, 0.036);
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
  tpMesh.position.set(0, DECK_TOP_Y + 0.0014, TRACKPAD_Z);
  tpMesh.receiveShadow = true;
  group.add(tpMesh);

  // ---------------------------------------------------------------------------
  // 4. Recessed Matte-Black Clutch Hinge Barrel (Hidden Four-Speaker Channel)
  // ---------------------------------------------------------------------------
  const hingeY = DECK_TOP_Y - 0.004;
  const hingeZ = -BASE_D / 2 + 0.056;

  const hingeGeo = trackGeo(new THREE.CylinderGeometry(0.024, 0.024, 2.02, 24));
  hingeGeo.rotateZ(Math.PI / 2);
  const hingeMesh = new THREE.Mesh(hingeGeo, hingeMat);
  hingeMesh.position.set(0, hingeY, hingeZ);
  hingeMesh.castShadow = true;
  hingeMesh.receiveShadow = true;
  group.add(hingeMesh);

  const hingeChannelGeo = trackGeo(new THREE.BoxGeometry(2.08, 0.01, 0.028));
  const hingeChannelMesh = new THREE.Mesh(hingeChannelGeo, darkRecessMat);
  hingeChannelMesh.position.set(0, DECK_TOP_Y - 0.016, -BASE_D / 2 + 0.02);
  hingeChannelMesh.castShadow = true;
  hingeChannelMesh.receiveShadow = true;
  group.add(hingeChannelMesh);

  // ---------------------------------------------------------------------------
  // 5. Wafer-Thin Display Lid (303.8 × 208.5 × 3.6 mm, Hinged at 106°)
  // ---------------------------------------------------------------------------
  const lidPivot = new THREE.Group();
  lidPivot.name = "DisplayLidPivot";
  lidPivot.position.set(0, hingeY + 0.007, hingeZ);
  lidPivot.rotation.x = LID_OPEN_ANGLE;
  group.add(lidPivot);

  const lidCenterY = LID_H / 2 + 0.014;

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

  // Low-glare matte-satin black glass bezel (1.1 mm aluminum rim exposed around edge)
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

  // Glare-free Liquid Retina 13.6" active screen with ROUNDED corners
  // (exact 0.048 top/side bezels, 0.125 bottom chin)
  const screenCenterY =
    lidCenterY + LID_H / 2 - TOP_BEZEL_TOTAL - SCREEN_H / 2;
  const screenShape = createRoundedScreenShape(
    SCREEN_W,
    SCREEN_H,
    SCREEN_TOP_CORNER_R,
    SCREEN_BOTTOM_CORNER_R,
  );
  const screenGeo = trackGeo(new THREE.ShapeGeometry(screenShape, 16));

  // Normalize ShapeGeometry world-space UVs to [0..1] edge-to-edge
  const screenPosAttr = screenGeo.attributes.position;
  const screenUvAttr = screenGeo.attributes.uv;
  if (screenPosAttr && screenUvAttr) {
    for (let i = 0; i < screenPosAttr.count; i++) {
      const x = screenPosAttr.getX(i);
      const y = screenPosAttr.getY(i);
      screenUvAttr.setXY(
        i,
        (x + SCREEN_W / 2) / SCREEN_W,
        (y + SCREEN_H / 2) / SCREEN_H,
      );
    }
    screenUvAttr.needsUpdate = true;
  }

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

  // Soft atmospheric Liquid Retina display glow behind/around lid + real-space terminal light spill onto deck
  const screenHaloGeo = trackGeo(
    new THREE.PlaneGeometry(SCREEN_W + 0.95, SCREEN_H + 0.75),
  );
  const screenHaloColor = new THREE.Color(0x7aa2f7);
  const screenHaloOpacity = { value: 0.1 };
  const screenHaloMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uGlowColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          vec2 d = (vUv - 0.5) * 2.0;
          float r2 = dot(d, d);
          float softAura = exp(-r2 * 2.6) * (1.0 - smoothstep(0.68, 1.0, max(abs(d.x), abs(d.y))));
          float alpha = softAura * uOpacity;
          if (alpha < 0.002) discard;
          gl_FragColor = vec4(uGlowColor * alpha, 1.0);
        }
      `,
      uniforms: {
        uGlowColor: { value: screenHaloColor },
        uOpacity: screenHaloOpacity,
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  );
  const screenHaloMesh = new THREE.Mesh(screenHaloGeo, screenHaloMat);
  // Placed slightly behind the aluminum lid (-LID_THICK - 0.012) so hardware depth occlusion
  // hides the interior completely behind the lid and only lets a soft atmospheric aura breathe around it!
  screenHaloMesh.position.set(0, screenCenterY, -LID_THICK - 0.012);
  screenHaloMesh.renderOrder = 3;
  lidPivot.add(screenHaloMesh);

  // Physical display bounce light illuminating the anodized deck, keycap bevels, felt mat & mug at dusk/night
  const screenSpillLight = new THREE.PointLight(0x8ab4ff, 0.22, 5.2, 1.65);
  screenSpillLight.position.set(0, screenCenterY - 0.12, 0.42);
  screenSpillLight.castShadow = false;
  lidPivot.add(screenSpillLight);

  // Subtle top-center camera notch (0.32 × 0.064) with rounded bottom corners
  const notchW = 0.32;
  const notchH = 0.064;
  const notchShape = createNotchShape(notchW, notchH, 0.018);
  const notchGeo = trackGeo(new THREE.ShapeGeometry(notchShape, 10));
  const notchMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x050608),
      toneMapped: false,
    }),
  );
  const notchMesh = new THREE.Mesh(notchGeo, notchMat);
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
  const lensHousingGeo = trackGeo(new THREE.CircleGeometry(0.012, 20));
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

  const lensCoreGeo = trackGeo(new THREE.CircleGeometry(0.007, 18));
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

  const ledGeo = trackGeo(new THREE.CircleGeometry(0.0034, 12));
  const ledMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x0b1f12),
      roughness: 0.25,
      metalness: 0.1,
    }),
  );
  const ledMesh = new THREE.Mesh(ledGeo, ledMat);
  ledMesh.position.set(0.026, lensY, 0.0051);
  lidPivot.add(ledMesh);

  const setThemeMode = (nextMode: ThemeMode): void => {
    const next = aluminumPalette(nextMode);
    aluminumMat.color.setHex(next.chassis);
    tpMat.color.setHex(next.trackpad);
    tpRimMat.color.setHex(next.trackpadRim);
  };

  const tintScratch = new THREE.Color();
  const neutralDisplayWhite = new THREE.Color(0xdbe8ff);

  const setLighting = (
    keyboardBacklight: number,
    screenGlowIntensity: number,
    screenTintHex: string,
  ): void => {
    const kb = THREE.MathUtils.clamp(keyboardBacklight, 0, 1);
    const sg = THREE.MathUtils.clamp(screenGlowIntensity, 0, 1);

    // Laser-etched letters + scissor-switch skirt glow vividly as ambient light drops
    kbMat.emissiveIntensity = kb * 1.55;

    tintScratch.set(screenTintHex);
    tintScratch.lerp(neutralDisplayWhite, 0.42);
    screenHaloColor.copy(tintScratch);
    screenHaloOpacity.value = 0.02 + sg * 0.22;

    screenSpillLight.color.copy(tintScratch);
    screenSpillLight.intensity = 0.12 + sg * 1.45;
  };

  const dispose = (): void => {
    kbTextures.dispose();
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
    setLighting,
    dispose,
  };
}

export const buildMacBookAir = buildMacBookPro;
