import { blue, gold, mint, night, purple, rose, white } from '../../../rendering/chart.ts';
import type { Point } from '../../../rendering/projection.ts';
import type { Context2D } from '../../../runtime/api.ts';
import { disk, label, line } from './draw.ts';

type Edge = readonly [number, number, number];
const colors = [blue, mint, purple];

// Positions are fixed throughout the run. Color is the assignment, the
// number identifies the vertex within the optimization problem.
export function ring(n: number, cx: number, cy: number, rx: number, ry: number) {
  return Array.from({ length: n }, (_, i): Point => {
    const a = (Math.PI * 2 * i) / n + (n === 4 ? -Math.PI * 0.75 : -Math.PI / 2);
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });
}

export function network(
  ctx: Context2D,
  pos: Point[],
  radius: number,
  values: ArrayLike<number>,
  edges: ReadonlyArray<Edge>,
  focus: number[],
  cut: boolean,
) {
  const size = pos.length;
  const marked = (i: number) => focus.includes(i);
  const names: Edge[] = [];
  const conflict = (i: number, j: number) => values[i] === values[j];
  // Draw high-cost edges last, over the quieter satisfied constraints.
  for (const hot of [false, true]) {
    for (const e of edges) {
      const [i, j, w] = e;
      if (conflict(i, j) !== hot) continue;
      const active = marked(i) || marked(j);
      const thick = cut ? 0.8 + 0.64 * w : 1.65;
      const color = hot ? rose : cut ? mint : '#6585ac';
      ctx.globalAlpha = active || size === 4 ? 1 : hot ? 0.85 : 0.45;
      if (hot) ctx.setLineDash([7, 4]);
      line(ctx, pos[i], pos[j], color, thick + (active ? 1.3 : hot ? 0.6 : 0));
      if (hot) ctx.setLineDash([]);
      if (cut && (active || size <= 6)) names.push(e);
    }
  }
  ctx.globalAlpha = 1;
  // Keep number labels off vertices and off each other even when
  // several incident edges run close together on a narrow screen.
  const placed: Point[] = [];
  const r = Math.max(7, Math.min(11, radius * 0.69));
  for (const [i, j, w] of names) {
    const [x, y] = pos[i],
      [u, v] = pos[j];
    const candidates = size === 4 && j - i === 2 ? [0.3, 0.7] : [0.5, 0.36, 0.64, 0.24, 0.76];
    for (const f of candidates) {
      const a = x + (u - x) * f,
        b = y + (v - y) * f;
      if (
        placed.some(([x, y]) => Math.hypot(x - a, y - b) < 2 * r + 2) ||
        pos.some(([x, y]) => Math.hypot(x - a, y - b) < radius + r + 4)
      )
        continue;
      placed.push([a, b]);
      disk(ctx, [a, b], r, night, conflict(i, j) ? rose : mint, 1.2);
      label(ctx, String(w), a, b, white, r + 2, 'center', 2 * r, true);
      break;
    }
  }
  for (const [i, p] of pos.entries()) {
    if (marked(i)) disk(ctx, p, radius + 4, '#332f2b', gold, 2.2);
    const color = colors[values[i]];
    disk(ctx, p, radius, color, night, 1.5);
    if (cut && i === 0) disk(ctx, p, radius - 3, '', night, 1);
    label(
      ctx,
      String(i + 1),
      ...p,
      night,
      Math.max(9, Math.min(16, radius * 0.9)),
      'center',
      radius * 1.6,
      true,
    );
  }
}
