import {
  chart,
  fmt,
  panels,
  pct,
  gold,
  blue,
  mint,
  purple,
  type Extent,
} from '../../../../../rendering/chart.ts';
import { histogram, empirical, sequence } from '../../../../../rendering/stats.ts';
import { choice, lab, slider } from '../../../../../runtime/lab.ts';
import { floats } from '../../../../../runtime/model.ts';
import { contract as model, settings } from '../../model.ts';

const parameters = {
  law: choice('Failure mechanism', [3, 4], 3, ['Cauchy tails', 'Shared noise']),
  terms: slider('Terms', 'n', 16, 1, 96, 1),
  corr: slider('Correlation', 'ρ', 0.5, 0, 1, 0.01),
};
export const { config, contract, create } = lab(
  { ...settings, parameters },
  model,
  ({ model }) =>
    ({ law, terms: n, count, seed, corr }) => {
      const data = floats(model, model.trials(seed, count, n, law, corr), 2 * count);
      const means = sequence(count, (i) => data[2 * i + 1]).sort();
      const cauchy = law === 3;
      const sd = (n: number) => Math.sqrt(corr + (1 - corr) / n);
      const width = (n: number) => (cauchy ? 2 : 1.3489795003921634 * sd(n));
      const q1 = empirical(means, 0.25),
        q3 = empirical(means, 0.75);
      const range: Extent = cauchy ? [-6, 6] : [-3.5, 3.5];
      const hist = histogram(means, range, 88);
      const density = (x: number) =>
        cauchy ? 1 / (Math.PI * (1 + x * x)) : model.density(x / sd(n)) / sd(n);
      const gaussian = (x: number) => Math.sqrt(n) * model.density(x * Math.sqrt(n));
      return {
        title: 'Sample means',
        metrics: [
          ['True IQR', fmt(width(n))],
          ['Sample IQR', fmt(q3 - q1)],
          ['Off scale', pct(1 - hist.inside / count)],
          ['Median', fmt(empirical(means, 0.5))],
        ],
        formula: cauchy
          ? 'X̄ₙ ∼ Cauchy(0, 1)   ·   IQR = 2'
          : 'Var(X̄ₙ) = ' + fmt(corr) + ' + ' + fmt(1 - corr) + ' / ' + n + ' = ' + fmt(sd(n) ** 2, 5),
        evidence:
          'Middle half of ' + count + ' sample means lies between ' + fmt(q1) + ' and ' + fmt(q3),
        disabled: cauchy ? ['corr'] : [],
        draw(frame) {
          const [a, b] = panels(frame, 0.56);
          const first = chart(frame, a, {
            title: 'Density of the mean',
            info: 'Actual in mint · IID normal in violet',
            x: range,
            y: [0, Math.max(hist.peak, density(0)) * 1.4],
          });
          hist.draw(first);
          first.curve(gaussian, purple, 2, first.x0, first.x1, true);
          first.curve(density);
          first.end();
          const second = chart(frame, b, {
            title: 'Interquartile range by n',
            info: 'Observed in gold',
            color: gold,
            x: [0, 100],
            y: [0, 2.65],
          });
          second.curve(width, mint, 2.5, 1, 96);
          second.curve((x) => 1.3489795 / Math.sqrt(x), purple, 2.2, 1, 96, true);
          second.line(n, 0, n, width(n), blue, 1.4, true);
          second.marker(n, width(n), mint, 7);
          second.marker(n, q3 - q1, gold, 4.7);
          second.end();
        },
      };
    },
);
