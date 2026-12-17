import { equilibrium } from '../../graph/equilibrium.ts';
import { experiment } from '../../graph/experiment.ts';
export { timePlots as config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-equilibrium', equilibrium);
