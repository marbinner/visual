import type { Process } from '../../model.ts';
import type { PairState } from './config.ts';

export function moments(kind: Process, s: number, t: number) {
  const bridge = kind === 'bridge';
  const variance = (u: number) => (bridge ? u * (1 - u) : u);
  const a = variance(s),
    b = variance(t);
  const cov = Math.min(s, t) - (bridge ? s * t : 0);
  const rho = a * b === 0 ? null : s === t ? 1 : cov / Math.sqrt(a * b);
  return { a, b, cov, rho, singular: rho === null || s === t };
}

export type Pair = { x: number; y: number; height: number };

// Read one coordinate of the same two vertices from each Rust path. The
// array index is the path identity, independent of the active projection.
export function pairs(data: Float32Array, stride: number, { kind, s, step, count }: PairState) {
  const theory = moments(kind, s / (stride - 1), step / (stride - 1));
  const continuous = kind !== 'symmetric' && !theory.singular;
  const points: Pair[] = [];
  let xx = 0,
    yy = 0,
    xy = 0,
    mx = 0,
    my = 0;
  for (let i = 0; i < count; i++) {
    const x = data[4 * (i * stride + s)],
      y = data[4 * (i * stride + step)];
    const dx = x - mx,
      dy = y - my;
    mx += dx / (i + 1);
    my += dy / (i + 1);
    xx += dx * (x - mx);
    yy += dy * (y - my);
    xy += dx * (y - my);
    let height = 0;
    if (continuous) {
      const { a, b, cov } = theory;
      const squared = (b * x * x - 2 * cov * x * y + a * y * y) / (a * b - cov * cov);
      height = Math.exp(-0.5 * Math.max(0, squared));
    }
    points.push({ x, y, height });
  }
  // For lattice walks the joint law is discrete. In 3D, show the observed
  // frequency of an exact pair relative to the most common pair.
  if (kind === 'symmetric' && !theory.singular) {
    const counts = new Map<number, number>();
    // Grid coordinates are multiples of 1/16 in [-16,16].
    const key = ({ x, y }: Pair) => x * 1024 + y;
    for (const p of points) counts.set(key(p), (counts.get(key(p)) ?? 0) + 1);
    const peak = Math.max(...counts.values());
    for (const p of points) p.height = (counts.get(key(p)) ?? 0) / peak;
  }
  const rho = xx * yy <= 0 ? null : Math.max(-1, Math.min(1, xy / Math.sqrt(xx * yy)));
  return { points, continuous, theory, observed: { cov: xy / (count - 1), rho } };
}
export type Pairs = ReturnType<typeof pairs>;
