import { Board, edge } from '../../../rendering/board.ts';
import {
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
} from '../../../rendering/chart.ts';
import type { Bounds, Point } from '../../../rendering/projection.ts';
export { blue, dim, gold, mint, night, purple, rose, white, limit };
export type { Bounds, Point };
export { Board, edge };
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
