import { chart, panels, fmt, mint, gold, purple, type Chart } from '../../../../../rendering/chart.ts';
import { cloud } from '../../../../../rendering/linear.ts';
import { sequence } from '../../../../../rendering/stats.ts';
import { lab, slider, snap } from '../../../../../runtime/lab.ts';
import { coordinateDraws } from '../../../../../runtime/model.ts';
import { contract as rules, settings, scales, pair, correlation } from '../../model.ts';

const parameters = { ...scales, offset: slider('Slope error in SDs', 'δ', -0.35, -1, 1, 0.01) };
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const source = coordinateDraws(model);
  let plot: Chart;
  return (s) => {
    const {
      sample: { x, y },
      beta,
      sd,
    } = pair(source(s), s);
    const slope = beta + (s.offset * s.sy) / s.sx;
    const residual = sequence(s.count, (i) => y[i] - slope * x[i]);
    const mse = sd ** 2 + (s.sy * s.offset) ** 2;
    const corr = (-s.offset * s.sy) / Math.sqrt(mse);
    const anchor = 1.42 * s.sx;
    return {
      title: 'Population prediction',
      metrics: [
        ['Optimal slope', fmt(beta)],
        ['Chosen slope', fmt(slope)],
        ['Mean squared error', fmt(mse)],
        ['Minimum error', fmt(sd ** 2)],
      ],
      formula: 'Corr(X, Y − bX) = ' + fmt(corr) + '   ·   R² at optimum = ' + fmt(s.rho ** 2),
      evidence:
        'Sample residual correlation ' + fmt(correlation(x, residual)) + ' · Expected ' + fmt(corr),
      hint: 'Drag the gold slope',
      hit: (at) =>
        plot?.inside(at) && Math.hypot(at.x - plot.px(anchor), at.y - plot.py(slope * anchor)) < 23
          ? {
              cursor: 'ns-resize',
              drag: (p) => set('offset', snap(parameters.offset, plot.yAt(p.y) / (1.42 * s.sy) - s.rho)),
            }
          : undefined,
      draw(frame) {
        const [one, two] = panels(frame, 0.54, true);
        const span: [number, number] = [-3.4 * s.sx, 3.4 * s.sx];
        const h = s.sy * 3.35;
        plot = chart(frame, one, {
          x: span,
          y: [-h, h],
          title: 'Predict Y from X',
          info: 'b = ' + fmt(slope),
          color: gold,
        });
        cloud(plot, x, y);
        for (let i = 0; i < 32; i++) {
          plot.line(x[i], y[i], x[i], slope * x[i], purple + 'bb', 1.1);
          plot.marker(x[i], y[i], purple, 2.5);
        }
        plot.line(plot.x0, plot.x0 * beta, plot.x1, plot.x1 * beta, mint, 2, true);
        plot.line(plot.x0, plot.x0 * slope, plot.x1, plot.x1 * slope, gold, 2.2);
        plot.marker(anchor, anchor * slope);
        plot.end();
        const other = chart(frame, two, {
          x: span,
          y: [-h, h],
          title: 'Residual against X',
          info: 'ρ = ' + fmt(corr, 2),
        });
        cloud(other, x, residual);
        const trend = (x: number) => (beta - slope) * x;
        other.line(other.x0, 0, other.x1, 0, mint, 1.6, true);
        other.line(other.x0, trend(other.x0), other.x1, trend(other.x1), gold, 2.2);
        other.end();
      },
    };
  };
});
