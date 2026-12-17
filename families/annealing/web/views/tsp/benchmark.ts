import { forProblem } from '../../search/benchmark.ts';
import { tsp } from '../../search/tsp.ts';

export const benchmark = forProblem(tsp);
