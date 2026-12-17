import { experiment } from '../../graph/experiment.ts';
import { forecast } from '../../graph/forecast.ts';
export { config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-forecast', forecast);
