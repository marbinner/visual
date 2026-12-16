import {
  chart,
  fmt,
  panels,
  gold,
  mint,
  pct,
  purple,
  type Chart,
} from '../../../../../rendering/chart.ts';
import { histogram, sequence } from '../../../../../rendering/stats.ts';
import { choice, lab, slider, handles, snap } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings, dimension, draws } from '../../model.ts';

const parameters = {
  quantity: choice('Function', ['radius', 'distance', 'coordinate'], 'radius', [
    'Length',
    'Pair distance',
    'First coordinate',
  ]),
  d: dimension,
  deviation: slider('Deviation', 't', 1, 0, 4, 0.01),
};
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const source = memo((seed: number, d: number, count: number, quantity: string) => {
    const linear = quantity === 'coordinate';
    const L = quantity === 'distance' ? Math.SQRT2 : 1;
    const median = linear ? 0 : L * model.median(d);
    const raw = draws(model, seed, d, count, linear ? 2 : 0);
    const data = sequence(count, (i) => raw[i] * L - median);
    const hist = histogram(data, [-4.25, 4.25], 64);
    const bound = (t: number) => 2 * model.tail(t / L);
    const prob = (t: number) =>
      linear
        ? bound(t)
        : model.region(d, 0, (median - t) / L) + model.region(d, (median + t) / L, Infinity);
    const exact = sequence(241, (i) => prob(i / 60));
    const pdf = (x: number) => (linear ? model.density(x) : model.radial(d, (x + median) / L) / L);
    const abs = data.map(Math.abs).sort();
    const empirical = (t: number) => {
      let lo = 0,
        hi = count;
      while (lo < hi) {
        const m = (lo + hi) >> 1;
        if (abs[m] < t) lo = m + 1;
        else hi = m;
      }
      return (count - lo) / count;
    };
    return { L, median, hist, exact, bound, prob, pdf, empirical };
  });
  let plot: Chart, density: Chart;
  return (s) => {
    const { d, seed, count, quantity, deviation: t } = s;
    const { median, L, hist, exact, bound, prob, pdf, empirical } = source(seed, d, count, quantity);
    const move = (x: number) => set('deviation', snap(parameters.deviation, Math.abs(x)));
    return {
      title: 'Deviation from median',
      metrics: [
        ['Median', fmt(median)],
        ['Lipschitz L', fmt(L)],
        ['Exact tail', pct(prob(t))],
        ['Upper bound', pct(bound(t))],
      ],
      formula: 'P(|f − m| ≥ ' + fmt(t) + ') = ' + pct(prob(t)) + ' ≤ ' + pct(bound(t)),
      evidence: 'Measured tail ' + pct(empirical(t)) + ' · ' + count + ' independent draws',
      hint: 'Drag the gold threshold',
      hit: (at) =>
        handles(at, density, [
          [t, move],
          [-t, move],
        ]) ?? handles(at, plot, [[t, move]]),
      draw(frame) {
        const [one, two] = panels(frame, 0.51, true);
        density = chart(frame, one, {
          title: 'Centered values f − m',
          info: 'L = ' + fmt(L),
          x: [-4.25, 4.25],
          y: [0, Math.max(hist.peak, pdf(0) * 1.07) * 1.15],
        });
        hist.draw(density);
        density.curve(pdf);
        for (const [a, b] of [
          [density.x0, -t],
          [t, density.x1],
        ])
          density.curve(pdf, gold, 1.5, a, b, false, gold + '41');
        for (const x of [-t, t]) {
          density.line(x, 0, x, density.y1, gold, 1.4);
          density.marker(x, pdf(x));
        }
        density.end();
        plot = chart(frame, two, {
          title: 'Tail and upper bound',
          info: pct(prob(t)),
          color: gold,
          x: [0, 4],
          y: [0, 1.05],
        });
        plot.curve(bound, purple, 2.3, 0, 4, true);
        plot.run(exact.length, (i) => [i / 60, exact[i]], mint, 2.4);
        plot.run(81, (i) => [i / 20, empirical(i / 20)], gold + 'bc', 1.2);
        plot.line(t, 0, t, 1, gold, 1.4);
        plot.marker(t, bound(t), purple);
        plot.marker(t, prob(t));
        plot.end();
      },
    };
  };
});
