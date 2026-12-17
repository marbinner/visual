import {
  background,
  blue,
  dim,
  gold,
  mint,
  night,
  purple,
  rose,
  white,
  limit,
  fmt,
  type Surface,
} from '../../../rendering/chart.ts';
import type { Bounds, Point } from '../../../rendering/projection.ts';
import type { Hit, Pointer } from '../../../runtime/api.ts';
export { blue, dim, gold, mint, night, purple, rose, white, limit };
export type { Bounds, Point };
export const edge = '#293d58';
export const num = (x: number, digits = 3) => fmt(x, digits).replace(/^-/, '−');
export const small = (x: number, digits = 2) =>
  Math.abs(x) < 1e-12
    ? '0'
    : Math.abs(x) < 10 ** -digits
      ? x.toExponential(0).replace(/^-/, '−')
      : num(x, digits);
export const sign = (x: number) => (x < 0 ? rose : x === 0 ? dim : mint);
export const factor = (x: number) => (x < 0 ? '(' + num(x) + ')' : num(x));
export const cycle = (n: number, total: number) => ((n % total) + total) % total;
export const mid = (b: Bounds): Point => [b.x + b.w / 2, b.y + b.h / 2];
export const rect = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
export const centered = (x: number, y: number, w: number, h: number) => rect(x - w / 2, y - h / 2, w, h);
export function tint(color: string, amount: number) {
  return (
    color +
    Math.round(255 * limit(amount, 0, 1))
      .toString(16)
      .padStart(2, '0')
  );
}

// All hit tests use the same view transform as the drawing. An explicit
// list of targets avoids geometric searches or readbacks on pointer move.
export class Board {
  readonly frame: Surface;
  readonly ctx: Surface['ctx'];
  readonly w: number;
  readonly h: number;
  readonly small: boolean;
  private targets: { b: Bounds; hit: Hit; within?: (x: number, y: number) => boolean }[] = [];
  private dx: number;
  private dy: number;
  private scale: number;

  constructor(frame: Surface, spatial = false) {
    const { ctx, w, h, camera } = frame;
    this.ctx = ctx;
    this.frame = frame;
    this.w = w;
    this.h = h;
    this.small = w < 640 || h < 295;
    background(frame);
    ctx.save();
    this.scale = spatial ? 1 : camera.zoom;
    this.dx = w * ((1 - this.scale) / 2 + (spatial ? 0 : camera.dx));
    this.dy = h * ((1 - this.scale) / 2 + (spatial ? 0 : camera.dy));
    ctx.translate(this.dx, this.dy);
    ctx.scale(this.scale, this.scale);
  }
  done() {
    this.ctx.restore();
  }
  target(b: Bounds, action: Hit | (() => void), within?: (x: number, y: number) => boolean) {
    this.targets.push({
      within,
      b,
      hit: typeof action === 'function' ? { cursor: 'pointer', tap: action } : action,
    });
  }
  world(at: Pointer): Point {
    return [(at.x - this.dx) / this.scale, (at.y - this.dy) / this.scale];
  }
  hit(at: Pointer): Hit | undefined {
    const x = (at.x - this.dx) / this.scale,
      y = (at.y - this.dy) / this.scale;
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const { b, hit, within } = this.targets[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && (!within || within(x, y)))
        return hit.drag && !hit.tap ? { ...hit, tap: () => hit.drag!(at) } : hit;
    }
    return;
  }
  text(
    s: string,
    x: number,
    y: number,
    color = white,
    size = 13,
    max = this.w,
    align: CanvasTextAlign = 'center',
    face: 'mono' | 'plain' | 'bold' = 'plain',
  ) {
    if (!s || max <= 0) return;
    const c = this.ctx;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.font =
      (face === 'bold' ? '600 ' : '') +
      size +
      'px ' +
      (face === 'mono' ? 'ui-monospace,monospace' : 'system-ui,sans-serif');
    c.fillText(s, x, y, max);
  }
  box(b: Bounds, fill: string, border?: string, width = 1, r = 6) {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(b.x, b.y, b.w, b.h, r);
    c.fillStyle = fill;
    c.fill();
    if (border) {
      c.strokeStyle = border;
      c.lineWidth = width;
      c.stroke();
    }
  }
  line(x: number, y: number, x1: number, y1: number, color = edge, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x1, y1);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  arrow(a: Point, b: Point, color = dim, width = 1.6) {
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]),
      h = limit(Math.hypot(b[1] - a[1], b[0] - a[0]) / 3, 3, 7);
    this.line(...a, ...b, color, width);
    for (const offset of [-0.57, 0.57])
      this.line(
        ...b,
        b[0] - h * Math.cos(angle + offset),
        b[1] - h * Math.sin(angle + offset),
        color,
        width,
      );
  }
  dot(x: number, y: number, r: number, color: string) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  title(left: string, right = '', color = mint) {
    const small = this.w < 500;
    const pad = small ? 10 : 18,
      y = small ? 16 : 20,
      width = this.w - 2 * pad;
    this.text(left, pad, y, white, small ? 12 : 14, width * (right ? 0.56 : 1), 'left', 'bold');
    this.text(right, this.w - pad, y, color, small ? 11 : 13, width * 0.42, 'right', 'mono');
  }
}

export type Tile = {
  label: string;
  color?: string;
  active?: boolean;
  group?: boolean;
  outline?: string;
  fill?: string;
  tap?: () => void;
};
export function tile(d: Board, b: Bounds, t: Tile, sz = 17) {
  const color = t.color ?? blue;
  const narrow = Math.min(b.w, b.h);
  const pad = narrow <= 27 ? 1.35 : 2.25;
  d.box(
    rect(b.x + pad, b.y + pad, b.w - 2 * pad, b.h - 2 * pad),
    t.active ? color : (t.fill ?? (t.group ? tint(color, 0.18) : '#172941')),
    t.outline ?? (t.active ? undefined : t.group ? tint(color, 0.76) : '#2b405a'),
    t.outline ? 2 : 1,
    narrow <= 30 ? 4 : 6,
  );
  d.text(
    t.label,
    ...mid(b),
    t.active ? night : t.group ? color : white,
    Math.max(9, Math.min(sz, b.h * 0.45, (b.w - pad * 2 - 3) / (Math.max(2, t.label.length) * 0.61))),
    b.w - pad * 2 - 3,
    'center',
    'mono',
  );
  if (t.tap) d.target(b, t.tap);
}

type Grid = {
  title: string;
  subtitle?: string;
  rows: number;
  cols: number;
  row?: string;
  col?: string;
  color: string;
  tile: (i: number) => Tile;
  max?: number;
  indices?: boolean;
  groupRows?: number;
  groupCols?: number;
};
export function grid(d: Board, area: Bounds, g: Grid) {
  const { rows, cols, color } = g;
  const tiny = area.w < 145 || area.h < 136,
    compact = tiny || area.w < 220 || area.h < 192;
  const labels = g.indices !== false;
  const top = (tiny ? 17 : compact ? 23 : 28) + (labels && g.col ? (tiny ? 13 : compact ? 17 : 22) : 0);
  const bottom = g.subtitle ? (tiny ? 15 : compact ? 19 : 25) : 0;
  const left = labels && g.row ? (tiny ? 15 : compact ? 19 : 25) : 0;
  const ch = Math.min((area.h - top - bottom) / rows, g.max ?? 60);
  const cw = Math.min((area.w - left - 4) / cols, g.max ?? 68, ch * 1.62);
  const h = Math.min(ch, cw * 1.32);
  const x = area.x + (area.w + left - cols * cw) / 2;
  const y = area.y + (area.h + top - bottom - rows * h) / 2;
  const center = area.x + area.w / 2;
  const titleY = y - top + (tiny ? 7 : compact ? 9 : 12);
  d.text(g.title, center, titleY, color, tiny ? 11 : compact ? 13 : 15, area.w - 3, 'center', 'bold');
  const px = (j: number) => x + cw * (j + 0.5),
    py = (i: number) => y + h * (i + 0.5);
  const tag = tiny ? 9 : compact ? 10 : 11;
  if (labels && g.col) {
    for (let j = 0; j < cols; j++)
      d.text(
        (j === 0 ? g.col + '=' : '') + j,
        px(j),
        y - (tiny ? 6 : compact ? 8 : 10),
        dim,
        tag,
        cw,
        'center',
        'mono',
      );
  }
  if (labels && g.row) {
    for (let i = 0; i < rows; i++)
      d.text((i === 0 ? g.row + '=' : '') + i, x - 2, py(i), dim, tag, left, 'right', 'mono');
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const b = rect(x + j * cw, y + i * h, cw, h);
      tile(d, b, { color, ...g.tile(i * cols + j) }, tiny ? 13 : compact ? 16 : 19);
    }
    if (g.groupRows && i > 0 && i % g.groupRows === 0)
      d.line(x - 1, y + i * h, x + cols * cw + 1, y + i * h, dim, 1.2);
  }
  if (g.groupCols)
    for (let j = g.groupCols; j < cols; j += g.groupCols)
      d.line(x + j * cw, y - 1, x + j * cw, y + rows * h + 1, dim, 1.2);
  if (g.subtitle)
    d.text(
      g.subtitle,
      center,
      y + rows * h + bottom * 0.58,
      dim,
      tiny ? 10 : compact ? 11 : 12,
      area.w - 3,
      'center',
      'mono',
    );
  return {
    x,
    y,
    w: cw * cols,
    h: h * rows,
    point: (i: number): Point => [px(i % cols), py(Math.floor(i / cols))],
  };
}
