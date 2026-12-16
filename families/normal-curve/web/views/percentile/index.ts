import { lab, snap, slider } from '../../../../../runtime/lab.ts';
import { curves, contract as modelContract, settings, shape } from '../../curve.ts';
const parameters = {
  ...shape,
  prob: slider('Percentile', 'p', 95, 0.1, 99.9, 0.1, (p) => p.toFixed(1) + '%'),
};
export const { config, contract, create } = lab(
  { ...settings, parameters },
  modelContract,
  ({ model, set }) => {
    const plot = curves(model);
    return (s) =>
      plot(s, {
        kind: 'quantile',
        a: -Infinity,
        b: s.mu + s.sigma * model.inverse(s.prob / 100),
        move: (v) => set('prob', snap(parameters.prob, 100 * model.cumulative((v - s.mu) / s.sigma))),
      });
  },
);
