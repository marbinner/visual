import type { Benchmark } from '../../../../../runtime/api.ts';
import type { PairState } from './config.ts';
export const benchmark = {
  workload: { field: 'count', values: [64, 256] },
  sliders: [{ field: 's', min: 0, max: 256 }],
} satisfies Benchmark<PairState>;
