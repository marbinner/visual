import {
  chart,
  fmt,
  panels,
  gold,
  mint,
  purple,
  blue,
  pct,
  type Chart,
} from '../../../rendering/chart.ts';
import { lab, normalMath, slider, choice } from '../../../runtime/lab.ts';
import { floats, memo } from '../../../runtime/model.ts';

const kernels = ['rbf', 'exponential', 'matern', 'periodic', 'linear', 'brownian'] as const;
const parameters = {
  kernel: choice('Kernel', kernels, 'rbf', [
    'RBF',
    'Exponential',
    'Matérn 3/2',
    'Periodic',
    'Linear',
    'Brownian',
  ]),
  length: slider('Length scale', 'ℓ', 0.18, 0.06, 0.95, 0.01),
  period: slider('Period', 'p', 0.5, 0.12, 1, 0.01),
  output: choice('Show', ['draws', 'basis'], 'draws', ['Approximate paths', 'Scaled modes']),
};
const count = choice('Draws', [1, 4, 8, 16], 8);
const rules = {
  version: 1,
  functions: {
    ...normalMath,
    nodes: [],
    components: ['kind', 'length', 'period'],
    weights: ['seed', 'count'],
  },
} as const;
const timeline = {
  start: 4,
  last: 49,
  rate: 4,
  label: 'Retained modes',
  format: (r: number) => 'r = ' + r,
};
export const { config, contract, create } = lab(
  { parameters, display: { count }, views: { '2d': 'Modes' }, layout: 'split', seeded: true, timeline },
  rules,
  ({ model, set }) => {
    const n = model.nodes();
    if (n !== timeline.last) throw new Error('Kernel grid size mismatch');
    let spectrum: Chart;
    const basis = memo((kind: number, length: number, period: number) => {
      const d = floats(model, model.components(kind, length, period), n * (n + 1)).slice();
      const total = d.subarray(0, n).reduce((a, b) => a + b, 0);
      const fractions = new Float64Array(n + 1);
      for (let j = 0; j < n; j++) fractions[j + 1] = fractions[j] + d[j] / total;
      const rank = d.subarray(0, n).filter((x) => x > 0).length;
      return { total, fractions, rank, d };
    });
    const random = memo((seed: number, count: number) =>
      floats(model, model.weights(seed, count), n * count).slice(),
    );
    return (s) => {
      const { kernel, length, period, step: r, seed, count } = s;
      const { total, fractions, rank, d } = basis(kernels.indexOf(kernel), length, period);
      const z = random(seed, count);
      const modes = s.output === 'basis';
      const at = (j: number, i: number) => d[n + j * n + i];
      const paths = new Float64Array(count * n);
      const target = new Float64Array(n);
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) target[i] += z[j] * at(j, i);
        if (j >= r) continue;
        for (let p = 0; p < count; p++) {
          const coefficient = z[p * n + j];
          for (let i = 0; i < n; i++) paths[p * n + i] += coefficient * at(j, i);
        }
      }
      let error = 0,
        bound = 2;
      for (let i = 0; i < n; i++) {
        error += (target[i] - paths[i]) ** 2;
        bound = Math.max(bound, Math.abs(target[i]));
      }
      for (const x of paths) bound = Math.max(bound, Math.abs(x));
      const keep = Math.min(1, fractions[r]);
      const tolerance = (v: number) => (v < 1e-12 ? '0' : fmt(v, 4));
      const move = (x: number) => set('step', Math.max(0, Math.min(n, Math.round(spectrum.xAt(x)))));
      return {
        title: 'Kernel spectrum',
        metrics: [
          ['Retained', pct(keep)],
          ['Modes for 95%', String(fractions.findIndex((x) => x >= 0.95))],
          ['Numerical rank', String(rank)],
          ['Grid points', String(n)],
        ],
        formula:
          'r = ' + r + '   ·   Remaining variance per point ' + tolerance(((1 - keep) * total) / n),
        evidence:
          'Mean square error for the gold path ' +
          tolerance(error / n) +
          ' · Expected ' +
          tolerance(((1 - keep) * total) / n),
        disabled: [
          ...(kernel === 'brownian' || kernel === 'linear' ? ['length' as const] : []),
          ...(kernel !== 'periodic' ? ['period' as const] : []),
          ...(modes ? ['count' as const] : []),
        ],
        hint: 'Choose a rank on the spectrum',
        hit: (at) =>
          spectrum?.inside(at)
            ? { cursor: 'ew-resize', tap: () => move(at.x), drag: (p) => move(p.x) }
            : undefined,
        draw(frame) {
          const [a, b] = panels(frame, 0.56);
          const height = modes ? 1.6 : 1.1 * bound;
          const c = chart(frame, a, {
            title: modes ? 'Modes scaled by √λ' : 'Truncation and full draw',
            info: 'r = ' + r,
            x: [0, 1],
            y: [-height, height],
            color: gold,
          });
          if (modes) {
            for (let j = 0; j < Math.min(n, Math.max(5, r)); j++) {
              if (j >= 5 && j !== r - 1) continue;
              c.run(
                n,
                (i) => [i / (n - 1), at(j, i)],
                j === r - 1 ? gold : j < r ? mint : purple + '8c',
                j === r - 1 ? 2.8 : 1.6,
              );
            }
          } else {
            for (let k = 1; k < count; k++)
              c.run(n, (i) => [i / (n - 1), paths[k * n + i]], blue + '8a', 1.4);
            c.run(n, (i) => [i / (n - 1), target[i]], purple, 2, true);
            c.run(n, (i) => [i / (n - 1), paths[i]], gold, 2.5);
          }
          c.end();
          spectrum = chart(frame, b, {
            title: 'Cumulative variance',
            info: pct(keep),
            x: [-0.5, n + 0.5],
            y: [0, 1.08],
            yLabel: (p) => pct(p, 0),
          });
          for (let j = 0; j < n; j++)
            spectrum.rect(j + 0.6, 0, j + 1.4, d[j] / total, j < r ? mint + '83' : purple + '77');
          spectrum.line(0, 0.95, n, 0.95, purple, 1.4, true);
          spectrum.run(n + 1, (i) => [i, fractions[i]], mint, 2.3);
          spectrum.line(r, 0, r, keep, gold, 1.6);
          spectrum.marker(r, keep);
          spectrum.end();
        },
      };
    };
  },
);
