import type { Benchmark } from '../../../runtime/api.ts';
import type { WalkState } from './config.ts';

export const benchmark = {
  workload: { field: 'count', values: [24, 256] },
  sliders: [{ field: 'sigma', min: 0.16, max: 1.84 }],
} satisfies Benchmark<WalkState>;
