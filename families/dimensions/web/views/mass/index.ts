import {
  chart,
  panels,
  fmt,
  pct,
  mint,
  gold,
  purple,
  type Chart,
} from '../../../../../rendering/chart.ts';
import { histogram } from '../../../../../rendering/stats.ts';
import { lab, slider, snap, handles } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings, dimension, radii } from '../../model.ts';

const parameters = {
  d: { ...dimension, value: 20 as const },
  ratio: slider('Radius / √d', 'u', 1, 0, 2, 0.005),
};
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const data = radii(model);
  let density: Chart, mass: Chart;
  const summary = memo((seed: number, d: number, count: number) => {
    const { values, ref, mode, median } = data(seed, d, count);
    const hist = histogram(values, [0, 2 * ref], Math.min(168, Math.max(48, Math.round(4 * ref))));
    const peak = model.radial(d, mode);
    return { values, ref, mode, median, hist, peak };
  });
  return (s) => {
    const { d, seed, count } = s;
    const { ref, mode, median, values, hist, peak } = summary(seed, d, count);
    const r = s.ratio * ref,
      log = (-0.5 * r * r) / Math.LN10;
    const prob = model.region(d, 0, r);
    let n = 0;
    for (const v of values) if (v <= r) n++;
    const move = (x: number) => set('ratio', snap(parameters.ratio, x / ref));
    return {
      title: 'Ball of radius r',
      metrics: [
        ['Radius', fmt(r)],
        ['Peak density at', '0'],
        ['Peak shell mass at', fmt(mode)],
        ['Median length', fmt(median)],
      ],
      formula: 'log₁₀[p(x)/p(0)] = ' + fmt(log, 2) + '   ·   P(R ≤ r) = ' + pct(prob),
      evidence:
        n + ' of ' + count + ' draws fall inside the ball · ' + pct(n / count) + ' vs ' + pct(prob),
      hint: 'Drag the gold radius',
      hit: (at) => handles(at, density, [[r, move]]) ?? handles(at, mass, [[r, move]]),
      draw(frame) {
        const [first, second] = panels(frame, 0.45);
        const densityRatio = (x: number) => (x < 0 ? NaN : Math.exp(-0.5 * x * x));
        density = chart(frame, first, {
          x: [0, 2 * ref],
          y: [0, 1.17],
          title: 'Point density relative to peak',
          info: 'r = ' + fmt(r, 2),
        });
        density.curve(densityRatio, mint, 2.4, 0, Math.min(9, density.x1));
        density.line(r, density.y0, r, density.y1, gold);
        density.marker(r, densityRatio(r));
        density.end();
        mass = chart(frame, second, {
          x: [0, 2 * ref],
          y: [0, Math.max(peak, hist.peak) * 1.16],
          title: 'Probability per unit radius',
          info: pct(prob),
          color: gold,
        });
        hist.draw(mass);
        const pdf = (x: number) => model.radial(d, x);
        mass.curve(pdf, mint, 2.3, Math.max(0, mode - 7), mode + 7);
        mass.curve(pdf, gold, 1.5, Math.max(0, mode - 7), Math.min(mode + 7, r), false, gold + '3d');
        mass.line(mode, 0, mode, peak, purple, 1.6, true);
        mass.line(r, mass.y0, r, mass.y1, gold);
        mass.marker(r, pdf(r));
        mass.end();
      },
    };
  };
});
