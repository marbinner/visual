import { lab, snap, slider } from '../../../../../runtime/lab.ts';
import { curves, contract as modelContract, settings } from '../../curve.ts';
const parameters = { cutoff: slider('Threshold', 'z', 2, 0, 10, 0.05) };
export const { config, contract, create } = lab(
  { ...settings, parameters },
  modelContract,
  ({ model, set }) => {
    const plot = curves(model);
    return (s) =>
      plot(
        { ...s, mu: 0, sigma: 1 },
        {
          kind: 'tail',
          a: s.cutoff,
          b: Infinity,
          move: (v) => set('cutoff', snap(parameters.cutoff, v)),
        },
      );
  },
);
