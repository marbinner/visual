export { contract } from '../../model.ts';
import { slider, choice } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { ruler, ticks, indexOK, atRank } from '../../density.ts';
import { show, q } from '../../exact.ts';
import { dtype, p2, fmt, all, type Key, type Format } from '../../formats.ts';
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
  pair,
  limit,
  edge,
  drag,
} from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype('fp4'),
    column: slider('Interval', 'i', 8, 0, 15, 1),
    heights: choice('Bar scale', ['linear', 'log'], 'linear', ['Count', 'Log₂ (1 + count)']),
  },
  storage: { tile: { value: '-8', accept: indexOK }, bandwidth: slider('Width', '', 0, -1074, 1021, 1) },
} as const;
const compact = (n: bigint) => (n < 10000000n ? String(n) : '≈ ' + fmt(Number(n), 5));
export const create = lesson(config, (ctx, bar) => {
  let t = -8n,
    k = 0,
    i = 8,
    f: Format;
  const select = (j: number) => ctx.set('column', limit(Math.round(j), 0, 15));
  const apply = (tile: bigint, width: number) => {
    if (!indexOK(String(tile))) return;
    ctx.set('tile', String(tile));
    ctx.set('bandwidth', width);
  };
  const zoom = (amount: number) => {
    const dk = limit(amount, k - 1021, k + 1074);
    if (!dk) return;
    const next = dk > 0 ? (t + BigInt(i)) << BigInt(dk) : ((t + BigInt(i)) >> BigInt(-dk)) - BigInt(i);
    apply(next, k - dk);
  };
  const big = button('Zoom ×16', () => zoom(4)),
    small = button('Zoom out', () => zoom(-4));
  bar.append(
    big,
    small,
    button('←', () => apply(t - 8n, k), 'Pan left'),
    button('→', () => apply(t + 8n, k), 'Pan right'),
    button('Full range', () => {
      select(8);
      apply(-8n, f.emax - 2);
    }),
    button('0 to 16', () => {
      select(0);
      apply(0n, 0);
    }),
    button('Near 1', () => {
      select(8);
      apply(f.unit - 8n, -f.m);
    }),
    button('Near 0', () => {
      select(8);
      apply(-8n, f.emin - f.m);
    }),
  );
  const data = memo((key: Key, base: string, k: number) => {
    const u = BigInt(base),
      f = all[key],
      r = ruler(f, u, k);
    return { ...r, marks: ticks(f, u, k, r.ranks) };
  });
  return {
    shortcuts: [
      pair('Select adjacent interval', (n) => select(i + n)),
      pair('Zoom out or into the selected interval', (n) => zoom(n > 0 ? 4 : -4), ['u', 'd']),
    ],
    inspect(s, format) {
      t = BigInt(s.tile);
      k = s.bandwidth;
      i = s.column;
      f = format;
      big.disabled = k <= -1074 || !indexOK(String((t + BigInt(i)) * 16n));
      small.disabled = k >= 1021;
      const { values, ranks, bins, total, marks } = data(s.dtype, s.tile, k);
      const counts = bins.map((n) => (s.heights === 'linear' ? Number(n) : Math.log2(1 + Number(n))));
      const highest = Math.max(1, ...counts);
      const count = bins[i],
        full = 2n * f.max + 1n;

      const duplicate = values.some((x, j) => j > 0 && show(values[j - 1], 6) === show(x, 6));
      const center = show(values[8], 8, true);
      const display = (j: number) => {
        if (!duplicate) {
          const coeff = t + BigInt(j),
            mag = coeff < 0n ? -coeff : coeff;
          const e = k + mag.toString(2).length - 1;
          if (mag && (mag & (mag - 1n)) === 0n && Math.abs(e) > 12)
            return (coeff < 0n ? '−' : '') + p2(e);
          return show(values[j], 6, true);
        }
        const offset = j - 8;
        const mid = center.startsWith('≈') ? 'M' : center;
        return (
          mid +
          (offset === 0
            ? ''
            : (offset > 0 ? ' + ' : ' − ') + (Math.abs(offset) === 1 ? '' : Math.abs(offset)) + 'Δ')
        );
      };
      const range = '[' + display(i) + ', ' + display(i + 1) + ')';
      const exact = (j: number) => show(values[j], 1200, true);
      const text = count
        ? 'First = ' +
          show(atRank(f, ranks[i]).x, 1100) +
          '. Last = ' +
          show(atRank(f, ranks[i + 1] - 1n).x, 1100) +
          '.'
        : 'Empty interval.';
      return {
        title: f.name + ' · interval ' + i,
        formula: 'Count  ' + compact(count),
        hint: 'Select a bar · d zoom in · u out · [ ] formats',
        rows: [
          ['Width', p2(k)],
          ['In interval', String(count)],
          ['Visible', String(total)],
          ['All finite', String(full)],
          ['Share of visible', total ? show(q(100n * count, total), 5) + '%' : '—'],
        ],
        extra: 'Interval [' + exact(i) + ', ' + exact(i + 1) + '). ' + text,
        evidence:
          'Count distinct finite values. Each interval includes its left endpoint. Signed zeros count once. Bars show ' +
          (s.heights === 'linear' ? 'counts' : 'log₂ of one plus the count') +
          '. On the ruler, dense ticks merge into a band. Use Exact reading to distinguish close endpoints.',
        draw(d) {
          const { w, h } = d,
            p = w < 560 ? 18 : 38,
            dx = (w - 2 * p) / 16,
            x = (n: number) => p + dx * n;
          d.title(
            'Δ = ' + p2(k) + (duplicate && center.startsWith('≈') ? '   ·   M ' + center : ''),
            f.name,
          );
          const baseline = h * 0.557,
            H = h * 0.357;
          d.line(p, baseline, w - p, baseline, dim);
          for (let j = 0; j < 16; j++) {
            const color = j === i ? gold : values[j].neg ? blue : mint;
            const ht = counts[j] ? Math.max(2, (H * counts[j]) / highest) : 0;
            if (i === j) d.box(box(x(j), h * 0.125, dx, h * 0.628), color + '15', color + '77', 1, 2);
            if (ht)
              d.box(
                box(x(j) + 1, baseline - ht, dx - 2, ht),
                color + (j === i ? 'ef' : 'aa'),
                undefined,
                1,
                Math.min(4, ht / 2),
              );
            if ((bins[j] < 1000n && (dx > 28 || bins[j] < 100n)) || (i === j && dx > 90))
              d.text(
                compact(bins[j]),
                x(j + 0.5),
                baseline - ht - 12,
                color,
                12,
                dx - 2,
                'center',
                'mono',
              );
            else if (!bins[j]) d.dot(x(j + 0.5), baseline - 7, 1.4, dim);
            d.line(x(j), baseline + 3, x(j), h * 0.741, edge);
          }
          d.line(p, h * 0.681, w - p, h * 0.681, dim);
          for (const [a, b] of marks) {
            const color = Math.floor(a) === i ? gold : a < Number(-t) ? blue : mint;
            if (a === b) {
              d.line(x(a), h * 0.634, x(a), h * 0.728, color, 1.5);
              if (marks.length < 60) d.dot(x(a), h * 0.681, 3.5, color);
            } else {
              d.ctx.fillStyle = color;
              d.ctx.fillRect(x(a) - 0.25, h * 0.645, Math.max(1, x(b) - x(a) + 0.5), h * 0.072);
            }
          }

          const compactAxis = w < 580 && [0, 4, 8, 12, 16].some((n) => display(n).length > 6);
          for (const j of compactAxis ? [0, 8, 16] : [0, 4, 8, 12, 16]) {
            d.text(
              display(j),
              x(j),
              h * 0.79,
              dim,
              11,
              dx * (compactAxis ? 4.8 : j === 0 || j === 16 ? 2.35 : 3),
              j === 0 ? 'left' : j === 16 ? 'right' : 'center',
              'mono',
            );
          }
          d.line(0, h * 0.852, w, h * 0.852);
          d.text(
            range + '    →    ' + count + (count === 1n ? ' value' : ' values'),
            w / 2,
            h * 0.925,
            white,
            15,
            w - 20,
            'center',
            'mono',
          );
          drag(d, h * 0.12, h * 0.7, p, w - 2 * p, (a) => select(Math.floor(a * 16)));
        },
      };
    },
  };
});
