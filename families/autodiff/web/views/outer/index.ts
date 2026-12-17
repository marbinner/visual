import { slider, choice } from '../../../../../runtime/lab.ts';
import {
  tile,
  centered,
  mid,
  mint,
  blue,
  purple,
  white,
  gold,
  dim,
  edge,
  rect,
  cycle,
  factor,
  num,
  type Board,
  type Bounds,
} from '../../draw.ts';
import { contributions, pairs, type Decomposition } from '../../outer.ts';
import { lesson, choiceBar, stepper, practice } from '../../ui.ts';
export { contract } from '../../model.ts';
export const config = {
  layout: 'split',
  views: { '2d': 'Gradient decomposition' },
  parameters: {
    pair: choice('Two examples', pairs, 'independent', [
      'Independent',
      'Identical',
      'Opposed',
      'Parallel scores',
    ]),
    strength: slider('Second multiplier', 'α', 1, -2, 2, 1),
  },
  storage: { entry: slider('Weight', '', 0, 0, 5, 1) },
} as const;

function block(
  d: Board,
  b: Bounds,
  g: Decomposition,
  p: number,
  idx: number,
  choose: (id: number) => void,
) {
  const [cx, cy] = mid(b);
  const color = [blue, purple, mint][p];
  const compact = b.h < 200 || b.w < 175;
  const m = p === 2;
  const width = Math.min(61, b.w / (m ? 2.2 : 3.2), (b.h - (compact ? 36 : 52)) / (m ? 3 : 4));
  const x = cx + (m ? 0 : width / 2),
    y = cy + (m ? 0 : width / 2);
  const tx = (j: number) => x + (j - 0.5) * width,
    ty = (i: number) => y + (i - 1) * width;
  const size = compact ? 12 : 15;
  const above = cy - (m ? 1.5 : 2) * width;
  d.text(
    m ? '∇W' : 'Example ' + p,
    cx,
    above - (compact ? 10 : 16),
    color,
    size,
    b.w - 6,
    'center',
    'bold',
  );
  if (!m) {
    const titleY = ty(-1);
    for (let j = 0; j < 2; j++)
      tile(d, centered(tx(j), titleY, width, width), {
        label: num(g.u[p][j]),
        group: true,
        color,
        active: j === idx % 2,
        tap: () => choose(Math.floor(idx / 2) * 2 + j),
      });
    for (let i = 0; i < 3; i++)
      tile(d, centered(tx(-1), ty(i), width, width), {
        label: num(g.x[p][i]),
        group: true,
        color,
        active: i === Math.floor(idx / 2),
        tap: () => choose(i * 2 + (idx % 2)),
      });
    d.text('×', tx(-1), titleY, dim, 15);
  }
  for (let i = 0; i < 6; i++) {
    tile(d, centered(tx(i % 2), ty(Math.floor(i / 2)), width, width), {
      label: num(g.parts[p][i]),
      active: i === idx,
      color: m ? mint : gold,
      tap: () => choose(i),
    });
  }
  d.text(
    'rank ' + g.ranks[p],
    cx,
    ty(1) + width * 1.5 + (compact ? 10 : 16),
    dim,
    compact ? 10 : 13,
    b.w,
    'center',
    'mono',
  );
}

export const create = lesson<typeof config>(({ model, set }, bar) => {
  const compute = contributions(model);
  let result: Decomposition, active: number, eq: string;
  const choose = (id: number) => set('entry', id);
  const move = (n: number) => choose(cycle(active + n, 6));
  const picker = stepper('Weight', move);
  const controls = choiceBar(
    'Second multiplier',
    [
      ['-1', 'Subtract'],
      ['0', 'First only'],
      ['1', 'Add'],
    ] as const,
    (key) => set('strength', Number(key)),
  );
  bar.append(controls.box, picker.group, practice('outer'));
  return {
    shortcuts: [
      {
        label: '[ ]',
        description: 'Previous or next weight',
        bindings: { '[': (n) => move(-n), ']': move },
        repeat: true,
      },
    ],
    inspect(s) {
      result = compute(s.pair, s.strength);
      active = s.entry;
      const { x, u, parts, ranks, dot } = result;
      const a = Math.floor(active / 2),
        b = active % 2;
      const weight = '∇W[' + a + ',' + b + ']';
      const expr = (p: number) => factor(x[p][a]) + ' × ' + factor(u[p][b]);
      eq = expr(0) + ' + ' + expr(1) + ' = ' + num(parts[2][active]);
      picker.show(weight);
      controls.show(String(s.strength) as '0' | '1' | '-1');
      const evidence =
        ranks[2] === 0
          ? 'Opposite contributions cancel entry by entry. The loss can have a zero gradient even when each example sends a nonzero one.'
          : ranks[2] === 1
            ? 'The sum still has a single independent column direction. Either only one example contributes or the examples share a factor.'
            : 'The two example contributions supply independent directions. The sum has rank two although each term has rank one.';
      return {
        title: 'One gradient per example',
        rows: [
          ['First rank', String(ranks[0])],
          ['Second rank', String(ranks[1])],
          ['Sum rank', String(ranks[2])],
          ['Inner product', num(dot)],
          [weight, num(parts[2][active])],
        ],
        formula: weight + ' = ' + num(parts[2][active]),
        evidence,
        summary: weight + ' = ' + eq + '. Matrices ' + parts.map((xs) => xs.join(', ')).join(' and '),
        hint: 'Click a cell · Left column is x · Top row is the incoming gradient',
      };
    },
    draw(d) {
      const { w, h } = d;
      const stack = w < 500;
      d.title('Two outer products', 'rank(∇W) = ' + result.ranks[2]);
      const split = h - (stack ? 44 : 63);
      if (stack) {
        const top = (split - 29) * 0.535;
        block(d, rect(6, 29, w / 2 - 14, top), result, 0, active, choose);
        block(d, rect(w / 2 + 8, 29, w / 2 - 14, top), result, 1, active, choose);
        block(d, rect(0, 29 + top, w, split - 29 - top), result, 2, active, choose);
        d.text('+', w / 2, 29 + top / 2, white, 16);
        d.text('=', w * 0.2, split - top * 0.42, white, 16);
      } else {
        for (let p = 0; p < 3; p++) {
          block(d, rect((w / 3) * p + 13, 35, w / 3 - 26, split - 41), result, p, active, choose);
          if (p > 0) d.text(p === 1 ? '+' : '=', (p * w) / 3, (35 + split) / 2, white, 22);
        }
      }
      d.line(0, split, w, split, edge);
      d.text(eq, w / 2, (split + h) / 2, gold, stack ? 13 : 17, w - 18, 'center', 'mono');
    },
  };
});
