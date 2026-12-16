import {
  chart,
  fmt,
  panels,
  gold,
  mint,
  purple,
  blue,
  type Chart,
} from '../../../../../rendering/chart.ts';
import { moments } from '../../../../../rendering/stats.ts';
import { choice, slider, lab, handles, snap } from '../../../../../runtime/lab.ts';
import { settings, contract as rules, display, draws } from '../../model.ts';

const parameters = {
  n: choice('Training size', [4, 8, 16, 32, 64, 128, 256], 16),
  sigma: slider('Label noise', 'σ', 2, 0, 4, 0.05),
  tau: slider('Input noise', 'τ', 0.75, 0, 2, 0.01),
};

export const { config, contract, create } = lab(
  { ...settings, parameters, display },
  rules,
  ({ model, set }) => {
    const sample = draws(model);
    let graph: Chart;
    return ({ n, sigma, tau, seed, count }) => {
      // xᵢ = 1. Draw one literal dataset and use the sufficient statistic
      // of each additional dataset for the repeated-sampling experiment.
      const z = sample(seed, count + n);
      const data = moments(z.subarray(0, n)),
        trials = moments(z.subarray(n));
      const oracle = sigma / Math.sqrt(n);
      const w = 1 + sigma * data.mean,
        regular = w / (1 + tau * tau);
      const clean = (t: number) => sigma ** 2 * data.variance + (w - t) ** 2;
      const noisy = (t: number) => clean(t) + (tau * t) ** 2;
      const bias = (t: number) => ((t * t) / (1 + t * t)) ** 2;
      const variance = (t: number) => (oracle / (1 + t * t)) ** 2;
      const risk = (t: number) => bias(t) + variance(t);
      const observed = (t: number) =>
        variance(t) * trials.variance + ((oracle * trials.mean - t * t) / (1 + t * t)) ** 2;
      const lo = Math.min(-0.55, w - 0.7),
        hi = Math.max(1.75, w + 0.65);
      const top = clean(w) + Math.max((w - lo) ** 2, (w - hi) ** 2) * 1.22;
      const high = 1.14 * Math.max(risk(2), risk(0), observed(2), observed(0));
      return {
        title: 'Noisy linear fit',
        metrics: [
          ['Fitted weight', fmt(regular, 4)],
          ['Squared bias', fmt(bias(tau), 4)],
          ['Variance', fmt(variance(tau), 4)],
          ['Best τ', fmt(oracle, 4)],
        ],
        formula: 'λ = τ² = ' + fmt(tau * tau, 4) + '   ·   Excess risk = ' + fmt(risk(tau), 5),
        evidence:
          'Across ' +
          count +
          ' fits · Mean squared error ' +
          fmt(observed(tau), 5) +
          ' · Predicted ' +
          fmt(risk(tau), 5),
        hint: 'Drag τ along the risk curve',
        hit: (at) => handles(at, graph, [[tau, (t) => set('tau', snap(parameters.tau, t))]]),
        draw(frame) {
          const [a, b] = panels(frame, 0.5, true);
          const loss = chart(frame, a, {
            title: 'Training loss vs weight',
            info: 'n = ' + n,
            x: [lo, hi],
            y: [-0.04 * top, top],
          });
          loss.curve(clean, mint, 2.4);
          loss.curve(noisy, gold, 2.4, loss.x0, loss.x1, true);
          loss.line(1, 0, 1, top, purple, 1.2, true);
          loss.marker(w, clean(w), mint);
          loss.marker(regular, noisy(regular), gold, 4);
          loss.end();
          graph = chart(frame, b, {
            title: 'Excess risk vs τ',
            info: 'Best ' + fmt(oracle),
            x: [-0.05, 2.05],
            y: [-0.06 * high, high],
          });
          graph.curve(bias, purple, 1.9, 0, 2, true);
          graph.curve(variance, blue, 1.9, 0, 2, true);
          graph.curve(risk, mint, 2.7, 0, 2);
          graph.curve(observed, gold, 1.6, 0, 2, true);
          graph.line(tau, 0, tau, high, gold, 1.35, true);
          graph.marker(tau, observed(tau), gold);
          graph.marker(tau, risk(tau), mint, 3.5);
          graph.marker(oracle, risk(oracle), purple, 4);
          graph.end();
        },
      };
    };
  },
);
