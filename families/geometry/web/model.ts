import type { Matrix } from '../../../rendering/linear.ts';
import type { ModelOf } from '../../../runtime/api.ts';
import { choice, normalMath, slider } from '../../../runtime/lab.ts';
import { floats } from '../../../runtime/model.ts';
export const contract = {
  version: 1,
  functions: { ...normalMath, coordinates: ['seed', 'count'], decompose: ['a', 'c', 'b'] },
} as const;
export type Geometry = ModelOf<typeof contract>;
export const settings = {
  views: { '2d': 'Geometry' },
  layout: 'split',
  seeded: true,
  display: {
    count: choice('Draws', [128, 512, 2048, 8192], 2048),
    points: { label: 'Samples', value: true },
  },
} as const;
export const covariance = {
  sx: slider('Spread X', 'σₓ', 1.4, 0.25, 2.5, 0.05),
  sy: slider('Spread Y', 'σᵧ', 0.8, 0.25, 2.5, 0.05),
  rho: slider('Correlation', 'ρ', 0.65, -0.98, 0.98, 0.01),
};
export const rotation = slider('Direction', 'θ', 30, -90, 90, 1, (v) => v + '°');
export function factor(model: Geometry, a: number, c: number, b: number) {
  const [large, small, theta, x, y, z] = floats(model, model.decompose(a, c, b), 6);
  const L: Matrix = [x, 0, y, z];
  return { large, small, theta, L, valid: small >= 0 };
}
export function axes(model: Geometry, { sx, sy, rho }: { sx: number; sy: number; rho: number }) {
  return factor(model, sx * sx, sx * sy * rho, sy * sy);
}

export function draws(model: Geometry) {
  let previous = '',
    data: Float32Array;
  return ({ seed, count }: { seed: number; count: number }) => {
    const key = seed + '/' + count;
    if (previous !== key) {
      // Copy this small source once. The next decomposition reuses Wasm output.
      data = floats(model, model.coordinates(seed, count), count * 3).slice();
      previous = key;
    }
    return data;
  };
}
