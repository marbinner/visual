import { chart, fmt, panels, mint, gold, purple, type Extent } from '../../../../../rendering/chart.ts';
import { histogram, moments, sequence } from '../../../../../rendering/stats.ts';
import { choice, lab, slider } from '../../../../../runtime/lab.ts';
import { floats } from '../../../../../runtime/model.ts';
import { contract as model, settings } from '../../model.ts';

const parameters = {
  law: choice('Summands', [0, 1, 2], 1, ['Uniform', 'Exponential', 'Fair signs']),
  terms: slider('Terms', 'n', 8, 1, 96, 1),
};
export const { config, contract, create } = lab(
  { ...settings, parameters },
  model,
  ({ model }) =>
    ({ law, terms: n, count, seed }) => {
      const data = floats(model, model.trials(seed, count, n, law, 0), 2 * count);
      const sample = sequence(count, (i) => data[2 * i]);
      const sums = sequence(count, (i) => data[2 * i + 1] * Math.sqrt(n)).sort();
      const stats = moments(sums);
      let ks = 0;
      for (let i = 0; i < count; i++) {
        const cdf = model.cumulative(sums[i]);
        ks = Math.max(ks, Math.abs(cdf - i / count), Math.abs(cdf - (i + 1) / count));
      }
      const raw: Extent = law === 2 ? [-2, 2] : [-4.5, 5.5];
      const source = histogram(sample, raw, law === 2 ? 2 : 64);
      const spread = 2 / Math.sqrt(n);
      const bins = law === 2 ? Math.min(n + 1, 2 * Math.ceil(4.5 / spread) + (n % 2 === 0 ? 1 : 0)) : 64;
      const extent: Extent = law === 2 ? [(-bins * spread) / 2, (bins * spread) / 2] : raw;
      const sum = histogram(sums, extent, bins);
      const display: Extent = law === 2 ? [-5, 5] : raw;
      return {
        title: 'Standardized sums',
        metrics: [
          ['Mean', fmt(stats.mean)],
          ['Variance', fmt(stats.variance)],
          ['CDF gap', fmt(ks, 4)],
          ['Terms', String(n)],
        ],
        formula: 'S = (X₁ + … + Xₙ) / ' + fmt(Math.sqrt(n)) + '   ·   Var(S) = 1',
        evidence: count + ' sums · Largest empirical CDF gap from Φ is ' + fmt(ks, 4),
        draw(frame) {
          const [a, b] = panels(frame, 0.44);
          const first = chart(frame, a, {
            title: 'One standardized term',
            info: 'Mean 0 · SD 1',
            x: display,
            y: [0, 1.16 * Math.max(source.peak, law === 1 ? 1 : 0.58)],
          });
          if (law === 2) {
            first.bars([source.bins[0] * 2, 0, source.bins[1] * 2], -1.5, 1, purple + '66');
          } else source.draw(first, purple + '66');
          if (law === 1) {
            first.curve((x) => Math.exp(-x - 1), purple, 2.5, -1);
            first.line(-1, 0, -1, 1, purple, 2);
          } else if (law === 0) {
            const r = Math.sqrt(3);
            first.path(
              [
                [-r, 0],
                [-r, 0.5 / r],
                [r, 0.5 / r],
                [r, 0],
              ],
              purple,
              2.5,
            );
          } else
            for (const x of [-1, 1]) {
              first.line(x, 0, x, 0.5, purple, 2);
              first.marker(x, 0.5, gold);
            }
          first.end();
          const second = chart(frame, b, {
            title: 'Sum divided by √n',
            info: 'Standard normal in mint',
            x: display,
            y: [0, 1.15 * Math.max(sum.peak, 0.43)],
          });
          sum.draw(second);
          second.curve(model.density, mint);
          second.end();
        },
      };
    },
);
