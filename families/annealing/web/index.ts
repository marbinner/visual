import { experiment } from './graph/experiment.ts';
import { moves } from './graph/moves.ts';
export { config, contract } from './graph/model.ts';
export const create = experiment('annealing', moves);
