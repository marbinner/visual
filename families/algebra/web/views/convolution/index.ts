import { chart, fmt, panels, mint, purple, gold, type Chart } from '../../../../../rendering/chart.ts';
import { handles, lab, slider, snap } from '../../../../../runtime/lab.ts';
import { contract as model, settings, pair, sample, distribution, extent } from '../../model.ts';

const parameters = { ...pair, total: slider('Sum', 's', 1, -8, 8, 0.05) };
export const { config, contract, create } = lab({ ...settings, parameters }, model, ({ model, set }) => {
  let left: Chart, right: Chart;
  return (s) => {
    const { a, b, sx, sy, total: t, points } = s;
    const law = sample(model, s, 'convolution');
    const { f, g, density } = law;
    const product = (x: number) => f(x) * g(t - x);
    const peak = (a * sy * sy + (t - b) * sx * sx) / (sx * sx + sy * sy);
    const domain = extent([a, sx], [t - b, sy]);
    const range = extent([t, 0.24], [law.mean, law.sd]);
    const change = (x: number) => set('total', snap(parameters.total, x));
    const u = 0.15;
    let observed = 0;
    for (const sum of law.values) if (Math.abs(sum - t) <= u) observed++;
    const exact = model.interval((t - u - law.mean) / law.sd, (t + u - law.mean) / law.sd);
    return {
      title: 'Sliding overlap',
      metrics: [
        ['Sum', fmt(t)],
        ['Density', fmt(density(t), 4)],
        ['Mean', fmt(law.mean)],
        ['Variance', fmt(law.sd ** 2, 4)],
      ],
      formula: '∫ f(x)g(' + fmt(t) + ' − x) dx = ' + fmt(density(t), 5),
      evidence: observed + ' sums within ±0.15 of ' + fmt(t) + ' · Expected ' + fmt(s.count * exact, 2),
      hint: 'Drag the violet peak or gold cutoff',
      hit: (at) =>
        handles(at, left, [[t - b, (v) => change(v + b)]]) ?? handles(at, right, [[t, change]]),
      draw(frame) {
        const [top, bottom] = panels(frame, 0.53);
        left = chart(frame, top, {
          title: 'f(x) and g(s − x)',
          info: 'Product area  ' + fmt(density(t), 4),
          color: gold,
          x: domain,
          y: [0, 1.2 * Math.max(f(a), g(b), product(peak))],
        });
        left.curve(product, gold, 1.7, left.x0, left.x1, false, gold + '42');
        left.curve(f, mint);
        left.curve((x) => g(t - x), purple);
        left.marker(t - b, g(b), purple);
        left.end();
        right = distribution(frame, bottom, 'Density of X + Y', points, law, range, t);
      },
    };
  };
});
