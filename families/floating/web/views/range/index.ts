export { contract } from '../../model.ts';
import { slider, choice } from '../../../../../runtime/lab.ts';
import { show, pow } from '../../exact.ts';
import { all, keys, decode, dtype, p2 } from '../../formats.ts';
import {
  base,
  lesson,
  button,
  links,
  box,
  mint,
  blue,
  white,
  dim,
  gold,
  purple,
  pair,
  limit,
  edge,
  drag,
} from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype('fp16', 'Highlight'),
    extent: choice('Window', ['tiny', 'half', 'single', 'full'], 'half', [
      '±10 powers',
      '±25 powers',
      '±150 powers',
      'All formats',
    ]),
    power: slider('Exponent', 'k', -16, -1074, 1023, 1),
  },
} as const;
export const create = lesson(config, (ctx, bar) => {
  let k = 0,
    minimum = 0,
    top = 0,
    normal = 0;
  const select = (v: number) => ctx.set('power', limit(v, -1074, 1023));
  const step = (n: number) => select(k + n);
  bar.append(
    button('‹', () => step(-1), 'Halve probe'),
    button('›', () => step(1), 'Double probe'),
    button('Smallest', () => select(minimum)),
    button('Min normal', () => select(normal)),
    button('One', () => select(0)),
    button('Top power', () => select(top)),
    links(ctx, { 'float-spacing': 'Zoom into probe', 'floating-point': 'Edit bits' }),
  );
  return {
    shortcuts: [pair('Halve or double probe', step)],
    inspect(s, f) {
      k = s.power;
      minimum = f.emin - f.m;
      normal = f.emin;
      top = f.emax;
      const span = { tiny: 10, half: 25, single: 150, full: 1074 }[s.extent];
      const lo = Math.min(-span, k),
        hi = Math.max(span, k + 1);
      const state =
        k < minimum
          ? 'Below first step'
          : k < normal
            ? 'Subnormal'
            : k <= top
              ? 'Normal'
              : 'Beyond range';
      const count =
        k < minimum || k > top
          ? '0'
          : k === top
            ? String((f.max % f.unit) + 1n)
            : String(2 ** Math.min(f.m, k - minimum));
      return {
        title: f.name + ' · ' + state,
        formula: p2(k) + ' ≈ ' + show(pow(k), 5),
        hint: 'Drag across the bands · , . halve or double · [ ] highlight',
        rows: [
          ['Min positive', p2(minimum)],
          ['Min normal', p2(normal)],
          ['Max finite', show(decode(f, f.max).x, 6, true)],
          ['In this band', count],
        ],
        evidence:
          'Count includes the left endpoint and excludes the right. Each step right doubles the probe. The darker tail contains subnormals. A clipped band continues outside this window.',
        extra:
          'Positive values in [' +
          p2(k) +
          ', ' +
          p2(k + 1) +
          ') = ' +
          count +
          '. Maximum finite value = ' +
          show(decode(f, f.max).x, 1100) +
          '.',
        draw(d) {
          const { w, h } = d,
            p = w < 560 ? 9 : 22,
            x0 = Math.min(156, w * 0.29),
            spanX = w - p - x0;
          const x = (t: number) => x0 + spanX * limit((t - lo) / (hi - lo), 0, 1);
          const dy = (h - 78) / keys.length;
          d.title('Positive range · log₂', p2(k) + '  ≈  ' + show(pow(k), 4), gold);
          const stride = 2 ** Math.ceil(Math.log2((hi - lo) / (spanX / 62)));
          for (let i = Math.ceil(lo / stride) * stride; i <= hi; i += stride) {
            const u = x(i);
            d.line(u, 38, u, h - 35, i === 0 ? dim : edge);
            d.text(String(i), u, h - 22, dim, 11, 38, i === hi ? 'right' : 'center', 'mono');
          }
          for (const [i, key] of keys.entries()) {
            const t = all[key],
              y = 38 + dy * (i + 0.5),
              active = key === s.dtype,
              z = dy * 0.46;
            if (active) d.box(box(3, y - dy * 0.47, w - 6, dy * 0.94), mint + '11');
            d.text(t.name, p, y, active ? mint : white, w < 560 ? 11 : 14, x0 - p - 6, 'left', 'bold');

            const last = t.emax + Math.log2(1 + Number(t.max % t.unit) / Number(t.unit));
            for (const [a, b, c] of [
              [t.emin - t.m, t.emin, purple],
              [t.emin, last, active ? mint : blue],
            ] as const) {
              if (x(b) > x(a))
                d.box(
                  box(x(a), y - z / 2, Math.max(1, x(b) - x(a)), z),
                  c + (c === purple ? '9a' : 'df'),
                  undefined,
                  1,
                  2,
                );
            }
            if (k >= t.emin - t.m && k <= t.emax) d.dot(x(k), y, 4, gold);
          }
          d.line(x(k), 34, x(k), h - 36, gold, 1.6);
          drag(d, 36, h - 52, x0, spanX, (t) => select(Math.round(lo + t * (hi - lo))));
          for (const [i, key] of keys.entries())
            d.target(box(0, 38 + i * dy, x0, dy), () => ctx.set('dtype', key));
        },
      };
    },
  };
});
