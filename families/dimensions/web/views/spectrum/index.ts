import { fmt, pct } from '../../../../../rendering/chart.ts';
import { spectrum } from '../../../../../rendering/spectrum.ts';
import { choice, lab, slider } from '../../../../../runtime/lab.ts';
import { floats } from '../../../../../runtime/model.ts';
import { contract as rules } from '../../model.ts';

const parameters = {
  d: choice('Dimensions', [16, 32, 64, 96, 128, 192, 256], 128),
  n: slider('Observations', 'n', 192, 8, 1024, 1),
};
export const { config, contract, create } = lab(
  { views: { '2d': 'Spectrum' }, layout: 'split', seeded: true, parameters },
  rules,
  ({ model }) =>
    (s) => {
      const { seed, d, n } = s;
      const { a, b, min, max, rank, atom, mean, draw } = spectrum(
        floats(model, model.spectrum(seed, d, n), d),
        n,
      );
      return {
        title: 'Sample covariance',
        metrics: [
          ['Rank', rank + ' / ' + d],
          ['Mean eigenvalue', fmt(mean)],
          ['Minimum', fmt(min)],
          ['Maximum', fmt(max)],
        ],
        formula: '[λ₋, λ₊] = [' + fmt(a) + ', ' + fmt(b) + ']   ·   P₀ = ' + pct(atom),
        evidence:
          'Mean eigenvalue ' + fmt(mean, 4) + ' · Population value 1 · ' + (d - rank) + ' exact zeros',
        draw,
      };
    },
);
