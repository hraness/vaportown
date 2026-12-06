export const fernhillDeployments = [
  { id: 184, target: "Staging", project: "web", branch: "main", sha: "41d07e3", age: "4 min ago", duration: "38s" },
  { id: 183, target: "Production", project: "api", branch: "main", sha: "9f2c1ab", age: "22 min ago", duration: "46s" },
  { id: 182, target: "Staging", project: "web", branch: "fix/sync", sha: "c80be52", age: "1 hr ago", duration: "42s" },
] as const;

const LANDSCAPE_WIDTH = 300;
const LANDSCAPE_HEIGHT = 357;
const LANDSCAPE_SCALE = 2;

let cachedFernhillCanvas: HTMLCanvasElement | null = null;

function paintFernhillLandscape(ctx: CanvasRenderingContext2D): void {
  const w = LANDSCAPE_WIDTH;
  const bottom = LANDSCAPE_HEIGHT;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, bottom);
  ctx.clip();
  const sky = ctx.createLinearGradient(0, 0, w * 0.6, bottom);
  sky.addColorStop(0, "#164d43");
  sky.addColorStop(0.5, "#68927d");
  sky.addColorStop(0.78, "#d5d4a3");
  sky.addColorStop(1, "#d6d0a0");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, bottom);
  ctx.fillStyle = "#f2e4b9";
  ctx.beginPath();
  ctx.arc(195, 136, 27, 0, 2 * Math.PI);
  ctx.fill();
  const ridges = [
    { y: 165, amplitude: 21, phase: 0.9, color: "#a6b99b", line: "#dde2bd" },
    { y: 196, amplitude: 31, phase: 3.1, color: "#799d86", line: "#b9c7a5" },
    { y: 216, amplitude: 23, phase: 1.6, color: "#588775", line: "#97b59a" },
    { y: 249, amplitude: 25, phase: 4.2, color: "#356957", line: "#799f80" },
    { y: 286, amplitude: 18, phase: 1.3, color: "#1c5145", line: "#59846d" },
  ];
  for (const { y, amplitude, phase, color, line } of ridges) {
    const ridge = (x: number) => y + amplitude * (
      Math.sin(x / 76 + phase) + 0.57 * Math.sin(x / 35 + phase) + 0.12 * Math.cos(x / 13 - phase)
    );
    ctx.beginPath();
    ctx.moveTo(-2, bottom);
    for (let x = -2; x <= w + 2; x += 2) ctx.lineTo(x, ridge(x));
    ctx.lineTo(w + 2, bottom);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = line;
    ctx.lineWidth = 0.6;
    for (let n = 0; n < 12; n++) {
      ctx.beginPath();
      for (let x = -2; x <= w + 2; x += 3) {
        const sweep = ridge(x + n * 1.2) + n * (4.2 + 0.8 * Math.sin(x / 58 + phase));
        if (x === -2) ctx.moveTo(x, sweep);
        else ctx.lineTo(x, sweep);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

// The auth page's editorial illustration uses engraved mountain ridges. All
// artwork stays in logical points so the same scene survives the 2x desk texture.
export function drawFernhillLandscape(ctx: CanvasRenderingContext2D): void {
  if (typeof document !== "undefined" && typeof ctx.drawImage === "function") {
    if (!cachedFernhillCanvas) {
      const offscreen = document.createElement("canvas");
      offscreen.width = LANDSCAPE_WIDTH * LANDSCAPE_SCALE;
      offscreen.height = LANDSCAPE_HEIGHT * LANDSCAPE_SCALE;
      const offCtx = offscreen.getContext("2d");
      if (offCtx) {
        offCtx.setTransform(LANDSCAPE_SCALE, 0, 0, LANDSCAPE_SCALE, 0, 0);
        paintFernhillLandscape(offCtx);
        cachedFernhillCanvas = offscreen;
      }
    }
    if (cachedFernhillCanvas) {
      ctx.drawImage(cachedFernhillCanvas, 0, 0, LANDSCAPE_WIDTH, LANDSCAPE_HEIGHT);
      return;
    }
  }
  paintFernhillLandscape(ctx);
}
