import {
  blue,
  edge,
  gold,
  grid,
  mint,
  night,
  num,
  purple,
  rect,
  rose,
  small,
  tint,
  white,
  centered,
  type Board,
} from '../draw.ts';
import { at, shape, type Cell, type Tensor } from '../model.ts';
import type { Actions, Presenter, State } from './config.ts';
import { maxAbs, localTerm, type History } from './program.ts';

const gradient = (s: State) => s.read !== 'value';
function diagrams(d: Board, net: History, s: State, act: Actions, y: number, height: number) {
  const { w } = d,
    phone = w < 560;
  const { run, weights } = net;
  const chosen = weights[s.weight];
  const back = gradient(s);
  const read = back ? run.grad : run.value;
  const gap = phone ? 3 : 16;
  const groups = net.parameters;
  // W and V are matrices. The following b and c are row-wise broadcasts.
  const widths = phone ? [0.32, 0.28, 0.24, 0.16] : [0.28, 0.25, 0.26, 0.21];
  let x = 0;
  for (const [i, t] of groups.entries()) {
    const sw = w * widths[i];
    const max = maxAbs(t, read);
    const active = t === chosen.tensor;
    const row = t.shape.length === 2 ? t.shape[0] : 1;
    const color = i < 2 ? blue : purple;
    const addr = net.weights.indexOf(t.cells[0]);
    grid(d, rect(x + gap * 0.5, y, sw - gap, height), {
      title: (back ? '∇' : '') + t.name + (phone ? '' : '  ·  ' + shape(t)),
      color: active ? gold : color,
      indices: false,
      cols: t.cells.length / row,
      rows: row,
      tile: (k) => {
        const c = t.cells[k];
        const v = read(c);
        return {
          label: small(v),
          active: c === chosen,
          color: gold,
          fill: tint(v < 0 ? rose : blue, 0.08 + 0.26 * Math.abs(v / max)),
          tap: () => act.choose(addr + k),
        };
      },
    });
    x += sw;
    if (i === 1) d.line(x, y + 7, x, y + height - 4, edge);
  }
}
function graph(d: Board, n: History, s: State, act: Actions, top: number, height: number) {
  const { w } = d;
  const { run, input, h, z, v, w: W, b, c, weights, s: out } = n;
  const active = weights[s.weight],
    layer = active.tensor;
  const back = gradient(s),
    row = s.example;
  const tiny = w < 520;
  const pad = tiny ? 7 : 18;
  const rw = height - 30;
  const bh = Math.min(43, rw / 3.65);
  const gap = (w - pad * 2) / 4;
  const bw = Math.min(102, gap * 0.71);
  const left = (i: number) => pad + gap * (0.5 + i);
  const cy = top + 27 + rw * 0.5;
  const pos = (i: number, j: number) =>
    cy + (j - (i === 1 ? 1 : 0.5)) * Math.min(rw / (i === 1 ? 3 : 2), bh * (i === 1 ? 1.25 : 1.68));
  const select = (weight: Cell) => act.choose(weights.indexOf(weight));
  function connect(stage: number, t: Tensor) {
    const [, cols] = t.shape;
    const max = maxAbs(t, run.value);
    const draw = (cell: Cell) => {
      const i = Math.floor(cell.index / cols),
        j = cell.index % cols;
      const x0 = left(stage) + bw / 2,
        y0 = pos(stage, i),
        x1 = left(stage + 1) - bw / 2,
        y1 = pos(stage + 1, j);
      const value = run.value(cell);
      const col =
        cell === active ? gold : tint(value >= 0 ? blue : rose, 0.32 + (0.6 * Math.abs(value)) / max);
      const thickness = cell === active ? 3.6 : 1 + (Math.abs(value) / max) * 2;
      d.line(x0, y0, x1, y1, col, thickness);
      const u = stage === 0 ? 0.32 : 0.68;
      const x = x0 + (x1 - x0) * u,
        y = y0 + (y1 - y0) * u;
      d.dot(x, y, 4.1, night);
      d.dot(x, y, 3.1, col);
      d.target(centered(x, y, 18, 17), () => select(cell));
    };
    for (const cell of t.cells) if (cell !== active) draw(cell);
    if (t === layer) draw(active);
  }
  connect(0, W);
  connect(1, v);
  const titles = back ? ['∇X', '∇Z', '∇S', 'Label'] : ['Input X', 'Hidden H', 'Scores S', 'P(class)'];
  for (let group = 0; group < 4; group++) {
    const cx = left(group);
    const title = group === 3 ? mint : group === 2 ? purple : blue;
    d.text(titles[group], cx, top + 12, title, tiny ? 11 : 13, gap - 2, 'center', 'bold');
    const size = group === 1 ? 3 : 2;
    for (let i = 0; i < size; i++) {
      const y = pos(group, i);
      const related =
        group === 0
          ? layer === W && Math.floor(active.index / 3) === i
          : group === 1
            ? layer === v
              ? Math.floor(active.index / 2) === i
              : (layer === W || layer === b) && active.index % 3 === i
            : group === 2 && (layer === v || layer === c) && active.index % 2 === i;
      const node =
        group === 0
          ? input.cells[row * 2 + i]
          : group === 1
            ? (back ? z : h).cells[row * 3 + i]
            : out.cells[row * 2 + i];
      const p = n.prediction(row);
      const cls = n.labels[row] === i;
      const val =
        group === 3 ? (back ? Number(cls) : i ? p : 1 - p) : back ? run.grad(node) : run.value(node);
      const col = related ? gold : group === 3 && cls ? mint : title;
      if (group === 3) {
        const from = left(2) + bw / 2 + 3,
          to = cx - bw / 2 - 3;
        if (back) d.arrow([to, y], [from, y], mint);
        else {
          d.line(from, y, to, pos(3, 1 - i), tint(mint, 0.43), 1.2);
          d.arrow([from, y], [to, y], mint);
        }
      }
      const box = centered(cx, y, bw, bh);
      d.box(
        box,
        tint(col, related || (group === 3 && cls) ? 0.2 : 0.09),
        tint(col, related || (group === 3 && cls) ? 1 : 0.5),
        related ? 2 : 1,
      );
      d.text(
        group === 3 && !back ? num(100 * val, 1) + '%' : small(val, 3),
        cx,
        y,
        related || (group === 3 && cls) ? col : white,
        tiny ? 11 : 14,
        bw - 7,
        'center',
        'mono',
      );
      if (group === 1) d.target(box, () => select(b.cells[i]));
      if (group === 2) d.target(box, () => select(c.cells[i]));
    }
  }
}
function batch(d: Board, n: History, s: State, act: Actions, top: number, height: number) {
  const { w } = d;
  const back = gradient(s);
  const tensors = [n.input, back ? n.z : n.h, n.s, n.error];
  const lengths = [0.24, 0.32, 0.25, 0.19];
  let x = 0;
  tensors.forEach((t, k) => {
    const sw = lengths[k] * w;
    const cols = t.shape[1] ?? 1;
    grid(d, rect(x + 2, top, sw - 4, height), {
      title: (back ? '∇' : '') + t.name + (w < 600 ? '' : '  ·  ' + shape(t)),
      color: [blue, blue, purple, mint][k],
      rows: 4,
      cols,
      indices: false,
      tile: (i) => ({
        label: small((back ? n.run.grad : n.run.value)(t.cells[i])),
        group: Math.floor(i / cols) === s.example,
        tap: () => act.pick(Math.floor(i / cols)),
      }),
    });
    x += sw;
  });
}
export const inspector: Presenter = (s, n, actions) => {
  const row = s.example,
    mean = s.read === 'mean',
    back = gradient(s);
  const { run, loss, labels } = n;
  const parameter = n.weights[s.weight];
  const { src, dest, x, bar } = localTerm(n, parameter, row);
  const v = run.value(parameter),
    g = run.grad(parameter);
  const a = at(parameter),
    factor = src ? at(src) : '1';
  const answer = num(back ? g : v, 5);
  const term = back ? x * bar : x * v;
  const example = at(dest);
  const derivative = s.read === 'one' ? '∂E[' + row + ']/∂' : '∂L/∂';
  const expression = back
    ? factor + ' × ' + derivative + example + ' = ' + num(term, 4)
    : factor + ' × ' + a + ' = ' + num(term, 4);
  const formula = (back ? '∇' : '') + a + ' = ' + answer;
  const evidence = mean
    ? 'Each row contributes its own term. The backward values already include the factor ¼. Sum the four terms for this parameter to recover the mean gradient.'
    : back
      ? 'This pass seeds the loss of case ' +
        row +
        ' alone. The other rows send zero. Training uses the mean gradient across all four cases.'
      : 'Gold marks the selected parameter and the units it connects. Blue weights are positive, pink weights negative. Rows in Tensors are cases. E is the loss of each case.';
  return {
    title: mean ? 'Mean gradient' : back ? 'One case' : 'Forward values',
    rows: [
      ['Mean loss', num(run.value(loss), 5)],
      ['Correct', n.correct[s.step] + ' / 4'],
      ['Case ' + row + ' label', String(labels[row])],
      [a, num(v, 5)],
      [derivative + a, num(g, 5)],
      ['Case term', num(term, 5)],
    ],
    formula,
    evidence,
    summary:
      'Current case ' +
      row +
      '. ' +
      expression +
      '. ' +
      n.parameters
        .map(
          (t) =>
            t.name + ' entries ' + t.cells.map((c) => num((back ? run.grad : run.value)(c))).join(', '),
        )
        .join('. '),
    hint: 'Click a parameter · b change pass · t tensors · n next case',
    draw(d) {
      const { w, h } = d;
      const phone = w < 600;
      const bottom = h - (phone ? 39 : 46),
        start = phone ? 30 : 34,
        split = start + (bottom - start) * 0.56;
      const p = n.prediction(row);
      const chosen = Number(p > 0.5);
      d.title(
        'Case ' + row + '   ·   target ' + labels[row],
        'Predicted ' + chosen + '   ·   ' + (chosen === labels[row] ? 'correct' : 'miss'),
        chosen === labels[row] ? mint : rose,
      );
      (s.diagram === 'neurons' ? graph : batch)(d, n, s, actions, start, split - start - 4);
      d.line(0, split, w, split, edge);
      diagrams(d, n, s, actions, split + 1, bottom - split - 4);
      d.line(0, bottom, w, bottom, edge);
      d.text(
        (mean ? 'Case term     ' : back ? 'One case     ' : 'Into ' + example + '     ') + expression,
        w / 2,
        (bottom + h) / 2,
        gold,
        phone ? 12 : 14,
        w - 16,
        'center',
        'mono',
      );
    },
  };
};
