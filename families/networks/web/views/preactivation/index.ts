import { chart, fmt, panels, gold, mint, purple, pct } from '../../../../../rendering/chart.ts';
import { histogram, sequence, moments } from '../../../../../rendering/stats.ts';
import { lab, slider, choice } from '../../../../../runtime/lab.ts';
import { floats, memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings } from '../../model.ts';

const laws = ['sign', 'sparse', 'normal'] as const;
const parameters = {
  law: choice('Inputs', laws, 'sign', ['Fair signs', 'Sparse signs', 'Gaussian']),
  width: slider('Fan-in', 'm', 24, 2, 1024, 1),
  dominance: slider('Extra dominant share', 'δ', 0, 0, 1, 0.01, (v) => pct(v, 0)),
};
const display = { count: choice('Draws', [512, 2048, 8192, 32768], 8192) };
export const { config, contract, create } = lab(
  { ...settings, parameters, display },
  rules,
  ({ model }) => {
    const generate = memo((seed: number, m: number, kind: number, count: number) =>
      floats(model, model.contributions(seed, m, kind, count), count * 2),
    );
    return (s) => {
      const { width: m, law, dominance: r, seed, count } = s;
      const kind = laws.indexOf(law);
      const raw = generate(seed, m, kind, count);
      const share = r + (1 - r) / m;
      const first = Math.sqrt(share),
        rest = Math.sqrt(1 - share);
      const sum = sequence(count, (i) => first * raw[2 * i] + rest * raw[2 * i + 1]);
      const stats = moments(sum);
      const k = [-2, 5, 0][kind] * (share ** 2 + (1 - share) ** 2 / (m - 1));
      const hist = histogram(sum, [-4.2, 4.2], 49);
      // Compare the empirical CDF on a fixed grid to avoid treating the
      // varying height of discrete histogram spikes as a convergence metric.
      const n = 360;
      const cdf = new Float64Array(n + 1);
      for (const x of sum) {
        const j = Math.max(0, Math.ceil(((x + 4.2) * n) / 8.4));
        if (j <= n) cdf[j] += 1 / count;
      }
      let gap = 0;
      for (let j = 0; j <= n; j++) {
        if (j) cdf[j] += cdf[j - 1];
        gap = Math.max(gap, Math.abs(cdf[j] - model.cumulative((j * 8.4) / n - 4.2)));
      }
      return {
        title: 'Weighted sum',
        metrics: [
          ['Largest share', pct(share)],
          ['Excess kurtosis', fmt(k, 4)],
          ['Sample variance', fmt(stats.variance)],
          ['CDF grid gap', fmt(gap)],
        ],
        formula: 'Σ aᵢ² = 1   ·   κ₄(S) = ' + fmt(k, 4),
        evidence:
          'Empirical mean ' +
          fmt(stats.mean) +
          ' · Variance ' +
          fmt(stats.variance) +
          ' · Maximum CDF difference on a 361-point grid ' +
          fmt(gap, 4),
        draw(frame) {
          const [one, two] = panels(frame, 0.52, true);
          const h = chart(frame, one, {
            title: 'Distribution of the sum',
            info: 'm = ' + m,
            x: [-4.2, 4.2],
            y: [0, 1.14 * Math.max(hist.peak, model.density(0))],
          });
          hist.draw(h);
          h.curve((x) => model.density(x), mint, 2.4);
          h.end();
          const c = chart(frame, two, {
            title: 'Cumulative probability',
            info: 'Gap ' + fmt(gap),
            x: [-4.2, 4.2],
            y: [-0.04, 1.04],
            color: gold,
          });
          c.curve((x) => model.cumulative(x), mint, 2.4);
          c.run(
            2 * n + 1,
            (i) => [(Math.ceil(i / 2) * 8.4) / n - 4.2, cdf[Math.floor(i / 2)]],
            gold,
            1.7,
          );
          c.line(0, 0, 0, 0.5, purple, 1.4, true);
          c.end();
        },
      };
    };
  },
);
