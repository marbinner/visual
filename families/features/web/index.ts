import {
  chart,
  fmt,
  limit,
  panels,
  pct,
  mint,
  gold,
  purple,
  blue,
  type Extent,
  type Chart,
} from '../../../rendering/chart.ts';
import { sequence } from '../../../rendering/stats.ts';
import { choice, slider, lab } from '../../../runtime/lab.ts';
import {
  settings,
  contract as rules,
  expand,
  activation,
  activations,
  labels,
  draws,
  display,
} from './model.ts';

const timeline = {
  start: 3,
  last: 32,
  rate: 3,
  label: 'Polynomial degree',
  format: (k: number) => 'Degree ' + k,
};
const parameters = {
  activation: choice('Activation', activations, 'relu', labels),
  beta: slider('Input scale', 'β', 1, 0.25, 3, 0.05),
};
const roots = sequence(34, Math.sqrt);
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline, display },
  rules,
  ({ model, set }) => {
    const project = expand(model),
      sample = draws(model);
    let bars: Chart;
    return ({ activation: name, beta, step: d, count, seed }) => {
      const { coefficients: c, norm, errors } = project(name, beta);
      const fn = activation(name);
      function approximate(x: number) {
        let a = 0,
          b = 1,
          s = 0;
        for (let i = 0; i <= d; i++) {
          s += c[i] * b;
          const next = (x * b - roots[i] * a) / roots[i + 1];
          a = b;
          b = next;
        }
        return s;
      }
      const shares = sequence(c.length, (i) => c[i] ** 2 / norm);
      const energy = 1 - errors[d] / norm;
      const ymax = Math.max(0.5, Math.abs(fn(3 * beta)), name === 'sin' ? 1 : 0);
      const bounds: Extent = [
        name === 'relu' || name === 'square' ? -0.25 * ymax : -1.4 * ymax,
        1.4 * ymax,
      ];
      const z = sample(seed, count);
      let mse = 0;
      for (let i = 0; i < z.length; i++) mse += (fn(beta * z[i]) - approximate(z[i])) ** 2;
      const pick = (x: number) => set('step', limit(Math.round(bars.xAt(x)), 0, 32));
      return {
        title: 'Hermite projection',
        metrics: [
          ['Degree', String(d)],
          ['Coefficient aₖ', fmt(Math.abs(c[d]) < 1e-11 ? 0 : c[d], 5)],
          ['Energy kept', pct(energy, 3)],
          ['Mean square error', fmt(errors[d], 5)],
        ],
        formula: 'E[f²] = ' + fmt(norm, 5) + '   ·   ∑ aₖ² = ' + fmt(norm - errors[d], 5),
        evidence:
          'Mean square error on ' +
          count +
          ' draws ' +
          fmt(mse / count < 1e-13 * norm ? 0 : mse / count, 5) +
          ' · Projection ' +
          fmt(errors[d], 5),
        hint: 'Pick a degree on the bar chart',
        disabled: name === 'sign' ? ['beta'] : [],
        hit: (at) =>
          bars?.inside(at)
            ? { cursor: 'crosshair', tap: () => pick(at.x), drag: (p) => pick(p.x) }
            : undefined,
        draw(frame) {
          const [a, b] = panels(frame, 0.55, true);
          const c = chart(frame, a, {
            title: 'Activation vs polynomial',
            info: 'k ≤ ' + d,
            x: [-3, 3],
            y: bounds,
          });
          if (name === 'sign') {
            if (c.x0 < 0) c.line(c.x0, -1, Math.min(0, c.x1), -1, mint, 2.5);
            if (c.x1 > 0) c.line(Math.max(0, c.x0), 1, c.x1, 1, mint, 2.5);
          } else c.curve((x) => fn(beta * x), mint, 2.8);
          c.curve(approximate, gold, 2.3, Math.max(-10, c.x0), Math.min(10, c.x1), true);
          c.end();
          bars = chart(frame, b, {
            title: 'Energy by degree',
            info: pct(energy, 1) + ' kept',
            x: [-1, 33],
            y: [-0.04, 1.09],
            yLabel: (y) => pct(y, 0),
          });
          bars.rect(d - 0.5, 0, d + 0.5, 1, purple + '35');
          bars.bars(shares, -0.5, 1, (_, i) => (i <= d ? gold : blue + 'aa'));
          bars.run(33, (i) => [i, 1 - errors[i] / norm], mint);
          bars.marker(d, energy, purple, 4.5);
          bars.end();
        },
      };
    };
  },
);
