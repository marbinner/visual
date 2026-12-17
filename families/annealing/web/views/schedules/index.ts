import { experiment } from '../../graph/experiment.ts';
import { schedules } from '../../graph/schedules.ts';
export { config, contract } from '../../graph/model.ts';
export const create = experiment('annealing-schedules', schedules);
