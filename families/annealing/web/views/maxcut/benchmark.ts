import { forProblem } from '../../search/benchmark.ts';
import { maxcut } from '../../search/maxcut.ts';

export const benchmark = forProblem(maxcut);
