import { choice, normalMath } from '../../../runtime/lab.ts';
export const contract = {
  version: 1,
  functions: {
    ...normalMath,
    trials: ['seed', 'count', 'terms', 'kind', 'rho'],
    galton: ['seed', 'count', 'rows', 'p'],
    disk: ['seed', 'count', 'r'],
    mix_pdf: ['x', 'kind', 'fraction'],
    entropy_stats: ['seed', 'count', 'kind', 'fraction'],
  },
} as const;
export const settings = {
  layout: 'split',
  seeded: true,
  views: { '2d': 'Comparison' },
  display: { count: choice('Trials', [256, 1024, 4096, 8192], 4096) },
} as const;
