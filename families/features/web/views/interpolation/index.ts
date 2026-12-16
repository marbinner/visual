import {
  chart,
  fmt,
  panels,
  gold,
  mint,
  purple,
  blue,
  type Chart,
  type Extent,
} from '../../../../../rendering/chart.ts';
import { moments, histogram, sequence } from '../../../../../rendering/stats.ts';
import { choice, slider, lab, handles, snap } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { settings, contract as rules, draws } from '../../model.ts';

const parameters = {
  d: choice('Coordinates', [2, 3, 4, 8, 16, 32, 64], 16),
  rho: slider('Shared variance', 'ρ', 0.5, 0, 1, 0.01),
};
const display = { count: choice('Trials', [512, 1024, 2048, 4096], 4096) };

export const { config, contract, create } = lab(
  { ...settings, parameters, display },
  rules,
  ({ model, set }) => {
    const sample = draws(model);
    const simulate = memo((seed: number, d: number, n: number) => {
      const z = sample(seed, (d + 1) * n);
      const shared = z.subarray(0, n);
      const maxima = sequence(n, (i) => {
        const start = n + i * d;
        let mx = z[start];
        for (let j = 1; j < d; j++) mx = Math.max(mx, z[start + j]);
        return mx;
      });
      const mean = moments(maxima).mean,
        common = moments(shared).mean;
      const independent = model.mean_max(d);
      return { maxima, shared, mean, common, independent };
    });
    let graph: Chart;
    return ({ d, rho, seed, count }) => {
      const { maxima, shared, mean, common, independent } = simulate(seed, d, count);
      const expected = (r: number) => Math.sqrt(1 - r) * independent;
      const observed = (r: number) => Math.sqrt(1 - r) * mean + Math.sqrt(r) * common;
      const x: Extent = [-3.8, 4.8];
      const c = Math.sqrt(rho),
        s = Math.sqrt(1 - rho);
      const values = sequence(count, (i) => c * shared[i] + s * maxima[i]);
      const dist = histogram(values, x, 63);
      const density = (t: number) => d * model.density(t) * model.cumulative(t) ** (d - 1);
      const upper = 1.12 * Math.max(dist.peak, density(model.inverse(1 - 1 / d)), 0.5);
      const top = 1.13 * Math.max(mean, independent);
      const se = moments(values).sd / Math.sqrt(count - 1);
      return {
        title: 'Maximum of ' + d,
        metrics: [
          ['Each variance', '1'],
          ['Independent mean', fmt(independent, 4)],
          ['Expected max', fmt(expected(rho), 4)],
          ['Sample max mean', fmt(observed(rho), 4)],
        ],
        formula: '√(1 − ρ) = ' + fmt(s, 4) + '   ·   E[max Gᵢ] = ' + fmt(expected(rho), 5),
        evidence:
          'Sample mean ' +
          fmt(observed(rho), 4) +
          ' · Standard error ' +
          fmt(se, 4) +
          ' · Theory ' +
          fmt(expected(rho), 4),
        hint: 'Drag the shared variance guide',
        hit: (at) => handles(at, graph, [[rho, (t) => set('rho', snap(parameters.rho, t))]]),
        draw(frame) {
          const [a, b] = panels(frame, 0.5, true);
          const hist = chart(frame, a, {
            title: 'Distribution of the max',
            info: 'ρ = ' + rho,
            x,
            y: [0, upper],
          });
          dist.draw(hist, blue + '87');
          hist.curve(density, mint, 2.5);
          hist.curve(model.density, purple, 2.3, hist.x0, hist.x1, true);
          hist.line(observed(rho), 0, observed(rho), upper, gold, 2);
          hist.end();
          graph = chart(frame, b, {
            title: 'Mean maximum vs ρ',
            info: 'd = ' + d,
            x: [-0.03, 1.03],
            y: [-0.16, top],
          });
          graph.curve(expected, mint, 2.7, 0, 1);
          graph.curve(observed, gold, 2, 0, 1, true);
          graph.line(rho, 0, rho, top, purple, 1.35, true);
          graph.marker(rho, observed(rho), gold);
          graph.marker(rho, expected(rho), mint, 3.8);
          graph.end();
        },
      };
    };
  },
);
