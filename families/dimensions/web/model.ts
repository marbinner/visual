import { fmt, type Extent } from '../../../rendering/chart.ts';
import { moments, histogram } from '../../../rendering/stats.ts';
import type { ModelOf } from '../../../runtime/api.ts';
import { choice, normalMath } from '../../../runtime/lab.ts';
import { floats, memo } from '../../../runtime/model.ts';

export const contract = {
  version: 1,
  functions: {
    ...normalMath,
    radial: ['d', 'r'],
    region: ['d', 'left', 'right'],
    median: ['d'],
    angular: ['d', 'degrees'],
    ensemble: ['seed', 'd', 'kind', 'count'],
    spectrum: ['seed', 'd', 'observations'],
  },
} as const;
export const settings = {
  views: { '2d': 'Distribution' },
  seeded: true,
  layout: 'split',
  display: {
    count: choice('Draws', [256, 2048, 8192, 32768], 8192),
  },
} as const;

export const dimension = choice(
  'Dimensions',
  [2, 3, 5, 10, 20, 50, 100, 250, 500, 1000, 2500, 5000, 10000],
  100,
);
export type Model = ModelOf<typeof contract>;

export function draws(model: Model, seed: number, d: number, count: number, kind = 0) {
  return floats(model, model.ensemble(seed, d, kind, count), count);
}

export function radii(model: Model) {
  return memo((seed: number, d: number, count: number) => {
    const values = draws(model, seed, d, count);
    const ref = Math.sqrt(d);
    const range: Extent = [Math.max(0, ref - 3.1), ref + 3.1];
    const hist = histogram(values, range, 60);
    const stats = moments(values);
    const mode = Math.sqrt(d - 1);
    const info = 'Sample mean ' + fmt(stats.mean) + ' · SD ' + fmt(stats.sd);
    const median = model.median(d);
    return { values, ref, range, hist, stats, mode, median, info };
  });
}
