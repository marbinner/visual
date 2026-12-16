import {
  chart,
  fmt,
  panels,
  mint,
  gold,
  purple,
  blue,
  type Chart,
} from '../../../../../rendering/chart.ts';
import { lab, slider, choice, snap, handles } from '../../../../../runtime/lab.ts';
import { memo, floats } from '../../../../../runtime/model.ts';
import { contract as rules, settings } from '../../model.ts';

const parameters = {
  width: choice('Hidden units', [2, 4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048], 64),
  reference: slider('Reference angle', 'θ₀', 0, -90, 90, 3.75, (n) => n + '°'),
  output: choice('Plot', ['finite', 'limit'], 'finite', ['Finite network', 'Gaussian process']),
};
const n = 49,
  count = 8;
const theta = (i: number) => (180 * i) / (n - 1) - 90;
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const limit = memo((seed: number) => floats(model, model.limit_grid(seed, count), n * count).slice());
  const hidden = memo((seed: number, m: number) =>
    floats(model, model.features_grid(seed, m, count), n * (m + count)).slice(),
  );
  let graph: Chart, lower: Chart;
  return (s) => {
    const { seed, width: m, reference: r } = s;
    const data = hidden(seed, m);
    const prior = limit(seed);
    const paths = s.output === 'limit' ? prior : data.subarray(m * n);
    const k = new Float64Array(n);
    const j = Math.round((r + 90) / 3.75);
    const analytic = (x: number) => model.kernel(0, Math.cos((Math.PI * (x - r)) / 180));
    for (let h = 0; h < m; h++) {
      const val = data[h * n + j] / m;
      for (let i = 0; i < n; i++) k[i] += data[h * n + i] * val;
    }
    let err = 0,
      peak = 1;
    for (let i = 0; i < n; i++) {
      err += (k[i] - analytic(theta(i))) ** 2;
      peak = Math.max(peak, k[i]);
    }
    let height = 2.9;
    for (const x of paths) height = Math.max(height, Math.abs(x) * 1.08);
    const move = (x: number) => set('reference', snap(parameters.reference, x));
    return {
      title: 'Kernel at θ₀ = ' + r + '°',
      metrics: [
        ['Finite variance', fmt(k[j])],
        ['Limit variance', '1'],
        ['RMS kernel error', fmt(Math.sqrt(err / n))],
        ['Orthogonal limit', fmt(1 / Math.PI)],
      ],
      formula: 'Kₘ(θ₀, θ₀) = ' + fmt(k[j]) + '   ·   m = ' + m,
      evidence:
        'One draw at the probe ' +
        fmt(paths[j]) +
        ' · Compared ' +
        n +
        ' kernel entries with the analytic limit',
      hint: 'Drag the reference angle',
      hit: (at) => handles(at, graph, [[r, move]]) ?? handles(at, lower, [[r, move]]),
      draw(frame) {
        const [one, two] = panels(frame, 0.53);
        graph = chart(frame, one, {
          title: s.output === 'finite' ? 'Finite ReLU network' : 'Infinite-width GP',
          info: '8 draws',
          x: [-93, 93],
          y: [-height, height],
          xLabel: (v) => v + '°',
          color: gold,
        });
        for (let p = count - 1; p >= 0; p--)
          graph.run(n, (i) => [theta(i), paths[p * n + i]], p ? blue + '92' : gold, p ? 1.5 : 2.5);
        graph.line(r, graph.y0, r, graph.y1, purple, 1.4, true);
        graph.marker(r, paths[j]);
        graph.end();
        lower = chart(frame, two, {
          title: 'Finite and limiting covariance',
          info: 'm = ' + m,
          x: [-93, 93],
          y: [-0.06 * peak, 1.13 * peak],
          xLabel: (v) => v + '°',
        });
        lower.curve(analytic, mint, 2.5, -90, 90);
        lower.run(n, (i) => [theta(i), k[i]], gold, 2);
        lower.line(r, lower.y0, r, lower.y1, purple, 1.5, true);
        lower.marker(r, 1, mint);
        lower.marker(r, k[j], gold);
        lower.end();
      },
    };
  };
});
