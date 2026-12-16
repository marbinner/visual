import { lab, snap, slider } from '../../../../../runtime/lab.ts';
import { curves, contract as modelContract, settings, shape } from '../../curve.ts';
const parameters = {
  ...shape,
  left: slider('Endpoint A', 'a', -1, -8, 8, 0.05),
  right: slider('Endpoint B', 'b', 1, -8, 8, 0.05),
};
export const { config, contract, create } = lab(
  { ...settings, parameters },
  modelContract,
  ({ model, set }) => {
    const plot = curves(model);
    return (s) =>
      plot(s, {
        kind: 'range',
        a: s.left,
        b: s.right,
        move: (v) => set('left', snap(parameters.left, v)),
        other: (v) => set('right', snap(parameters.right, v)),
      });
  },
);
