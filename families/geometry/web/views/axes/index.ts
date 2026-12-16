import { chart, fmt, panels, gold, mint, purple, type Chart } from '../../../../../rendering/chart.ts';
import { sample2, scatter, contour, vector } from '../../../../../rendering/linear.ts';
import { handles, lab, snap } from '../../../../../runtime/lab.ts';
import { contract as model, settings, draws, axes, covariance, rotation } from '../../model.ts';
const parameters = { ...covariance, rotation };
export const { config, contract, create } = lab({ ...settings, parameters }, model, ({ model, set }) => {
  const base = draws(model);
  let plot: Chart, curve: Chart;
  return (s) => {
    const { large, small, theta, L } = axes(model, s);
    const sample = sample2(base(s), L);
    const variance = (angle: number) =>
      small + (large - small) * Math.cos((angle * Math.PI) / 180 - theta) ** 2;
    const x = Math.cos((s.rotation * Math.PI) / 180),
      y = Math.sin((s.rotation * Math.PI) / 180);
    const observed = x * x * sample.xx + 2 * x * y * sample.xy + y * y * sample.yy;
    const r = 2.5 * Math.sqrt(large);
    const move = (v: number) => set('rotation', snap(rotation, v));
    return {
      title: 'Principal axes',
      metrics: [
        ['Major λ', fmt(large)],
        ['Minor λ', fmt(small)],
        ['Major angle', large === small ? 'Any' : fmt((theta * 180) / Math.PI, 1) + '°'],
        ['Variance', fmt(variance(s.rotation))],
      ],
      formula: 'uᵀΣu = ' + fmt(variance(s.rotation)) + '   ·   λmin ≤ uᵀΣu ≤ λmax',
      evidence:
        'Variance along the gold direction · Sample ' +
        fmt(observed) +
        ' · Theory ' +
        fmt(variance(s.rotation)),
      hint: 'Drag the gold direction',
      hit: (at) => {
        if (plot?.inside(at) && Math.hypot(at.x - plot.px(x * r), at.y - plot.py(y * r)) < 20) {
          return {
            cursor: 'move',
            drag: (p) => move((Math.atan2(plot.yAt(p.y), Math.max(0, plot.xAt(p.x))) * 180) / Math.PI),
          };
        }
        return handles(at, curve, [[s.rotation, move]]);
      },
      draw(frame) {
        const [first, second] = panels(frame, 0.52, true);
        plot = scatter(
          frame,
          first,
          'Eigenvectors',
          '2σ ellipse',
          r * 1.17,
          s.points ? sample : undefined,
        );
        contour(plot, L, 2, mint);
        const u = Math.cos(theta),
          v = Math.sin(theta);
        for (const [dx, dy, ink] of [
          [u * Math.sqrt(large), v * Math.sqrt(large), mint],
          [-v * Math.sqrt(small), u * Math.sqrt(small), purple],
        ] as const) {
          plot.line(-2 * dx, -2 * dy, 2 * dx, 2 * dy, ink, 2.4);
          plot.marker(2 * dx, 2 * dy, ink);
        }
        vector(plot, [0, 0], [x * r, y * r], gold, 6);
        plot.end();
        curve = chart(frame, second, {
          title: 'Variance by direction',
          info: s.rotation + '°',
          color: gold,
          x: [-95, 95],
          y: [0, 1.18 * large],
          xTicks: [-90, -45, 0, 45, 90],
          xLabel: (t) => t + '°',
        });
        curve.line(-90, large, 90, large, mint, 1.3, true);
        curve.line(-90, small, 90, small, purple, 1.3, true);
        curve.curve(variance, mint, 2.4, -90, 90);
        curve.line(s.rotation, 0, s.rotation, variance(s.rotation), gold, 1.3, true);
        curve.marker(s.rotation, variance(s.rotation));
        curve.end();
      },
    };
  };
});
