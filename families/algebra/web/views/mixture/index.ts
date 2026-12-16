import {
  chart,
  fmt,
  pct,
  panels,
  mint,
  purple,
  gold,
  type Chart,
} from '../../../../../rendering/chart.ts';
import { histogram } from '../../../../../rendering/stats.ts';
import { handles, lab, slider, snap } from '../../../../../runtime/lab.ts';
import { contract as model, settings, pair, sample, extent } from '../../model.ts';

const parameters = {
  ...pair,
  a: { ...pair.a, value: -1.65 },
  b: { ...pair.b, value: 1.6 },
  weight: slider('Weight of X', 'w', 0.45, 0, 1, 0.01),
  value: slider('Observation', 'x', 0, -6, 6, 0.05),
};
export const { config, contract, create } = lab({ ...settings, parameters }, model, ({ model, set }) => {
  let top: Chart, bottom: Chart;
  return (s) => {
    const { a, b, sx, sy, points, weight: w, value: v } = s;
    const law = sample(model, s, 'mixture', w);
    const { f, g, mean, sd } = law;
    const mix = (x: number) => w * f(x) + (1 - w) * g(x);
    const responsibility = (x: number) => {
      if (w === 0 || w === 1) return w;
      const logOdds =
        Math.log(((w / (1 - w)) * sy) / sx) + 0.5 * (((x - b) / sy) ** 2 - ((x - a) / sx) ** 2);
      return 1 / (1 + Math.exp(-logOdds));
    };
    const change = (x: number) => set('value', snap(parameters.value, x));
    const range = extent([a, sx], [b, sy], [v, 0.15]);
    const hist = histogram(law.values, range);
    const matches = law.column(3);
    let total = 0,
      fromX = 0;
    const n = 32,
      step = (range[1] - range[0]) / n;
    const counts = new Float64Array(n),
      hits = new Float64Array(n);
    for (let i = 0; i < s.count; i++) {
      const x = law.values[i],
        bin = Math.floor((x - range[0]) / step);
      if (bin >= 0 && bin < n) {
        counts[bin]++;
        hits[bin] += matches[i];
      }
      if (Math.abs(x - v) < 0.2) {
        total++;
        fromX += matches[i];
      }
    }
    const guides: [number, (x: number) => void][] = [[v, change]];
    return {
      title: 'Mixture',
      metrics: [
        ['Mean', fmt(mean)],
        ['Variance', fmt(sd * sd)],
        ['From X', pct(responsibility(v))],
        ['Density', fmt(mix(v), 4)],
      ],
      formula: 'P(X component | x = ' + fmt(v) + ') = ' + pct(responsibility(v), 3),
      evidence: total
        ? fromX + ' of ' + total + ' draws within ±0.2 of the marker came from X'
        : 'No draws within ±0.2 of the marker. Increase the sample size or move it.',
      hint: 'Drag the observation',
      hit: (at) => handles(at, top, guides) ?? handles(at, bottom, guides),
      draw(frame) {
        const [aBox, bBox] = panels(frame, 0.56);
        top = chart(frame, aBox, {
          title: 'Mixture density',
          info: 'X in mint · Y in violet',
          x: range,
          y: [0, 1.17 * Math.max(hist.peak, mix(a), mix(b), mix((a + b) / 2))],
        });
        if (points) hist.draw(top);
        top.curve((x) => w * f(x), mint);
        top.curve((x) => (1 - w) * g(x), purple);
        top.curve(mix, gold, 2.7);
        top.line(v, 0, v, top.y1, gold, 1.4, true);
        top.marker(v, mix(v));
        top.end();
        bottom = chart(frame, bBox, {
          title: 'Probability of X given x',
          info: pct(responsibility(v)),
          color: gold,
          x: range,
          y: [-0.06, 1.06],
        });
        bottom.curve(responsibility, mint);
        if (points)
          for (let i = 0; i < n; i++)
            if (counts[i] > 0) {
              bottom.marker(
                range[0] + step * (i + 0.5),
                hits[i] / counts[i],
                purple,
                Math.min(5, 1.7 + Math.sqrt(counts[i]) * 0.13),
              );
            }
        bottom.line(v, 0, v, 1, gold, 1.5, true);
        bottom.marker(v, responsibility(v));
        bottom.end();
      },
    };
  };
});
