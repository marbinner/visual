import {
  blue,
  mint,
  dim,
  purple,
  edge,
  gold,
  rect,
  centered,
  tile,
  num,
  tint,
  type Board,
} from './draw.ts';
import type { Cell } from './model.ts';
import type { Select } from './trace-draw.ts';
import type { Trace } from './trace.ts';

export function windows(
  d: Board,
  t: Trace,
  stride: number,
  top: number,
  bottom: number,
  select: Select,
) {
  const inputs = t.a.cells,
    kernel = t.b!.cells,
    outputs = t.y.cells;
  const back = t.back !== undefined;
  const wrtW = t.back === t.b;
  const wrtX = t.back === t.a;
  const n = outputs.length;
  const h = bottom - top;
  const phone = d.w < 570;
  const ch = Math.min(52, (h - 11) / (wrtW ? n + 1.62 : n + 1.85));
  const cw = Math.min(d.w / 10.45, 76, Math.max(32, ch * 1.96));
  const px = (i: number) => d.w / 2 + cw * (i - 3.58);
  const shape = (x: number, y: number) => centered(x, y, cw, ch);
  const text = phone ? 10 : 12;
  const ty = top + (h - ch * (n + 1.5)) / 2 + ch * 0.5;
  const py = (i: number) => ty + ch * (i + 1.45);
  const yCol = px(8);
  const active = t.term;
  const row = wrtW ? t.part : wrtX ? active?.factors[0]?.index : t.target.index;
  const k = t.back ? (wrtW ? t.target.index : active?.factors[1]?.index) : t.part;
  const hit = (c: Cell) => () => (t.goal === c.tensor ? select.target(c.index) : select.edit(c));
  const uses = (c: Cell) => t.terms.some((entry) => entry.factors.includes(c));
  const ink = (c: Cell) => (c === t.editing ? gold : undefined);
  if (!wrtW) {
    const xColor = wrtX ? mint : blue;
    d.text(wrtX ? '∇X' : 'X', px(-0.95), ty, xColor, text + 2, cw * 0.89, 'center', 'bold');
    for (const c of inputs) {
      tile(d, shape(px(c.index), ty), {
        color: xColor,
        active: wrtX ? t.target === c : active.factors.includes(c),
        group: uses(c),
        outline: ink(c),
        label: num(t.value(c)),
        tap: hit(c),
      });
    }
    d.text(back ? 'G' : 'Y', yCol, ty, back ? blue : mint, text + 2, cw, 'center', 'bold');
    const badge = ty + 0.73 * ch;
    for (const c of inputs)
      d.text(String(c.index), px(c.index), badge, dim, Math.min(11, ch * 0.34), cw);
    for (let i = 0; i < n; i++) {
      const selected = row === i,
        y = py(i);
      const glow = selected ? gold : dim;
      const lo = i * stride;
      if (selected) d.box(rect(px(-0.5), y - ch * 0.5, cw * 7, ch), tint(blue, 0.08));
      d.text(
        (phone ? 't=' : 'W   t=') + i,
        px(-0.96),
        y,
        selected ? glow : purple,
        text,
        cw * 0.91,
        'center',
        'mono',
      );
      for (let j = 0; j < 3; j++) {
        const c = kernel[j],
          column = lo + j;
        const match = wrtX ? t.target.index === column : selected;
        tile(d, shape(px(column), y), {
          color: purple,
          active: match && j === k,
          group: match,
          outline: c === t.editing && selected ? gold : undefined,
          label: num(t.value(c)),
          tap: () => {
            select.target(wrtX ? column : i);
            // Reverse enumeration follows output order.
            select.part(wrtX ? inputs[column].uses.findIndex((u) => u.to === outputs[i]) : j);
            select.pin(c);
          },
        });
      }
      const a = px(lo + 2.55),
        b = yCol - cw * 0.59;
      d.arrow([back ? b : a, y], [back ? a : b, y], selected ? mint : edge, selected ? 2 : 1.3);
      const out = outputs[i];
      tile(d, shape(yCol, y), {
        label: num(t.value(out)),
        color: back ? blue : mint,
        group: back && uses(out),
        active: selected,
        outline: ink(out),
        tap: hit(out),
      });
    }

    return;
  }
  // Unfold the input windows so that each column shares one kernel
  // coefficient. The highlighted column dotted with G is that gradient.
  const dx = (i: number) => d.w / 2 + cw * (i - 1.48);
  const rowY = (i: number) => ty + ch * (i + 0.55);
  const resultY = rowY(n + 0.17);
  for (let j = 0; j < 3; j++)
    d.text('k=' + j, dx(j), ty - ch * 0.24, purple, text, cw - 4, 'center', 'mono');
  d.text('G', dx(3.8), ty - ch * 0.24, blue, text + 1, cw, 'center', 'bold');
  for (let i = 0; i < n; i++) {
    const y = rowY(i);
    d.text('t=' + i, dx(-1), y, i === row ? gold : dim, text, cw * 0.9, 'center', 'mono');
    for (let j = 0; j < 3; j++) {
      const c = inputs[i * stride + j];
      tile(d, shape(dx(j), y), {
        label: num(t.value(c)),
        color: purple,
        active: j === k && row === i,
        group: j === k,
        outline: ink(c),
        tap: () => {
          select.target(j);
          select.part(i);
          select.pin(c);
        },
      });
    }
    d.text('×', dx(2.9), y, i === row ? gold : dim, 14, cw * 0.7);
    const out = outputs[i];
    tile(d, shape(dx(3.8), y), {
      label: num(t.value(out)),
      color: blue,
      group: true,
      active: i === row,
      outline: ink(out),
      tap: hit(out),
    });
  }
  d.text('∇W', dx(-1), resultY, mint, text + 1, cw * 0.96, 'center', 'bold');
  d.line(dx(-0.5), resultY - 0.59 * ch, dx(2.5), resultY - 0.59 * ch, dim);
  for (const c of kernel)
    tile(d, shape(dx(c.index), resultY), {
      label: num(t.value(c)),
      color: mint,
      active: c === t.target,
      tap: hit(c),
    });
}
