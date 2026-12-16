import { chart, fmt, panels, mint, gold, purple } from '../../../../../rendering/chart.ts';
import { contour, sample2, scatter } from '../../../../../rendering/linear.ts';
import { histogram, sequence, moments } from '../../../../../rendering/stats.ts';
import { lab, slider } from '../../../../../runtime/lab.ts';
import { contract as model, settings, draws, axes, covariance } from '../../model.ts';
const parameters = { ...covariance, rho: slider('Correlation', 'ρ', 0.94, -1, 1, 0.005) };
export const { config, contract, create } = lab({ ...settings, parameters }, model, ({ model }) => {
  const base = draws(model);
  return (s) => {
    const { large, small, theta, L } = axes(model, s);
    const sample = sample2(base(s), L);
    const residual = sequence(s.count, (i) =>
      small === 0 ? 0 : -Math.sin(theta) * sample.x[i] + Math.cos(theta) * sample.y[i],
    );
    const sd = Math.sqrt(small),
      limit = Math.max(0.4, 4 * sd);
    const hist = histogram(residual, [-limit, limit]);
    return {
      title: small ? 'Full rank' : 'Rank one',
      metrics: [
        ['det Σ', fmt(small * large, 4)],
        ['Minor SD', fmt(sd, 4)],
        ['Condition', small === 0 ? '∞' : fmt(large / small, 2)],
        ['Support', small === 0 ? 'Line' : 'Plane'],
      ],
      formula: small
        ? 'λmin = ' + fmt(small, 5) + '   ·   det Σ = ' + fmt(small * large, 5)
        : 'Y = (' + fmt((s.rho * s.sy) / s.sx) + ') X  with probability 1',
      evidence: 'Sample SD perpendicular to the major axis = ' + fmt(moments(residual).sd, 5),
      draw(frame) {
        const [one, two] = panels(frame, 0.52, true);
        const c = scatter(
          frame,
          one,
          'Approach to rank one',
          small ? 'Ellipse' : 'Line',
          Math.sqrt(large) * 3.1,
          s.points ? sample : undefined,
        );
        contour(c, L, 2, mint);
        c.line(-Math.sin(theta), Math.cos(theta), Math.sin(theta), -Math.cos(theta), purple, 1.6, true);
        c.end();
        const peak = small ? model.density(0) / sd : 1;
        const b = chart(frame, two, {
          title: 'Minor coordinate',
          info: small ? 'SD = ' + fmt(sd) : 'Point mass',
          x: [-limit, limit],
          y: [0, 1.2 * (small ? Math.max(hist.peak, peak) : 1)],
        });
        if (small) {
          if (s.points) hist.draw(b);
          b.curve((x) => model.density(x / sd) / sd);
        } else {
          b.line(0, 0, 0, 1, gold, 3);
          b.marker(0, 1, gold);
          b.label(10 / b.scaleX, 1, 'P = 1', gold, 'left', 0);
        }
        b.end();
      },
    };
  };
});
