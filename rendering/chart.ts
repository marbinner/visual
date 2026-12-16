import { clip, contains, divider, heading, split } from './panels.ts';
import type { Bounds, Camera, Point } from './projection.ts';
import { dot } from './series.ts';
import type { Context2D } from './types.ts';

export const mint = '#69e0d1',
  blue = '#7eafff',
  purple = '#b4a3ff',
  gold = '#ffc477',
  rose = '#ff93aa',
  white = '#e0eafa',
  dim = '#91a7c4',
  night = '#0d1a2f';
export type Extent = [number, number];
export type Surface = {
  ctx: Context2D;
  camera: Readonly<Camera>;
  w: number;
  h: number;
  dpr: number;
  motion: boolean;
};
export const fmt = (v: number, digits = 3) => {
  const n = Math.abs(v);
  if (!Number.isFinite(v)) return v < 0 ? '−∞' : v > 0 ? '∞' : '—';
  if (n >= 1e5 || (n > 0 && n < 10 ** -digits)) return v.toExponential(2).replace('e+', 'e');
  return String(+v.toFixed(digits));
};
export const pct = (p: number, digits = 2) => fmt(100 * p, digits) + '%';
export const limit = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export function background({ ctx, w, h }: Surface) {
  ctx.fillStyle = night;
  ctx.fillRect(0, 0, w, h);
  return { x: 0, y: 0, w, h };
}

/** Keep related horizontal axes aligned. Use columns for spatial comparisons. */
export function panels({ ctx, w, h }: Surface, ratio = 0.55, spatial = false) {
  const side = spatial ? split(w, h).across : h < 310 && w > 560;
  const extent = Math.round((side ? w : h) * ratio);
  const first = { x: 0, y: 0, w: side ? extent : w, h: side ? h : extent };
  const second = side ? { x: extent, y: 0, w: w - extent, h } : { x: 0, y: extent, w, h: h - extent };
  divider(ctx, second, side);
  return [first, second] as const;
}

function ticks([a, b]: Extent, target: number) {
  const spacing = (b - a) / Math.max(2, target);
  const unit = 10 ** Math.floor(Math.log10(spacing));
  const step = unit * ([1, 2, 2.5, 5, 10].find((n) => n * unit >= spacing) ?? 10);
  const first = Math.ceil(a / step - 1e-9);
  const result: number[] = [];
  for (let i = 0; i < 40 && (first + i) * step <= b + step * 1e-9; i++) result.push((first + i) * step);
  return result;
}
function tickText(value: number) {
  const n = Math.abs(value);
  return n > 0 && (n < 0.001 || n >= 1e4)
    ? value.toExponential(0).replace('e+', 'e')
    : String(+value.toFixed(4));
}

type Options = {
  title: string;
  info?: string;
  color?: string;
  x: Extent;
  y: Extent;
  equal?: boolean;
  fixed?: boolean;
  axes?: boolean;
  xLabel?: (value: number) => string;
  yLabel?: (value: number) => string;
  xTicks?: number[];
  yTicks?: number[];
};

/** Coordinates, grids, clip boundaries and pointer inversion use one transform. */
export function chart(frame: Surface, panel: Bounds, opt: Options) {
  const { ctx, camera } = frame;
  const small = panel.h < 240 || panel.w < 400;
  const pad = small ? 12 : 20;
  const top = panel.y + (small ? 32 : 52),
    bottom = panel.y + panel.h - (small ? 23 : 34);
  const left = panel.x + (opt.axes === false ? pad : small ? 41 : 55);
  const width = Math.max(1, panel.x + panel.w - left - pad - 5),
    height = Math.max(1, bottom - top);
  const box = { x: left, y: top, w: width, h: height };
  let scaleX = width / (opt.x[1] - opt.x[0]),
    scaleY = height / (opt.y[1] - opt.y[0]);
  if (opt.equal) scaleX = scaleY = Math.min(scaleX, scaleY);
  const zoom = opt.fixed ? 1 : camera.zoom;
  scaleX *= zoom;
  scaleY *= zoom;
  const ox = left + width * (0.5 + (opt.fixed ? 0 : camera.dx)) - 0.5 * (opt.x[0] + opt.x[1]) * scaleX;
  const oy = top + height * (0.5 + (opt.fixed ? 0 : camera.dy)) + 0.5 * (opt.y[0] + opt.y[1]) * scaleY;
  const px = (x: number) => ox + x * scaleX,
    py = (y: number) => oy - y * scaleY;
  const xAt = (x: number) => (x - ox) / scaleX,
    yAt = (y: number) => (oy - y) / scaleY;
  const x0 = xAt(left),
    x1 = xAt(left + width),
    y0 = yAt(bottom),
    y1 = yAt(top);
  const point = (x: number, y: number): Point => [px(x), py(y)];
  const inside = (at: { x: number; y: number }, padding = 0) => contains(box, at, padding);
  heading(ctx, panel, opt.title, opt.info ?? '', opt.color ?? mint);
  ctx.save();
  if (opt.axes !== false) {
    ctx.font = (small ? 10 : 11) + 'px ui-monospace,monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    for (const x of opt.xTicks ?? ticks([x0, x1], width / (small ? 48 : 75))) {
      const u = px(x);
      if (u < left - 0.1 || u > left + width + 0.1) continue;
      ctx.fillStyle = x === 0 ? '#3a506c' : '#1e304a';
      ctx.fillRect(u, top, 1, height);
      ctx.fillStyle = dim;
      ctx.fillText(
        (opt.xLabel ?? tickText)(x),
        limit(u, panel.x + 22, panel.x + panel.w - 22),
        bottom + (small ? 12 : 17),
        small ? 45 : 67,
      );
    }
    ctx.textAlign = 'right';
    for (const y of opt.yTicks ?? ticks([y0, y1], height / (small ? 28 : 50))) {
      const v = py(y);
      if (v < top - 0.1 || v > bottom + 0.1) continue;
      ctx.fillStyle = y === 0 ? '#3a506c' : '#1e304a';
      ctx.fillRect(left, v, width, 1);
      ctx.fillStyle = dim;
      ctx.fillText((opt.yLabel ?? tickText)(y), left - 7, v, left - panel.x - 9);
    }
  }
  clip(ctx, box);
  ctx.lineJoin = 'round';
  function stroke(color: string, size: number, dashed = false) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.stroke();
    if (dashed) ctx.setLineDash([]);
  }
  function line(a: number, b: number, c: number, d: number, color = dim, size = 1.4, dashed = false) {
    ctx.beginPath();
    ctx.moveTo(px(a), py(b));
    ctx.lineTo(px(c), py(d));
    stroke(color, size, dashed);
  }
  function run(n: number, get: (i: number) => Point, color = mint, size = 2, dashed = false, fill = '') {
    ctx.beginPath();
    let start = true;
    for (let i = 0; i < n; i++) {
      const [x, y] = get(i);
      if (!Number.isFinite(x + y)) {
        start = true;
        continue;
      }
      if (start) ctx.moveTo(px(x), py(y));
      else ctx.lineTo(px(x), py(y));
      start = false;
    }
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (size > 0) stroke(color, size, dashed);
  }
  const path = (values: Point[], color = mint, size = 2, dashed = false, fill = '') =>
    run(values.length, (i) => values[i], color, size, dashed, fill);
  function curve(
    fn: (x: number) => number,
    color = mint,
    size = 2.4,
    a = x0,
    b = x1,
    dashed = false,
    fill = '',
  ) {
    a = Math.max(a, x0);
    b = Math.min(b, x1);
    if (a >= b) return;
    const n = limit(Math.ceil(((b - a) * scaleX) / (frame.motion ? 3 : 1.7)), 32, 1024);
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const x = a + (b - a) * (i / n);
      const y = fn(x);
      ctx.lineTo(px(x), py(y));
    }
    if (size > 0) stroke(color, size, dashed);
    if (fill) {
      ctx.lineTo(px(b), py(0));
      ctx.lineTo(px(a), py(0));
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
  }
  function rect(a: number, b: number, c: number, d: number, color: string) {
    ctx.fillStyle = color;
    ctx.fillRect(px(a), py(b), (c - a) * scaleX, (b - d) * scaleY);
  }
  function bars(
    data: ArrayLike<number>,
    start: number,
    step: number,
    color: string | ((x: number, i: number) => string) = blue + '88',
    base = 0,
  ) {
    const dx = step * scaleX;
    for (let i = 0; i < data.length; i++) {
      const x = start + i * step;
      ctx.fillStyle = typeof color === 'string' ? color : color(x + step / 2, i);
      ctx.fillRect(px(x), py(base), dx > 3 ? dx - 1 : dx, (base - data[i]) * scaleY);
    }
  }
  function marker(x: number, y: number, color = gold, r = 5.2) {
    dot(ctx, point(x, y), r, color);
  }
  function label(
    x: number,
    y: number,
    value: string,
    color = white,
    align: CanvasTextAlign = 'left',
    dy = -10,
  ) {
    ctx.fillStyle = color;
    ctx.font = (small ? 10 : 12) + 'px system-ui,sans-serif';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, px(x), py(y) + dy);
  }
  const end = () => ctx.restore();
  return {
    x0,
    x1,
    y0,
    y1,
    box,
    ctx,
    px,
    py,
    xAt,
    yAt,
    point,
    inside,
    scaleX,
    scaleY,
    line,
    run,
    path,
    curve,
    rect,
    bars,
    marker,
    label,
    end,
  };
}

export type Chart = ReturnType<typeof chart>;
