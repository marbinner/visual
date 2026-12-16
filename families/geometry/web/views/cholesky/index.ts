import { unit, type Matrix } from '../../../../../rendering/linear.ts';
import { lab } from '../../../../../runtime/lab.ts';
import { compare, blend, timeline, matrix } from '../../map.ts';
import { contract as model, covariance, draws, settings, axes } from '../../model.ts';
export const { config, contract, create } = lab(
  { ...settings, parameters: covariance, timeline },
  model,
  ({ model }) => {
    const base = draws(model);
    return (s) => {
      const { L } = axes(model, s);
      const t = s.step / 100;
      const scaled: Matrix = [L[0], 0, 0, 1];
      const A = t <= 0.5 ? blend(unit, scaled, t * 2) : blend(scaled, L, t * 2 - 1);
      return compare(
        base(s),
        s.points,
        unit,
        A,
        ['Independent draws', t <= 0.5 ? 'Scale the first axis' : 'Set the second row'],
        matrix('Target L', L, t),
      );
    };
  },
);
