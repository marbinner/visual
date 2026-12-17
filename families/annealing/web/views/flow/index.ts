import { experiment } from '../../graph/experiment.ts';
import { flow } from '../../graph/flow.ts';
export { timePlots as config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-flow', flow);
