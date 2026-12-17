import type { Benchmark } from '../../../../runtime/api.ts';
import type { Problem, State } from './model.ts';

export function forProblem(p: Problem): Benchmark<State> {
  return {
    workload: { field: 'count', values: [p.count, Math.max(...p.sizes)] },
    sliders: [{ field: 'temperature', min: 0, max: p.limit }],
  };
}
