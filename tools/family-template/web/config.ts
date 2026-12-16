import type { Config, StateOf } from '../../../runtime/api.ts';
export const config = {
  views: { '2d': 'Wave', '3d': 'Helix' },
  parameters: { turns: { label: 'Turns', min: 1, max: 8, step: 0.1, value: 3 } },
  timeline: { last: 512, rate: 96, start: 512 },
} as const satisfies Config;
export type CurveState = StateOf<typeof config>;
