import type { Point, Projection } from './projection.ts';
import type { Context2D } from './types.ts';

export const contours = [
  { mass: 0.5, color: '#ffcb72' },
  { mass: 0.9, color: '#6ce7d4' },
  { mass: 0.99, color: '#91a6ff' },
];

export function gaussianAxes({ xx, xy, yx, yy }: Projection, sx: number, sy: number, rho: number) {
  // Columns of the Cholesky factor projected onto the screen.
  const tail = sy * Math.sqrt(Math.max(0, 1 - rho * rho));
  const x: Point = [xx * sx + yx * sy * rho, xy * sx + yy * sy * rho];
  const y: Point = [yx * tail, yy * tail];
  return { x, y };
}
type Ellipse = { cx: number; cy: number; x: Point; y: Point; peak: number; surface: boolean };
export function ellipse(
  ctx: Context2D,
  { x, y, cx, cy, peak }: Ellipse,
  r: number,
  level: number,
  front = false,
) {
  ctx.save();
  ctx.transform(x[0], x[1], y[0], y[1], cx, cy - peak * level);
  ctx.beginPath();
  const start = front ? Math.atan2(-x[1], y[1]) : 0;
  ctx.arc(0, 0, r, start, start + (front ? Math.PI : 2 * Math.PI));
  ctx.restore();
}
export function drawContours(
  ctx: Context2D,
  f: Ellipse,
  radius: (mass: number) => number = (mass) => Math.sqrt(-2 * Math.log1p(-mass)),
  levels = contours,
  front = f.surface,
) {
  for (const { mass, color } of levels) {
    // At the radius enclosing mass p, density is 1-p times the peak.
    ellipse(ctx, f, radius(mass), 1 - mass, front);
    ctx.strokeStyle = '#08162a70';
    ctx.lineWidth = f.surface ? 4 : 3;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = f.surface ? 2.4 : 1.65;
    ctx.stroke();
  }
}
