import { choice } from '../../../../../runtime/lab.ts';
import { cutSpace } from '../../graph/cut-space.ts';
import { experiment } from '../../graph/experiment.ts';
import { config as base } from '../../graph/model.ts';
export { contract } from '../../graph/model.ts';
export const config = {
  ...base,
  parameters: { ...base.parameters, network: choice('Graph', ['cube'], 'cube', ['Cut cube']) },
} as const;
export const create = experiment('annealing-cut-space', cutSpace);
