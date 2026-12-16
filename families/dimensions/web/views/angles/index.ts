import {
  chart,
  panels,
  mint,
  gold,
  purple,
  fmt,
  pct,
  type Extent,
} from '../../../../../rendering/chart.ts';
import { vector, unit, contour } from '../../../../../rendering/linear.ts';
import { histogram } from '../../../../../rendering/stats.ts';
import { lab, slider } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings, dimension, draws } from '../../model.ts';

const parameters = {
  d: dimension,
  tolerance: slider('Near 90° by', '±', 5, 0.1, 45, 0.1, (n) => n + '°'),
};
const timeline = {
  start: 0,
  last: 255,
  rate: 5,
  label: 'Selected pair',
  format: (i: number) => 'Pair ' + (i + 1),
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  rules,
  ({ model }) => {
    const source = memo((seed: number, d: number, count: number) => {
      const angles = draws(model, seed, d, count, 1);
      const span = Math.min(90, 235 / Math.sqrt(d));
      const domain: Extent = [90 - span, 90 + span];
      const hist = histogram(angles, domain, 64);
      let m = 0;
      for (const a of angles) m += Math.cos((a * Math.PI) / 180) ** 2;
      return { angles, hist, domain, avg: m / angles.length };
    });
    const fraction = memo((seed: number, d: number, count: number, cut: number) => {
      const { angles } = source(seed, d, count);
      let nearby = 0;
      for (const a of angles) if (Math.abs(90 - a) <= cut) nearby++;
      return nearby / count;
    });
    return (s) => {
      const { seed, d, count, step, tolerance } = s;
      const { angles, hist, domain, avg } = source(seed, d, count);
      const theta = angles[step],
        radians = (theta * Math.PI) / 180;
      const x = Math.cos(radians),
        y = Math.sin(radians);
      const prob = fraction(seed, d, count, tolerance);
      return {
        title: 'Random directions',
        metrics: [
          ['Selected angle', fmt(theta, 2) + '°'],
          ['Cosine', fmt(x, 4)],
          ['Mean cos²', fmt(avg, 5)],
          ['Within ±' + tolerance + '°', pct(prob)],
        ],
        formula: '1/d = ' + fmt(1 / d, 5) + '   ·   cos θ = ' + fmt(x, 4),
        evidence:
          'Mean squared cosine ' + fmt(avg, 5) + ' · ' + pct(prob) + ' of ' + count + ' angles near 90°',
        hint: 'Play to cycle pairs',
        draw(frame) {
          const [one, two] = panels(frame, 0.45, true);
          const c = chart(frame, one, {
            title: 'Plane of the pair',
            info: fmt(theta, 2) + '°',
            color: gold,
            x: [-1.19, 1.19],
            y: [-0.31, 1.18],
            equal: true,
            axes: false,
          });
          contour(c, unit, 1, purple + '55', [0, 0], 1, true);
          const a = (tolerance * Math.PI) / 180;
          c.path(
            [
              [0, 0],
              [-Math.sin(a), Math.cos(a)],
              [Math.sin(a), Math.cos(a)],
              [0, 0],
            ],
            mint + '77',
            1.2,
            false,
            mint + '1b',
          );
          c.line(0, -0.2, 0, 1.1, mint, 1.4, true);
          c.run(
            65,
            (i) => [0.32 * Math.cos((i * radians) / 64), 0.32 * Math.sin((i * radians) / 64)],
            gold,
          );
          vector(c, [0, 0], [1, 0], purple, 5);
          c.line(x, y, x, 0, gold, 1.3, true);
          vector(c, [0, 0], [x, y], gold, 5);
          c.marker(0, 0, mint, 3.6);
          c.end();
          const pdf = (t: number) => model.angular(d, t);
          const b = chart(frame, two, {
            title: 'Density per degree',
            info: pct(prob) + ' near 90°',
            x: domain,
            y: [0, Math.max(hist.peak, pdf(90)) * 1.16],
            xLabel: (x) => fmt(x, 1) + '°',
          });
          hist.draw(b);
          b.curve(pdf, mint, 2.3, 0, 180);
          b.curve(pdf, mint, 0, 90 - tolerance, 90 + tolerance, false, mint + '39');
          b.line(theta, 0, theta, b.y1, gold, 1.4);
          b.marker(theta, pdf(theta));
          b.end();
        },
      };
    };
  },
);
