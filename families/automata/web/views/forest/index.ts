import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'forest',
  width: 168,
  rate: 20,
  start: 30,
  last: 1200,
  starts: ['Center spark', 'Fire front', 'No spark'],
  args: ['growth', 'lightning', 'density'],
  tools: ['Clear', 'Tree', 'Ignite'],
  brush: 2,
  presets: {
    Sparse: { growth: 0, lightning: 0, density: 47 },
    Dense: { growth: 0, lightning: 0, density: 78 },
    Wildfire: { growth: 180, lightning: 120, density: 72 },
  },
  key: [
    ['#4dd2a1', 'Trees'],
    ['#ffda77', 'Fire'],
    ['#e57256', 'Ash'],
  ],
  note: 'Fire crosses shared edges only. A burning tree disappears next tick. Lightning is the ignition probability per tree per tick in parts per million.',
  controls: {
    growth: slider('Regrowth', 'p', 140, 0, 800, 10, (v) => (v / 100).toFixed(1) + '%'),
    lightning: slider('Lightning', 'f', 100, 0, 1000, 10, (v) => v + ' ppm'),
    density: slider('Initial trees', '', 68, 0, 100, 1, (v) => v + '%'),
  },
});
