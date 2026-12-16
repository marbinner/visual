import { lab, snap, slider } from '../../../../../runtime/lab.ts';
import { curves, contract as modelContract, settings, shape } from '../../curve.ts';
const parameters = { ...shape, cutoff: slider('Value', 'x', 3, -7, 7, 0.05) };
export const { config, contract, create } = lab(
  { ...settings, parameters },
  modelContract,
  ({ model, set }) => {
    const plot = curves(model);
    return (s) =>
      plot(s, {
        kind: 'score',
        a: -Infinity,
        b: s.cutoff,
        move: (v) => set('cutoff', snap(parameters.cutoff, v)),
      });
  },
);
