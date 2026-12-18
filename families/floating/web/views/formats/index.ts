export { contract } from '../../model.ts';
import { choice } from '../../../../../runtime/lab.ts';
import { show, finite, relative, err } from '../../exact.ts';
import { all, keys, dtype, encode, decode, gap, p2 } from '../../formats.ts';
import { accepts, exactText, parse } from '../../inspect.ts';
import {
  base,
  lesson,
  edit,
  button,
  links,
  box,
  rose,
  mint,
  blue,
  white,
  dim,
  gold,
  guide,
  edge,
} from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype('bf16', 'Highlight'),
    metric: choice('Last column', ['error', 'relative', 'step'], 'relative', [
      'Signed error',
      'Relative error',
      'Local spacing',
    ]),
  },
  storage: { value: { value: '0.1', accept: accepts } },
} as const;
export const create = lesson(config, (ctx, bar) => {
  const input = edit('Input', (s) => ctx.set('value', s), accepts);
  bar.append(
    input.line,
    ...['0.1', '1.001', '3.14159265', '65536', '1e-8', '16777217'].map((s) =>
      button(s, () => ctx.set('value', s)),
    ),
    links(ctx, { 'floating-point': 'Inspect these bits', 'float-range': 'Compare ranges' }),
  );
  return {
    shortcuts: [guide('Edit the input', () => input.input.select())],
    inspect(s, f) {
      input.show(s.value);
      const x = parse(s.value),
        v = encode(f, x);
      const rows = keys.map((k) => {
        const t = all[k],
          entry = encode(t, x);
        const g = show(gap(t, entry.k), 4, true);
        const value = show(entry.x, 17, true);
        const metric =
          s.metric === 'step'
            ? finite(entry.x)
              ? g
              : '—'
            : s.metric === 'error'
              ? err(x, entry.x)
              : relative(x, entry.x);
        return { t, k, value, metric };
      });
      return {
        title: f.name + ' · ' + v.kind,
        formula: 'x̂ = ' + show(v.x, 17, true),
        hint: 'Select a row · i input · , . formats',
        extra: exactText(x, v),
        rows: [
          ['Significant bits', String(f.m + 1)],
          ['Max finite', show(decode(f, f.max).x, 6, true)],
          ['Gap at 1', p2(-f.m)],
          ['Error', err(x, v.x)],
          ['Relative error', relative(x, v.x)],
        ],
        evidence:
          'Pink is sign, blue is exponent, mint is fraction. Bar lengths count bits. FP4, FP6 and FP8 saturate here. A ≈ marks shortened digits. Relative error needs a finite, nonzero input.',
        draw(d) {
          const { w, h } = d,
            narrow = w < 610,
            p = narrow ? 10 : 22;
          const head = (label: string, x: number, size: number, align: CanvasTextAlign = 'left') =>
            d.text(label, x, 21, dim, 12, size, align, 'bold');
          head('Format', p, w * 0.23);
          if (!narrow) head('Bits', w * 0.21, w * 0.21);
          const stop = w * (narrow ? 0.707 : 0.79);
          head('Stored value', stop, w * 0.33, 'right');
          head(
            s.metric === 'step' ? 'Step' : s.metric === 'error' ? 'Error' : 'Error %',
            w - p,
            w * 0.2,
            'right',
          );
          const rowH = (h - 45) / rows.length;
          for (const [i, { t, k, value, metric }] of rows.entries()) {
            const y = 38 + rowH * (i + 0.5),
              active = k === s.dtype;
            const bounds = box(p * 0.45, y - rowH * 0.46, w - p * 0.9, rowH * 0.92);
            if (active) d.box(bounds, mint + '14', mint + '59');
            else d.line(p, y + rowH / 2, w - p, y + rowH / 2, edge);
            const sz = narrow ? 11 : 14;
            d.text(t.name, p, y, active ? mint : white, sz, w * (narrow ? 0.232 : 0.17), 'left', 'bold');
            if (!narrow) {
              const u = (w * 0.225) / 64;
              let px = w * 0.21;
              for (const [j, len] of [1, t.e, t.m].entries()) {
                const width = len * u;
                d.box(box(px, y - 6, width, 12), [rose, blue, mint][j], undefined, 1, 1);
                px += width + 1;
              }
            }
            d.text(
              value,
              stop,
              y,
              active ? mint : white,
              sz,
              w * (narrow ? 0.416 : 0.323),
              'right',
              'mono',
            );
            d.text(
              metric,
              w - p,
              y,
              metric === '0' || metric === '0%' ? dim : gold,
              sz,
              w * (narrow ? 0.242 : 0.175),
              'right',
              'mono',
            );
            d.target(bounds, () => ctx.set('dtype', k));
          }
        },
      };
    },
  };
});
