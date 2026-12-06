import { type AppIconId, drawAppIcon } from "./app-icons.js";
import { type Ctx, gradient, rect } from "./icon-drawing.js";

export interface MockNotification {
  readonly app: string;
  readonly title: string;
  readonly body: string;
  readonly icon?: AppIconId;
}

function textLines(ctx: Ctx, text: string, maxWidth: number): string[] {
  const rows: string[] = [];
  let row = "";
  for (const word of text.split(/\s+/)) {
    if (row && ctx.measureText(row + " " + word).width > maxWidth) {
      rows.push(row);
      row = "";
    }
    row = row ? row + " " + word : word;
  }
  if (row) rows.push(row);
  return rows;
}

export function drawNotification(
  ctx: Ctx,
  message: MockNotification,
  x: number,
  y: number,
  width: number,
  scale = 1,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const w = width / scale;
  const icon = message.icon ?? (message.app.toLowerCase() === "vapor" ? "vapor" : undefined);
  const left = icon ? 62 : 16;
  const textWidth = Math.max(1, w - left - 16);
  const titleFont = "650 15px -apple-system, BlinkMacSystemFont, system-ui";
  const bodyFont = "400 14px -apple-system, BlinkMacSystemFont, system-ui";
  ctx.font = titleFont;
  const titles = textLines(ctx, message.title, textWidth);
  ctx.font = bodyFont;
  const body = textLines(ctx, message.body, textWidth);
  const height = Math.max(76, 31 + (titles.length + body.length) * 17 + 10);

  rect(ctx, -4.5, 2, w + 9, height + 9, 24.5, "#050d191c");
  rect(ctx, -2.5, 1.5, w + 5, height + 5.5, 22.5, "#050d192b");
  rect(ctx, -1, 1, w + 2, height + 2.5, 21, "#050d193d");
  rect(ctx, 0, 0, w, height, 20, gradient(ctx, ["#364452f7", "#22303ff7"], 0, 0, w, height));
  ctx.beginPath();
  ctx.roundRect(0.5, 0.5, w - 1, height - 1, 19.5);
  ctx.strokeStyle = "#d4e5f244";
  ctx.lineWidth = 1;
  ctx.stroke();
  if (icon) drawAppIcon(ctx, icon, 13, (height - 38) / 2, 38);

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#d2dbe3";
  ctx.font = "500 12px -apple-system, BlinkMacSystemFont, system-ui";
  ctx.fillText(message.app, left, 23, Math.max(1, textWidth - 42));
  ctx.textAlign = "right";
  ctx.fillText("now", w - 16, 23);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.font = titleFont;
  titles.forEach((row, i) => ctx.fillText(row, left, 43 + i * 17, textWidth));
  ctx.fillStyle = "#f0f3f7";
  ctx.font = bodyFont;
  body.forEach((row, i) => ctx.fillText(row, left, 43 + (titles.length + i) * 17, textWidth));
  ctx.restore();
}
