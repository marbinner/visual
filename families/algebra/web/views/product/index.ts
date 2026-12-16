import { chart, fmt, panels, mint, purple, gold, blue } from '../../../../../rendering/chart.ts';
import { histogram, moments } from '../../../../../rendering/stats.ts';
import { lab } from '../../../../../runtime/lab.ts';
import { contract as model, settings, pair, sample, extent } from '../../model.ts';

const parameters = {
  ...pair,
  a: { ...pair.a, value: 0 },
  b: { ...pair.b, value: 0 },
  sy: { ...pair.sy, value: 1 },
};
export const { config, contract, create } = lab(
  { ...settings, parameters },
  model,
  ({ model }) =>
    (s) => {
      const { a, b, sx, sy, points } = s;
      const law = sample(model, s, 'product');
      const { f, g, density, mean, sd } = law;
      const products = law.column(3),
        actual = moments(products);
      const expected = Math.sqrt((a * sy) ** 2 + (b * sx) ** 2 + (sx * sy) ** 2);
      const range = extent([mean, sd], [a * b, expected]);
      const hist = histogram(products, range, 96);
      const scaled = sx * sx + sy * sy;
      const logZ = -0.5 * (Math.log(2 * Math.PI * scaled) + (a - b) ** 2 / scaled);
      return {
        title: 'Two products',
        metrics: [
          ['Fused mean', fmt(mean)],
          ['Fused SD', fmt(sd)],
          ['E[XY]', fmt(a * b)],
          ['SD(XY)', fmt(expected)],
        ],
        formula:
          'Precision = ' +
          fmt(1 / (sx * sx)) +
          ' + ' +
          fmt(1 / (sy * sy)) +
          '   ·   ln ∫ fg = ' +
          fmt(logZ),
        evidence:
          'Products of draws · Mean ' +
          fmt(actual.mean) +
          ' · SD ' +
          fmt(actual.sd) +
          ' · ' +
          hist.inside +
          ' visible',
        draw(frame) {
          const [one, two] = panels(frame, 0.49);
          const first = chart(frame, one, {
            title: 'Normalized density product',
            info: 'fg / ∫ fg in gold',
            color: gold,
            x: extent([a, sx], [b, sy]),
            y: [0, 1.18 * Math.max(density(mean), f(a), g(b))],
          });
          first.curve(f, mint);
          first.curve(g, purple, 2, first.x0, first.x1, true);
          first.curve(density, gold, 2.4, first.x0, first.x1, false, gold + '30');
          first.end();
          const second = chart(frame, two, {
            title: 'Products of draws · XY',
            info: 'Histogram vs fused density',
            x: range,
            y: [0, 1.18 * Math.max(hist.peak, density(mean))],
          });
          if (points) hist.draw(second);
          second.curve(density, gold, 2.4);
          // The mean and SD of XY are analytic even when its density is non-Gaussian.
          second.line(a * b, 0, a * b, second.y1, blue, 1.5, true);
          second.end();
        },
      };
    },
);
