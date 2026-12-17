import type { Mix } from './attention.ts';
import {
  blue,
  purple,
  mint,
  dim,
  edge,
  white,
  rose,
  gold,
  rect,
  small,
  num,
  grid,
  tint,
  factor,
  type Board,
} from './draw.ts';
import { at, type Cell } from './model.ts';

type Actions = { select: (index: number) => void; source: (j: number) => void; edit: (c: Cell) => void };
export function attentionDraw(d: Board, p: Mix, back: boolean, tau: number, act: Actions) {
  const { q, k, v, weight, score, out, target, row, col, j, run, term, terms } = p;
  const { w, h } = d,
    smallScreen = w < 610,
    short = h < 354;
  const tail = smallScreen ? 58 : short ? 45 : 65;
  const top = smallScreen ? 27 : short ? 30 : 38;
  const height = (h - top - tail) / 2;
  const sw = w / 3;
  const gap = smallScreen ? 0 : 8;
  const selected = (i: number) => Math.floor(i / 3) === row && i % 3 === j;
  const path = 'Source ' + j + ' → token ' + row;
  d.title(
    (term.blocked ? 'Masked   ·   ' : '') + path,
    (back ? 'L = ' : '') + at(target) + ' ≈ ' + small(p.result, 4),
    term.blocked ? dim : mint,
  );
  d.line(0, top + height, w, top + height, edge);
  p.list.forEach((t, i) => {
    const [rows, cols] = t.shape,
      backward = back && t !== weight;
    const base = [blue, purple, gold, mint, blue, mint][i];
    const labels = ['queries', 'keys', 'scores', 'weights', 'values', 'output'];
    const title =
      (backward ? '∇' : '') + t.name + '  ·  ' + (backward && t === out ? 'seed' : labels[i]);
    const area = rect(
      (i % 3) * sw + gap,
      top + Math.floor(i / 3) * height + 4,
      sw - gap * 2,
      height - 8,
    );
    grid(d, area, {
      title,
      color: base,
      rows,
      cols,
      row: t === k || t === v ? 'j' : 'i',
      col: t === q || t === k ? 'd' : t === v || t === out ? 'c' : 'j',
      indices: !smallScreen && !short,
      tile: (index) => {
        const c = t.cells[index],
          r = Math.floor(index / cols),
          f = index % cols;
        const masked = (t === weight || t === score) && p.causal && f > r;
        const isOut = t === out;
        const isScore = t === score || t === weight;
        const inPath = isScore
          ? r === row
          : t === q
            ? r === row
            : t === k
              ? r === j
              : t === v
                ? f === col
                : c === target;
        const chosen = isScore
          ? selected(index)
          : isOut
            ? c === target
            : t === v
              ? r === j && f === col
              : false;
        const value = backward ? run.grad(c) : run.value(c);
        const label = masked && !backward && t === score ? '−∞' : small(value, smallScreen ? 2 : 3);
        const color = masked ? dim : backward && value < 0 ? rose : base;
        return {
          label,
          color,
          group: inPath && !masked,
          active: chosen && !masked,
          fill: masked ? '#111f34' : t === weight ? tint(base, 0.09 + 0.43 * value) : undefined,
          outline: c === p.editing ? gold : chosen && masked ? dim : undefined,
          tap: () => {
            if (isOut) act.select(index);
            else if (isScore) {
              act.select(2 * r + col);
              act.source(f);
            } else act.edit(c);
          },
        };
      },
    });
  });
  let topLine: string, bottom: string;
  const label = '[' + row + ',' + j + ']';
  if (back) {
    topLine = '∂L/∂V[' + j + ',' + col + '] = A' + label + ' ≈ ' + small(term.p, 4);
    bottom =
      '∂L/∂S' +
      label +
      ' ≈ ' +
      small(term.p, 4) +
      ' × (' +
      num(term.value) +
      ' − ' +
      factor(p.result) +
      ') ≈ ' +
      small(term.partial, 4);
  } else {
    const product = (i: number) =>
      factor(run.value(q.cells[row * 2 + i])) + '×' + factor(run.value(k.cells[j * 2 + i]));
    topLine = term.blocked
      ? 'S' + label + ' is excluded by the mask'
      : 'S' +
        label +
        ' = (' +
        product(0) +
        ' + ' +
        product(1) +
        ') / (√2 × ' +
        num(tau) +
        ') ≈ ' +
        small(run.value(term.link), 3);
    bottom =
      at(target) +
      ' ≈ ' +
      terms.map((t) => small(t.p, smallScreen ? 2 : 4) + '×' + factor(t.value)).join(' + ') +
      ' ≈ ' +
      small(p.result, 4);
  }
  d.line(0, h - tail, w, h - tail, edge);
  d.text(topLine, w / 2, h - tail * 0.73, white, smallScreen ? 11 : 14, w - 14, 'center', 'mono');
  d.text(bottom, w / 2, h - tail * 0.29, gold, smallScreen ? 11 : 14, w - 14, 'center', 'mono');
}
