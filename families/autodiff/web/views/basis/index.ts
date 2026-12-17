import { coordinates } from '../../basis-controls.ts';
import { showBasis, pairName } from '../../basis-draw.ts';
import { inBasis, type Basis } from '../../basis.ts';
import { limit, small, type Point } from '../../draw.ts';
import { lesson, button, practice, type StateLab } from '../../ui.ts';
export { contract } from '../../model.ts';

export const config = {
  layout: 'split',
  views: { '2d': 'Coordinates' },
  parameters: coordinates(1.5, 0.5, 2, 1),
} as const;
export const create = lesson<typeof config>(({ model, set }, bar): StateLab<typeof config> => {
  const evaluate = inBasis(model, false);
  let p: Basis;
  const move = ([x, y]: Point) => {
    set('vx', x);
    set('vy', y);
  };
  const along = (n: number) => {
    const [x, y] = p.base.v;
    // The direction (2,−1) stays on an isocontour of α = (1,2).
    const a = limit(n * 0.25, Math.max((-2 - x) * 0.5, y - 2), Math.min((2 - x) * 0.5, y + 2));
    const b = Math.trunc(4 * a) / 4;
    move([Math.round(4 * (x + 2 * b)) / 4, Math.round(4 * (y - b)) / 4]);
  };
  const left = button('←', () => along(-1), 'Move left along the level line');
  const right = button('→', () => along(1), 'Move right along the level line');
  const basis = (a: number, b: number) => {
    set('stretch', a);
    set('shear', b);
  };
  bar.append(
    button('Ordinary axes', () => basis(1, 0)),
    button('Skew grid', () => basis(2, 1)),
    left,
    right,
    practice('dot'),
  );
  return {
    shortcuts: [
      {
        label: '[ ]',
        description: 'Slide along a constant reading',
        bindings: { '[': (n) => along(-n), ']': along },
        repeat: true,
      },
    ],
    inspect(s) {
      p = evaluate(s);
      const q = p.changed,
        level = small(p.value, 4);
      left.disabled = s.vx < -1.5 || s.vy > 1.75;
      right.disabled = s.vx > 1.5 || s.vy < -1.75;
      return {
        title: 'One linear measurement',
        rows: [
          ['Gold v', pairName(p.base.v)],
          ['New v′', pairName(q.v)],
          ['Rule α', pairName(p.base.dv)],
          ['New α′', pairName(q.dv)],
          ['Reading', level],
        ],
        formula: 'α(v) = α′(v′) = ' + level,
        evidence:
          'Blue and mint show the basis vectors. Purple lines join points with equal readings. Each new coefficient is the reading on one new basis vector. The gold arrow and its level are the same on both plots.',
        hint: 'Drag the gold arrow · [ ] slide along purple · Change the grid',
        summary:
          'Each reading adds the two products. Standard ' +
          p.base.terms.join(', ') +
          '. New ' +
          q.terms.map((x) => small(x, 5)).join(', '),
      };
    },
    draw: (d) =>
      showBasis(d, p, { table: 'matrix', point: 'v', area: false, tile: 0 }, { move, pick: () => {} }),
  };
});
