import { choice, normalMath } from '../../../runtime/lab.ts';

export const contract = {
  version: 1,
  functions: {
    ...normalMath,
    propagate: ['seed', 'width', 'kind', 'gain', 'bias'],
    contributions: ['seed', 'width', 'kind', 'count'],
    features_grid: ['seed', 'width', 'draws'],
    limit_grid: ['seed', 'draws'],
    correlation: ['seed', 'width', 'kind', 'start', 'bias'],
    kernel: ['kind', 'c'],
  },
} as const;
export const settings = { views: { '2d': 'Network' }, layout: 'split', seeded: true } as const;
export const width = choice('Width', [32, 64, 128, 256, 512, 1024, 2048], 256);
export const timeline = {
  start: 12,
  last: 64,
  rate: 6,
  label: 'Network depth',
  format: (n: number) => 'Layer ' + n,
};
