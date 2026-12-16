import { chart, panels, fmt, mint, gold, pct, type Chart } from '../../../rendering/chart.ts';
import { cloud, contour } from '../../../rendering/linear.ts';
import { histogram } from '../../../rendering/stats.ts';
import { lab, choice, handles, snap } from '../../../runtime/lab.ts';
import { coordinateDraws } from '../../../runtime/model.ts';
import { contract as rules, settings, scales, pair, position } from './model.ts';
const parameters = {
  axis: choice('Keep axis', ['x', 'y'], 'x', ['X', 'Y']),
  ...scales,
  threshold: { ...position, label: 'Cutoff in SDs', symbol: 'z' },
};
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const source = coordinateDraws(model);
  let joint: Chart, density: Chart;
  return (s) => {
    const xFirst = s.axis === 'x';
    const name = xFirst ? 'X' : 'Y';
    const { sample, L } = pair(source(s), s);
    const [x, y, sx, sy] = xFirst ? [sample.x, sample.y, s.sx, s.sy] : [sample.y, sample.x, s.sy, s.sx];
    const cut = s.threshold * sx;
    const hist = histogram(x, [-3.6 * sx, 3.6 * sx]);
    let n = 0;
    for (const val of x) if (val <= cut) n++;
    const prob = model.cumulative(s.threshold);
    const move = (x: number) => set('threshold', snap(position, x / sx));
    return {
      title: 'Integrated probability',
      metrics: [
        ['Mean', '0'],
        ['Variance', fmt(sx * sx)],
        ['Left of cutoff', pct(prob)],
        ['Observed', pct(n / s.count)],
      ],
      formula: 'P(' + name + ' ≤ ' + fmt(cut) + ') = Φ(' + s.threshold + ') = ' + pct(prob),
      evidence:
        n + ' of ' + s.count + ' points fall left of the line · Expected ' + fmt(prob * s.count, 1),
      hint: 'Drag either cutoff',
      hit: (at) => handles(at, joint, [[cut, move]]) ?? handles(at, density, [[cut, move]]),
      draw(frame) {
        const [box, below] = panels(frame);
        const span: [number, number] = [-3.6 * sx, 3.6 * sx];
        joint = chart(frame, box, {
          x: span,
          y: [-3.15 * sy, 3.15 * sy],
          title: xFirst ? 'Y against X' : 'X against Y',
          info: 'ρ = ' + s.rho,
        });
        joint.rect(joint.x0, joint.y0, cut, joint.y1, gold + '1b');
        cloud(joint, x, y);
        contour(joint, xFirst ? L : [L[2], L[3], L[0], 0], 2, mint);
        joint.line(cut, joint.y0, cut, joint.y1, gold, 1.8);
        joint.marker(cut, s.rho * s.threshold * sy);
        joint.end();
        density = chart(frame, below, {
          x: span,
          y: [0, Math.max(hist.peak, model.density(0) / sx) * 1.14],
          title: 'Marginal density of ' + name,
          info: pct(prob),
          color: gold,
        });
        hist.draw(density);
        const pdf = (x: number) => model.density(x / sx) / sx;
        density.curve(pdf, mint);
        density.curve(pdf, gold, 2, density.x0, cut, false, gold + '4a');
        density.line(cut, 0, cut, density.y1, gold, 1.5);
        density.marker(cut, pdf(cut));
        density.end();
      },
    };
  };
});
