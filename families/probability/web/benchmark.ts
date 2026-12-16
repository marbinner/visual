import type { Benchmark } from '../../../runtime/api.ts';
import type { GaussianState } from './config.ts';

export const benchmark = {
  workload: { field: 'count', values: [10_000, 100_000] },
  sliders: [{ field: 'rho', min: -0.84, max: 0.84 }],
} satisfies Benchmark<GaussianState>;
