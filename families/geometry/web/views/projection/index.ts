import { chart, fmt, panels, gold, mint, purple, type Chart } from '../../../../../rendering/chart.ts';
import { sample2, scatter, contour, vector } from '../../../../../rendering/linear.ts';
import { histogram, moments, sequence } from '../../../../../rendering/stats.ts';
import { lab, snap } from '../../../../../runtime/lab.ts';
import { contract as model, settings, draws, axes, covariance, rotation } from '../../model.ts';

export const { config, contract, create } = lab(
  { ...settings, parameters: { ...covariance, rotation } },
  model,
  ({ model, set }) => {
    const base = draws(model);
    let plane: Chart;
    return (s) => {
      const { L, large } = axes(model, s);
      const sample = sample2(base(s), L);
      const t = (s.rotation * Math.PI) / 180;
      const u = Math.cos(t),
        v = Math.sin(t);
      const values = sequence(s.count, (i) => sample.x[i] * u + sample.y[i] * v);
      const sd = Math.hypot(u * L[0] + v * L[2], v * L[3]);
      const stats = moments(values),
        limit = 3.45 * Math.sqrt(large),
        r = limit * 0.8;
      const hist = histogram(values, [-limit, limit]);
      return {
        title: 'Projection',
        metrics: [
          ['Direction', s.rotation + '°'],
          ['Variance', fmt(sd * sd)],
          ['SD', fmt(sd)],
          ['Sample SD', fmt(stats.sd)],
        ],
        formula: 'u = (' + fmt(u, 2) + ', ' + fmt(v, 2) + ')   ·   uᵀΣu = ' + fmt(sd ** 2, 4),
        evidence:
          'Projected mean ' +
          fmt(stats.mean) +
          ' · Sample variance ' +
          fmt(stats.variance) +
          ' · Theory ' +
          fmt(sd ** 2),
        hint: 'Rotate the gold handle',
        hit: (at) =>
          plane?.inside(at) && Math.hypot(plane.px(r * u) - at.x, plane.py(r * v) - at.y) < 22
            ? {
                cursor: 'move',
                drag: (p) =>
                  set(
                    'rotation',
                    snap(
                      rotation,
                      (Math.atan2(plane.yAt(p.y), Math.max(0, plane.xAt(p.x))) * 180) / Math.PI,
                    ),
                  ),
              }
            : undefined,
        draw(frame) {
          const [one, two] = panels(frame, 0.54, true);
          plane = scatter(
            frame,
            one,
            'Orthogonal projection',
            s.rotation + '°',
            limit,
            s.points ? sample : undefined,
          );
          contour(plane, L, 2, mint);
          plane.line(-r * u, -r * v, 0, 0, gold, 1.7);
          if (s.points)
            for (let i = 0; i < Math.min(s.count, 64); i++) {
              const x = values[i] * u,
                y = values[i] * v;
              plane.line(sample.x[i], sample.y[i], x, y, i ? purple + '77' : purple, i ? 1 : 2);
              plane.marker(x, y, i ? gold : purple, i ? 2.3 : 4.5);
            }
          vector(plane, [0, 0], [r * u, r * v], gold, 6);
          plane.end();
          const c = chart(frame, two, {
            title: 'Projected density',
            info: 'σ = ' + fmt(sd),
            x: [-limit, limit],
            y: [0, 1.16 * Math.max(hist.peak, model.density(0) / sd)],
          });
          if (s.points) hist.draw(c);
          c.curve((x) => model.density(x / sd) / sd);
          if (s.points) c.marker(values[0], model.density(values[0] / sd) / sd, purple);
          c.end();
        },
      };
    };
  },
);
