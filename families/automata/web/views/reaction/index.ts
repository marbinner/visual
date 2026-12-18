import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'reaction',
  width: 152,
  rate: 100,
  start: 184,
  last: 2048,
  starts: ['Many seeds', 'Single seed', 'Scattered'],
  args: ['feed', 'kill'],
  tools: ['Clear B', 'Inject B'],
  brush: 1,
  presets: {
    Coral: { feed: 550, kill: 620 },
    Mitosis: { feed: 260, kill: 610 },
    Worms: { feed: 370, kill: 600 },
    Holes: { feed: 300, kill: 550 },
  },
  key: [
    ['#365699', 'Low B'],
    ['#6df8e7', 'Medium'],
    ['#ffca79', 'High B'],
  ],
  note: 'B grows by consuming A. Feed replenishes A and both rates remove B. Inject a small patch, then watch its edges.',
  controls: {
    feed: slider('Feed', 'F', 550, 100, 800, 1, (v) => (v / 10000).toFixed(4)),
    kill: slider('Removal', 'k', 620, 400, 750, 1, (v) => (v / 10000).toFixed(4)),
  },
});
