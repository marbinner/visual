import type { ModelOf } from '../../../runtime/api.ts';
import { choice, normalMath } from '../../../runtime/lab.ts';
import { floats, memo } from '../../../runtime/model.ts';
export const contract = {
  version: 1,
  functions: {
    ...normalMath,
    pairs: ['seed', 'count'],
    matchings: ['x', 'y', 'index'],
    langevin: ['seed', 'count', 'separation', 'variance', 'rate', 'step'],
  },
} as const;
export const settings = {
  views: { '2d': 'Identity' },
  layout: 'split',
  seeded: true,
  display: { count: choice('Draws', [256, 2048, 8192, 32768], 8192) },
} as const;
export function source(model: ModelOf<typeof contract>) {
  return memo((seed: number, count: number) =>
    floats(model, model.pairs(seed, count), 2 * count).slice(),
  );
}
export const powers = (n: number) =>
  String(n)
    .split('')
    .map((v) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(v)])
    .join('');
