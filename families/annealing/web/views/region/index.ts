import { experiment } from '../../graph/experiment.ts';
import { region } from '../../graph/region.ts';
export { timePlots as config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-region', region);
