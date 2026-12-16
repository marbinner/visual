import { chart, panels, fmt, mint, gold, purple, type Chart } from '../../../../../rendering/chart.ts';
import { cloud, contour } from '../../../../../rendering/linear.ts';
import { histogram, sequence, moments } from '../../../../../rendering/stats.ts';
import { lab, handles, snap } from '../../../../../runtime/lab.ts';
import { coordinateDraws } from '../../../../../runtime/model.ts';
import { contract as rules, settings, scales, pair, position } from '../../model.ts';
const parameters = { ...scales, given: { ...position, label: 'Condition at' } };
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const source = coordinateDraws(model);
  let joint: Chart;
  return (s) => {
    const raw = source(s),
      { L, sd, beta, sample } = pair(raw, s);
    const cut = s.given * s.sx,
      mu = beta * cut;
    const values = sequence(s.count, (i) => mu + raw[i * 3 + 1] * sd);
    const observed = moments(values);
    const range = 3.65 * s.sy;
    const hist = histogram(values, [-range, range], Math.min(124, Math.round((38 * s.sy) / sd)));
    return {
      title: 'Knowing X',
      metrics: [
        ['X fixed at', fmt(cut)],
        ['Mean of Y', fmt(mu)],
        ['Variance of Y', fmt(sd * sd)],
        ['Original variance', fmt(s.sy ** 2)],
      ],
      formula: 'Y | X = ' + fmt(cut) + '  ∼  N(' + fmt(mu) + ', ' + fmt(sd * sd) + ')',
      evidence:
        'Direct conditional draws · Mean ' +
        fmt(observed.mean) +
        ' · Variance ' +
        fmt(observed.variance),
      hint: 'Drag the gold slice',
      hit: (at) => handles(at, joint, [[cut, (x) => set('given', snap(position, x / s.sx))]]),
      draw(frame) {
        const [box, below] = panels(frame, 0.51, true);
        joint = chart(frame, box, {
          x: [-3.5 * s.sx, 3.5 * s.sx],
          y: [-range, range],
          title: 'Joint density',
          info: 'X = ' + fmt(cut),
          color: gold,
        });
        cloud(joint, sample.x, sample.y);
        contour(joint, L, 2);
        contour(joint, L, 1, mint + '9f');
        joint.line(joint.x0, beta * joint.x0, joint.x1, beta * joint.x1, purple, 1.5, true);
        joint.line(cut, joint.y0, cut, joint.y1, gold, 1.3);
        joint.line(cut, mu - sd, cut, mu + sd, gold, 5);
        joint.marker(cut, mu, gold, 5.5);
        joint.end();
        const d = chart(frame, below, {
          x: [-range, range],
          y: [0, Math.max(hist.peak, model.density(0) / sd) * 1.17],
          title: 'Conditional density of Y',
          info: 'SD ' + fmt(sd),
          color: gold,
        });
        hist.draw(d);
        d.curve((y) => model.density(y / s.sy) / s.sy, purple, 1.8, d.x0, d.x1, true);
        const pdf = (y: number) => model.density((y - mu) / sd) / sd;
        d.curve(pdf, gold);
        d.curve(pdf, gold, 0, mu - sd, mu + sd, false, gold + '44');
        d.line(mu, 0, mu, pdf(mu), gold, 1.4);
        d.marker(mu, pdf(mu));
        d.end();
      },
    };
  };
});
