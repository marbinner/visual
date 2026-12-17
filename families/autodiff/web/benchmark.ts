import type { Benchmark, StateOf } from '../../../runtime/api.ts';
import type { config } from './index.ts';
export const benchmark = {
  sliders: [{ field: 'feature', min: 0, max: 3 }],
  motions: [{ name: 'next cell', keys: [']', '['] }],
} satisfies Benchmark<StateOf<typeof config>>;
