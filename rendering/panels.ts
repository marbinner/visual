import type { Bounds, Point } from './projection.ts';
import type { Context2D } from './types.ts';

// Layout and hit testing use the same CSS pixel rectangles even when the
// renderer is drawing at a fractional resolution.
export function split(w: number, h: number) {
  const across = w >= 620 || (w >= 450 && h < 320);
  const edge = Math.round(across ? w * 0.53 : h * 0.46);
  const first: Bounds = { x: 0, y: 0, w: across ? edge : w, h: across ? h : edge };
  const second: Bounds = across ? { x: edge, y: 0, w: w - edge, h } : { x: 0, y: edge, w, h: h - edge };
  return { first, second, across };
}
export function contains(box: Bounds, point: { x: number; y: number }, padding = 0) {
  return (
    point.x >= box.x - padding &&
    point.x <= box.x + box.w + padding &&
    point.y >= box.y - padding &&
    point.y <= box.y + box.h + padding
  );
}
export function clip(ctx: Context2D, box: Bounds) {
  ctx.beginPath();
  ctx.rect(box.x, box.y, box.w, box.h);
  ctx.clip();
}
export function nearest(points: Point[], at: { x: number; y: number }, radius: number) {
  let distance = radius * radius,
    index = -1;
  for (let i = 0; i < points.length; i++) {
    const dx = points[i][0] - at.x,
      dy = points[i][1] - at.y;
    const square = dx * dx + dy * dy;
    if (square < distance) {
      index = i;
      distance = square;
    }
  }
  return index;
}
