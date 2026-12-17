import type { Benchmark, StateOf } from '../../../../../runtime/api.ts';
import { benchmark as base } from '../../benchmark.ts';
import type { config } from './index.ts';

export const benchmark = {
  ...base,
  workload: { field: 'walkers', values: [32, 512] },
} satisfies Benchmark<StateOf<typeof config>>;
