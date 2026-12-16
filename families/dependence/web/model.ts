import { sample2, type Matrix } from '../../../rendering/linear.ts';
import { choice, normalMath, slider } from '../../../runtime/lab.ts';

export const contract = {
  version: 1,
  functions: { ...normalMath, coordinates: ['seed', 'count'], precision: ['a', 'b', 'residual'] },
} as const;
export const settings = {
  views: { '2d': 'Pairs' },
  layout: 'split',
  seeded: true,
  display: { count: choice('Draws', [128, 512, 2048, 8192], 2048) },
} as const;
export const scales = {
  sx: slider('Spread X', 'σₓ', 1, 0.4, 2, 0.05),
  sy: slider('Spread Y', 'σᵧ', 1.2, 0.4, 2, 0.05),
  rho: slider('Correlation', 'ρ', 0.75, -0.98, 0.98, 0.01),
};
export const position = slider('Position', 'x / σₓ', 0.75, -2.75, 2.75, 0.05);

export function pair(data: Float32Array, { sx, sy, rho }: { sx: number; sy: number; rho: number }) {
  const sd = sy * Math.sqrt(1 - rho * rho);
  const L: Matrix = [sx, 0, rho * sy, sd];
  return { L, sd, beta: (rho * sy) / sx, sample: sample2(data, L) };
}

export function correlation(xs: ArrayLike<number>, ys: ArrayLike<number>) {
  const n = xs.length;
  let sx = 0,
    sy = 0,
    xx = 0,
    yy = 0,
    xy = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i],
      y = ys[i];
    sx += x;
    sy += y;
    xx += x * x;
    yy += y * y;
    xy += x * y;
  }
  return (n * xy - sx * sy) / Math.sqrt((n * xx - sx * sx) * (n * yy - sy * sy));
}
