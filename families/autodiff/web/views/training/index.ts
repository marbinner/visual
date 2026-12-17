import { networkExperiment } from '../../net/config.ts';
import { training } from '../../net/training.ts';
export { config } from '../../net/config.ts';
export { contract } from '../../model.ts';
export const create = networkExperiment('tensor-training', training);
