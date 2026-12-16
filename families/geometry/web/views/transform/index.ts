import { unit, type Matrix } from '../../../../../rendering/linear.ts';
import { lab, slider } from '../../../../../runtime/lab.ts';
import { compare, blend, timeline, matrix } from '../../map.ts';
import { contract as model, draws, settings } from '../../model.ts';

const entry = (label: string, def: number) => slider(label, '', def, -2, 2, 0.05);
const parameters = {
  a: entry('A₁₁', 1.4),
  b: entry('A₁₂', -0.5),
  c: entry('A₂₁', 0.3),
  d: entry('A₂₂', 0.8),
  mx: entry('Shift X', 0.7),
  my: entry('Shift Y', -0.3),
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  model,
  ({ model }) => {
    const base = draws(model);
    return (s) => {
      const t = s.step / 100;
      const target: Matrix = [s.a, s.b, s.c, s.d];
      const A = blend(unit, target, t);
      return compare(
        base(s),
        s.points,
        unit,
        A,
        ['Standard Gaussian', 'Transformed cloud'],
        matrix('A(t)', A, t),
        [s.mx * t, s.my * t],
      );
    };
  },
);
