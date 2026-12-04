import * as THREE from "three";
import type { ThemeMode } from "../types.js";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "./canvas-renderer.js";

export interface MacBookProAssembly {
  readonly group: THREE.Group;
  readonly screenMat: THREE.MeshPhysicalMaterial;
  readonly bezelMat: THREE.MeshPhysicalMaterial;
  readonly setThemeMode: (mode: ThemeMode) => void;
  readonly dispose: () => void;
}

// Physical MacBook Pro 14" dimensions (1 unit ≈ 10 cm)
const BASE_W = 3.12;
const BASE_D = 2.21;
const BASE_H = 0.11;
const BASE_CORNER_R = 0.14;
const BASE_BEVEL_SIZE = 0.016;
const BASE_BEVEL_THICK = 0.018;
const FOOT_H = 0.022;

const DECK_TOP_Y = FOOT_H + BASE_H;

const LID_W = 3.1;
const LID_H = 2.08;
const LID_THICK = 0.042;
const LID_CORNER_R = 0.13;
const LID_BEVEL = 0.008;
/** 108° open = 18° (-0.31 rad) tilted back from vertical */
const LID_OPEN_ANGLE = -0.31;

const SCREEN_ASPECT = CANVAS_WIDTH / CANVAS_HEIGHT;
const SCREEN_W = 2.94;
const SCREEN_H = SCREEN_W / SCREEN_ASPECT;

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

interface KeyDef {
  readonly label: string;
  readonly subLabel?: string;
  readonly weight: number;
  readonly touchId?: boolean;
  readonly splitArrows?: boolean;
}

const KEYBOARD_ROWS: readonly (readonly KeyDef[])[] = [
  // Row 0: Function row + Touch ID
  [
    { label: "esc", weight: 1.45 },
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
    { label: "", weight: 1.05, touchId: true },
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
    { label: "delete", weight: 1.5 },
  ],
  // Row 2: QWERTY
  [
    { label: "tab", weight: 1.5 },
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
  // Row 3: Home row
  [
    { label: "caps", weight: 1.78 },
    { label: "A", weight: 1 },
    { label: "S", weight: 1 },
    { label: "D", weight: 1 },
    { label: "F", weight: 1 },
    { label: "G", weight: 1 },
    { label: "H", weight: 1 },
    { label: "J", weight: 1 },
    { label: "K", weight: 1 },
    { label: "L", weight: 1 },
    { label: ";", subLabel: ":", weight: 1 },
    { label: "'", subLabel: '"', weight: 1 },
    { label: "return", weight: 1.72 },
  ],
  // Row 4: Shift row
  [
    { label: "shift", weight: 2.28 },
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
    { label: "shift", weight: 2.22 },
  ],
  // Row 5: Modifiers, spacebar, inverted-T arrow cluster
  [
    { label: "fn", weight: 1.0 },
    { label: "⌃", weight: 1.0 },
    { label: "⌥", weight: 1.0 },
    { label: "⌘", weight: 1.25 },
    { label: "", weight: 5.25 },
    { label: "⌘", weight: 1.25 },
    { label: "⌥", weight: 1.0 },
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
  readonly dispose: () => void;
}

function createKeyboardTextures(): KeyboardTextures {
  const W = 1536;
  const H = 640;

  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = W;
  colorCanvas.height = H;
  const ctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = W;
  bumpCanvas.height = H;
  const bctx = bumpCanvas.getContext("2d");

  if (ctx && bctx) {
    // Matte-black anodized keyboard well background
    ctx.fillStyle = "#111317";
    ctx.fillRect(0, 0, W, H);

    bctx.fillStyle = "#1a1a1a";
    bctx.fillRect(0, 0, W, H);

    const padX = 24;
    const padY = 20;
    const gapX = 11;
    const gapY = 11;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;

    const rowHeights = [0.76, 1.0, 1.0, 1.0, 1.0, 1.06];
    const totalRowWeight = rowHeights.reduce((acc, v) => acc + v, 0);
    const availH = innerH - gapY * (KEYBOARD_ROWS.length - 1);

    const drawKeycap = (
      x: number,
      y: number,
      w: number,
      h: number,
      label: string,
      subLabel?: string,
      isTouchId?: boolean,
      fontSizeOverride?: number,
    ): void => {
      // Recessed scissor-switch shadow pocket
      drawRoundedRect(ctx, x - 2, y - 2, w + 4, h + 4, 12);
      ctx.fillStyle = "#08090c";
      ctx.fill();

      // Keycap body with subtle top-lit gradient
      const capGrad = ctx.createLinearGradient(x, y, x, y + h);
      capGrad.addColorStop(0, "#24272d");
      capGrad.addColorStop(0.14, "#1b1d22");
      capGrad.addColorStop(0.86, "#17191e");
      capGrad.addColorStop(1, "#121418");

      drawRoundedRect(ctx, x, y, w, h, 10);
      ctx.fillStyle = capGrad;
      ctx.fill();

      // Crisp micro-bevel top highlight
      drawRoundedRect(ctx, x + 1, y + 1, w - 2, h - 2, 9);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.085)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Bump map: raised sculpted keycap with concave dish
      drawRoundedRect(bctx, x, y, w, h, 10);
      bctx.fillStyle = "#c8c8c8";
      bctx.fill();
      drawRoundedRect(bctx, x + 5, y + 5, w - 10, h - 10, 7);
      bctx.fillStyle = "#b4b4b4";
      bctx.fill();

      if (isTouchId) {
        const cx = x + w / 2;
        const cy = y + h / 2;
        const ringR = Math.min(w, h) * 0.31;

        ctx.beginPath();
        ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        ctx.fillStyle = "#101216";
        ctx.fill();
        ctx.strokeStyle = "rgba(215, 222, 232, 0.42)";
        ctx.lineWidth = 2.2;
        ctx.stroke();

        bctx.beginPath();
        bctx.arc(cx, cy, ringR, 0, Math.PI * 2);
        bctx.fillStyle = "#909090";
        bctx.fill();
        return;
      }

      if (label.length > 0) {
        const isShort = label.length <= 2;
        const fSize = fontSizeOverride ?? (isShort ? 21 : 14);
        ctx.fillStyle = "rgba(236, 240, 246, 0.78)";
        ctx.font = `500 ${fSize}px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";

        if (subLabel) {
          ctx.font = `500 13px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
          ctx.fillStyle = "rgba(220, 226, 236, 0.56)";
          ctx.fillText(subLabel, x + w / 2, y + h * 0.31);
          ctx.font = `500 18px -apple-system, BlinkMacSystemFont, "SF Pro Text", sans-serif`;
          ctx.fillStyle = "rgba(236, 240, 246, 0.80)";
          ctx.fillText(label, x + w / 2, y + h * 0.67);
        } else {
          ctx.fillText(label, x + w / 2, y + h / 2 + 1);
        }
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
          const halfH = (rowH - 6) / 2;
          drawKeycap(curX, curY, keyW, halfH, "▲", undefined, false, 12);
          drawKeycap(
            curX,
            curY + halfH + 6,
            keyW,
            halfH,
            "▼",
            undefined,
            false,
            12,
          );
        } else if (r === 5 && (key.label === "◀" || key.label === "▶")) {
          const halfH = (rowH - 6) / 2;
          drawKeycap(
            curX,
            curY + halfH + 6,
            keyW,
            halfH,
            key.label,
            undefined,
            false,
            12,
          );
        } else {
          drawKeycap(
            curX,
            curY,
            keyW,
            rowH,
            key.label,
            key.subLabel,
            key.touchId,
            r === 0 ? 13 : undefined,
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

  return {
    colorMap,
    bumpMap,
    dispose: () => {
      colorMap.dispose();
      bumpMap.dispose();
    },
  };
}

function createSpeakerGrilleTexture(): THREE.CanvasTexture {
  const W = 96;
  const H = 512;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = "rgba(12, 14, 18, 0.72)";
    const cols = 6;
    const rows = 44;
    const stepX = W / (cols + 1);
    const stepY = H / (rows + 1);
    for (let r = 1; r <= rows; r++) {
      for (let c = 1; c <= cols; c++) {
        ctx.beginPath();
        ctx.arc(c * stepX, r * stepY, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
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
      chassis: 0x35383f,
      trackpad: 0x2c2f36,
      trackpadRim: 0x23262c,
    };
  }
  // Silver anodized aluminum
  return {
    chassis: 0xd0d4dc,
    trackpad: 0xc4c9d2,
    trackpadRim: 0xadb3be,
  };
}

export function buildMacBookPro(
  screenTexture: THREE.Texture,
  themeMode: ThemeMode,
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

  const palette = aluminumPalette(themeMode);

  // Shared anodized aluminum material
  const aluminumMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(palette.chassis),
      metalness: 0.86,
      roughness: 0.24,
      clearcoat: 0.15,
      clearcoatRoughness: 0.28,
      envMapIntensity: 1.15,
    }),
  );

  const darkRecessMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x101216),
      metalness: 0.45,
      roughness: 0.52,
    }),
  );

  const rubberMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x16171a),
      metalness: 0.05,
      roughness: 0.88,
    }),
  );

  const hingeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x13151a),
      metalness: 0.32,
      roughness: 0.42,
    }),
  );

  const portMetalMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(0x0b0c0f),
      metalness: 0.72,
      roughness: 0.35,
    }),
  );

  // ---------------------------------------------------------------------------
  // 1. CNC Unibody Base Deck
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
      curveSegments: 18,
    }),
  );
  // Rotate so extrusion goes along +Y, bottom sits at y = FOOT_H
  baseGeo.rotateX(-Math.PI / 2);
  baseGeo.translate(0, FOOT_H + BASE_BEVEL_THICK, 0);

  const baseMesh = new THREE.Mesh(baseGeo, aluminumMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  group.add(baseMesh);

  // 4 dark rubber feet underneath resting directly on y = 0
  const footGeo = trackGeo(new THREE.CylinderGeometry(0.088, 0.095, FOOT_H, 24));
  const footRingGeo = trackGeo(
    new THREE.CylinderGeometry(0.104, 0.104, 0.008, 24),
  );
  const footOffsets: readonly (readonly [number, number])[] = [
    [-1.22, -0.82],
    [1.22, -0.82],
    [-1.22, 0.82],
    [1.22, 0.82],
  ];
  for (const [fx, fz] of footOffsets) {
    const foot = new THREE.Mesh(footGeo, rubberMat);
    foot.position.set(fx, FOOT_H / 2, fz);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);

    const ring = new THREE.Mesh(footRingGeo, aluminumMat);
    ring.position.set(fx, FOOT_H - 0.002, fz);
    ring.castShadow = true;
    ring.receiveShadow = true;
    group.add(ring);
  }

  // Front thumb-scoop notch machined into the front lip
  const scoopShape = createRoundedRectShape(0.56, 0.044, 0.02);
  const scoopGeo = trackGeo(
    new THREE.ExtrudeGeometry(scoopShape, {
      depth: 0.026,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.006,
      bevelSegments: 3,
      curveSegments: 10,
    }),
  );
  const scoopMesh = new THREE.Mesh(scoopGeo, darkRecessMat);
  scoopMesh.position.set(0, DECK_TOP_Y - 0.026, BASE_D / 2 - 0.021);
  scoopMesh.castShadow = true;
  scoopMesh.receiveShadow = true;
  group.add(scoopMesh);

  // Side USB-C, MagSafe 3, HDMI, SDXC, and Audio Jack port recesses
  const addPortRecess = (
    side: "left" | "right",
    z: number,
    width: number,
    height: number,
    radius: number,
  ): void => {
    const pShape = createRoundedRectShape(width, height, radius);
    const pGeo = trackGeo(new THREE.ShapeGeometry(pShape, 10));
    const mesh = new THREE.Mesh(pGeo, portMetalMat);
    const xSign = side === "left" ? -1 : 1;
    mesh.position.set(xSign * (BASE_W / 2 + 0.0008), FOOT_H + BASE_H * 0.5, z);
    mesh.rotation.y = side === "left" ? -Math.PI / 2 : Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  };

  // Left edge: MagSafe 3, 2× Thunderbolt/USB-C, 3.5mm jack
  addPortRecess("left", -0.68, 0.13, 0.036, 0.016);
  addPortRecess("left", -0.45, 0.088, 0.028, 0.014);
  addPortRecess("left", -0.28, 0.088, 0.028, 0.014);
  addPortRecess("left", -0.1, 0.036, 0.036, 0.018);

  // Right edge: HDMI, Thunderbolt/USB-C, SDXC card slot
  addPortRecess("right", -0.64, 0.145, 0.036, 0.01);
  addPortRecess("right", -0.42, 0.088, 0.028, 0.014);
  addPortRecess("right", -0.18, 0.21, 0.024, 0.008);

  // ---------------------------------------------------------------------------
  // 2. Recessed Matte-Black Keyboard Well + Sculpted Keyboard Texture
  // ---------------------------------------------------------------------------
  const kbTextures = createKeyboardTextures();

  const wellW = 2.48;
  const wellD = 0.94;
  const wellZ = -0.24;

  const wellRimShape = createRoundedRectShape(wellW + 0.024, wellD + 0.024, 0.055);
  const wellRimGeo = trackGeo(new THREE.ShapeGeometry(wellRimShape, 12));
  wellRimGeo.rotateX(-Math.PI / 2);
  const wellRimMesh = new THREE.Mesh(wellRimGeo, darkRecessMat);
  wellRimMesh.position.set(0, DECK_TOP_Y + 0.0008, wellZ);
  wellRimMesh.castShadow = true;
  wellRimMesh.receiveShadow = true;
  group.add(wellRimMesh);

  const kbGeo = trackGeo(new THREE.PlaneGeometry(wellW, wellD));
  kbGeo.rotateX(-Math.PI / 2);
  const kbMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: kbTextures.colorMap,
      bumpMap: kbTextures.bumpMap,
      bumpScale: 0.014,
      roughness: 0.56,
      metalness: 0.12,
    }),
  );
  const kbMesh = new THREE.Mesh(kbGeo, kbMat);
  kbMesh.position.set(0, DECK_TOP_Y + 0.0018, wellZ);
  kbMesh.castShadow = true;
  kbMesh.receiveShadow = true;
  group.add(kbMesh);

  // Flanking laser-drilled speaker grilles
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
  const speakerGeo = trackGeo(new THREE.PlaneGeometry(0.17, 0.86));
  speakerGeo.rotateX(-Math.PI / 2);
  for (const sx of [-1.37, 1.37]) {
    const grille = new THREE.Mesh(speakerGeo, speakerMat);
    grille.position.set(sx, DECK_TOP_Y + 0.0012, wellZ);
    grille.castShadow = true;
    grille.receiveShadow = true;
    group.add(grille);
  }

  // ---------------------------------------------------------------------------
  // 3. Glass Force Touch Trackpad
  // ---------------------------------------------------------------------------
  const tpW = 1.18;
  const tpD = 0.74;
  const tpZ = 0.65;

  const tpRimShape = createRoundedRectShape(tpW + 0.022, tpD + 0.022, 0.05);
  const tpRimGeo = trackGeo(new THREE.ShapeGeometry(tpRimShape, 12));
  tpRimGeo.rotateX(-Math.PI / 2);
  const tpRimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.trackpadRim),
      metalness: 0.78,
      roughness: 0.34,
    }),
  );
  const tpRimMesh = new THREE.Mesh(tpRimGeo, tpRimMat);
  tpRimMesh.position.set(0, DECK_TOP_Y + 0.0007, tpZ);
  tpRimMesh.castShadow = true;
  tpRimMesh.receiveShadow = true;
  group.add(tpRimMesh);

  const tpShape = createRoundedRectShape(tpW, tpD, 0.042);
  const tpGeo = trackGeo(new THREE.ShapeGeometry(tpShape, 12));
  tpGeo.rotateX(-Math.PI / 2);
  const tpMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(palette.trackpad),
      metalness: 0.22,
      roughness: 0.14,
      clearcoat: 0.6,
      clearcoatRoughness: 0.12,
      envMapIntensity: 0.9,
    }),
  );
  const tpMesh = new THREE.Mesh(tpGeo, tpMat);
  tpMesh.position.set(0, DECK_TOP_Y + 0.0016, tpZ);
  tpMesh.castShadow = true;
  tpMesh.receiveShadow = true;
  group.add(tpMesh);

  // ---------------------------------------------------------------------------
  // 4. Machined Matte-Black Clutch Hinge Barrel
  // ---------------------------------------------------------------------------
  const hingeY = DECK_TOP_Y - 0.008;
  const hingeZ = -BASE_D / 2 + 0.072;

  const hingeGeo = trackGeo(new THREE.CylinderGeometry(0.042, 0.042, 2.02, 24));
  hingeGeo.rotateZ(Math.PI / 2);
  const hingeMesh = new THREE.Mesh(hingeGeo, hingeMat);
  hingeMesh.position.set(0, hingeY, hingeZ);
  hingeMesh.castShadow = true;
  hingeMesh.receiveShadow = true;
  group.add(hingeMesh);

  // Subtle rear thermal vent bar below the hinge
  const ventGeo = trackGeo(new THREE.BoxGeometry(2.14, 0.022, 0.04));
  const ventMesh = new THREE.Mesh(ventGeo, darkRecessMat);
  ventMesh.position.set(0, DECK_TOP_Y - 0.032, -BASE_D / 2 + 0.022);
  ventMesh.castShadow = true;
  ventMesh.receiveShadow = true;
  group.add(ventMesh);

  // ---------------------------------------------------------------------------
  // 5. Ultra-Thin Aluminum Display Lid (Hinged at 108° / -0.31 rad)
  // ---------------------------------------------------------------------------
  const lidPivot = new THREE.Group();
  lidPivot.name = "DisplayLidPivot";
  lidPivot.position.set(0, hingeY + 0.012, hingeZ);
  lidPivot.rotation.x = LID_OPEN_ANGLE;
  group.add(lidPivot);

  // Aluminum outer shell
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
      curveSegments: 18,
    }),
  );
  // Pivot at bottom edge of lid; front glass sits at z ≈ +LID_THICK/2
  lidGeo.translate(0, LID_H / 2 + 0.022, -LID_THICK + LID_BEVEL);

  const lidMesh = new THREE.Mesh(lidGeo, aluminumMat);
  lidMesh.castShadow = true;
  lidMesh.receiveShadow = true;
  lidPivot.add(lidMesh);

  // Matte-black inner glass bezel
  const bezelShape = createRoundedRectShape(LID_W - 0.052, LID_H - 0.052, 0.105);
  const bezelGeo = trackGeo(new THREE.ShapeGeometry(bezelShape, 16));
  const bezelMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x07080b),
      roughness: 0.12,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 0.9,
    }),
  );
  const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
  bezelMesh.position.set(0, LID_H / 2 + 0.022, 0.0018);
  bezelMesh.castShadow = true;
  bezelMesh.receiveShadow = true;
  lidPivot.add(bezelMesh);

  // Recessed Retina Liquid Glass Display
  const screenCenterY = LID_H / 2 + 0.048;
  const screenGeo = trackGeo(new THREE.PlaneGeometry(SCREEN_W, SCREEN_H));
  const screenMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: screenTexture,
      emissiveMap: screenTexture,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      roughness: 0.12,
      metalness: 0.02,
      envMapIntensity: 0.55,
    }),
  );
  const screenMesh = new THREE.Mesh(screenGeo, screenMat);
  screenMesh.position.set(0, screenCenterY, 0.0036);
  screenMesh.castShadow = true;
  screenMesh.receiveShadow = true;
  lidPivot.add(screenMesh);

  // Subtle MacBook Pro top-center camera notch + tiny dark lens dot
  const notchW = 0.33;
  const notchH = 0.064;
  const notchShape = createNotchShape(notchW, notchH, 0.018);
  const notchGeo = trackGeo(new THREE.ShapeGeometry(notchShape, 8));
  const notchMesh = new THREE.Mesh(notchGeo, bezelMat);
  notchMesh.position.set(
    0,
    screenCenterY + SCREEN_H / 2 - notchH / 2 + 0.003,
    0.0046,
  );
  notchMesh.castShadow = true;
  notchMesh.receiveShadow = true;
  lidPivot.add(notchMesh);

  const lensGeo = trackGeo(new THREE.CircleGeometry(0.013, 18));
  const lensMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0c1324),
      roughness: 0.04,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
    }),
  );
  const lensMesh = new THREE.Mesh(lensGeo, lensMat);
  lensMesh.position.set(
    0,
    screenCenterY + SCREEN_H / 2 - notchH * 0.48,
    0.0054,
  );
  lensMesh.castShadow = true;
  lensMesh.receiveShadow = true;
  lidPivot.add(lensMesh);

  const setThemeMode = (mode: ThemeMode): void => {
    const next = aluminumPalette(mode);
    aluminumMat.color.setHex(next.chassis);
    tpMat.color.setHex(next.trackpad);
    tpRimMat.color.setHex(next.trackpadRim);
    screenMat.emissiveIntensity = mode === "dark" ? 0.38 : 0.28;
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
