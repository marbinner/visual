import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'flock',
  width: 176,
  rate: 42,
  start: 110,
  last: 900,
  starts: ['200 agents', '96 agents', '360 agents'],
  args: ['align', 'cohesion', 'separate'],
  tools: ['Swirl', 'Repel', 'Attract'],
  brush: 0,
  presets: {
    School: { align: 165, cohesion: 110, separate: 240 },
    Drift: { align: 0, cohesion: 0, separate: 0 },
    Clusters: { align: 40, cohesion: 360, separate: 220 },
  },
  key: [
    ['#ffd27f', 'Tracked'],
    ['#62eada', 'Neighbors'],
    ['#90aefa', 'Flock'],
  ],
  note: 'The gold agent follows the same rules as its neighbors. Its ring shows its sensing range. Swirl, attract or repel nearby agents by dragging.',
  controls: {
    align: slider('Alignment', 'a', 165, 0, 500, 5, (v) => (v / 1000).toFixed(3)),
    cohesion: slider('Cohesion', 'b', 110, 0, 450, 5, (v) => (v / 10000).toFixed(4)),
    separate: slider('Separation', 's', 240, 0, 600, 5, (v) => (v / 1000).toFixed(3)),
  },
});
