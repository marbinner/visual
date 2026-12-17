import { choice } from '../../../../../runtime/lab.ts';
import { ensemble } from '../../graph/ensemble.ts';
import { experiment } from '../../graph/experiment.ts';
import { config as base } from '../../graph/model.ts';
export { contract } from '../../graph/model.ts';
export const config = {
  ...base,
  parameters: { walkers: choice('Walks', [1, 8, 32, 128, 512], 32), ...base.parameters },
  storage: {
    ...base.storage,
    score: { value: 'mass', accept: (v: string) => v === 'mass' || v === 'hit' },
  },
} as const;
export const create = experiment('annealing-ensemble', ensemble);
