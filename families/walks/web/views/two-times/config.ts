import type { Config, StateOf } from '../../../../../runtime/api.ts';
import { processField } from '../../model.ts';
const last = 256;
export const time = (step: number) => (step / last).toFixed(3);

export const config = {
  layout: 'split',
  views: { '2d': 'Paired values', '3d': 'Joint distribution' },
  parameters: {
    kind: processField,
    s: { label: 'Time', symbol: 's', min: 0, max: last, step: 1, value: 64, format: time },
    path: { label: 'Selected path', min: 1, max: 256, step: 1, value: 1, limitBy: 'count' },
  },
  display: {
    count: { label: 'Paths', options: [8, 24, 64, 128, 256], value: 64 },
    contours: { label: 'Contours', value: true },
  },
  seeded: true,
  timeline: {
    last,
    start: 208,
    rate: 32,
    label: 'Time t',
    format: (step: number) => 't = ' + time(step),
  },
} as const satisfies Config;
export type PairState = StateOf<typeof config>;
