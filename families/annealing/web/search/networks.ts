import { network, ring } from '../network.ts';
import { fit, type Puzzle } from './board.ts';
import type { Step } from './model.ts';

export function selected(k: Step) {
  return k.i === k.j ? [k.i] : [k.i, k.j];
}
export const draw: Puzzle['draw'] = (frame, b, r, k) => {
  const n = r.n,
    cut = r.kind === 'maxcut',
    four = n === 4;
  const { x, y, scale } = fit(frame, b, 2, 2);
  const radius = Math.max(4, Math.min(24, scale * Math.min(0.2, (cut ? 1.58 : 2.1) / n)));
  const ry = Math.max(1, scale - radius - 6),
    rx = ry * Math.min(1.55, b.w / b.h);
  const size = four ? Math.SQRT2 : 1;
  const pos = ring(n, x, y, rx * size, ry * size);
  network(frame.ctx, pos, radius, k.show, r.edges, k.preview ? selected(k) : [], cut);
};
export const choice = (k: Step) =>
  selected(k)
    .map((i) => i + 1)
    .join(' and ');
