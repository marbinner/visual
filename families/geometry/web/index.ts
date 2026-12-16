import { chart, fmt, panels, gold, mint, rose, type Chart } from '../../../rendering/chart.ts';
import { sample2, scatter, contour } from '../../../rendering/linear.ts';
import { lab, slider, snap } from '../../../runtime/lab.ts';
import { contract as model, settings, draws, factor } from './model.ts';
const parameters = {
  varx: slider('Variance X', 'a', 2, 0, 4, 0.05),
  vary: slider('Variance Y', 'b', 1, 0, 4, 0.05),
  cross: slider('Covariance', 'c', 0.8, -4, 4, 0.05),
};
export const { config, contract, create } = lab({ ...settings, parameters }, model, ({ model, set }) => {
  const base = draws(model);
  let region: Chart;
  return (s) => {
    const { varx: a, vary: b, cross: c, points } = s;
    const { valid, small, large, L, theta } = factor(model, a, c, b);
    const det = a * b - c * c;
    const rank = (large > 0 ? 1 : 0) + (small > 0 ? 1 : 0);
    const sample = valid ? sample2(base(s), L) : undefined;
    const bound = Math.sqrt(a * b);
    const color = valid ? mint : rose;
    return {
      title: valid ? (rank === 2 ? 'Positive definite' : 'Singular covariance') : 'Invalid covariance',
      metrics: [
        ['det Σ', fmt(Math.abs(det) < 1e-10 ? 0 : det, 4)],
        ['Min eigenvalue', fmt(small)],
        ['Max |c|', fmt(bound)],
        ['Rank', valid ? String(rank) : '—'],
      ],
      formula:
        'Σ = [ ' +
        fmt(a) +
        ', ' +
        fmt(c) +
        ' / ' +
        fmt(c) +
        ', ' +
        fmt(b) +
        ' ]   ·   ab − c² = ' +
        fmt(Math.abs(det) < 1e-10 ? 0 : det, 4),
      evidence: sample
        ? 'Sample covariance ' + fmt(sample.xy, 4) + ' · Target ' + fmt(c)
        : 'A direction would have variance ' +
          fmt(small) +
          '. Reduce |c| to ' +
          fmt(bound) +
          ' or increase a variance.',
      hint: 'Drag the variance pair',
      hit: (at) =>
        region?.inside(at) && Math.hypot(region.px(a) - at.x, region.py(b) - at.y) < 22
          ? {
              cursor: 'move',
              drag: (p) => {
                set('varx', snap(parameters.varx, region.xAt(p.x)));
                set('vary', snap(parameters.vary, region.yAt(p.y)));
              },
            }
          : undefined,
      draw(frame) {
        const [first, second] = panels(frame, 0.5, true);
        const plot = scatter(
          frame,
          first,
          'Covariance ellipse',
          valid ? 'Rank ' + rank : 'Impossible',
          Math.max(2.5, 2.8 * Math.sqrt(large)),
          points ? sample : undefined,
        );
        if (valid) {
          contour(plot, L, 2, mint);
          contour(plot, L, 1, gold);
          if (!rank) plot.marker(0, 0);
        } else {
          const dx = -Math.sin(theta),
            dy = Math.cos(theta);
          plot.line(-3 * dx, -3 * dy, 3 * dx, 3 * dy, rose, 2.6, true);
          plot.label(0, 0, 'Negative variance', rose, 'center', -18);
        }
        plot.end();
        region = chart(frame, second, {
          title: 'Feasible (a, b) pairs',
          info: 'c = ' + fmt(c),
          color,
          x: [-0.15, 4.2],
          y: [-0.15, 4.2],
          equal: true,
        });
        region.rect(0, 0, 4, 4, rose + '21');
        const edge = (c * c) / 4;
        const boundary = (x: number) => (c === 0 ? 0 : (c * c) / x);
        region.run(
          131,
          (i) =>
            i === 129
              ? [4, 4]
              : i === 130
                ? [edge, 4]
                : [edge + ((4 - edge) * i) / 128, boundary(edge + ((4 - edge) * i) / 128)],
          mint,
          1.3,
          false,
          mint + '42',
        );
        region.line(a, 0, a, b, color, 1.4, true);
        region.line(0, b, a, b, color, 1.4, true);
        region.marker(a, b, color, 6);
        region.end();
      },
    };
  };
});
