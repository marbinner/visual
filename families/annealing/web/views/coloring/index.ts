import { coloring } from '../../search/coloring.ts';
import { search } from '../../search/experiment.ts';
import { configuration } from '../../search/model.ts';
export { contract } from '../../search/model.ts';
export const config = configuration(coloring);
export const create = search(coloring);
