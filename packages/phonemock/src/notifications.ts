export interface MockNotification {
  readonly app: string;
  readonly title: string;
  readonly body: string;
}

export function drawNotification(
  ctx: CanvasRenderingContext2D,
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

  ctx.shadowColor = "#02071150";
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#182431";
  ctx.beginPath();
  ctx.roundRect(0, 0, w, 99, 20);
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = "#aabfd053";
  ctx.stroke();

  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#b9c9d6";
  ctx.font = "600 13px system-ui";
  ctx.fillText(message.app, 18, 25, w - 72);
  ctx.textAlign = "right";
  ctx.fillText("now", w - 18, 25);
  ctx.textAlign = "left";
  ctx.fillStyle = "#fff";
  ctx.font = "700 17px system-ui";
  ctx.fillText(message.title, 18, 53, w - 36);
  ctx.fillStyle = "#d7e1eb";
  ctx.font = "400 15px system-ui";
  ctx.fillText(message.body, 18, 78, w - 36);
  ctx.restore();
}
