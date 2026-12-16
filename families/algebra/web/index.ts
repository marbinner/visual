import { fmt, panels, type Chart } from '../../../rendering/chart.ts';
import { handles, lab, slider, snap } from '../../../runtime/lab.ts';
import { contract as model, settings, pair, sample, distribution, extent } from './model.ts';

const parameters = {
  a: { ...pair.a, value: 0.5 },
  sx: pair.sx,
  scale: slider('Multiplier', 'c', -1.4, -3, 3, 0.05),
  shift: slider('Offset', 'd', 1, -4, 4, 0.05),
  probe: slider('Marked z', 'z', 1, -3, 3, 0.05),
};
export const { config, contract, create } = lab({ ...settings, parameters }, model, ({ model, set }) => {
  let top: Chart, bottom: Chart;
  return (s) => {
    const { a, sx, scale, shift, probe, points } = s;
    const law = sample(model, { ...s, b: shift, sy: 1 }, 'affine', scale);
    const { mean, sd } = law;
    const z = a + sx * probe,
      y = scale * z + shift;
    const domain = extent([a, sx], [mean, Math.max(0.5, sd)]);
    const mark = (v: number) => set('probe', snap(parameters.probe, (v - a) / sx));
    return {
      title: 'Transformed law',
      metrics: [
        ['Mean', fmt(mean)],
        ['Variance', fmt(sd * sd)],
        ['Marked x', fmt(z)],
        ['Marked y', fmt(y)],
      ],
      formula:
        'E[Y] = ' + fmt(mean) + '   ·   SD(Y) = |' + fmt(scale) + '| × ' + fmt(sx) + ' = ' + fmt(sd),
      evidence: law.report,
      hint: 'Drag the marked observation',
      hit: (at) =>
        handles(at, top, [[z, mark]]) ??
        (scale === 0 ? undefined : handles(at, bottom, [[y, (v) => mark((v - shift) / scale)]])),
      draw(frame) {
        const [one, two] = panels(frame, 0.5);
        top = distribution(
          frame,
          one,
          'Input X',
          points,
          { mean: a, sd: sx, density: law.f, values: law.column(0) },
          domain,
          z,
        );
        bottom = distribution(frame, two, 'Output cX + d', points, law, domain, y);
      },
    };
  };
});
