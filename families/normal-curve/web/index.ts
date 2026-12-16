import { lab, snap } from '../../../runtime/lab.ts';
import { curves, contract as modelContract, settings, shape } from './curve.ts';
const parameters = { ...shape };
export const { config, contract, create } = lab(
  { ...settings, parameters },
  modelContract,
  ({ model, set }) => {
    const plot = curves(model);
    return (s) =>
      plot(s, {
        kind: 'shape',
        a: s.mu - s.sigma,
        b: s.mu + s.sigma,
        move: (v) => set('mu', snap(shape.mu, v)),
        other: (v) => set('sigma', snap(shape.sigma, v - s.mu)),
      });
  },
);
