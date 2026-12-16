import { chart, fmt, panels, mint, purple, gold, type Chart } from '../../../../../rendering/chart.ts';
import { contour, sample2, cloud, type Matrix } from '../../../../../rendering/linear.ts';
import { lab, slider, snap, handles } from '../../../../../runtime/lab.ts';
import { floats, memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings } from '../../model.ts';

const parameters = {
  n: slider('Other observations', 'k', 4, 0, 4, 1),
  prior: slider('Prior SD', 'τ', 1, 0.2, 2, 0.05),
  noise: slider('Observation SD', 'σ', 0.35, 0.1, 1.5, 0.05),
  x: slider('Moving input', 'x', 1.2, -1.75, 1.75, 0.01),
  y: slider('Moving target', 'y', 1.6, -2.7, 2.7, 0.01),
  test: slider('Predict at', 'x*', 0.8, -2, 2, 0.05),
};
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const raw = memo((seed: number) => floats(model, model.observations(seed, 3072), 3072).slice());
  let lines: Chart, weights: Chart;
  const fitted = memo((seed: number, x: number, y: number, noise: number, prior: number, n: number) => {
    const data = raw(seed);
    const fit = floats(model, model.regression(x, y, noise, prior, n), 5 + (n + 1) * 2);
    const [a, b, l, u, v] = fit;
    const L: Matrix = [l, 0, u, v];
    const sample = sample2(data, L, [a, b]);
    const mean = (x: number) => a + x * b;
    const sd = (x: number) => Math.hypot(l + u * x, v * x);
    return { fit, a, b, L, sample, mean, sd };
  });
  return (s) => {
    const { n, x, y, noise, prior, test } = s;
    const { fit, a, b, L, sample, mean, sd } = fitted(s.seed, x, y, noise, prior, n);
    const mu = mean(test),
      uncertainty = sd(test);
    const move = (p: { x: number; y: number }) => {
      set('x', snap(parameters.x, lines.xAt(p.x)));
      set('y', snap(parameters.y, lines.yAt(p.y)));
    };
    return {
      title: 'Posterior prediction',
      metrics: [
        ['Intercept', fmt(a)],
        ['Slope', fmt(b)],
        ['Latent SD', fmt(uncertainty)],
        ['New response SD', fmt(Math.hypot(noise, uncertainty))],
      ],
      formula: 'f(' + test + ') | y ∼ N(' + fmt(mu) + ', ' + fmt(uncertainty ** 2, 4) + ')',
      evidence:
        'For the gold weight pair the predicted value is ' +
        fmt(sample.x[0] + test * sample.y[0]) +
        ' · Posterior mean ' +
        fmt(mu),
      hint: 'Drag the gold point',
      hit: (at) =>
        lines?.inside(at) && Math.hypot(at.x - lines.px(x), at.y - lines.py(y)) < 22
          ? { cursor: 'move', drag: move }
          : handles(at, lines, [[test, (u) => set('test', snap(parameters.test, u))]]),
      draw(frame) {
        const [left, right] = panels(frame, 0.43, true);
        const sx = Math.max(1.4, Math.abs(a) + 2.8 * L[0]),
          sy = Math.max(1.4, Math.abs(b) + 2.8 * Math.hypot(L[2], L[3]));
        weights = chart(frame, left, {
          title: 'Slope vs intercept',
          info: 'n = ' + (n + 1),
          x: [-sx, sx],
          y: [-sy, sy],
        });
        cloud(weights, sample.x, sample.y);
        contour(weights, L, 2, mint, [a, b]);
        weights.marker(a, b, mint, 4.5);
        weights.marker(sample.x[0], sample.y[0]);
        weights.end();
        const ymax = Math.max(3.2, ...[-2, 2].map((t) => Math.abs(mean(t)) + 2.15 * sd(t)));
        lines = chart(frame, right, {
          title: 'Posterior lines',
          info: 'x* = ' + test,
          x: [-2.2, 2.2],
          y: [-ymax, ymax],
          color: gold,
        });
        const { x0, x1 } = lines;
        lines.run(
          258,
          (i) => {
            const t = x0 + ((x1 - x0) * (i <= 128 ? i : 257 - i)) / 128;
            return [t, mean(t) + (i <= 128 ? 1 : -1) * 1.96 * sd(t)];
          },
          mint + '8c',
          1.1,
          false,
          mint + '29',
        );
        for (let i = 23; i >= 0; i--) {
          const value = (t: number) => sample.x[i] + t * sample.y[i];
          lines.line(x0, value(x0), x1, value(x1), i ? purple + '50' : gold, i ? 1.15 : 2.1);
        }
        lines.line(x0, mean(x0), x1, mean(x1), mint, 2.2);
        lines.line(test, lines.y0, test, lines.y1, purple, 1.5, true);
        lines.line(test, mu - 1.96 * uncertainty, test, mu + 1.96 * uncertainty, purple, 3);
        lines.marker(test, mu, purple);
        for (let i = 0; i < n; i++) lines.marker(fit[5 + i * 2], fit[6 + i * 2], mint, 5);
        lines.marker(x, y, gold, 6.3);
        lines.end();
      },
    };
  };
});
