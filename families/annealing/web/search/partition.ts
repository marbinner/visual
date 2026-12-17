import { blue, dim, gold, mint, white } from '../../../../rendering/chart.ts';
import { label, rect } from '../draw.ts';
import { fit, type Puzzle } from './board.ts';
import type { Run, Step } from './model.ts';

const totals = (r: Run, k: Step) =>
  k.show.reduce(
    (out, x, i) => {
      out[x] += r.point(i)[0];
      return out;
    },
    [0, 0],
  );

export const partition: Puzzle = {
  kind: 'partition',
  title: 'Balance',
  size: 'Numbers',
  count: 12,
  sizes: [6, 8, 10, 12, 14, 16, 20, 24, 32],
  neighborhoods: ['Move one', 'One or two'],
  temp: 50,
  limit: 150,
  metric: 'Gap',
  move: (r, k) =>
    'Move ' +
    r.point(k.i)[0] +
    (k.i === k.j ? ' → ' + (k.proposed[k.i] ? 'Mint' : 'Blue') : ' and ' + r.point(k.j)[0]),
  caption: (_, k) =>
    k.value === 0
      ? 'The two sums are equal'
      : k.preview
        ? 'Gold = move to the other side'
        : 'The gap is the difference between the sums',
  extra: (r, k) => ['Group totals', totals(r, k).join(' and ')],
  draw(frame, b, r, k) {
    const { ctx } = frame;
    const sums = totals(r, k);
    const { scale, left, top } = fit(frame, b, b.w, b.h);
    ctx.translate(left, top);
    ctx.scale(scale, scale);
    const w = b.w - 40,
      h = b.h;
    const compact = b.h < 270;
    const header = compact ? 41 : 74;
    const columns = Math.min(8, Math.ceil(Math.sqrt(((r.n * w) / (h - header)) * 0.72)));
    const rows = Math.ceil(r.n / columns);
    const dx = w / columns,
      dy = (h - header) / rows;
    const fs = Math.min(24, 0.5 * dy, 0.52 * dx);
    const gap = Math.min(6, Math.max(2, Math.min(dx, dy) / 10));
    const y = compact ? 10 : 17;
    const bar = compact ? 6 : 11;
    const ratio = sums[0] / (sums[0] + sums[1]);
    const middle = w / 2 + 20;
    label(ctx, 'Blue   ' + sums[0], 20, y, blue, compact ? 12 : 17, 'left', w * 0.45, true);
    label(ctx, 'Mint   ' + sums[1], 20 + w, y, mint, compact ? 12 : 17, 'right', w * 0.45, true);
    rect(ctx, 20, y * 2, w * ratio, bar, blue, 0);
    rect(ctx, 20 + w * ratio, y * 2, w * (1 - ratio), bar, mint, 0);
    rect(ctx, middle - 1, 2 * y - 4, 2, bar + 8, white, 0);
    r.indices.forEach((i) => {
      const x = 20 + (i % columns) * dx + gap,
        y = header + Math.floor(i / columns) * dy + gap;
      const selected = k.preview && (i === k.i || i === k.j);
      const color = k.show[i] ? mint : blue;
      const fill = k.show[i] ? '#173e45' : '#213a5b';
      const [value] = r.point(i);
      const a = dx - 2 * gap,
        b = dy - 2 * gap;
      rect(ctx, x, y, a, b, selected ? gold : i === 0 ? dim : color + '63', 5);
      const border = selected ? 2.5 : 1;
      rect(ctx, x + border, y + border, a - 2 * border, b - 2 * border, fill, 4);
      if (dy >= 36) rect(ctx, x + 6, y + b - 9, ((a - 12) * value) / 100, 3, color, 1);
      label(
        ctx,
        String(value),
        x + a / 2,
        y + b / 2 - (dy >= 36 ? 3 : 0),
        selected ? gold : color,
        fs,
        'center',
        a - 2 * border,
        true,
        true,
      );
    });
  },
};
