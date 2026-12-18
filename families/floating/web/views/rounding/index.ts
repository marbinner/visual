export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
import { q, show, add, mul, negate, sub, ratio, div, pow, precise } from '../../exact.ts';
import { dtype, p2, rounding, encode, cut, gap } from '../../formats.ts';
import {
  base,
  lesson,
  button,
  box,
  drag,
  mint,
  blue,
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
    dtype: dtype(),
    rounding,
    power: slider('Power', 'k', 0, -1022, 1022, 1),
    position: slider('Steps', 't', 0.375, 0, 2, 0.025),
    negative: { label: 'Negative input', value: false },
  },
} as const;
export const create = lesson(config, (ctx, bar) => {
  let pos = 0;
  const choose = (n: number) => ctx.set('position', limit(Math.round(n * 40), 0, 80) / 40);
  bar.append(...[0, 0.475, 0.5, 0.525, 1, 1.5, 2].map((n) => button(n + ' Δ', () => choose(n))));
  return {
    shortcuts: [pair('Move the input', (n) => choose(pos + n / 40))],
    inspect(s, f) {
      const k = limit(s.power, f.emin, f.emax - 1),
        u = gap(f, k),
        origin = pow(k),
        sg = s.negative ? -1 : 1;
      pos = Math.round(s.position * 40) / 40;
      const point = (n: number) => {
        const v = add(origin, mul(u, q(BigInt(n), 40n)));
        return s.negative ? negate(v) : v;
      };
      const x = point(Math.round(40 * pos)),
        v = encode(f, x, s.rounding),
        c = cut(f, x, s.rounding);
      const i = Number(v.mag - encode(f, origin).mag),
        diff = div(sub(v.x, x), u);
      const tie = 2n * c.r === c.d;
      const msg =
        tie && s.rounding === 'even'
          ? 'Exactly halfway. The result ends in bit 0.'
          : c.r
            ? (c.inc ? 'Increase' : 'Keep') + ' the magnitude in the retained bits.'
            : 'Nothing is discarded.';
      return {
        title: tie ? 'Halfway case' : c.r ? 'Between values' : 'Exact fit',
        formula: 'error / Δ = ' + show(diff, 5),
        hint: 'Drag the input · , . move · [ ] formats',
        rows: [
          ['Band', p2(k)],
          ['Step Δ', p2(k - f.m)],
          ['Input', show(x, 17, true)],
          ['Stored', show(v.x, 17, true)],
          ['Signed error', show(sub(v.x, x), 6, true)],
          ['Guard · round · sticky', c.grs.split('').join('  ')],
        ],
        evidence:
          (k !== s.power ? 'Using the nearest band with two normal steps. ' : '') +
          msg +
          ' The first two discarded bits are guard and round. Sticky is 1 if any later bit is set.',
        extra:
          'Input = ' +
          precise(x) +
          '. Stored = ' +
          precise(v.x) +
          '. Error = ' +
          precise(sub(v.x, x)) +
          '.',
        draw(d) {
          const { w, h } = d,
            p = w * 0.143,
            width = w - 2 * p,
            px = (t: number) => p + (width * (sg > 0 ? t : 2 - t)) / 2,
            y = h * 0.319;
          d.title('Round to a grid point', f.name);
          const xx = px(pos),
            yy = px(i);
          d.text(
            'Input    ' + (sg < 0 ? '−(' : '') + p2(k) + ' + ' + pos + ' Δ' + (sg < 0 ? ')' : ''),
            w / 2,
            h * 0.153,
            gold,
            15,
            w - 20,
            'center',
            'mono',
          );
          d.line(p - 10, y, w - p + 10, y, dim, 2);
          for (let j = 0; j <= 2; j++) {
            const a = px(j);
            d.dot(a, y, j === i ? 7 : 5, j === i ? mint : blue);
            d.text(j === 1 ? 'odd' : 'even', a, h * 0.412, j === i ? mint : dim, 12, 60);
            d.text(
              (sg < 0 ? '−' : '') + (j ? '(' + p2(k) + ' + ' + j + 'Δ)' : p2(k)),
              a,
              h * 0.49,
              white,
              12,
              p * 1.95,
              'center',
              'mono',
            );
          }
          d.line(xx, h * 0.23, xx, y, gold, 1.3);
          d.dot(xx, h * 0.23, 5, gold);
          d.arrow([xx, y - 13], [yy, y - 13], gold, 2);
          d.line(0, h * 0.555, w, h * 0.555);
          d.text('Signed error in steps', p, h * 0.62, white, 13, width * 0.65, 'left', 'bold');
          d.text(show(diff, 4) + ' Δ', w - p, h * 0.62, rose, 14, width * 0.32, 'right', 'mono');
          const mid = h * 0.804,
            H = h * (s.rounding === 'even' ? 0.225 : 0.131);
          d.line(p, mid, w - p, mid, edge, 2);
          for (const j of [0, 0.5, 1, 1.5, 2]) d.line(px(j), mid - H * 0.5, px(j), mid + H * 0.5, edge);
          let prev = 0;
          for (let j = 0; j <= 160; j++) {
            const a = j / 80;
            const rounded =
              s.rounding === 'even'
                ? a === 0.5
                  ? 0
                  : Math.round(a)
                : s.rounding === (sg > 0 ? 'up' : 'down')
                  ? Math.ceil(a)
                  : Math.floor(a);
            const z = (rounded - a) * sg;
            if (j && Math.abs(z - prev) < 0.5)
              d.line(px(a - 1 / 80), mid - H * prev, px(a), mid - H * z, rose, 2);
            prev = z;
          }
          const r = ratio(diff);
          d.line(xx, mid, xx, mid - H * r, gold, 1.5);
          d.dot(xx, mid - H * r, 5, gold);
          for (const t of [0, 0.5, 1, 1.5, 2])
            d.text(String(t), px(t), h * 0.964, dim, 11, 40, 'center', 'mono');
          d.text('0', p - 12, mid, dim, 11);
          d.text('+.5', p - 5, mid - H * 0.5, dim, 10, p - 6, 'right', 'mono');
          d.text('−.5', p - 5, mid + H * 0.5, dim, 10, p - 6, 'right', 'mono');
          d.box(box(xx - 1, y - 4, 2, 8), gold);
          drag(d, 34, h - 34, p, width, (a) => choose(2 * (sg > 0 ? a : 1 - a)));
        },
      };
    },
  };
});
