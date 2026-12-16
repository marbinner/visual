import { sequence } from '../../../rendering/stats.ts';
import type { ModelOf } from '../../../runtime/api.ts';
import { choice, normalMath, slider } from '../../../runtime/lab.ts';
import { floats, memo } from '../../../runtime/model.ts';

export const contract = {
  version: 1,
  functions: {
    ...normalMath,
    observations: ['seed', 'count'],
    statistics: ['seed', 'n', 'count'],
    chi_density: ['df', 'x'],
    t_density: ['df', 't'],
    t_mass: ['df', 't'],
    critical: ['df', 'prob'],
    posterior: ['seed', 'truth', 'noise', 'prior', 'spread', 'count'],
    regression: ['x', 'y', 'noise', 'prior', 'n'],
  },
} as const;
export type Model = ModelOf<typeof contract>;
export const settings = { views: { '2d': 'Inference' }, layout: 'split', seeded: true } as const;
export const trials = { count: choice('Replicates', [256, 1024, 4096, 16384], 4096) };
export const size = slider('Sample size', 'n', 8, 3, 200, 1);

export function replicates(model: Model) {
  return memo((seed: number, n: number, count: number) => {
    const data = floats(model, model.statistics(seed, n, count), count * 2);
    const mean = sequence(count, (i) => data[i * 2]);
    const variance = sequence(count, (i) => data[i * 2 + 1]);
    const t = sequence(count, (i) => mean[i] * Math.sqrt(n / variance[i]));
    return { mean, variance, t };
  });
}
