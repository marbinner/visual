import type { Benchmark } from '../../../runtime/api.ts';
import type { CurveState } from './config.ts';

export const benchmark = {
  sliders: [{ field: 'turns', min: 1, max: 8 }],
} satisfies Benchmark<CurveState>;
