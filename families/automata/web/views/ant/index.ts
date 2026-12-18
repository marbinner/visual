import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { choice } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'ant',
  width: 192,
  rate: 360,
  start: 10504,
  last: 24000,
  starts: ['One ant', 'Two ants', 'Speckles'],
  args: ['turns'],
  tools: ['Erase', 'Tile'],
  brush: 1,
  presets: { 'First loop': { step: 4 }, Tangle: { step: 9600 }, Highway: { step: 10800 }, '+104': {} },
  key: [
    ['#79e5df', 'Marked'],
    ['#ffb959', 'Ant'],
  ],
  note: 'Read the current tile, turn right or left, advance its color, then walk one cell. Two ants take turns in a fixed order.',
  controls: { turns: choice('Turn cycle', [0, 1, 2], 0, ['RL', 'LLRR', 'RLRRL']) },
});
