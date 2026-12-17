import { slider } from '../../../../../runtime/lab.ts';
import { experiment } from '../../graph/experiment.ts';
import { config as base, last } from '../../graph/model.ts';
import { order } from '../../graph/order.ts';
export { contract } from '../../graph/model.ts';
export const config = {
  ...base,
  parameters: { reverse: slider('Steps to reverse', 'm', 128, 1, last, 1), ...base.parameters },
} as const;
export const create = experiment('annealing-order', order);
