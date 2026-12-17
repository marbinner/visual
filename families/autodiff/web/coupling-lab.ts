import type { StateOf } from '../../../runtime/api.ts';
import { slider, choice } from '../../../runtime/lab.ts';
import { compare } from './coupling-draw.ts';
import { coupling, entries, type Transform, type Snapshot } from './coupling.ts';
import { cycle, num, small } from './draw.ts';
import { button, lesson, stepper, type StateLab } from './ui.ts';

export function linked(kind: Transform) {
  const soft = kind === 'softmax';
  const name = soft ? 'Logit ' : 'Feature ';
  const input = soft ? 'z' : 'x',
    output = soft ? 'p' : 'y';
  const extra: Record<string, ReturnType<typeof slider>> = soft
    ? {}
    : { exponent: slider('Stability', 'ε', 4, 1, 6, 1, (n) => '1e−' + n) };
  const config = {
    layout: 'split',
    views: { '2d': 'Jacobian' },
    parameters: {
      first: slider(name + '0', input + '₀', 1, -4, 4, 0.1),
      second: slider(name + '1', input + '₁', 2, -4, 4, 0.1),
      third: slider(name + '2', input + '₂', -1, -4, 4, 0.1),
      ...extra,
    },
    storage: {
      target: slider(soft ? 'Target class' : 'Selected output', '', 0, 0, 2, 1),
      score: slider('Column', '', 1, 0, 2, 1),
      out: slider('Row', '', 0, 0, 2, 1),
      shift: choice('Common offset', [0, 1000], 0),
    },
  } as const;
  type State = StateOf<typeof config>;
  const create = lesson<typeof config>(({ set, model }, bar): StateLab<typeof config> => {
    const pass = coupling(model, kind);
    let s: Readonly<State>, p: Snapshot;
    const actions = {
      entry: (i: number, value: number) => {
        set('score', i);
        set(entries[i], value);
      },
      target: (i: number) => {
        set('target', i);
        set('out', i);
      },
      select: (i: number, j: number) => {
        set('score', j);
        set('out', i);
      },
    };
    const sample = (n: number) => actions.target(cycle(s.target + n, 3));
    const target = stepper(soft ? 'Target' : 'Selected output', sample);
    const focus = (n: number) => {
      const k = cycle(s.out * 3 + s.score + n, 9);
      actions.select(Math.floor(k / 3), k % 3);
    };
    const position = stepper('Jacobian entry', focus);
    const shift = button('Add 1000', () => set('shift', s.shift ? 0 : 1000));
    bar.append(
      target.group,
      position.group,
      shift,
      button('All equal', () => entries.forEach((k) => set(k, 1))),
    );
    if (!soft)
      bar.append(
        button(
          'Halve',
          () => entries.forEach((k) => set(k, Math.round(s[k] * 5) / 10)),
          'Scale the three inputs by ½ and round to a tenth',
        ),
      );
    return {
      shortcuts: [
        {
          label: '[ ]',
          description: 'Inspect Jacobian entries',
          bindings: { '[': (n) => focus(-n), ']': focus },
          repeat: true,
        },
        {
          label: 'n N',
          description: soft ? 'Change target class' : 'Choose output feature',
          bindings: { n: sample, N: (n) => sample(-n) },
          repeat: true,
        },
      ],
      inspect(state) {
        s = state;
        p = pass(s);
        target.show((soft ? 'Target ' : 'L = y') + s.target);
        position.show('J[' + s.out + ',' + s.score + ']');
        shift.textContent = s.shift ? 'Undo +1000' : 'Add 1000';
        const jj = s.out * 3 + s.score;
        const label = '∂' + output + s.out + '/∂' + input + s.score;
        const gradient = small(p.grad[s.score], 5);
        const normal = soft
          ? 'The target gradient is its probability minus one. The other gradients equal their probabilities. Subtracting this gradient raises the target score.'
          : p.variance < 1e-12
            ? 'Every centered input is zero. The added ε keeps the denominator positive. An individual perturbation can still have a large effect.'
            : 'The selected row gives the gradient of one normalized coordinate. A shared shift has no effect. Scaling all features together has little effect when the variance is large compared with ε.';
        return {
          title: soft ? 'One training example' : 'One token',
          rows: [
            ...((soft
              ? [
                  ['Target probability', small(p.output[s.target], 5)],
                  ['Cross-entropy', small(p.value, 5)],
                ]
              : [
                  ['Mean', num(p.mean, 5)],
                  ['Variance', num(p.variance, 5)],
                  ['Scale response', small(p.radial, 4)],
                ]) as [string, string][]),
            [label, small(p.jac[jj], 5)],
            ['∂L/∂' + input + s.score, gradient],
            ['Gradient sum', small(p.sum, 5)],
          ],
          formula: '∂L/∂' + input + '[' + s.score + '] ≈ ' + gradient,
          evidence: s.shift
            ? 'Adding the same 1000 to all three entries leaves the outputs and gradients unchanged. The blue bars still edit the unshifted values. ' +
              (soft
                ? 'The exponential uses scores relative to the maximum.'
                : 'Centering removes the entire common offset.')
            : normal,
          hint:
            'Drag blue bars · Click an output or Jacobian cell · n change ' +
            (soft ? 'target' : 'feature'),
          summary: ['Inputs', 'Outputs', 'Gradient', 'Jacobian by row']
            .map(
              (label, k) =>
                label + ' ' + [p.input, p.output, p.grad, p.jac][k].map((v) => small(v, 4)).join(', '),
            )
            .join('. '),
        };
      },
      draw: (d) => compare(d, soft, s, p, actions),
    };
  });
  return { config, create };
}
