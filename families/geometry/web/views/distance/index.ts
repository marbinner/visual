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
import { sample2, scatter, contour, vector } from '../../../../../rendering/linear.ts';
import { histogram, sequence } from '../../../../../rendering/stats.ts';
import { lab, slider, snap } from '../../../../../runtime/lab.ts';
import { contract as model, settings, draws, axes, covariance } from '../../model.ts';

const parameters = {
  ...covariance,
  x: slider('Point X', 'x', 1.4, -4, 4, 0.05),
  y: slider('Point Y', 'y', -0.4, -4, 4, 0.05),
};
export const { config, contract, create } = lab({ ...settings, parameters }, model, ({ model, set }) => {
  const base = draws(model);
  let plane: Chart;
  return (s) => {
    const { L, large } = axes(model, s);
    const raw = base(s),
      sample = sample2(raw, L);
    const { x, y } = s;
    const u = x / L[0],
      v = (y - L[2] * u) / L[3];
    const d2 = u * u + v * v;
    const d = Math.sqrt(d2);
    const mass = -Math.expm1(-0.5 * d2);
    let enclosed = 0;
    const radii = sequence(s.count, (i) => {
      const r = raw[3 * i] ** 2 + raw[3 * i + 1] ** 2;
      if (r <= d2) enclosed++;
      return r;
    });
    const radius = Math.max(3 * Math.sqrt(large), 4.25);
    const hist = histogram(radii, [0, 12], 42);
    const move = (at: { x: number; y: number }) => {
      set('x', snap(parameters.x, plane.xAt(at.x)));
      set('y', snap(parameters.y, plane.yAt(at.y)));
    };
    return {
      title: 'Distances',
      metrics: [
        ['Euclidean', fmt(Math.hypot(x, y))],
        ['Mahalanobis', fmt(d)],
        ['Enclosed', pct(mass)],
        ['Observed', pct(enclosed / s.count)],
      ],
      formula: 'D² = ' + fmt(d2) + '   ·   P(D² ≤ ' + fmt(d2) + ') = ' + pct(mass),
      evidence:
        enclosed +
        ' of ' +
        s.count +
        ' samples inside this contour · Expected ' +
        fmt(s.count * mass, 1),
      hint: 'Move the gold point',
      hit: (at) =>
        plane?.inside(at)
          ? Math.hypot(plane.px(x) - at.x, plane.py(y) - at.y) < 24
            ? { cursor: 'move', drag: move }
            : { cursor: 'crosshair', tap: () => move(at) }
          : undefined,
      draw(frame) {
        const [first, second] = panels(frame, 0.52, true);
        plane = scatter(
          frame,
          first,
          'Equal-distance contours',
          'D = ' + fmt(d),
          radius,
          s.points ? sample : undefined,
        );
        for (const r of [1, 2, 3]) contour(plane, L, r, mint + '98', [0, 0], 1.1, true);
        contour(plane, L, d, gold);
        vector(plane, [0, 0], [x, y], gold, 6);
        plane.end();
        const b = chart(frame, second, {
          title: 'Squared distance',
          info: 'χ² with 2 df',
          x: [0, 12],
          y: [0, 1.14 * Math.max(0.5, hist.peak)],
        });
        const f = (r: number) => 0.5 * Math.exp(-r / 2);
        if (s.points) hist.draw(b);
        b.curve(f, mint, 0, 0, d2, false, mint + '38');
        b.curve(f, purple, 2.4, 0, b.x1);
        if (d2 <= 12) {
          b.line(d2, 0, d2, b.y1, gold, 1.4, true);
          b.marker(d2, f(d2));
        } else b.label(11.6, 0.3, 'D² > 12 →', gold, 'right');
        b.end();
      },
    };
  };
});
