import { createView } from './board.ts';
export { contract } from './model.ts';
import { slider } from '../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'life',
  width: 152,
  rate: 16,
  start: 34,
  last: 1200,
  starts: ['Random', 'Glider', 'Blinker', 'R-pentomino', 'Ten in a row', 'Blank'],
  args: ['birth', 'survive', 'density'],
  tools: ['Erase', 'Cell', 'Brush', 'Glider', 'Blinker'],
  brush: 3,
  presets: {
    Life: { birth: 8, survive: 12 },
    HighLife: { birth: 72, survive: 12 },
    Seeds: { birth: 4, survive: 0 },
    Replicator: { birth: 170, survive: 170 },
    'Day & Night': { birth: 456, survive: 472 },
  },
  key: [
    ['#ffdc90', 'Born'],
    ['#62e8dd', 'Alive'],
    ['#375a99', 'Trail'],
  ],
  note: 'Toggle counts in either row. Birth applies to empty sites and survival to live ones. Probe a cell to predict its next state.',
  controls: { density: slider('Live at start', '', 34, 0, 100, 1, (v) => v + '%') },
});
