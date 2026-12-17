import { experiment } from '../../graph/experiment.ts';
import { matrix } from '../../graph/matrix.ts';
export { config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-matrix', matrix);
