import type { Config, StateOf } from '../../../runtime/api.ts';
import { processField } from './model.ts';

export const config = {
  views: { '2d': 'Planar paths', '3d': 'Spatial paths' },
  parameters: {
    kind: processField,
    sigma: { label: 'Volatility', symbol: 'σ', min: 0.1, max: 2.5, step: 0.01, value: 1 },
    drift: { label: 'Drift along x', symbol: 'μ', min: -2, max: 2, step: 0.01, value: 0 },
  },
  display: {
    radius: { label: 'RMS radius', value: true },
    tips: { label: 'Endpoints', value: true },
    count: { label: 'Paths', options: [1, 8, 24, 64, 128, 256], value: 24 },
  },
  seeded: true,
  timeline: { last: 256, rate: 32, start: 184 },
} as const satisfies Config;
export type WalkState = StateOf<typeof config>;
