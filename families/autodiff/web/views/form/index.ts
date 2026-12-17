import type { StateOf } from '../../../../../runtime/api.ts';
import { choice, slider } from '../../../../../runtime/lab.ts';
import { coordinates } from '../../basis-controls.ts';
import { showBasis, pairName } from '../../basis-draw.ts';
import { inBasis, type Basis } from '../../basis.ts';
import { small, cycle, type Point } from '../../draw.ts';
import { button, lesson, choiceBar, stepper, practice, type StateLab } from '../../ui.ts';
export { contract } from '../../model.ts';

export const config = {
  layout: 'split',
  views: { '2d': 'Bilinear form' },
  parameters: {
    form: choice('Measurement', ['dot', 'area', 'product', 'hessian'], 'dot', [
      'Dot product',
      'Signed area',
      'Outer product',
      'Hessian',
    ]),
    ...coordinates(2, 1, 0.5, 1.5),
    ux: slider('Pink x', 'u₁', 1.5, -2, 2, 0.25),
    uy: slider('Pink y', 'u₂', -0.5, -2, 2, 0.25),
  },
  storage: {
    tile: slider('Coefficient', '', 1, 0, 3, 1),
    table: choice('Read', ['matrix', 'terms'], 'matrix'),
    point: choice('Vector', ['u', 'v'], 'v'),
  },
} as const;
type State = StateOf<typeof config>;
const readings = {
  dot: 'M starts as the identity. On a skewed grid you need the pairwise dot products of the basis arrows. Try Terms and add the four numbers.',
  area: 'The shaded parallelogram has area |L|. Swapping the vectors reverses the sign. A grid square now covers area s.',
  product:
    'An outer product of two measurements. One reads u₁ + u₂. The other reads v₁ − v₂. Multiply their readings. The coefficient matrix has rank one in either basis.',
  hessian:
    'The matrix of second derivatives of F(x,y) = x² + xy − y²/2. The contraction measures how the directional slope along u changes as the point moves along v.',
};
export const create = lesson<typeof config>(({ model, set }, bar): StateLab<typeof config> => {
  const evaluate = inBasis(model, true);
  let p: Basis, s: Readonly<State>;
  const move = ([x, y]: Point, which: State['point']) => {
    set('point', which);
    set(which === 'u' ? 'ux' : 'vx', x);
    set(which === 'u' ? 'uy' : 'vy', y);
  };
  const pick = (i: number) => set('tile', i);
  const cycleTerm = (n: number) => pick(cycle(s.tile + n, 4));
  const entries = stepper('Term', cycleTerm);
  const table = choiceBar(
    'Show entries',
    [
      ['matrix', 'Matrices'],
      ['terms', 'Terms'],
    ] as const,
    (v) => set('table', v),
  );
  const other = () => set('point', s.point === 'v' ? 'u' : 'v');
  const toggle = () => set('table', s.table === 'matrix' ? 'terms' : 'matrix');
  const drag = button('Move v', other, 'Switch the vector that follows a click');
  const swap = () => {
    const { ux, uy, vx, vy } = s;
    move([ux, uy], 'v');
    move([vx, vy], 'u');
  };
  bar.append(table.box, entries.group, drag, button('Swap u and v', swap), practice('bilinear'));
  return {
    shortcuts: [
      {
        label: '[ ]',
        description: 'Previous or next coefficient',
        bindings: { '[': (n) => cycleTerm(-n), ']': cycleTerm },
        repeat: true,
      },
      { label: 'n', description: 'Move the other vector', bindings: { n: other } },
      { label: 'b', description: 'Switch coefficients and terms', bindings: { b: toggle } },
    ],
    inspect(state) {
      s = state;
      p = evaluate(s);
      const q = p.changed;
      const coord = '[' + (s.tile >> 1) + ',' + (s.tile % 2) + ']';
      entries.show(coord);
      table.show(s.table);
      drag.textContent = 'Move ' + s.point;
      return {
        title: 'Two vector inputs',
        rows: [
          ['Same L', small(p.value, 4)],
          ['M′' + coord, small(q.matrix[s.tile], 4)],
          ['New term', small(q.terms[s.tile], 4)],
          ['∂L/∂u′', pairName(q.du)],
          ['∂L/∂v′', pairName(q.dv)],
        ],
        formula: 'L = ' + small(p.value, 4) + ' in both bases',
        evidence: readings[s.form],
        summary: [p.base, q]
          .map(
            (item, i) =>
              (i ? 'Transformed' : 'Standard') +
              ' u ' +
              pairName(item.u) +
              ', v ' +
              pairName(item.v) +
              '. Matrix ' +
              item.matrix.map((v) => small(v, 3)).join(', ') +
              '. Terms ' +
              item.terms.map((v) => small(v, 3)).join(', '),
          )
          .join('. '),
        hint: 'Drag u or v · Click a cell · b show terms · n change vector',
      };
    },
    draw: (d) => showBasis(d, p, { ...s, area: s.form === 'area' }, { move, pick }),
  };
});
