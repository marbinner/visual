import { chart, panels, fmt, gold, purple, mint, type Chart } from '../../../../../rendering/chart.ts';
import { lab, slider, snap } from '../../../../../runtime/lab.ts';
import { floats, memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings } from '../../model.ts';

const parameters = {
  prior: slider('Prior mean', 'm₀', -1.3, -3, 3, 0.05),
  spread: slider('Prior SD', 'τ₀', 1, 0.15, 2, 0.05),
  truth: slider('True mean', 'μ', 1, -3, 3, 0.05),
  noise: slider('Observation SD', 'σ', 1.2, 0.25, 3, 0.05),
};
const timeline = {
  start: 6,
  last: 80,
  rate: 7,
  label: 'Number of observations',
  format: (n: number) => 'n = ' + n,
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  rules,
  ({ model, set }) => {
    const source = memo((seed: number, truth: number, noise: number, prior: number, spread: number) => {
      const n = timeline.last;
      return floats(model, model.posterior(seed, truth, noise, prior, spread, n), 3 * (n + 1));
    });
    let curve: Chart;
    return (s) => {
      const { seed, truth, noise, prior, spread, step: n } = s;
      const data = source(seed, truth, noise, prior, spread);
      const avg = data[3 * n],
        mu = data[3 * n + 1],
        sd = data[3 * n + 2];
      const weight = 1 / (1 + (n * spread ** 2) / noise ** 2);
      const change = (x: number) => set('prior', snap(parameters.prior, curve.xAt(x)));
      return {
        title: 'Updated belief',
        metrics: [
          ['Prior weight', fmt(weight)],
          ['Data mean', n ? fmt(avg) : '—'],
          ['Posterior mean', fmt(mu)],
          ['Posterior SD', fmt(sd)],
        ],
        formula:
          'μ | y ∼ N(' +
          fmt(mu) +
          ', ' +
          fmt(sd * sd, 4) +
          ')   ·   Predictive SD ' +
          fmt(Math.hypot(sd, noise)),
        evidence: n
          ? 'After ' +
            n +
            ' observations the 95% credible interval is [' +
            fmt(mu - 1.96 * sd) +
            ', ' +
            fmt(mu + 1.96 * sd) +
            ']'
          : 'Before observing any data the posterior equals the prior.',
        hint: 'Drag the violet prior',
        hit: (at) =>
          curve?.inside(at) && Math.abs(curve.px(prior) - at.x) < 14
            ? { cursor: 'ew-resize', drag: (p) => change(p.x) }
            : undefined,
        draw(frame) {
          const [first, second] = panels(frame, 0.55, true);
          const a = Math.min(
            -2,
            prior - 3 * spread,
            truth - 1,
            mu - 3 * sd,
            n ? avg - noise / Math.sqrt(n) : prior,
          );
          const b = Math.max(
            2,
            prior + 3 * spread,
            truth + 1,
            mu + 3 * sd,
            n ? avg + noise / Math.sqrt(n) : prior,
          );
          curve = chart(frame, first, {
            title: 'Prior and posterior',
            info: 'n = ' + n,
            x: [a, b],
            y: [0, (model.density(0) / sd) * 1.18],
            color: gold,
          });
          const bell = (x: number, v: number, c: string, w: number, fill = false) => {
            const pdf = (u: number) => model.density((u - x) / v) / v;
            if (fill) curve.curve(pdf, c, 0, x - 1.96 * v, x + 1.96 * v, false, gold + '33');
            curve.curve(pdf, c, w, x - 6 * v, x + 6 * v);
          };
          bell(prior, spread, purple, 2.1);
          curve.marker(prior, model.density(0) / spread, purple);
          if (n) bell(avg, noise / Math.sqrt(n), mint, 1.7);
          bell(mu, sd, gold, 2.4, true);
          curve.line(mu, 0, mu, model.density(0) / sd, gold, 1.3, true);
          curve.end();
          const h = chart(frame, second, {
            title: 'Mean and 95% interval',
            info: 'μ = ' + truth,
            x: [-1, Math.max(12, n) + 1],
            y: [a, b],
          });
          h.run(
            (n + 1) * 2,
            (i) => {
              const j = i <= n ? i : 2 * n + 1 - i;
              return [j, data[j * 3 + 1] + (i <= n ? 1 : -1) * 1.96 * data[j * 3 + 2]];
            },
            gold + '66',
            1,
            false,
            gold + '27',
          );
          h.line(0, truth, timeline.last, truth, mint, 1.6, true);
          h.run(n + 1, (i) => [i, data[i * 3 + 1]], gold, 2.3);
          h.line(n, mu - 1.96 * sd, n, mu + 1.96 * sd, gold, 2);
          h.marker(n, mu);
          h.end();
        },
      };
    };
  },
);
