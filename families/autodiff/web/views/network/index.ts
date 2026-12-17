import { networkExperiment } from '../../net/config.ts';
import { inspector } from '../../net/inspect.ts';
export { config } from '../../net/config.ts';
export { contract } from '../../model.ts';
export const create = networkExperiment('tensor-network', () => inspector);
