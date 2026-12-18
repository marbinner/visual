import type { Config, Field, CreateContext, Context2D } from '../../../runtime/api.ts';
import { choice } from '../../../runtime/lab.ts';
import type { Board, Fields, Engine } from './model.ts';
import { validMarks } from './model.ts';

type Classic =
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
type Invention = 'script' | 'glass' | 'rewind' | 'rails' | 'lace' | 'choir';
export type Kind = Classic | Invention;
export interface Artwork {
  smooth?: boolean;
  display?: Record<string, Field>;
  panel?(ctx: CreateContext<Engine, Board>, container: HTMLElement): (s: Board) => void;
  pixels(s: Board, f: Fields, buf: Uint32Array): { rows: [string, string | number][]; formula: string };
  inspect(s: Board, f: Fields, cell: number): string;
  draw?(g: Context2D, s: Board, f: Fields, cell: number, u: number): void;
  key?(s: Board): [string, string][];
}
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
  script: 10,
  glass: 11,
  rewind: 12,
  rails: 13,
  lace: 14,
  choir: 15,
};
export type Spec = ({ kind: Classic; art?: never } | { kind: Invention; art: Artwork }) & {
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
};
export function configure(s: Spec): Config {
  const mask = (value: number) => ({ value, min: 0, max: 511, step: 1 });
  return {
    views: { '2d': 'Simulation' },
    seeded: s.kind !== 'waves' && s.kind !== 'sandpile',
    display: {
      ...(['life', 'brain', 'forest', 'flock'].includes(s.kind)
        ? { trails: { label: 'Trails', value: true } }
        : {}),
      ...s.art?.display,
      ...(!s.art?.smooth && !['reaction', 'waves', 'flock'].includes(s.kind)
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
