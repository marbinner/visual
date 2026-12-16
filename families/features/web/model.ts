import type { ModelOf } from '../../../runtime/api.ts';
import { choice, normalMath } from '../../../runtime/lab.ts';
import { floats, memo } from '../../../runtime/model.ts';
export const contract = {
  version: 1,
  functions: {
    ...normalMath,
    normals: ['seed', 'count'],
    expansion: ['kind', 'scale'],
    spectrum: ['seed', 'd', 'n'],
    mean_max: ['d'],
  },
} as const;
export const settings = { views: { '2d': 'Compare' }, layout: 'split', seeded: true } as const;
export const display = { count: choice('Trials', [512, 2048, 8192, 32768], 8192) };
type Model = ModelOf<typeof contract>;
export function draws(model: Model) {
  return memo((seed: number, count: number) => floats(model, model.normals(seed, count), count).slice());
}
export const activations = ['relu', 'sign', 'sin', 'square', 'tanh'] as const;
export const labels = ['ReLU', 'Sign', 'Sine', 'Square', 'Tanh'];
export type FunctionName = (typeof activations)[number];
export function activation(name: FunctionName): (z: number) => number {
  switch (name) {
    case 'relu':
      return (z) => Math.max(z, 0);
    case 'sign':
      return Math.sign;
    case 'sin':
      return Math.sin;
    case 'square':
      return (z) => z * z;
    case 'tanh':
      return Math.tanh;
  }
}
export function expand(model: Model) {
  return memo((name: FunctionName, beta: number) => {
    const coefficients = floats(model, model.expansion(activations.indexOf(name), beta), 67).slice();
    return {
      coefficients: coefficients.subarray(0, 33),
      norm: coefficients[33],
      errors: coefficients.subarray(34),
    };
  });
}
