import { chart, panels, fmt, mint, purple, gold, type Chart } from '../../../../../rendering/chart.ts';
import { choice, lab, slider, snap, handles } from '../../../../../runtime/lab.ts';
import { floats, memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings, timeline, width } from '../../model.ts';

const acts = ['relu', 'sign', 'square', 'absolute', 'linear'] as const;
const parameters = {
  activation: choice('Activation', acts, 'relu', ['ReLU', 'Sign', 'Square', 'Absolute', 'Linear']),
  initial: slider('Starting correlation', 'c₀', -0.55, -1, 1, 0.01),
  bias: slider('Bias variance share', 'b', 0, 0, 0.95, 0.01),
  width,
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  rules,
  ({ model, set }) => {
    const evaluate = memo((seed: number, n: number, kind: number, start: number, b: number) => {
      const map = (c: number) => b + (1 - b) * model.kernel(kind, c);
      const empirical = floats(model, model.correlation(seed, n, kind, start, b), 65);
      const limit = new Float64Array(65);
      limit[0] = start;
      for (let i = 0; i < 64; i++) limit[i + 1] = map(limit[i]);
      return { empirical, map, limit };
    });
    let phase: Chart;
    return (s) => {
      const { step: l, width: n, activation, initial, bias, seed } = s;
      const { empirical, map, limit } = evaluate(seed, n, acts.indexOf(activation), initial, bias);
      const c = limit[l];
      return {
        title: 'Layer ' + l,
        metrics: [
          ['Limit correlation', fmt(c, 5)],
          ['Finite width', fmt(empirical[l], 5)],
          ['Next correlation', fmt(map(c), 5)],
          ['Map at zero', fmt(map(0), 4)],
        ],
        formula: 'cₗ = ' + fmt(c, 4) + '   ·   1 − cₗ = ' + fmt(Math.max(0, 1 - c), 5),
        evidence:
          'At width ' +
          n +
          ' the correlation differs from its limiting value by ' +
          fmt(empirical[l] - c, 5),
        hint: 'Drag the initial value',
        hit: (at) => handles(at, phase, [[initial, (x) => set('initial', snap(parameters.initial, x))]]),
        draw(frame) {
          const [a, b] = panels(frame, 0.51, true);
          phase = chart(frame, a, {
            title: 'Next vs current correlation',
            info: 'b = ' + bias,
            x: [-1.08, 1.08],
            y: [-1.12, 1.12],
            equal: true,
          });
          phase.line(-1, -1, 1, 1, purple, 1.5, true);
          phase.curve((x) => map(x), mint, 2.5, -1, 1);
          phase.run(
            2 * l + 1,
            (i) => [limit[Math.floor(i / 2)], limit[Math.ceil(i / 2)]],
            gold + 'd8',
            1.6,
          );
          phase.line(initial, -1.05, initial, initial, gold, 1.4, true);
          phase.marker(initial, initial, gold);
          phase.marker(c, c, mint);
          phase.end();
          const d = chart(frame, b, {
            title: 'Correlation by depth',
            info: 'n = ' + n,
            x: [-1, 65],
            y: [-1.08, 1.08],
          });
          d.run(65, (i) => [i, limit[i]], mint, 2.5);
          d.run(l + 1, (i) => [i, empirical[i]], gold, 1.8);
          d.line(l, -1, l, 1, purple, 1.3, true);
          d.marker(l, c, mint);
          d.marker(l, empirical[l]);
          d.end();
        },
      };
    };
  },
);
