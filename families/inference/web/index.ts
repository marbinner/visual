import { chart, panels, mint, gold, purple, fmt, type Chart } from '../../../rendering/chart.ts';
import { cloud } from '../../../rendering/linear.ts';
import { histogram, moments, sequence } from '../../../rendering/stats.ts';
import { choice, lab, slider, snap } from '../../../runtime/lab.ts';
import { floats, memo } from '../../../runtime/model.ts';
import { contract as rules, settings } from './model.ts';

const parameters = {
  n: slider('Sample size', 'n', 48, 8, 256, 1),
  mu: slider('Candidate mean', 'μ', 0.5, -2.5, 2.5, 0.01),
  sigma: slider('Candidate SD', 'σ', 1.4, 0.1, 3.5, 0.01),
  diagnostic: choice('Compare', ['density', 'qq'], 'density', ['Histogram', 'Q–Q plot']),
  outlier: { label: 'Replace first draw by 6', value: false },
};

// For fixed σ each likelihood level is a symmetric interval about the
// sample mean. Trace its two endpoints between the roots on the σ axis.
function level(n: number, sd: number, loss: number) {
  const radius2 = (s: number) => s * s * (1 + (2 * loss) / n - 2 * Math.log(s / sd)) - sd * sd;
  function root(end: number) {
    let a = sd,
      b = end;
    for (let i = 0; i < 36; i++) {
      const mid = (a + b) / 2;
      if (radius2(mid) > 0) a = mid;
      else b = mid;
    }
    return a;
  }
  const low = root(0),
    high = root(Math.max(sd, 4));
  return Array.from({ length: 193 }, (_, i) => {
    const u = i <= 96 ? i : 192 - i;
    const s = low + (high - low) * (0.5 - 0.5 * Math.cos((Math.PI * u) / 96));
    return [(i <= 96 ? 1 : -1) * Math.sqrt(Math.max(0, radius2(s))), s] as const;
  });
}

export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  let landscape: Chart;
  const source = memo((seed: number, n: number, outlier: boolean) => {
    const sample = floats(model, model.observations(seed, n), n).slice();
    if (outlier) sample[0] = 6;
    sample.sort();
    const { mean, sd } = moments(sample);
    const lo = Math.min(-4, sample[0] - 0.3);
    const hi = Math.max(4, sample[n - 1] + 0.3);
    const hist = histogram(sample, [lo, hi], Math.max(14, Math.round(2 * Math.sqrt(n))));
    const expected = sequence(n, (i) => model.inverse((i + 0.5) / n));
    const contours = [300, 100, 30, 10, 3, 1, 0.3].map((loss) => level(n, sd, loss));
    return { sample, mean, sd, lo, hi, hist, expected, contours };
  });
  return (s) => {
    const { mu, sigma, n } = s;
    const { sample, mean, sd, hist, expected, lo, hi, contours } = source(s.seed, n, s.outlier);
    const loss = Math.max(
      0,
      n * (Math.log(sigma / sd) + 0.5 * ((sd ** 2 + (mu - mean) ** 2) / sigma ** 2 - 1)),
    );
    const move = (p: { x: number; y: number }) => {
      set('mu', snap(parameters.mu, landscape.xAt(p.x)));
      set('sigma', snap(parameters.sigma, landscape.yAt(p.y)));
    };
    return {
      title: 'Maximum likelihood',
      metrics: [
        ['Fitted mean', fmt(mean)],
        ['Fitted SD', fmt(sd)],
        ['MLE variance', fmt(sd * sd)],
        ['Unbiased variance', fmt((sd * sd * n) / (n - 1))],
      ],
      formula: 'ℓ(μ, σ) − ℓ(max) = ' + fmt(-loss, 3),
      evidence:
        'Observed sum of squared deviations ' + fmt(n * sd * sd) + ' · Log-likelihood gap ' + fmt(loss),
      hint: 'Move the gold estimate',
      hit: (at) =>
        landscape?.inside(at) ? { cursor: 'crosshair', tap: () => move(at), drag: move } : undefined,
      draw(frame) {
        const [a, b] = panels(frame, 0.5, true);
        landscape = chart(frame, a, {
          title: 'Likelihood · μ across, σ up',
          info: 'Δℓ = ' + fmt(-loss, 1),
          x: [-2.65, 2.65],
          y: [0, 3.65],
        });
        const colors = ['#345190', '#3b6bab', '#4279ab', '#428db3', '#46a3b4', '#5ed1bd', '#88f7d8'];
        contours.forEach((path, j) => {
          landscape.run(
            path.length,
            (i) => [mean + path[i][0], path[i][1]],
            colors[j],
            1.4,
            false,
            colors[j] + '58',
          );
        });
        landscape.line(mu, sigma, mean, sd, gold, 1.6, true);
        landscape.marker(mean, sd, mint, 6);
        landscape.marker(mu, sigma, gold, 5.3);
        landscape.end();
        if (s.diagnostic === 'density') {
          const d = chart(frame, b, {
            title: 'Best fit and candidate',
            info: 'n = ' + n,
            x: [lo, hi],
            y: [0, Math.max(hist.peak, model.density(0) / Math.min(sigma, sd)) * 1.13],
            color: gold,
          });
          hist.draw(d);
          d.curve((x) => model.density((x - mean) / sd) / sd, mint);
          d.curve((x) => model.density((x - mu) / sigma) / sigma, gold, 2.2);
          if (s.outlier) d.marker(6, hist.peak * 0.05, purple, 4);
          d.end();
        } else {
          const d = chart(frame, b, {
            title: 'Observed vs normal quantiles',
            info: 'n = ' + n,
            x: [-3.25, 3.25],
            y: [lo, hi],
            color: gold,
          });
          d.line(d.x0, mean + d.x0 * sd, d.x1, mean + d.x1 * sd, mint, 2);
          d.line(d.x0, mu + d.x0 * sigma, d.x1, mu + d.x1 * sigma, gold, 1.8, true);
          cloud(d, expected, sample, purple);
          if (s.outlier) d.marker(expected[n - 1], sample[n - 1], purple, 5);
          d.end();
        }
      },
    };
  };
});
