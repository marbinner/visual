import { blue, dim, gold, mint, night, rose, white } from '../../../../rendering/chart.ts';
import type { Point } from '../../../../rendering/projection.ts';
import { disk, label, line } from '../draw.ts';
import { fit, type Puzzle } from './board.ts';

function edges(order: Uint8Array) {
  const pairs = new Map<number, [number, number]>();
  order.forEach((i, k) => {
    const j = order[(k + 1) % order.length];
    pairs.set(Math.min(i, j) * 32 + Math.max(i, j), [i, j]);
  });
  return pairs;
}
export const tsp: Puzzle = {
  kind: 'tsp',
  title: 'Tour',
  size: 'Cities',
  sizes: [6, 8, 10, 12, 16, 20, 24, 32],
  count: 12,
  neighborhoods: ['2-opt', 'Swap stops'],
  temp: 24,
  limit: 120,
  metric: 'Length',
  move: (r, k) =>
    r.alternate
      ? 'Swap stops ' + (k.i + 1) + ' and ' + (k.j + 1)
      : 'Reverse stops ' + (k.i + 1) + '–' + (k.j + 1),
  caption: (r, k) =>
    k.board === 'proposed'
      ? 'Gold edges complete the proposed tour'
      : k.preview
        ? 'Rose = remove   ·   Dashed gold = add'
        : r.n + ' cities   ·   City 1 anchors the loop',
  draw(frame, b, r, k) {
    const { ctx } = frame;
    const points = r.indices.map(r.point);
    const xs = points.map((q) => q[0]),
      ys = points.map((q) => q[1]);
    const x0 = Math.min(...xs),
      y0 = Math.min(...ys);
    const { scale, left, top } = fit(frame, b, Math.max(...xs) - x0 + 15, Math.max(...ys) - y0 + 15);
    const pos = points.map(([a, c]): Point => [
      left + (a - x0 + 7.5) * scale,
      top + (c - y0 + 7.5) * scale,
    ]);
    const radius = Math.min(14, scale * 4.1);
    ctx.lineCap = 'round';
    const old = edges(k.current),
      added = edges(k.proposed);
    const changed = new Set<number>();
    const draw = (a: number, d: number, color: string, w: number) => line(ctx, pos[a], pos[d], color, w);
    for (const [id, [a, d]] of edges(k.show)) {
      if (k.preview && !(old.has(id) && added.has(id))) continue;
      draw(a, d, k.board === 'record' ? mint : blue, r.n > 20 ? 1.8 : 2.3);
    }
    if (k.preview) {
      for (const [id, [a, d]] of old)
        if (!added.has(id)) {
          changed.add(a);
          changed.add(d);
          if (k.board === 'current') draw(a, d, rose, 2.9);
        }
      if (k.board === 'current') ctx.setLineDash([6, 5]);
      for (const [id, [a, d]] of added)
        if (!old.has(id)) draw(a, d, gold, k.board === 'proposed' ? 3.7 : 2.1);
      ctx.setLineDash([]);
    }
    for (const [i, p] of pos.entries()) {
      const mark = changed.has(i);
      const color = mark ? gold : i === 0 ? mint : dim;
      if (i === 0) disk(ctx, p, radius + 3, '', mint, 1);
      disk(ctx, p, radius, mark ? color : '#182e48', color, 1.7);
      if (radius >= 7.5)
        label(
          ctx,
          String(i + 1),
          p[0],
          p[1],
          mark ? night : white,
          Math.min(12, radius + 1),
          'center',
          radius * 1.65,
          true,
        );
    }
  },
};
