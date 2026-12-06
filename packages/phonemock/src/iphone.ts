import { drawNotification, type MockNotification } from "./notifications.js";

// Display geometry referenced against Textmock's simulator measurements, in points.
export const IPHONE = {
  width: 402,
  height: 874,
  bezel: 15,
  radius: 62,
  island: { width: 125, height: 37, top: 11 },
} as const;

export const PHONE_WIDTH = IPHONE.width + 2 * IPHONE.bezel + 8;
export const PHONE_HEIGHT = IPHONE.height + 2 * IPHONE.bezel;

export interface HomeScreenApp {
  readonly name: string;
  readonly symbol: string;
  readonly color: string;
}

export interface PhoneScreen {
  readonly time?: string;
  readonly notification?: MockNotification;
  readonly homeApps?: readonly HomeScreenApp[];
  /** Draw custom app content in the phone's coordinate system, below the status bar. */
  readonly drawApp?: (ctx: CanvasRenderingContext2D) => void;
}

function rounded(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  color: string | CanvasGradient,
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = color;
  ctx.fill();
}

function drawStatusBar(ctx: CanvasRenderingContext2D, time: string): void {
  const earWidth = (IPHONE.width - IPHONE.island.width) / 2;
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.font = "600 17px system-ui";
  ctx.fillText(time, earWidth / 2 + 3.5, 38);
  ctx.textAlign = "left";

  const clusterX = IPHONE.width - earWidth / 2 - 5.2 - 38;
  for (const [i, height] of [5, 7, 10, 12].entries()) {
    rounded(ctx, clusterX + i * 5, 38 - height, 3.6, height, 1.2, "#fff");
  }

  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2.2;
  ctx.lineCap = "round";
  for (const radius of [4, 8, 12]) {
    ctx.beginPath();
    ctx.arc(clusterX + 34, 38.5, radius, -2.30, -0.84);
    ctx.stroke();
  }

  const batteryX = clusterX + 50;
  rounded(ctx, batteryX, 25.5, 25, 13, 4.5, "#ffffff62");
  rounded(ctx, batteryX + 1, 26.5, 23, 11, 3.4, "#18202a");
  rounded(ctx, batteryX + 2, 27.5, 19, 9, 2.5, "#fff");
  rounded(ctx, batteryX + 26, 30, 1.5, 4, 0.75, "#ffffff90");

  const { width, height, top } = IPHONE.island;
  rounded(ctx, (IPHONE.width - width) / 2, top, width, height, height / 2, "#07090d");
  const cameraX = (IPHONE.width + width) / 2 - 18;
  const cameraY = top + height / 2;
  const lens = ctx.createRadialGradient(cameraX - 1, cameraY - 1, 0, cameraX, cameraY, 8);
  lens.addColorStop(0, "#33456c");
  lens.addColorStop(0.4, "#101929");
  lens.addColorStop(1, "#07090d");
  rounded(ctx, cameraX - 8, cameraY - 8, 16, 16, 8, lens);
}

export function drawHomeScreen(
  ctx: CanvasRenderingContext2D,
  apps: readonly HomeScreenApp[],
): void {
  const wallpaper = ctx.createLinearGradient(0, 0, IPHONE.width, IPHONE.height);
  wallpaper.addColorStop(0, "#141c33");
  wallpaper.addColorStop(0.54, "#174f61");
  wallpaper.addColorStop(1, "#402a59");
  ctx.fillStyle = wallpaper;
  ctx.fillRect(0, 0, IPHONE.width, IPHONE.height);
  ctx.strokeStyle = "#a9c7ca4d";
  ctx.lineWidth = 2;
  for (let line = 0; line < 14; line++) {
    const y = 200 + line * 39;
    ctx.beginPath();
    ctx.moveTo(-30, y + 75);
    ctx.bezierCurveTo(136, y - 250, 240, y + 144, IPHONE.width + 35, y - 95);
    ctx.stroke();
  }

  ctx.textAlign = "center";
  apps.slice(0, 16).forEach((app, index) => {
    const x = 21 + (index % 4) * 95;
    const y = 101 + Math.floor(index / 4) * 104;
    rounded(ctx, x, y, 68, 68, 18, app.color);
    ctx.fillStyle = "#fff";
    ctx.font = "600 28px system-ui";
    ctx.fillText(app.symbol, x + 34, y + 44, 54);
    ctx.font = "500 13px system-ui";
    ctx.fillText(app.name, x + 34, y + 86, 85);
  });
  ctx.textAlign = "left";
}

/** Draw a complete phone at logical size, including rails, buttons and status bar. */
export function drawIPhone(ctx: CanvasRenderingContext2D, screen: PhoneScreen): void {
  const { width, height, bezel, radius } = IPHONE;
  const bodyWidth = width + 2 * bezel;
  const bodyX = 4;
  ctx.save();
  ctx.textBaseline = "alphabetic";
  const rail = ctx.createLinearGradient(0, 0, bodyWidth, PHONE_HEIGHT);
  rail.addColorStop(0, "#e4e7ec");
  rail.addColorStop(0.32, "#737b8a");
  rail.addColorStop(0.55, "#c2c8d2");
  rail.addColorStop(1, "#495364");

  rounded(ctx, 0, 149, 8, 34, 3, rail);
  rounded(ctx, 0, 203, 8, 58, 3, rail);
  rounded(ctx, 0, 274, 8, 58, 3, rail);
  rounded(ctx, PHONE_WIDTH - 8, 233, 8, 93, 3, rail);
  rounded(ctx, bodyX, 0, bodyWidth, PHONE_HEIGHT, radius + bezel, rail);
  rounded(ctx, bodyX + 4, 4, bodyWidth - 8, PHONE_HEIGHT - 8, radius + bezel - 4, "#080a10");

  ctx.translate(bodyX + bezel, bezel);
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, radius);
  ctx.clip();
  ctx.fillStyle = "#131c2b";
  ctx.fillRect(0, 0, width, height);
  if (screen.drawApp) {
    ctx.save();
    screen.drawApp(ctx);
    ctx.restore();
  } else {
    drawHomeScreen(ctx, screen.homeApps ?? []);
  }
  drawStatusBar(ctx, screen.time ?? "9:41");
  if (screen.notification) {
    drawNotification(ctx, screen.notification, 14, 70, width - 28);
  }
  rounded(ctx, (width - 139) / 2, height - 14, 139, 5, 2.5, "#fff");
  ctx.restore();
}
