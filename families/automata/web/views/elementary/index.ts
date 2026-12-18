import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'elementary',
  width: 240,
  rate: 26,
  start: 118,
  last: 960,
  starts: ['Single cell', 'Random', 'Two cells', 'Blank'],
  args: ['rule'],
  tools: ['Erase', 'Add bit'],
  brush: 1,
  presets: {
    'Rule 30': { rule: 30 },
    'Rule 90': { rule: 90 },
    'Rule 110': { rule: 110 },
    'Rule 184': { rule: 184 },
    'Rule 22': { rule: 22 },
  },
  key: [
    ['#8af2dc', 'On'],
    ['#ffce72', 'Newest row'],
  ],
  note: 'Each row reads the row above it. Toggle the outputs to invent a rule. Drawing always changes the newest row.',
  controls: { rule: slider('Rule', 'R', 90, 0, 255, 1) },
});
