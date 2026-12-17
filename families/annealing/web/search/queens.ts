import { gold, mint, rose, white } from '../../../../rendering/chart.ts';
import type { Point } from '../../../../rendering/projection.ts';
import type { Context2D } from '../../../../runtime/api.ts';
import { disk, line, rect } from '../draw.ts';
import { fit, type Puzzle } from './board.ts';

function queen(ctx: Context2D, p: Point, d: number, color: string) {
  if (d < 11) {
    disk(ctx, p, d * 0.32, color, color, 0);
    return;
  }
  ctx.save();
  ctx.translate(...p);
  ctx.scale(d / 30, d / 30);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-7, 6);
  ctx.lineTo(-10, -6);
  ctx.lineTo(-4, -2);
  ctx.lineTo(0, -9);
  ctx.lineTo(4, -2);
  ctx.lineTo(10, -6);
  ctx.lineTo(7, 6);
  ctx.closePath();
  ctx.fill();
  rect(ctx, -8, 7, 16, 2.5, color, 0.8);
  for (const v of [-1, 0, 1]) disk(ctx, [v * 10, v === 0 ? -10 : -7], 1.5, color, color, 0);
  ctx.restore();
}

export const queens: Puzzle = {
  kind: 'queens',
  title: 'Queens',
  size: 'Board size',
  sizes: [4, 6, 8, 10, 12, 16, 20, 24, 32],
  count: 12,
  neighborhoods: ['Any rows', 'Adjacent rows'],
  temp: 3,
  limit: 10,
  metric: 'Pairs',
  move: (_, k) => 'Swap rows ' + (k.i + 1) + ' and ' + (k.j + 1),
  caption: (_, k) =>
    k.preview
      ? 'Rose = attacks   ·   Gold = swap rows'
      : k.value === 0
        ? 'Every queen is safe'
        : 'Rose lines connect attacking pairs',
  draw(frame, b, r, k) {
    const { ctx } = frame,
      n = r.n;
    const { left, top, scale: d } = fit(frame, b, n + 1.4, n + 0.4);
    const pos = (i: number, j = k.show[i]): Point => [left + (j + 1.2) * d, top + (i + 0.7) * d];
    const moving = (i: number) => k.preview && (i === k.i || i === k.j);
    for (const i of r.indices) {
      const y = top + (i + 0.2) * d;
      for (const j of r.indices) {
        const x = left + (j + 0.7) * d;
        const tone = (i + j) % 2;
        const fill = moving(i) ? (tone ? '#594836' : '#463c32') : tone ? '#263b55' : '#152943';
        rect(ctx, x, y, d + 0.4, d + 0.4, fill, 0);
      }
      if (moving(i) && d >= 10) {
        ctx.fillStyle = gold;
        ctx.font = '600 ' + Math.min(12, d * 0.58) + 'px system-ui,sans-serif';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), left + 0.62 * d, y + d * 0.5, d * 0.67);
      }
    }
    const bad = new Set<number>();
    for (let i = 0; i < n; i++)
      for (let j = 0; j < i; j++) {
        if (Math.abs(k.show[i] - k.show[j]) === i - j) {
          bad.add(i);
          bad.add(j);
          line(ctx, pos(i), pos(j), rose, Math.min(2.2, 0.11 * d));
        }
      }
    for (const i of r.indices) {
      const p = pos(i);
      if (moving(i)) {
        const q = pos(i, k.board === 'proposed' ? k.current[i] : k.proposed[i]);
        ctx.setLineDash([3, 4]);
        line(ctx, p, q, gold, 1.3);
        ctx.setLineDash([]);
        disk(ctx, q, d * 0.28, '', gold, 1.4);
        disk(ctx, p, d * 0.445, '#342d24', gold, 1.5);
      }
      queen(ctx, p, d, bad.has(i) ? rose : k.value === 0 ? mint : white);
    }
  },
};
