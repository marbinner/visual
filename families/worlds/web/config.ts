import type { Config, Field, State } from '../../../runtime/api.ts';
import { choice, slider } from '../../../runtime/lab.ts';
import { scoreIDs } from './music/catalog.ts';
import { hz, maxSteps } from './music/score.ts';

export const worlds = [
  ['orbits', 'Resonant orbits'],
  ['crystal', 'Crystal pulse'],
  ['ribbon', 'Möbius loom'],
  ['sphere', 'Twelve gates'],
  ['disk', 'Hyperbolic echoes'],
  ['relay', 'Switchboard'],
] as const;
export type Id = (typeof worlds)[number][0];
export type Settings = State & { step: number; score: string; drive: number; marks: string };
export const gate = (value: 0 | 1 | 2 | 3) =>
  choice('Fire on', [0, 1, 2, 3], value, ['Exactly one', 'Odd count', 'Any input', 'Exactly two']);
export const life = (value: number) => slider('Recovery', 'L', value, 2, 32, 1);
export const repeat = (value: number) =>
  slider('Free interval', 'P', value, 0, 100, 1, (v) => (v ? String(v) : 'Once'));
export const freeLength = 600;
export function setup(
  id: Id,
  start: number,
  parameters: Record<string, Field>,
  display: Record<string, Field> = {},
): Config {
  const planar = id === 'disk' || id === 'relay';
  return {
    views: planar
      ? { '2d': 'Map' }
      : { '3d': 'Orbit', '2d': id === 'crystal' ? 'Slice' : id === 'orbits' ? 'Overhead' : 'Map' },
    seeded: id === 'orbits',
    parameters,
    display,
    timeline: { rate: hz, start, last: maxSteps, label: 'Simulation step', format: (t) => 't ' + t },
    storage: {
      score: { value: id === 'orbits' ? 'original' : 'free', options: scoreIDs },
      drive: { value: 2, options: [0, 1, 2, 3] },
      marks: {
        value: 'x',
        accept: (v: string) => v.length <= 2600 && /^x(?:\.\d{1,5}-\d{1,5})*$/.test(v),
      },
    },
  };
}
