export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
import { pow, show, scale, relative } from '../../exact.ts';
import { dtype, encode, p2, decode } from '../../formats.ts';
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
    dtype: dtype('fp16', 'Gradient'),
    boost: slider('Loss scale', 'S', 0, 0, 36, 1, p2),
    probe: slider('Gradient', 'g', -28, -32, 1, 1, p2),
    flush: { label: 'Flush subnormals', value: false },
  },
} as const;
export const create = lesson(config, (ctx, bar) => {
  let boost = 0,
    fit = 0;
  const select = (i: number) => ctx.set('boost', limit(i, 0, 36));
  const attempt = button('Fit all', () => select(fit));
  bar.append(
    button('Unscaled', () => select(0)),
    button('÷ 2', () => select(boost - 1)),
    button('× 2', () => select(boost + 1)),
    button('× 4096 from raw', () => select(12)),
    attempt,
  );
  return {
    shortcuts: [pair('Halve or double loss scale', (n) => select(boost + n))],
    inspect(s, f) {
      boost = s.boost;
      const min = f.emin - (s.flush ? 0 : f.m),
        max = f.emax;
      fit = Math.max(0, min + 32);
      const possible = fit <= max - 1;
      attempt.disabled = !possible;
      const items = Array.from({ length: 34 }, (_, i) => {
        const j = i - 32,
          e = j + boost;
        const v = encode(f, pow(e), 'even', f.clamps, s.flush);
        return {
          j,
          e,
          v,
          result: scale(v.x, -boost),
          color: e > max ? rose : !v.mag ? dim : v.kind === 'subnormal' ? blue : mint,
        };
      });
      const lost = items.filter((t) => !t.v.mag).length,
        over = items.filter((t) => t.e > max).length;
      const a = items[s.probe + 32],
        raw = pow(s.probe);
      return {
        title: f.name + ' · ' + (34 - lost - over) + ' of 34 fit',
        formula: 'ĝ = ' + show(a.result, 6, true),
        hint: 'Select a gradient · , . change scale · [ ] formats',
        rows: [
          ['Original g', p2(s.probe)],
          ['Scaled g', p2(a.e)],
          ['Stored', show(a.v.x, 7, true)],
          ['Unscaled', show(a.result, 7, true)],
          ['Relative error', relative(raw, a.result)],
          ['Rounded to zero', String(lost)],
          [f.clamps ? 'Clipped' : 'Overflowed', String(over)],
        ],
        evidence:
          (possible
            ? 'All powers fit for scale exponents ' +
              fit +
              ' to ' +
              Math.min(36, max - 1) +
              ' in this sweep. '
            : 'No single allowed scale preserves all 34 powers. ') +
          (over ? 'Too large. Check the pink points. ' : '') +
          'This isolates one storage step. Scaling a loss multiplies its gradients before storage. Unscaling uses wide arithmetic.',
        extra:
          'Smallest magnitude in use = ' +
          show(pow(min), 1100) +
          '. Maximum = ' +
          show(decode(f, f.max).x, 1100) +
          '.',
        draw(d) {
          const { w, h } = d,
            p = w < 510 ? 18 : 36,
            x = (e: number) => p + ((w - 2 * p) * (e + 34)) / 74;
          d.title('Shift the gradients', f.name);
          const y = h * 0.505;
          const left = x(limit(min, -34, 40)),
            right = x(limit(max + 1, -34, 40)),
            normal = x(limit(f.emin, -34, 40));
          d.box(box(left, h * 0.173, right - left, h * 0.425), mint + '17');
          if (normal > left) d.box(box(left, h * 0.173, normal - left, h * 0.425), blue + '30');
          d.text('Scale exponent   +' + boost, w / 2, h * 0.135, gold, 13, w - 20, 'center', 'mono');
          d.line(p, y, w - p, y, edge);
          for (let j = -32; j <= 40; j += w < 600 ? 16 : 8) {
            d.line(x(j), y + 6, x(j), y + 12, dim);
            d.text(String(j), x(j), y + 24, dim, 11, 34, 'center', 'mono');
          }
          const r = Math.min(5, (w - 2 * p) / 180);
          for (const v of items) {
            const active = v === a;
            d.line(x(v.j), h * 0.263, x(v.e), y, active ? gold : edge, active ? 2 : 1);
            d.dot(x(v.j), h * 0.263, active ? 5 : r, active ? gold : dim);
          }
          for (const v of items) d.dot(x(v.e), y, v === a ? 6 : r, v === a ? gold : v.color);
          for (const [j, t] of [
            'Zero',
            'Subnormal',
            'Normal',
            f.clamps ? 'Clipped' : 'Overflow',
          ].entries()) {
            const xx = (w * (j + 0.5)) / 4;
            d.text(t, xx, h * 0.698, [dim, blue, mint, rose][j], 12, w * 0.239, 'center', 'bold');
          }
          d.text('Scale  →  store  →  unscale', w / 2, h * 0.815, white, 14, w - 20, 'center', 'bold');
          d.text(
            p2(a.j) +
              '   →   ' +
              p2(a.e) +
              '   →   ' +
              show(a.v.x, 6, true) +
              '   →   ' +
              show(a.result, 6, true),
            w / 2,
            h * 0.921,
            gold,
            15,
            w - 18,
            'center',
            'mono',
          );
          const selectAt = (t: number) => ctx.set('probe', limit(Math.round(t * 33 - 32), -32, 1));
          drag(d, h * 0.19, h * 0.193, x(-32), x(1) - x(-32), selectAt);
          drag(d, h * 0.39, h * 0.204, x(-32 + boost), x(1) - x(-32), selectAt);
        },
      };
    },
  };
});
