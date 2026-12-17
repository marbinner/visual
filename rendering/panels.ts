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

export function heading(ctx: Context2D, panel: Bounds, title: string, info: string, color: string) {
  const compact = panel.h < 270 || panel.w < 300;
  const pad = compact ? 12 : 20;
  const y = panel.y + (compact ? 14 : 24);
  ctx.save();
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#edf4ff';
  ctx.font = '600 ' + (compact ? 12 : 14) + 'px system-ui, sans-serif';
  ctx.fillText(title, panel.x + pad, y);
  const label = ctx.measureText(title).width;
  ctx.font = (compact ? 10 : 12) + 'px ui-monospace, monospace';
  ctx.textAlign = 'right';
  ctx.fillStyle = color;
  if (info && label + ctx.measureText(info).width + 2 * pad + 8 < panel.w)
    ctx.fillText(info, panel.x + panel.w - pad, y);
  ctx.restore();
}

export function divider(ctx: Context2D, second: Bounds, across: boolean) {
  ctx.fillStyle = '#293b55';
  if (across) ctx.fillRect(second.x, 0, 1, second.h);
  else ctx.fillRect(0, second.y, second.w, 1);
}

export function dot(ctx: Context2D, [x, y]: Point, r: number, fill: string, outline = '#102036') {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}
