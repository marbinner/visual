import { rotate, multiply, unit, type Matrix } from '../../../../../rendering/linear.ts';
import { lab, choice } from '../../../../../runtime/lab.ts';
import { compare, blend, timeline, matrix } from '../../map.ts';
import { contract as model, covariance, draws, settings, axes } from '../../model.ts';
const parameters = {
  method: choice('Whitening', ['pca', 'zca', 'triangular'], 'pca', ['PCA', 'ZCA', 'Cholesky']),
  ...covariance,
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  model,
  ({ model }) => {
    const base = draws(model);
    return (s) => {
      const { L, large, small, theta } = axes(model, s);
      const diagonal: Matrix = [1 / Math.sqrt(large), 0, 0, 1 / Math.sqrt(small)];
      const pca = multiply(diagonal, rotate(-theta));
      const inverse: Matrix = [1 / L[0], 0, -L[2] / (L[0] * L[3]), 1 / L[3]];
      const W = s.method === 'pca' ? pca : s.method === 'zca' ? multiply(rotate(theta), pca) : inverse;
      const t = s.step / 100;
      const A = multiply(blend(unit, W, t), L);
      return compare(
        base(s),
        s.points,
        L,
        A,
        ['Correlated input', t === 1 ? 'White coordinates' : 'Approaching identity'],
        matrix('Target W', W, t),
      );
    };
  },
);
