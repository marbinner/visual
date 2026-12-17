import { search } from '../../search/experiment.ts';
import { configuration } from '../../search/model.ts';
import { tsp } from '../../search/tsp.ts';
export { contract } from '../../search/model.ts';
export const config = configuration(tsp);
export const create = search(tsp);
