import type { Config, StateOf } from '../../../runtime/api.ts';
import { maxSites, steps, validSites } from './observations.ts';

const coordinate = { min: 0, max: steps, step: 1 };
export const config = {
  layout: 'split',
  views: { '2d': 'Covariance map', '3d': 'Covariance surface' },
  parameters: {
    kernel: {
      label: 'Kernel',
      value: 'rbf',
      options: ['rbf', 'brownian'],
      labels: ['Smooth (RBF)', 'Brownian'],
    },
    length: { label: 'Length scale', symbol: 'ℓ', value: 0.16, min: 0.03, max: 0.65, step: 0.01 },
    noise: { label: 'Observation noise', symbol: 'σ', value: 0.1, min: 0, max: 0.5, step: 0.01 },
  },
  display: {
    count: { label: 'Draws', value: 8, options: [1, 4, 8, 16, 32] },
    band: { label: '95% band', value: true },
  },
  storage: {
    obs: { value: 'none', accept: validSites },
    selected: { min: 0, max: maxSites - 1, step: 1, value: 0 },
    s: { ...coordinate, value: 76 },
    t: { ...coordinate, value: 95 },
  },
  seeded: true,
} as const satisfies Config;
export type GPState = StateOf<typeof config>;
