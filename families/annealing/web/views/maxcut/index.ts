import { search } from '../../search/experiment.ts';
import { maxcut } from '../../search/maxcut.ts';
import { configuration } from '../../search/model.ts';
export { contract } from '../../search/model.ts';
export const config = configuration(maxcut);
export const create = search(maxcut);
