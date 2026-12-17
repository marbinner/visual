import type { Benchmark, StateOf } from '../../../../../runtime/api.ts';
import { benchmark as base } from '../../benchmark.ts';
import { last } from '../../graph/model.ts';
import type { config } from './index.ts';

export const benchmark = {
  sliders: [...base.sliders, { field: 'reverse', min: 1, max: last }],
} satisfies Benchmark<StateOf<typeof config>>;
