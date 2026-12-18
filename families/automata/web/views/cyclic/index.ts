import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { slider, choice } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'cyclic',
  width: 176,
  rate: 22,
  start: 134,
  last: 1200,
  starts: ['Random', 'Staircase', 'Uniform'],
  args: ['states', 'threshold', 'neighbors'],
  tools: ['Erase', 'Phase 1', 'Scramble'],
  brush: 2,
  presets: {
    Spirals: { states: 13, threshold: 1, neighbors: 8 },
    Islands: { states: 6, threshold: 2, neighbors: 8 },
    Diamonds: { states: 6, threshold: 1, neighbors: 4 },
  },
  key: [],
  note: 'Every color chases the next in a loop. Probe a site to count the neighbors already one color ahead.',
  controls: {
    states: slider('Colors', 'q', 13, 3, 24, 1),
    threshold: slider('Required', 'k', 1, 1, 5, 1),
    neighbors: choice('Neighbors', [8, 4], 8),
  },
});
