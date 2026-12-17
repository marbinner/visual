import { experiment } from '../../graph/experiment.ts';
import { memory } from '../../graph/memory.ts';
export { config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-memory', memory);
