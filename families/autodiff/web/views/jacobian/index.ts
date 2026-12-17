import { choice, slider } from '../../../../../runtime/lab.ts';
import {
  blue,
  dim,
  edge,
  gold,
  grid,
  mint,
  num,
  purple,
  rect,
  small,
  tint,
  cycle,
  type Board,
} from '../../draw.ts';
import { activations, directions, jacobian, type Jacobian } from '../../jacobian.ts';
import { at, shape } from '../../model.ts';
import { choiceBar, lesson, stepper, type StateLab } from '../../ui.ts';
export { contract } from '../../model.ts';

export const config = {
  layout: 'split',
  views: { '2d': 'Four indices' },
  parameters: {
    variable: choice('With respect to', ['input', 'weight'], 'input', ['Input X', 'Weights W']),
    activation: choice('Activation', activations, 'linear', ['Linear', 'Tanh', 'ReLU']),
    direction: choice('Seed vectors', directions, 'unit', ['One cell', 'All ones', 'Mixed signs']),
    col: slider('Input address', 'p', 1, 0, 5, 1),
    row: slider('Output address', 'q', 0, 0, 3, 1),
  },
  storage: { pass: choice('Pass', ['values', 'push', 'pull'], 'values') },
} as const;
type Pass = (typeof config.storage.pass.options)[number];
const messages = {
  values:
    'Entry J[q,p] is the slope of output q when only input p changes. Each cell of a tensor has a separate address.',
  push: 'The input direction v weights the columns of J. Their sum has the shape of the output.',
  pull: 'The output weights u combine rows of J. The result has the shape of the original input. This is the gradient of the weighted sum of Y.',
};

function picture(d: Board, j: Jacobian, mode: Pass, focus: (row: number, col: number) => void) {
  const { w, h } = d;
  const { source, y, weights, row, col, dir } = j;
  const phone = w < 665,
    push = mode === 'push',
    pull = mode === 'pull';
  const split = h - (phone ? 65 : h < 325 ? 70 : 94);
  const title = push ? 'Forward   ·   Jv  →' : pull ? 'Reverse   ·   ←  Jᵀu' : 'Derivative tensor';
  d.title(title, '2×2×' + shape(source) + '   →   4×6', gold);
  const pad = phone ? 5 : 10;
  const top = phone ? 32 : 39;
  const stride = phone ? (split - top) * 0.52 : split - top - 8;
  const W = phone ? w : Math.min(470, w * 0.42);
  const side = (w - W) / 2;
  const name = source.name;
  const a = grid(d, rect(side + pad, top, W - 2 * pad, stride), {
    rows: 4,
    cols: 6,
    color: gold,
    title: phone ? 'J   ·   output × input' : 'J   ·   4 outputs × 6 inputs',
    row: 'q',
    col: 'p',
    groupRows: 2,
    groupCols: weights ? 2 : 3,
    tile: (i) => {
      const q = Math.floor(i / 6),
        p = i % 6;
      const active = p === col && q === row;
      const group = (!push && row === q) || (!pull && col === p);
      return {
        label: small(j.matrix[i]),
        active,
        group,
        color: active ? gold : row === q && !push ? purple : blue,
        fill: !active && !group && j.matrix[i] === 0 ? '#0f1d31' : undefined,
        tap: () => focus(q, p),
      };
    },
  });
  const xSlot = phone
    ? rect(4, top + stride + 6, w / 2 - 9, split - top - stride - 9)
    : rect(5, top, side - 20, stride);
  const ySlot = phone
    ? rect(w / 2 + 5, top + stride + 6, w / 2 - 9, split - top - stride - 9)
    : rect(w - side + 15, top, side - 20, stride);
  const left = push ? j.v : pull ? j.jtu : j.input;
  const right = push ? j.jv : pull ? j.u : j.output;
  grid(d, xSlot, {
    title: (push ? 'v' : pull ? 'Jᵀu' : name) + '  ·  ' + shape(source),
    rows: source.shape[0],
    cols: source.shape[1],
    color: blue,
    indices: !phone,
    row: source.axes[0],
    col: source.axes[1],
    tile: (i) => ({
      label: small(left[i]),
      active: i === col,
      group: pull && dir === 'unit' && left[i] !== 0,
      tap: () => focus(row, i),
    }),
  });
  grid(d, ySlot, {
    title: (push ? 'Jv' : pull ? 'u' : 'Y') + '  ·  2×2',
    rows: 2,
    cols: 2,
    color: purple,
    indices: !phone,
    row: y.axes[0],
    col: y.axes[1],
    tile: (i) => ({
      label: small(right[i]),
      active: i === row,
      group: push && dir === 'unit' && right[i] !== 0,
      tap: () => focus(i, col),
    }),
  });
  if (!phone && mode !== 'values') {
    for (const x of [side, w - side]) {
      const r = push ? 10 : -10;
      d.arrow([x - r, a.y + a.h / 2], [x + r, a.y + a.h / 2], push ? blue : purple);
    }
  }
  d.line(0, split, w, split, edge);
  const tail = h - split;
  const value = '∂' + at(y.cells[row]) + ' / ∂' + at(source.cells[col]) + ' = ' + num(j.entry);
  const lhs = push ? '(Jv)[' + row + '] = ' + num(j.jv[row]) : '(Jᵀu)[' + col + '] = ' + num(j.jtu[col]);
  d.text(
    mode === 'values' ? value : lhs,
    w / 2,
    split + tail * 0.29,
    gold,
    phone ? 13 : 17,
    w - 14,
    'center',
    'mono',
  );
  const dot = 'uᵀ(Jv) = ' + num(j.right) + '     (Jᵀu)ᵀv = ' + num(j.left);
  const note = j.shared
    ? (weights ? 'X' : 'W') +
      '[' +
      Math.floor(j.factor / (weights ? 3 : 2)) +
      ',' +
      (j.factor % (weights ? 3 : 2)) +
      '] = ' +
      num(j.factors[j.factor]) +
      '    ·    activation slope ' +
      num(j.slope)
    : weights
      ? 'A weight in another column has no path here.'
      : 'The examples are independent. No path connects these cells.';
  d.text(
    mode === 'values' ? note : dot,
    w / 2,
    split + tail * 0.72,
    mode === 'values' ? dim : mint,
    phone ? 11 : 14,
    w - 18,
    'center',
    mode === 'values' ? 'plain' : 'mono',
  );
  if (!phone && mode !== 'values' && dir === 'unit') {
    const top = split - 8;
    const color = push ? blue : purple;
    d.box(rect(push ? a.x + (a.w / 6) * col : a.x, top, push ? a.w / 6 : a.w, 2), tint(color, 0.7));
  }
}
export const create = lesson<typeof config>(({ set, model }, bar): StateLab<typeof config> => {
  let calculate: ReturnType<typeof jacobian>, data: Jacobian, mode: Pass;
  const tabs = choiceBar(
    'Pass',
    [
      ['values', 'Values'],
      ['push', 'Push Jv'],
      ['pull', 'Pull Jᵀu'],
    ] as const,
    (key) => set('pass', key),
  );
  const focus = (r: number, c: number) => {
    set('col', c);
    set('row', r);
  };
  const col = (n: number) => set('col', cycle(data.col + n, 6));
  const row = (n: number) => set('row', cycle(data.row + n, 4));
  const a = stepper('Input', col),
    b = stepper('Output', row);
  bar.append(tabs.box, a.group, b.group);
  return {
    shortcuts: [
      {
        label: '[ ]',
        description: 'Select an input column',
        bindings: { '[': (n) => col(-n), ']': col },
        repeat: true,
      },
      {
        label: ', .',
        description: 'Select an output row',
        bindings: { ',': (n) => row(-n), '.': row },
        repeat: true,
      },
      {
        label: 'b',
        description: 'Cycle values, JVP and VJP',
        bindings: {
          b: () => set('pass', mode === 'values' ? 'push' : mode === 'push' ? 'pull' : 'values'),
        },
      },
    ],
    inspect(s) {
      const weights = s.variable === 'weight';
      if (data?.activation !== s.activation || data.weights !== weights)
        calculate = jacobian(model, s.activation, weights);
      data = calculate(s.row, s.col, s.direction);
      const j = data;
      mode = s.pass;
      tabs.show(mode);
      a.show(at(j.source.cells[j.col]));
      b.show(at(j.y.cells[j.row]));
      const names =
        mode === 'values'
          ? 'One partial derivative'
          : mode === 'push'
            ? 'Jacobian–vector product'
            : 'Vector–Jacobian product';
      const formula =
        mode === 'values'
          ? 'J[' + s.row + ',' + s.col + '] = ' + num(j.entry)
          : 'uᵀ J v = ' + num(j.left);
      const evidence = messages[mode] + (s.activation === 'relu' ? ' At zero ReLU uses slope 0.' : '');
      return {
        title: names,
        rows: [
          ['Selected input', at(j.source.cells[s.col])],
          ['Selected output', at(j.y.cells[s.row])],
          ['Local slope', num(j.entry)],
          ['uᵀ(Jv)', num(j.right)],
          ['(Jᵀu)ᵀv', num(j.left)],
        ],
        evidence,
        formula,
        summary:
          'Row-major Jacobian ' +
          j.matrix.map((x) => num(x)).join(', ') +
          '. Jv ' +
          j.jv.map((x) => num(x)).join(', ') +
          '. Jᵀu ' +
          j.jtu.map((x) => num(x)).join(', '),
        hint: 'Select any cell · b switch pass · [ ] input · , . output',
      };
    },
    draw: (d) => picture(d, data, mode, focus),
  };
});
