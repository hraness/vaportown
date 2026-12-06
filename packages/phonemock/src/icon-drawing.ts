// Icon geometry is authored on the same 64-point grid at every display density.
export type Ink = string | CanvasGradient;
export type Ctx = CanvasRenderingContext2D;

const paths = new Map<string, Path2D>();
export function shape(d: string): Path2D {
  let path = paths.get(d);
  if (!path) {
    path = new Path2D(d);
    paths.set(d, path);
  }
  return path;
}

export function fill(ctx: Ctx, d: string, color: Ink) {
  ctx.fillStyle = color;
  ctx.fill(shape(d));
}

export function line(ctx: Ctx, d: string, color: Ink, width: number) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke(shape(d));
}

export function rect(ctx: Ctx, x: number, y: number, w: number, h: number, radius: number, color: Ink) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

export function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: Ink, angle = 0) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, angle, 0, 2 * Math.PI);
  ctx.fill();
}

export function gradient(ctx: Ctx, colors: readonly string[], x = 0, y = 0, endX = 0, endY = 64) {
  const paint = ctx.createLinearGradient(x, y, endX, endY);
  colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
  return paint;
}

export function lettering(
  ctx: Ctx,
  label: string,
  x: number,
  baseline: number,
  font: string,
  ink = "#fff",
  maxWidth?: number,
) {
  ctx.font = font + " -apple-system,BlinkMacSystemFont,'Helvetica Neue',Arial,sans-serif";
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  if (maxWidth === undefined) ctx.fillText(label, x, baseline);
  else ctx.fillText(label, x, baseline, maxWidth);
}
