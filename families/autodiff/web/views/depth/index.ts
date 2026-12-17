import { chart } from '../../../../../rendering/chart.ts';
import { choice, slider } from '../../../../../runtime/lab.ts';
import { depthPass, layers, activations, type Flow } from '../../depth.ts';
import {
  blue,
  mint,
  dim,
  gold,
  white,
  edge,
  rect,
  num,
  small,
  grid,
  limit,
  cycle,
  type Board,
} from '../../draw.ts';
import { choiceBar, stepper, lesson, type StateLab } from '../../ui.ts';
export { contract } from '../../model.ts';

export const config = {
  layout: 'split',
  views: { '2d': 'Gradient flow' },
  parameters: {
    activation: choice('Activation', activations, 'linear', ['Linear', 'Tanh', 'ReLU']),
    depth: slider('Layers', 'N', 16, 1, layers, 1),
    gain: slider('Gain', 'a', 0.75, 0, 1.5, 0.05),
    turn: slider('Rotation', 'φ', 30, 0, 180, 5, (n) => n + '°'),
  },
  storage: {
    skip: choice('Skip', ['plain', 'residual'], 'plain'),
    layer: slider('Layer', '', 1, 1, layers, 1),
    channel: slider('Output', '', 0, 0, 1, 1),
  },
} as const;

function plotFlow(d: Board, f: Flow, i: number, pick: (i: number) => void) {
  const { w, h } = d;
  const phone = w < 580;
  const stop = h - Math.min(h * 0.4, 192),
    n = f.pass.length - 1;
  const values = f.pass.flatMap((p) => [p.signal, p.norm]);
  const logs = values.filter((v) => v > 0).map(Math.log10);
  const lo = Math.min(-1, Math.floor(Math.min(...logs)));
  const hi = Math.max(1, Math.ceil(Math.max(...logs)));
  const step = Math.ceil((hi - lo) / (stop > 245 ? 5 : 3));
  const low = Math.floor(lo / step) * step,
    high = Math.ceil(hi / step) * step;
  // Keep literal zero off the logarithmic part of the axis.
  const floor = values.includes(0) ? low - step : low;
  const log = (v: number) => (v > 0 ? Math.log10(v) : floor);
  const every = Math.max(1, Math.ceil(n / (phone ? 5 : 10)));
  const xs = Array.from({ length: Math.floor(n / every) + 1 }, (_, k) => k * every);
  if (xs.at(-1) !== n) {
    if (n - xs.at(-1)! < 0.64 * every) xs.pop();
    xs.push(n);
  }
  const plot = chart(d.frame, rect(0, 0, w, stop), {
    title: 'Signal length →',
    info: '← Gradient length',
    x: [-0.25, n + 0.25],
    y: [floor - 0.28 * step, high + 0.2 * step],
    fixed: true,
    xTicks: xs,
    yTicks: Array.from({ length: (high - floor) / step + 1 }, (_, j) => floor + j * step),
    yLabel: (z) => (z < low ? '0' : z === 0 ? '1' : '1e' + z),
  });
  plot.line(0, 0, n, 0, dim, 1, true);
  plot.line(i - 1, plot.y0, i - 1, plot.y1, gold, 1, true);
  plot.line(i, plot.y0, i, plot.y1, gold, 1, true);
  for (const [k, c] of [
    ['signal', blue],
    ['norm', mint],
  ] as const) {
    plot.run(n + 1, (j) => [j, log(f.pass[j][k])], c, 2.1);
    f.pass.forEach((p, j) =>
      plot.marker(j, log(p[k]), c, j === i || j === i - 1 ? 4.6 : n > 22 ? 1.9 : 2.6),
    );
  }
  plot.end();
  d.target(plot.box, {
    cursor: 'ew-resize',
    drag: (t) => pick(limit(Math.ceil(plot.xAt(d.world(t)[0])), 1, n)),
  });
  d.line(0, stop, w, stop, edge);
  const block = f.block(i);
  const tile = (v: number, scale = 0) => ({
    label:
      v !== 0 && Math.abs(v) < scale * 1e-13
        ? '≈0'
        : Math.abs(v) < 1e-12
          ? num(v, 2)
          : small(v, phone ? 2 : 3),
    group: true,
  });
  const at = (a: number) => w / 2 + (a - 0.5) * Math.min(w - 15, 770);
  const region = (l: number, r: number) => rect(at(l), stop + 5, at(r) - at(l), h - stop - 12);
  const symbol = (s: string, x: number) =>
    d.text(s, at(x), stop + 0.56 * (h - stop), white, phone ? 16 : 23);
  grid(d, region(0, 0.35), {
    title: 'Transpose  ·  ' + i,
    rows: 2,
    cols: 2,
    color: gold,
    tile: (k) => tile(block.jac[2 * (k % 2) + Math.floor(k / 2)]),
  });
  symbol('×', 0.395);
  grid(d, region(0.44, 0.68), {
    title: 'g(' + i + ')',
    rows: 2,
    cols: 1,
    color: mint,
    tile: (k) => tile(block.next.grad[k], block.next.norm),
  });
  symbol('=', 0.725);
  grid(d, region(0.77, 1), {
    title: 'g(' + (i - 1) + ')',
    rows: 2,
    cols: 1,
    color: mint,
    tile: (k) => tile(block.prev.grad[k], block.prev.norm),
  });
}

export const create = lesson<typeof config>(({ model, set }, bar): StateLab<typeof config> => {
  const evalFlow = depthPass(model);
  let p: Flow, layer: number, depth: number, channel: number;
  const next = (n: number) => set('layer', cycle(layer - 1 + n, depth) + 1);
  const pos = stepper('Layer', next);
  const toggle = () => set('channel', 1 - channel);
  const loss = stepper('Output coordinate', toggle);
  const route = choiceBar(
    'Architecture',
    [
      ['plain', 'Plain'],
      ['residual', 'Add skip'],
    ] as const,
    (v) => set('skip', v),
  );
  bar.append(route.box, pos.group, loss.group);
  return {
    shortcuts: [
      {
        label: '[ ]',
        description: 'Previous or next layer',
        bindings: { '[': (n) => next(-n), ']': next },
        repeat: true,
      },
      { label: 'n', description: 'Select the other output coordinate', bindings: { n: toggle } },
      {
        label: 'b',
        description: 'Toggle the skip path',
        bindings: { b: () => set('skip', p.skip ? 'plain' : 'residual') },
      },
    ],
    inspect(s) {
      p = evalFlow(s);
      depth = s.depth;
      channel = s.channel;
      layer = Math.min(depth, s.layer);
      pos.show('Layer ' + layer);
      loss.show('L = h' + depth + '[' + channel + ']');
      route.show(s.skip);
      const m = p.block(layer);
      const norm = num(p.first.norm, 4);
      const factor = m.next.norm ? num(m.prev.norm / m.next.norm, 5) : '—';
      const smooth = s.activation === 'linear';
      const explanation = smooth
        ? 'Each layer has the same length multiplier. ' +
          (p.skip
            ? 'The skip adds the identity. At a half-turn and unit gain the paths cancel.'
            : 'Rotation changes direction. Gain controls length. The input gradient has length a raised to the number of layers.')
        : s.activation === 'tanh'
          ? 'Tanh flattens as its input grows. Its slope multiplies the corresponding row of the weight matrix.'
          : 'ReLU has slope one on positive inputs. Other entries use slope zero, including at the kink.';
      return {
        title: 'Layer ' + layer + ' in reverse',
        rows: [
          ['Activation slopes', m.slopes.map((v) => num(v, 3)).join(', ')],
          ['Incoming length', num(m.next.norm, 4)],
          ['Previous length', num(m.prev.norm, 4)],
          ['Local ratio', factor],
          ['Input gradient', norm],
          ['Output length', num(p.last.signal, 4)],
        ],
        formula: '‖g(0)‖ ≈ ' + norm,
        evidence:
          explanation +
          ' Blue reads left to right. Mint starts at one on the right. The vertical scale is logarithmic, with a separate line for zero when needed.',
        hint: 'Drag across layers · [ ] change layer · b toggle skip · n change seed',
        summary:
          'Gradient lengths by layer ' +
          p.pass.map((t) => num(t.norm, 4)).join(', ') +
          '. Layer Jacobian ' +
          m.jac.map((v) => num(v, 4)).join(', '),
      };
    },
    draw: (d) => plotFlow(d, p, layer, (i) => set('layer', i)),
  };
});
