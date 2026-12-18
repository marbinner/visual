import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'brain',
  width: 152,
  rate: 20,
  start: 32,
  last: 1200,
  starts: ['Random', 'Launch array', 'Blank'],
  args: ['threshold', 'density'],
  tools: ['Erase', 'Spark', 'Cluster'],
  brush: 2,
  presets: {
    Pairs: { threshold: 2, initial: 0 },
    'Single trigger': { threshold: 1, initial: 0 },
    Array: { initial: 1, threshold: 2 },
  },
  key: [
    ['#d4fbff', 'Firing'],
    ['#b089ff', 'Resting'],
    ['#365494', 'Trail'],
  ],
  note: 'A firing cell must rest for one tick. Only quiet cells listen to the eight neighbors. Trails show recently quiet sites.',
  controls: {
    threshold: slider('Firing neighbors', 'k', 2, 1, 6, 1),
    density: slider('Initial sparks', '', 18, 0, 60, 1, (v) => v + '%'),
  },
});
