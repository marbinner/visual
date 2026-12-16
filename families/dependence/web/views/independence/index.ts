import { chart, panels, fmt, mint, gold, purple, pct } from '../../../../../rendering/chart.ts';
import { cloud } from '../../../../../rendering/linear.ts';
import { sequence } from '../../../../../rendering/stats.ts';
import { lab, slider } from '../../../../../runtime/lab.ts';
import { coordinateDraws } from '../../../../../runtime/model.ts';
import { contract as rules, settings, correlation } from '../../model.ts';

const parameters = { coupled: slider('Shared magnitude', 'p', 1, 0, 1, 0.01, (p) => pct(p, 0)) };
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model }) => {
  const source = coordinateDraws(model);
  return (s) => {
    const raw = source(s);
    // Z is independent of X and V. Its sign is independent of its magnitude.
    const threshold = model.inverse((1 + s.coupled) / 2);
    const x = sequence(s.count, (i) => raw[3 * i]);
    const y = sequence(s.count, (i) => {
      const z = raw[3 * i + 2];
      return Math.abs(z) < threshold ? (z < 0 ? -x[i] : x[i]) : raw[3 * i + 1];
    });
    const x2 = x.map((v) => v * v),
      y2 = y.map((v) => v * v);
    const a = fmt(correlation(x, y)),
      b = fmt(correlation(x2, y2));
    return {
      title: s.coupled === 0 ? 'Independent pair' : 'Dependent pair',
      metrics: [
        ['Corr(X, Y)', '0'],
        ['Observed', a],
        ['Corr(X², Y²)', fmt(s.coupled)],
        ['Observed', b],
      ],
      formula: 'E[X²Y²] = 1 + 2p = ' + fmt(1 + 2 * s.coupled),
      evidence: 'Sample correlations · Signed values ' + a + ' · Squares ' + b,
      draw(frame) {
        const [first, second] = panels(frame, 0.5, true);
        const c = chart(frame, first, {
          title: 'Two normal marginals',
          info: 'r = ' + a,
          x: [-3.4, 3.4],
          y: [-3.4, 3.4],
          equal: true,
        });
        cloud(c, x, y);
        if (s.coupled > 0) {
          c.line(-4, -4, 4, 4, gold, 1.4, true);
          c.line(-4, 4, 4, -4, purple, 1.4, true);
        }
        c.marker(x[0], y[0], gold);
        c.end();
        const d = chart(frame, second, {
          title: 'After squaring',
          info: 'r = ' + b,
          color: gold,
          x: [-0.35, 6.35],
          y: [-0.35, 6.35],
          equal: true,
        });
        cloud(d, x2, y2);
        d.line(0, 1 - s.coupled, 10, 1 + 9 * s.coupled, mint, 2.1);
        d.marker(x2[0], y2[0], gold);
        d.end();
      },
    };
  };
});
