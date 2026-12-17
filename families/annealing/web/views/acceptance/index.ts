import { acceptance } from '../../graph/acceptance.ts';
import { experiment } from '../../graph/experiment.ts';
export { config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-acceptance', acceptance);
