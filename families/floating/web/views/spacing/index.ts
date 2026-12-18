export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
import { pow, show, ratio, sub, div, finite } from '../../exact.ts';
import { type Key, type Entry, decode, dtype, gap, neighbor, p2, encode } from '../../formats.ts';
import { source } from '../../inspect.ts';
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
} from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype(),
    power: slider('Power', 'k', 0, -1074, 1023, 1),
    radius: slider('Local steps', 'r', 5, 2, 12, 1),
  },
  storage: { offset: slider('Focus', '', 0, -24, 12, 1) },
} as const;
export const create = lesson(config, (ctx, bar) => {
  let k = 0,
    first = 0,
    last = 0,
    normal = 0,
    whole = 0,
    focus = '1';
  const move = (value: number) => {
    ctx.set('power', limit(value, first, last));
    ctx.set('offset', 0);
  };
  const step = (n: number) => move(k + n);
  bar.append(
    button('÷ 2', () => step(-1)),
    button('× 2', () => step(1)),
    button('First', () => move(first)),
    button('Min normal', () => move(normal)),
    button('One', () => move(0)),
    button('Gap of 1', () => move(whole)),
    button('Inspect bits ↗', () => {
      location.hash = '#/floating-point?dtype=' + key + '&value=' + encodeURIComponent(focus);
    }),
    links(ctx, { 'float-range': 'All ranges', 'float-rounding': 'Round in this band' }),
  );
  let key: Key = 'fp4';
  return {
    shortcuts: [pair('Change power of two', step)],
    change(s, name) {
      if (name !== 'offset') s.offset = 0;
    },
    inspect(s, f) {
      key = s.dtype;
      first = f.emin - f.m;
      normal = f.emin;
      last = f.emax;
      whole = f.m;
      k = limit(s.power, first, last);
      const origin = encode(f, pow(k)),
        unit = gap(f, k);
      const n = s.radius,
        points: { a: Entry; i: number; delta: number }[] = [];
      const slots = (e: number) =>
        e < first || e > last
          ? 0
          : e === last
            ? Number(f.max % f.unit) + 1
            : 2 ** Math.min(f.m, e - first);
      for (let i = -2 * n; i <= n; i++) {
        const a = neighbor(f, origin, i);
        if (!a || !finite(a.x)) continue;
        const delta = ratio(div(sub(a.x, origin.x), unit));
        if (Math.abs(delta) <= n) points.push({ a, i, delta });
      }
      const selected = points.find((p) => p.i === s.offset) ?? points.find((p) => !p.i)!;
      focus = source(key, selected.a.word);
      const before = neighbor(f, origin, -1)!;
      const lo = show(sub(origin.x, before.x), 5),
        hi = show(unit, 5);
      const msg =
        k !== s.power
          ? 'The requested power is outside this format. Showing its nearest available power. '
          : k <= normal
            ? 'The step stays fixed through the subnormal region. '
            : 'The step on the right is twice the step on the left. ';
      return {
        title: f.name + ' · near ' + p2(k),
        formula: 'Δ = ' + p2(Math.max(k, normal) - f.m),
        hint: 'Pick a dot · , . halve or double · [ ] formats',
        rows: [
          ['Left gap', lo],
          ['Right gap', hi],
          ['From ' + p2(k) + ' to ' + p2(k + 1) + ' (excl.)', String(slots(k))],
          ['Selected', show(selected.a.x, 17, true)],
          ['Offset in Δ', String(selected.delta)],
        ],
        evidence:
          msg +
          'Each upper strip spans a doubling. Bright ticks are individual values. Solid shading means too many to separate. The lower axis measures actual distance in right-hand steps.',
        extra:
          'Selected = ' +
          show(selected.a.x, 1100) +
          '. Largest finite = ' +
          show(decode(f, f.max).x, 1100) +
          '.',
        draw(d) {
          const { w, h } = d,
            p = w < 520 ? 16 : 36;
          d.title('Counts per doubling', f.name);
          const band = (w - 2 * p) / 3;
          for (let j = -1; j <= 1; j++) {
            const e = k + j,
              x = p + (j + 1) * band,
              count = slots(e),
              color = j === 0 ? mint : j < 0 ? blue : purple;
            d.text(
              '[' + p2(e) + ', ' + p2(e + 1) + ')',
              x + band * 0.5,
              h * 0.155,
              white,
              w < 550 ? 12 : 15,
              band - 5,
              'center',
              'mono',
            );
            const b = box(x + 2, h * 0.22, band - 4, h * 0.092);
            d.box(b, count ? color + '22' : edge);
            const width = band / Math.max(count, 1);
            if (width >= 2.4) {
              for (let t = 0; t < count; t++)
                d.line(x + t * width + 2, b.y, x + t * width + 2, b.y + b.h, color, 1.5);
            } else d.box(b, color + '99');
            d.text(
              count > 1e7 ? p2(Math.round(Math.log2(count))) : String(count),
              x + band * 0.5,
              h * 0.375,
              count ? color : dim,
              17,
              band - 4,
              'center',
              'mono',
            );
            if (count) d.target(box(x, h * 0.12, band, h * 0.3), () => move(e));
          }
          d.line(0, h * 0.452, w, h * 0.452);
          d.text(
            'Linear close-up around ' + p2(k),
            w / 2,
            h * 0.52,
            white,
            15,
            w - 18,
            'center',
            'bold',
          );
          const y = h * 0.72,
            px = (v: number) => w / 2 + (v * (w / 2 - p)) / n;
          d.line(p, y, w - p, y, edge, 2);
          for (const [i, v] of [lo, hi].entries()) {
            const x = w * (i ? 0.74 : 0.26);
            d.text('Gap  ' + v, x, h * 0.61, i ? mint : blue, 13, w * 0.43, 'center', 'mono');
          }
          for (const [idx, point] of points.entries()) {
            const { delta, i } = point,
              x = px(delta),
              active = point === selected,
              ink = i < 0 ? blue : mint;
            d.line(x, y - 9, x, y + 9, ink);
            d.dot(x, y, active ? 6 : 3, active ? gold : ink);
            if (
              !i ||
              (Number.isInteger(delta) && Math.abs(delta) % Math.ceil((58 * n) / (w / 2 - p)) === 0)
            )
              d.text(
                !i ? p2(k) : (delta > 0 ? '+' : '') + delta + 'Δ',
                x,
                h * 0.808,
                i ? dim : white,
                11,
                48,
                'center',
                'mono',
              );
            const left = idx ? (x + px(points[idx - 1].delta)) / 2 : x - 12;
            const right = idx + 1 < points.length ? (x + px(points[idx + 1].delta)) / 2 : x + 12;
            d.target(box(left, y - 24, right - left, 48), () => ctx.set('offset', i));
          }
          d.text(
            'Selected  ' +
              show(selected.a.x, 17, true) +
              '    (' +
              (selected.delta > 0 ? '+' : '') +
              selected.delta +
              'Δ)',
            w / 2,
            h * 0.92,
            gold,
            15,
            w - 18,
            'center',
            'mono',
          );
        },
      };
    },
  };
});
