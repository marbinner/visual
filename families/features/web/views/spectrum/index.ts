import { fmt } from '../../../../../rendering/chart.ts';
import { spectrum } from '../../../../../rendering/spectrum.ts';
import { choice, lab, slider } from '../../../../../runtime/lab.ts';
import { floats } from '../../../../../runtime/model.ts';
import { settings, contract as rules } from '../../model.ts';

const parameters = {
  d: choice('Outputs', [16, 32, 64, 128, 192, 256], 128),
  extra: slider('Extra inputs', 'n−d', 64, 0, 512, 1),
};
export const { config, contract, create } = lab(
  { ...settings, parameters },
  rules,
  ({ model }) =>
    ({ seed, d, extra }) => {
      const n = d + extra;
      const { a, b, min, max, mean, draw } = spectrum(
        floats(model, model.spectrum(seed, d, n), d),
        n,
        true,
      );
      return {
        title: 'Weights · ' + d + ' × ' + n,
        metrics: [
          ['Smallest gain', fmt(min, 4)],
          ['Operator norm', fmt(max, 4)],
          ['Condition number', fmt(max / min, 3)],
          ['Input nullity', String(extra)],
        ],
        formula: 's₋ ≈ ' + fmt(a, 4) + '   ·   s₊ ≈ ' + fmt(b, 4) + '   ·   κ = ' + fmt(max / min),
        evidence:
          'Mean squared singular value ' +
          fmt(mean, 4) +
          ' · Expected 1 · Upper edge error ' +
          fmt(max - b, 4),
        draw,
      };
    },
);
