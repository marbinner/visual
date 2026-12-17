import { search } from '../../search/experiment.ts';
import { configuration } from '../../search/model.ts';
import { queens } from '../../search/queens.ts';
export { contract } from '../../search/model.ts';
export const config = configuration(queens);
export const create = search(queens);
