export { contract } from '../../model.ts';
import { operation, ledger } from '../../arithmetic.ts';
import { decimal, show, abs, sub, div, add, err, relative, finite, mul, q, ratio } from '../../exact.ts';
import { dtype } from '../../formats.ts';
import {
  base,
  lesson,
  edit,
  button,
  mint,
  blue,
  white,
  dim,
  gold,
  rose,
  guide,
  edge,
  decimalField,
  links,
} from '../../ui.ts';
export const config = {
  ...base,
  parameters: { dtype: dtype('fp16') },
  storage: {
    op: { options: ['sub'], value: 'sub' },
    left: decimalField('1.0003'),
    right: decimalField('1.0001'),
  },
} as const;
export const create = lesson(config, (ctx, bar) => {
  const a = edit('A', (t) => ctx.set('left', t)),
    b = edit('B', (t) => ctx.set('right', t));
  const preset = (x: string, y: string) => {
    ctx.set('left', x);
    ctx.set('right', y);
  };
  bar.append(
    a.line,
    b.line,
    button('Nearly equal', () => preset('1.0003', '1.0001')),
    button('Straddle a step', () => preset('1.0005', '1.0004')),
    button('Exact pair', () => preset('1.5', '1.25')),
    links(ctx, { 'float-arithmetic': 'Arithmetic stages' }),
  );
  return {
    shortcuts: [guide('Edit A', () => a.input.select())],
    inspect(s, f) {
      a.show(s.left);
      b.show(s.right);
      const x = decimal(s.left),
        y = decimal(s.right);
      const { first, second, exact, before, result } = operation(f, 'sub', x, y);
      const A = first.x,
        B = second.x;
      const condition = div(add(abs(x), abs(y)), abs(exact));
      const values = [x, y, A, B].filter(finite);
      const cmp = (a: typeof x, b: typeof x) => (sub(a, b).neg ? -1 : sub(a, b).n ? 1 : 0);
      const [lo, ...rest] = values.sort(cmp),
        hi = rest.at(-1)!;
      const size = sub(hi, lo);
      const total = relative(exact, result.x);
      const note = !finite(result.x)
        ? 'An input or difference overflowed. Try a wider range.'
        : !exact.n
          ? 'The target is zero, so a relative error has no denominator.'
          : !before.n
            ? 'The stored inputs coincide. Subtracting them gives exactly zero. The entire error came from rounding the operands.'
            : !sub(result.x, before).n
              ? 'Subtraction itself was exact. A small input error can be large compared with the difference.'
              : 'The input errors and the rounding of the difference both contribute.';
      return {
        title: 'Cancellation · ' + f.name,
        formula: 'A − B → ' + show(result.x, 9, true),
        hint: 'Edit both operands · [ ] compare formats',
        rows: [
          ['Error in A', err(x, A)],
          ['Error in B', err(y, B)],
          ['Subtraction error', err(before, result.x)],
          ['Relative error', total],
          ['Condition κ', exact.n ? show(condition, 6, true) : '—'],
        ],
        evidence:
          note +
          ' Both rulers share the same linear scale. κ measures sensitivity, not the observed error.',
        extra: ledger([
          ['Exact difference', exact],
          ['Difference of stored inputs', before],
          ['Stored result', result.x],
        ]),
        draw(d) {
          const { w, h } = d,
            px = (n: typeof x) => w * (0.18 + (size.n ? ratio(div(sub(n, lo), size)) : 0.5) * 0.64);
          d.title('Difference on one scale', f.name);
          const mark = (a: typeof x, b: typeof x, y: number, ink: string, label: string) => {
            d.text(label, w / 2, y - h * 0.117, dim, 13, w * 0.6, 'center', 'bold');
            d.line(w * 0.09, y, w * 0.91, y, edge, 1.8);
            if (finite(a) && finite(b)) {
              const u = px(a),
                v = px(b);
              d.line(u, y, v, y, ink, 4);
              for (const [i, r] of [u, v].entries()) {
                d.dot(r, y, i ? 4 : 7, i ? blue : gold);
                d.text(
                  (i ? 'B  ' : 'A  ') + show(i ? b : a, 13, true),
                  r,
                  y + (i ? 24 : -24),
                  i ? blue : gold,
                  13,
                  w * 0.35,
                  'center',
                  'mono',
                );
              }
            }
            d.text(
              'Δ = ' + show(sub(a, b), 12, true),
              w / 2,
              y + h * 0.123,
              ink,
              16,
              w * 0.75,
              'center',
              'mono',
            );
          };
          for (const [u, v] of [
            [x, A],
            [y, B],
          ])
            if (finite(v)) d.line(px(u), h * 0.283, px(v), h * 0.67, edge);
          mark(x, y, h * 0.283, mint, 'Before storage');
          mark(A, B, h * 0.67, rose, 'After storage');
          const text =
            finite(result.x) && exact.n
              ? show(mul(q(100n), div(result.x, exact)), 5, true) + '% of the intended difference'
              : 'Relative comparison undefined';
          d.text(text, w / 2, h * 0.922, white, 15, w - 26, 'center', 'bold');
        },
      };
    },
  };
});
