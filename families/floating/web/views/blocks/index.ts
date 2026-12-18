export { contract } from '../../model.ts';
import { slider, choice } from '../../../../../runtime/lab.ts';
import { weights, blocks, recipes } from '../../blocks.ts';
import { dtype, fmt, p2 } from '../../formats.ts';
import {
  base,
  lesson,
  button,
  box,
  mint,
  blue,
  white,
  dim,
  gold,
  rose,
  pair,
  limit,
  edge,
  drag,
} from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype('fp4', 'Element'),
    recipe: choice('Scaling', recipes, 'tensor', [
      'None',
      'One power of 2',
      '32 · power of 2',
      '16 · FP4 + E4M3',
    ]),
    outlier: slider('Outlier', '', 5, 0, 9, 1, p2),
    element: slider('Weight', 'i', 11, 0, 63, 1),
  },
} as const;
export const create = lesson(config, (ctx, bar) => {
  let index = 0;
  const set = (i: number) => ctx.set('element', limit(i, 0, 63));
  bar.append(
    button('‹', () => set(index - 1), 'Previous weight'),
    button('›', () => set(index + 1), 'Next weight'),
    button('One scale', () => ctx.set('recipe', 'tensor')),
    button('Blocks of 32', () => ctx.set('recipe', 'mx')),
    button('FP4 blocks of 16', () => {
      ctx.set('dtype', 'fp4');
      ctx.set('recipe', 'fine');
    }),
    button('Outlier', () => set(63)),
  );
  return {
    shortcuts: [pair('Select adjacent weight', (n) => set(index + n))],
    change(s, name) {
      if (name === 'recipe' && s.recipe === 'fine') s.dtype = 'fp4';
      if (name === 'dtype' && s.dtype !== 'fp4' && s.recipe === 'fine') s.recipe = 'mx';
    },
    inspect(s, f) {
      const r = s.recipe === 'fine' && s.dtype !== 'fp4' ? 'mx' : s.recipe;
      const x = weights(s.outlier),
        b = blocks(ctx.model, f, x, r),
        i = s.element;
      index = i;
      const fine = r === 'fine';
      const text = fine
        ? 'An FP4 design with one E4M3 scale per 16 weights and a shared multiplier of ' +
          fmt(b.global) +
          '.'
        : 'Power-of-two scales fit each peak, bounded to exponents −127…127.';
      return {
        title: f.name + ' · ' + b.lost + ' zeros',
        formula: 'ŵ[' + i + '] = ' + fmt(b.y[i], 8),
        hint: 'Drag across the bars · , . select · [ ] formats',
        rows: [
          ['Original', fmt(x[i])],
          ['Block scale', fmt(b.scales[i], 7)],
          ['Element code value', fmt(b.codes[i])],
          ['Rebuilt', fmt(b.y[i], 7)],
          ['RMS error', fmt(b.rms)],
          ['Bits / weight', b.bits + (fine ? ' + global' : '')],
        ],
        evidence:
          (r === 'raw' ? 'No scale storage.' : text) +
          ' Bars stop at ±1 to keep small weights visible. Pink crosses mark lost weights. Bit cost includes local scales. The 16-wide illustration omits global storage and hardware rounding of scale arithmetic.',
        draw(d) {
          const { w, h } = d,
            p = w < 550 ? 12 : 28,
            dx = (w - 2 * p) / 64,
            cx = (j: number) => p + (j + 0.5) * dx;
          d.title('64 weights · last = ' + p2(s.outlier), f.name);
          for (let start = 0; start < 64; start += b.width) {
            const ww = dx * b.width,
              color = (start / b.width) % 2 === 0 ? blue : mint;
            d.box(box(p + start * dx + 1, h * 0.116, ww - 2, 27), color + '1c');
            d.text(
              's = ' + fmt(b.scales[start], 4),
              p + start * dx + ww / 2,
              h * 0.116 + 13,
              color,
              12,
              ww - 5,
              'center',
              'mono',
            );
          }
          for (const [j, values] of [x, b.y].entries()) {
            const y = h * (j ? 0.702 : 0.383),
              height = h * 0.105;
            d.text(j ? 'Reconstructed' : 'Original', p, y - h * 0.14, dim, 12, w * 0.42, 'left', 'bold');
            d.line(p, y, w - p, y, edge);
            for (const [k, v] of values.entries()) {
              const t = y - height * limit(v, -1, 1),
                x = cx(k),
                ink = k === i ? gold : j ? mint : blue;
              if (v === 0) {
                d.line(x - 2, y - 2, x + 2, y + 2, rose);
                d.line(x + 2, y - 2, x - 2, y + 2, rose);
              } else
                d.box(
                  box(x - dx * 0.38, Math.min(y, t), dx * 0.76, Math.max(1, Math.abs(t - y))),
                  ink,
                  undefined,
                  1,
                  1,
                );
              if (Math.abs(v) > 1) d.text('↑', x, t - 10, ink, 13, 14);
            }
          }
          d.line(cx(i), h * 0.219, cx(i), h * 0.834, gold, 1);
          d.text(
            'w[' +
              i +
              ']    ' +
              fmt(x[i]) +
              '  →  ' +
              fmt(b.codes[i]) +
              ' × ' +
              fmt(b.scales[i]) +
              '  ≈  ' +
              fmt(b.y[i]),
            w / 2,
            h * 0.923,
            white,
            15,
            w - 20,
            'center',
            'mono',
          );
          drag(d, h * 0.2, h * 0.65, p, dx * 64, (t) => set(Math.floor(t * 64)));
        },
      };
    },
  };
});
