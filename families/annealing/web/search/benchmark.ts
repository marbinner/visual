import type { Benchmark } from '../../../../runtime/api.ts';
import type { State } from './model.ts';
export const benchmark = {
  sliders: [{ field: 'temperature', min: 0, max: 8 }],
} satisfies Benchmark<State>;
