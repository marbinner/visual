import { chart, fmt, panels, mint, purple, gold, blue } from '../../../../../rendering/chart.ts';
import { lab, slider } from '../../../../../runtime/lab.ts';
import { contract as model, settings, pair, sample, distribution, extent } from '../../model.ts';

const parameters = {
  sx: pair.sx,
  sy: { ...pair.sy, value: 1 },
  rho: slider('Correlation', 'ρ', 0.65, -1, 1, 0.01),
  factor: slider('Weight of Y', 'c', 1, -2, 2, 0.05),
};
export const { config, contract, create } = lab(
  { ...settings, parameters },
  model,
  ({ model }) =>
    (s) => {
      const { sx, sy, rho, factor: c, points } = s;
      const law = sample(model, { ...s, a: 0, b: 0 }, 'sum', c, rho);
      const x = law.column(0),
        y = law.column(1),
        limit = 3.35 * Math.max(sx, sy);
      const cov = rho * sx * sy;
      const spread = Math.hypot(sx, c * sy);
      const domain = extent([0, Math.max(law.sd, spread * 0.7)]);
      return {
        title: 'X + cY',
        metrics: [
          ['Covariance', fmt(cov)],
          ['Variance', fmt(law.sd ** 2, 4)],
          ['SD', fmt(law.sd)],
          ['Sample SD', fmt(law.stats.sd)],
        ],
        formula:
          'Var = ' +
          fmt(sx * sx) +
          ' + ' +
          fmt(c * c * sy * sy) +
          ' + (' +
          fmt(2 * c * cov) +
          ') = ' +
          fmt(law.sd ** 2),
        evidence: law.report,
        draw(frame) {
          const [one, two] = panels(frame, 0.51, true);
          const plot = chart(frame, one, {
            title: 'Joint draws',
            info: 'Levels of X + cY',
            x: [-limit, limit],
            y: [-limit, limit],
            equal: true,
          });
          if (points) {
            const { ctx } = frame;
            for (let i = 0; i < Math.min(4096, s.count); i++) {
              ctx.fillStyle = law.values[i] < 0 ? purple + '63' : mint + '63';
              ctx.fillRect(plot.px(x[i]) - 1.2, plot.py(y[i]) - 1.2, 2.4, 2.4);
            }
          }
          for (const j of [-2, -1, 0, 1, 2]) {
            const iso = j * law.sd;
            plot.line(
              iso - c * plot.y0,
              plot.y0,
              iso - c * plot.y1,
              plot.y1,
              j ? blue + 'a0' : gold,
              j ? 1.2 : 1.7,
              j !== 0,
            );
          }
          // A one-standard-deviation covariance contour stays defined at rank one.
          plot.run(
            129,
            (i) => {
              const t = (i * Math.PI) / 64;
              return [
                sx * Math.cos(t),
                sy * (rho * Math.cos(t) + Math.sqrt(1 - rho * rho) * Math.sin(t)),
              ];
            },
            mint,
            2.2,
          );
          plot.end();
          distribution(
            frame,
            two,
            c === 1 ? 'Sum X + Y' : c === -1 ? 'Difference X − Y' : 'Linear combination',
            points,
            law,
            domain,
          );
        },
      };
    },
);
