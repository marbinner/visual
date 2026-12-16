import {
  chart,
  fmt,
  mint,
  gold,
  purple,
  panels,
  type Chart,
  type Extent,
} from '../../../../../rendering/chart.ts';
import { histogram, moments } from '../../../../../rendering/stats.ts';
import { choice, slider, lab, snap, handles } from '../../../../../runtime/lab.ts';
import { floats, memo } from '../../../../../runtime/model.ts';
import { contract as rules } from '../../model.ts';

const parameters = {
  detail: choice('Inspect', ['score', 'posterior'], 'score', ['Score field', 'Denoised posterior']),
  separation: slider('Half separation', 'a', 1.65, 0, 2.5, 0.05),
  sigma: slider('Clean SD', 'σ', 0.45, 0.25, 1.25, 0.05),
  noise: slider('Added noise', 'τ', 0.7, 0.1, 1.8, 0.05),
  probe: slider('Noisy value', 'y', 0.6, -4, 4, 0.02),
  rate: slider('Relative step', 'h/v', 0.15, 0.01, 0.8, 0.01),
};
const timeline = {
  start: 42,
  last: 100,
  rate: 18,
  label: 'Langevin step',
  format: (n: number) => 'k = ' + n,
};
export const { config, contract, create } = lab(
  {
    views: { '2d': 'Score' },
    layout: 'split',
    seeded: true,
    parameters,
    timeline,
    display: { count: choice('Particles', [256, 1024, 2048], 1024) },
  },
  rules,
  ({ model, set }) => {
    let upper: Chart, lower: Chart;
    const simulation = memo(
      (seed: number, count: number, a: number, v: number, rate: number, k: number, bound: number) => {
        const xs = floats(model, model.langevin(seed, count, a, v, rate, k), count);
        return { hist: histogram(xs, [-bound, bound], 72), stats: moments(xs) };
      },
    );
    return (s) => {
      const { separation: a, sigma, noise, probe: y, detail, rate } = s;
      const v = sigma ** 2 + noise ** 2,
        sd = Math.sqrt(v);
      const bound = Math.max(4.35, a + 3.5 * sd);
      const { hist, stats } = simulation(s.seed, s.count, a, v, rate, s.step, bound);
      const domain: Extent = [-bound, bound];
      const score = (x: number) => (a * Math.tanh((a * x) / v) - x) / v;
      const density = (x: number) =>
        (model.density((x - a) / sd) + model.density((x + a) / sd)) / (2 * sd);
      const denoised = y + noise ** 2 * score(y);
      const prob = (1 + Math.tanh((a * y) / v)) / 2;
      const conditional = (m: number) => (noise * noise * m + sigma * sigma * y) / v;
      const post = (sigma * noise) / sd;
      const posterior = (x: number) =>
        (prob * model.density((x - conditional(a)) / post) +
          (1 - prob) * model.density((x - conditional(-a)) / post)) /
        post;
      const move = (x: number) => set('probe', snap(parameters.probe, x));
      return {
        title: 'Denoising and sampling',
        metrics: [
          ['Score at y', fmt(score(y))],
          ['Clean estimate', fmt(denoised)],
          ['Target variance', fmt(v + a * a)],
          ['Particle variance', fmt(stats.variance)],
        ],
        formula: 'E[X | Y = ' + fmt(y) + '] = ' + fmt(denoised) + '   ·   h = ' + fmt(rate * v, 4),
        evidence:
          'Langevin step ' +
          s.step +
          ' · Particle mean ' +
          fmt(stats.mean) +
          ' · Variance error ' +
          fmt(stats.variance - v - a * a),
        hint: 'Drag the noisy value',
        hit: (at) =>
          handles(at, upper, [[y, move]]) ??
          (detail === 'score' ? handles(at, lower, [[y, move]]) : undefined),
        draw(frame) {
          const [one, two] = panels(frame, 0.51);
          const high = Math.max(density(0), density(a), hist.peak) * 1.18;
          upper = chart(frame, one, {
            title: 'Noisy density and particles',
            info: 'Step ' + s.step,
            x: domain,
            y: [0, high],
          });
          hist.draw(upper);
          upper.curve(density, mint);
          upper.line(y, 0, y, upper.y1, gold, 1.3, true);
          upper.line(y, density(y), denoised, density(y), purple, 3);
          upper.marker(denoised, density(y), purple);
          upper.marker(y, density(y));
          upper.end();
          if (detail === 'score') {
            const height = (1.12 * Math.max(a, bound - a)) / v;
            lower = chart(frame, two, {
              title: 'Derivative of log density',
              info: 's(y) = ' + fmt(score(y)),
              color: gold,
              x: domain,
              y: [-height, height],
            });
            lower.curve(score, gold, 2.5);
            lower.line(y, 0, y, score(y), gold, 1.8);
            lower.marker(y, score(y));
          } else {
            lower = chart(frame, two, {
              title: 'Clean X given Y',
              info: 'Mean ' + fmt(denoised),
              color: purple,
              x: domain,
              y: [0, (model.density(0) / post) * 1.15],
            });
            lower.curve(posterior, purple, 2.3, lower.x0, lower.x1, false, purple + '39');
            lower.line(denoised, 0, denoised, lower.y1, purple, 1.7, true);
            lower.marker(denoised, posterior(denoised), purple);
          }
          lower.end();
        },
      };
    };
  },
);
