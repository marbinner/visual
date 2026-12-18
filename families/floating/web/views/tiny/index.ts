export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
import { q, show, mul, relative, ratio, div, sub, pow, precise } from '../../exact.ts';
import { dtype, p2, encode } from '../../formats.ts';
import {
  base,
  lesson,
  button,
  drag,
  mint,
  white,
  dim,
  gold,
  rose,
  pair,
  limit,
  edge,
} from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype('fp16'),
    halves: slider('Halvings', 'j', 7, 0, 55, 1),
    factor: slider('Start multiple', 'a', 1.125, 1, 1.875, 0.125),
  },
} as const;
export const create = lesson(config, (ctx, bar) => {
  let n = 0,
    total = 0;
  const seek = (j: number) => ctx.set('halves', limit(Math.round(j), 0, total));
  bar.append(
    button('Normal', () => seek(0)),
    button('÷ 2', () => seek(n + 1)),
    button('× 2', () => seek(n - 1)),
    button('Last step', () => seek(total - 3)),
    button('Halve again', () => seek(total - 2)),
  );
  return {
    shortcuts: [pair('Halve or double the input', (j) => seek(n + j))],
    inspect(s, f) {
      total = f.m + 3;
      n = Math.min(total, s.halves);
      const factor = Math.round(8 * s.factor) / 8;
      const start = q(BigInt(8 * factor), 8n);
      const samples = Array.from({ length: total + 1 }, (_, i) => {
        const x = mul(start, pow(f.emin - i)),
          a = encode(f, x),
          b = encode(f, x, 'even', f.clamps, true);
        const error = (v: typeof a) => Math.abs(ratio(div(sub(v.x, x), x)));
        return { a, b, x, grad: error(a), flush: error(b) };
      });
      const { a, b, x } = samples[n];
      return {
        title: f.name + ' · ' + a.kind,
        formula: 'x = ' + factor + ' × ' + p2(f.emin - n),
        hint: 'Drag to halve repeatedly · , . step · [ ] formats',
        rows: [
          ['First normal', p2(f.emin)],
          ['Fixed step', p2(f.emin - f.m)],
          ['Input', show(x, 7, true)],
          ['Gradual', show(a.x, 7, true)],
          ['Flushed', show(b.x, 7, true)],
          ['Gradual error', relative(x, a.x)],
        ],
        extra:
          'Input = ' +
          precise(x) +
          '. Gradual result = ' +
          precise(a.x) +
          '. Flushed result = ' +
          precise(b.x) +
          '.',
        evidence:
          (n !== s.halves ? 'The input has already reached the end of this plot. ' : '') +
          'Both paths round a fresh input at each halving. Flush replaces a subnormal result with zero. Each halving in the tail costs another bit of relative precision.',
        draw(d) {
          const { w, h } = d,
            p = w < 560 ? 42 : 68,
            W = w - p - 32,
            px = (t: number) => p + (W * t) / total;
          d.title('Relative error', n + ' halvings', gold);
          for (const [i, color] of [mint, rose].entries()) {
            const xx = w * (i ? 0.66 : 0.2);
            d.dot(xx - 12, h * 0.142, 4, color);
            d.text(i ? 'Flush' : 'Gradual', xx, h * 0.142, color, 13, w * 0.3, 'left', 'bold');
          }
          const py = (t: number) => h * (0.593 - 0.37 * t);
          for (const r of [0, 0.5, 1]) {
            d.line(p, py(r), p + W, py(r), edge);
            d.text(r * 100 + '%', p - 8, py(r), dim, 11, p - 11, 'right');
          }
          d.line(px(n), h * 0.19, px(n), h * 0.63, gold);
          for (const [j, key] of (['flush', 'grad'] as const).entries()) {
            const ink = j ? mint : rose;
            for (const [i, pt] of samples.entries()) {
              if (i) d.line(px(i - 1), py(samples[i - 1][key]), px(i), py(pt[key]), ink, 1.7);
              d.dot(px(i), py(pt[key]), i === n ? (j ? 4 : 7) : 2.5, ink);
            }
          }
          for (let i = 0; i <= total; i += Math.ceil((30 * total) / W))
            d.text(String(i), px(i), h * 0.654, i === n ? gold : dim, 11, 32);
          const size = w < 560 ? 13 : 16;
          for (const [j, v] of [a, b].entries()) {
            const y = h * (0.791 + j * 0.13),
              ink = j ? rose : mint;
            d.text(j ? 'Flush' : 'Gradual', 16, y, ink, size, w * 0.23, 'left', 'bold');
            d.text(show(v.x, 8, true), w * 0.56, y, white, size, w * 0.36, 'right', 'mono');
            d.text(relative(x, v.x) + ' error', w - 16, y, ink, size, w * 0.35, 'right', 'mono');
          }
          d.line(0, h * 0.717, w, h * 0.717);
          drag(d, 35, h * 0.61, p, W, (t) => seek(t * total));
        },
      };
    },
  };
});
