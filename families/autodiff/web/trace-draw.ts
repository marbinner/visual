import {
  centered,
  dim,
  gold,
  grid,
  mid,
  mint,
  night,
  num,
  rect,
  white,
  type Board,
  type Bounds,
} from './draw.ts';
import { shape, type Cell, type Tensor } from './model.ts';
import { operations, type Operation } from './operations.ts';
import { viewCell, type Trace } from './trace.ts';
import { windows } from './windows.ts';

export type Select = {
  pin: (c: Cell) => void;
  target: (i: number) => void;
  edit: (c: Cell) => void;
  part: (n: number) => void;
};
function group(d: Board, t: Trace, op: Operation, m: Tensor, b: Bounds, select: Select) {
  const isTarget = m === t.goal;
  const multi = m.shape.length >= 3;
  const stride = op === 'stride' || op === 'conv';
  const vec = m.shape.length === 1;
  const rows =
    vec && !stride && m.shape[0] <= 5 && !d.small
      ? m.shape[0]
      : m.shape.length === 4
        ? 4
        : m.cells.length / (m.shape.at(-1) ?? 1);
  const cols = m.cells.length / rows;
  const title = t.name(m) + '  ·  ' + shape(m);
  const row =
    m.axes.length > 2 ? undefined : m.axes.length === 1 ? (rows > 1 ? m.axes[0] : undefined) : m.axes[0];
  const col = rows === 1 ? m.axes.at(-1) : m.axes[1];
  const detail =
    m.shape.length === 4
      ? 'blocks i,j • cells k,l'
      : multi
        ? 'blocks ' + m.axes[0] + ' = 0, 1'
        : m === t.y && t.back
          ? '∂L / ∂Y'
          : isTarget && t.back
            ? '∂L / ∂' + m.name
            : op === 'kron' && m === t.y
              ? 'r = 2i+k   s = 2j+l'
              : op === 'embedding' && m === t.y
                ? 'IDs   0, 2, 0'
                : op === 'unique' && m === t.y
                  ? 'IDs   0, 2, 1'
                  : m.axes
                    ? 'axes   ' + m.axes.split('').join(', ')
                    : 'one number';
  grid(d, b, {
    title,
    color: t.color(m),
    rows,
    cols,
    row,
    col,
    indices: !multi && !stride,
    groupRows: multi || (op === 'kron' && m === t.y) ? (m.shape.at(-2) === 3 ? 3 : 2) : 0,
    groupCols: (op === 'kron' || op === 'tensor') && m === t.y ? 2 : 0,
    subtitle: b.h >= 100 ? detail : '',
    max: m.cells.length === 1 ? 72 : 61,
    tile: (i) => {
      const c = m.cells[viewCell(m, i)];
      const active = t.target === c || Boolean(t.term?.factors.includes(c));
      const group = t.terms.some((term) => term.factors.includes(c));
      return {
        label: num(t.value(c), 2),
        active,
        group,
        outline: c === t.editing ? gold : undefined,
        tap: () => (isTarget ? select.target(c.index) : select.edit(c)),
      };
    },
  });
}
function chips(d: Board, t: Trace, y: number, size: number, select: Select) {
  const { w } = d;
  const n = t.terms.length;
  const gap = w < 540 ? 14 : 23;
  const width = Math.min((w - 16 - gap * n) / (n + 1), w < 540 ? 71 : 113);
  const start = (w - width * (n + 1) - gap * n) / 2;
  const col = (i: number) => start + width / 2 + (gap + width) * i;
  for (let i = 0; i <= n; i++) {
    const b = centered(col(i), y, width, size);
    const final = i === n;
    const fill = final ? mint : i === t.part ? gold : undefined;
    d.box(b, fill ?? '#1b2d45', fill ?? '#3b506d', 1, 6);
    const term = t.terms[i];
    const text = final ? num(t.result, 3) : n >= 4 && w < 510 ? num(term.value, 2) : t.expr(term);
    d.text(text, ...mid(b), fill ? night : white, w < 540 ? 12 : 15, width - 7, 'center', 'mono');
    if (i < n) {
      d.target(b, () => select.part(i));
      d.text(i < n - 1 ? '+' : '=', col(i) + width * 0.5 + gap / 2, y, dim, w < 540 ? 13 : 17, gap);
    }
  }
}
export function traceDraw(d: Board, t: Trace, op: Operation, select: Select) {
  const { w, h } = d;
  const count = t.fields.length;
  const tensors = [...t.fields, t.goal];
  const narrow =
    (w < 545 && count === 2) || ((op === 'conv' || op === 'stride') && w < 740 && count === 2);
  const pad = w < 540 ? 5 : 14;
  const header = w < 540 ? 30 : 38;
  const split = h - (h < 320 ? 73 : w < 540 ? 87 : Math.min(135, h * 0.29));
  const symbol = t.symbol;
  d.title(
    op === 'conv' || op === 'stride'
      ? t.back === t.b
        ? 'Input windows × G'
        : t.back
          ? 'W in each window ← G'
          : 'X with sliding W'
      : t.back
        ? 'G = ∂L/∂Y   ·   ' + (t.back === t.b ? 'right' : 'left') + ' input'
        : operations[op][1],
    t.resultText,
    mint,
  );
  if (op === 'conv' || op === 'stride') windows(d, t, op === 'conv' ? 1 : 2, header, split, select);
  else if (narrow) {
    const top = (split - header) * 0.49;
    for (let i = 0; i < count; i++) {
      const region = rect(pad + (i * w) / count, header, w / count - 2 * pad, top);
      group(d, t, op, tensors[i], region, select);
    }
    if (count === 2) d.text(symbol, w / 2, header + top * 0.6, dim, 15);
    const lower = rect(pad, header + top, w - 2 * pad, split - header - top - 4);
    group(d, t, op, t.goal, lower, select);
    d.arrow([w * 0.14, lower.y + 6], [w * 0.14, lower.y + 26], mint);
  } else {
    const dist = (w - pad * 2) / (count + 1);
    for (let i = 0; i < tensors.length; i++) {
      const start = pad + i * dist;
      const gap = w < 520 ? 9 : 18;
      group(d, t, op, tensors[i], rect(start + gap, header, dist - 2 * gap, split - header - 6), select);
      const y = (split + header) / 2 + 8;
      if (i === count) d.arrow([start - gap * 0.8, y], [start + gap * 0.8, y], mint, 2);
      else if (i > 0) d.text(symbol, start, y, dim, 21);
    }
  }
  d.line(0, split, w, split);
  if (!t.term) {
    d.text('No output reads this entry. Its gradient is zero.', w / 2, (h + split) / 2, dim, 14, w - 20);
    return;
  }
  const tail = h - split;
  d.text(t.text, w / 2, split + tail * 0.24, gold, w < 540 ? 12 : 15, w - 24, 'center', 'mono');
  chips(d, t, split + tail * 0.67, Math.min(43, tail * 0.42), select);
}
