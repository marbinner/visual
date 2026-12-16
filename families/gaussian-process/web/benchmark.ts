import type { Benchmark } from '../../../runtime/api.ts';
import type { GPState } from './config.ts';
export const benchmark = {
  workload: { field: 'count', values: [8, 32] },
  sliders: [{ field: 'length', min: 0.04, max: 0.5 }],
  motions: [{ name: 'target', keys: ['ArrowUp', 'ArrowDown'] }],
} satisfies Benchmark<GPState>;
