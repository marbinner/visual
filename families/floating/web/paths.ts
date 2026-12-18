import { fused, order, ledger } from './arithmetic.ts';
import { decimal, show, err, type Q, finite } from './exact.ts';
import { dtype } from './formats.ts';
import {
  base,
  lesson,
  edit,
  button,
  box,
  mint,
  blue,
  white,
  dim,
  gold,
  rose,
  guide,
  edge,
  decimalField,
} from './ui.ts';
export const config = {
  ...base,
  parameters: { dtype: dtype() },
  storage: { left: decimalField('1.125'), right: decimalField('0.875'), third: decimalField('-1') },
} as const;
export function comparison(fma: boolean) {
  return lesson(config, (ctx, bar) => {
    const fields = (['left', 'right', 'third'] as const).map((k, i) =>
      edit(['A', 'B', 'C'][i], (s) => ctx.set(k, s)),
    );
    const preset = (a: string, b: string, c: string) => {
      ctx.set('left', a);
      ctx.set('right', b);
      ctx.set('third', c);
    };
    bar.append(
      ...fields.map((e) => e.line),
      ...(fma
        ? [
            button('Close product', () => preset('1.125', '0.875', '-1')),
            button('Large product', () => preset('256', '256', '-512')),
          ]
        : [
            button('Lose a term', () => preset('4096', '-4096', '1')),
            button('Reorder', () => preset('1', '4096', '-4096')),
          ]),
    );
    return {
      shortcuts: [guide('Edit A', () => fields[0].input.select())],
      inspect(s, f) {
        const [a, b, c] = [s.left, s.right, s.third].map((v, i) => {
          fields[i].show(v);
          return decimal(v);
        });
        const r = fma ? fused(f, a, b, c) : order(f, a, b, c);
        const { A, B, C, ideal } = r;
        const via = 'p' in r ? [r.p, r.product] : [r.first, r.last];
        const ends = 'p' in r ? [r.split, r.once] : [r.left, r.right];
        const labels = fma ? ['Separate', 'Fused'] : ['Left first', 'Right first'];
        const ops = fma ? ['A × B rounded', 'A × B retained'] : ['A + B rounded', 'B + C rounded'];
        const next = fma ? ['Add C', 'Add C'] : ['Add C', 'Add A'];
        const value = (x: Q) => show(x, 17, true);
        const diff = err(ends[0], ends[1]);
        const msg = fma
          ? 'Separate rounds the product before adding C. Fused keeps the exact product through the addition. Both use the same stored inputs.'
          : 'Each branch rounds its first sum. Only that rounded value reaches the next addition. Both branches use the same stored inputs.';
        return {
          title:
            f.name +
            ' · ' +
            (diff === '0' ? 'same result' : diff === '—' ? 'range limit' : 'paths differ'),
          formula: 'Target ' + value(ideal),
          hint: 'Edit the inputs · , . formats · i edit A',
          rows: [
            ['Target', value(ideal)],
            [labels[0], value(ends[0])],
            [labels[1], value(ends[1])],
            ['First error', err(ideal, ends[0])],
            ['Second error', err(ideal, ends[1])],
          ],
          evidence:
            msg +
            ' Errors compare with the original decimal calculation. Small formats through FP8 saturate.',
          extra: ledger([
            ['Stored A', A],
            ['Stored B', B],
            ['Stored C', C],
            [ops[0], via[0]],
            [ops[1], via[1]],
            [labels[0], ends[0]],
            [labels[1], ends[1]],
            ['Target', ideal],
          ]),
          draw(d) {
            const { w, h } = d,
              narrow = w < 610;
            d.title('Stored inputs', f.name);
            for (const [i, x] of [A, B, C].entries()) {
              const cx = (w * (i + 0.5)) / 3;
              d.text(
                'ABC'[i] + ' = ' + show(x, 9, true),
                cx,
                h * 0.165,
                blue,
                narrow ? 12 : 16,
                w * 0.31,
                'center',
                'mono',
              );
            }
            d.line(0, h * 0.24, w, h * 0.24);
            d.line(w * 0.5, h * 0.285, w * 0.5, h * 0.91);
            for (const [i, ink] of [gold, mint].entries()) {
              const cx = w * (i ? 0.75 : 0.25),
                width = Math.min(w * 0.44, 358);
              d.text(labels[i], cx, h * 0.316, ink, narrow ? 15 : 18, width, 'center', 'bold');
              d.box(box(cx - width / 2, h * 0.392, width, h * 0.178), ink + '11', edge);
              d.text(ops[i], cx, h * 0.435, dim, 12, width - 8);
              d.text(
                value(via[i]),
                cx,
                h * 0.514,
                white,
                narrow ? 14 : 17,
                width - 12,
                'center',
                'mono',
              );
              d.arrow([cx, h * 0.59], [cx, h * 0.724], ink);
              d.text(next[i] + ' & round', cx + 10, h * 0.651, dim, 12, w * 0.2, 'left');
              d.text(value(ends[i]), cx, h * 0.809, ink, narrow ? 16 : 22, width, 'center', 'mono');
              const ok = finite(ends[i]) && err(ideal, ends[i]) === '0';
              d.text(
                ok ? 'Exact result' : 'Error  ' + err(ideal, ends[i]),
                cx,
                h * 0.924,
                ok ? mint : rose,
                14,
                width,
                'center',
                'mono',
              );
            }
          },
        };
      },
    };
  });
}
