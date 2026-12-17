import { networkExperiment } from '../../net/config.ts';
import { diagnostics } from '../../net/diagnostics.ts';
export { config } from '../../net/config.ts';
export { contract } from '../../model.ts';
export const create = networkExperiment('tensor-curvature', () => diagnostics(true));
