import { dim, white, night, limit, type Surface, type Extent } from '../../../rendering/chart.ts';
import { divider } from '../../../rendering/panels.ts';
import type { Bounds, Point } from '../../../rendering/projection.ts';
import type { Context2D } from '../../../runtime/api.ts';

export const ink = '#314761';
export const panel = '#132339';

// Keep the full span visible near either end of a run. The available
// spans are all multiples of four, so ticks land on whole steps.
export function timeWindow(step: number, last: number, span = last) {
  const from = limit(step - Math.floor(span / 2), 0, last - span);
  const to = from + span;
  const x: Extent = [from, to];
  const xTicks = [0, 1, 2, 3, 4].map((i) => from + (i * span) / 4);
  return { from, to, axis: { x, xTicks } };
}

export function split({ w, h, ctx }: Surface, ratio = 0.55) {
  const side = w >= 665 || (w >= 536 && h < 384);
  const n = Math.round(side ? w * ratio : h * 0.48);
  const left: Bounds = side ? { x: 0, y: 0, w: n, h } : { x: 0, y: 0, w, h: n };
  const right: Bounds = side ? { x: n, y: 0, w: w - n, h } : { x: 0, y: n, w, h: h - n };
  ctx.fillStyle = '#0e1c30';
  ctx.fillRect(right.x, right.y, right.w, right.h);
  divider(ctx, right, side);
  return { left, right };
}
export function label(
  ctx: Context2D,
  text: string,
  x: number,
  y: number,
  color = white,
  size = 12,
  align: CanvasTextAlign = 'center',
  width = 999,
  bold = false,
  mono = false,
) {
  ctx.textBaseline = 'middle';
  ctx.font =
    (bold ? '600 ' : '') + size + 'px ' + (mono ? 'ui-monospace,monospace' : 'system-ui,sans-serif');
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y, width);
}
export function line(ctx: Context2D, a: Point, b: Point, color = ink, size = 1.5) {
  ctx.beginPath();
  ctx.moveTo(...a);
  ctx.lineTo(...b);
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.stroke();
}
export function rect(ctx: Context2D, x: number, y: number, w: number, h: number, color = panel, r = 5) {
  ctx.fillStyle = color;
  if (r === 0) ctx.fillRect(x, y, w, h);
  else {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }
}
export function disk(ctx: Context2D, p: Point, r: number, fill = night, border = dim, weight = 1.5) {
  ctx.beginPath();
  ctx.arc(...p, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (weight > 0) {
    ctx.lineWidth = weight;
    ctx.strokeStyle = border;
    ctx.stroke();
  }
}
export function arrow(ctx: Context2D, a: Point, b: Point, color: string, width = 2, head = 8) {
  const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const c = Math.cos(angle) * head,
    s = Math.sin(angle) * head;
  const base: Point = [b[0] - c, b[1] - s];
  line(ctx, a, base, color, width);
  ctx.beginPath();
  ctx.moveTo(...b);
  ctx.lineTo(base[0] - s * 0.52, base[1] + c * 0.52);
  ctx.lineTo(base[0] + s * 0.52, base[1] - c * 0.52);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}
export function key(
  ctx: Context2D,
  x: number,
  y: number,
  word: string,
  color: string,
  space: number,
  size = 11,
) {
  line(ctx, [x, y], [x + 11, y], color, 2.5);
  label(ctx, word, x + 16, y, dim, size, 'left', Math.max(1, space - 18));
}
export function box(b: Bounds) {
  const small = b.w < 405 || b.h < 280,
    margin = small ? 12 : 20;
  return {
    small,
    margin,
    x: b.x + margin,
    y: b.y + margin,
    end: b.x + b.w - margin,
    bottom: b.y + b.h - margin,
    width: b.w - 2 * margin,
  };
}
