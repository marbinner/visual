import { experiment } from '../../graph/experiment.ts';
import { temperature } from '../../graph/temperature.ts';
export { config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-temperature', temperature);
