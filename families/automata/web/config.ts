import type { Config, Field } from '../../../runtime/api.ts';
import { choice } from '../../../runtime/lab.ts';
import { validMarks } from './model.ts';

export type Kind =
  | 'life'
  | 'elementary'
  | 'brain'
  | 'cyclic'
  | 'ant'
  | 'forest'
  | 'sandpile'
  | 'reaction'
  | 'waves'
  | 'flock';
const ids: Record<Kind, number> = {
  life: 0,
  elementary: 1,
  brain: 2,
  cyclic: 3,
  ant: 4,
  forest: 5,
  sandpile: 6,
  reaction: 7,
  waves: 8,
  flock: 9,
};
export interface Spec {
  kind: Kind;
  width: number;
  rate: number;
  start: number;
  last: number;
  starts: string[];
  args: string[];
  controls: Record<string, Field>;
  tools: string[];
  brush: number;
  presets: Record<string, Record<string, number>>;
  key: [string, string][];
  note: string;
}
export function configure(s: Spec): Config {
  const mask = (value: number) => ({ value, min: 0, max: 511, step: 1 });
  return {
    views: { '2d': 'Simulation' },
    seeded: s.kind !== 'waves' && s.kind !== 'sandpile',
    display: {
      ...(['life', 'brain', 'forest', 'flock'].includes(s.kind)
        ? { trails: { label: 'Trails', value: true } }
        : {}),
      ...(!['reaction', 'waves', 'flock'].includes(s.kind)
        ? { lattice: { label: 'Grid lines', value: true } }
        : {}),
    },
    timeline: { label: 'Time step', rate: s.rate, start: s.start, last: s.last },
    parameters: {
      initial: choice(
        'Start',
        s.starts.map((_, i) => i),
        0,
        s.starts,
      ),
      ...s.controls,
    },
    storage: {
      ...(s.kind === 'life' ? { birth: mask(8), survive: mask(12) } : {}),
      marks: {
        value: 'x',
        accept: (v: string) => validMarks(v, (s.width * s.width) / 2, s.last, s.tools.length - 1),
      },
      pace: { value: 1, options: [0.125, 0.5, 1, 2, 4] },
    },
  };
}
export const kindId = (spec: Spec) => ids[spec.kind];
