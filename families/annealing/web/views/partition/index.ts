import { search } from '../../search/experiment.ts';
import { configuration } from '../../search/model.ts';
import { partition } from '../../search/partition.ts';
export { contract } from '../../search/model.ts';
export const config = configuration(partition);
export const create = search(partition);
