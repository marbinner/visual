import { createView } from '../../board.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
export const { config, create } = createView({
  kind: 'sandpile',
  width: 96,
  rate: 48,
  start: 220,
  last: 1200,
  starts: ['Empty bed', '2 per cell', '3 per cell'],
  args: ['pile', 'rain'],
  tools: ['Remove', '+4 grains', '+256 grains'],
  brush: 2,
  presets: {
    'Single drop': { pile: 100, rain: 0, initial: 0 },
    Cascade: { pile: 100, rain: 0, initial: 2 },
    Hourglass: { pile: 8000, rain: 15, initial: 0 },
  },
  key: [
    ['#426aba', '1'],
    ['#55dec1', '2'],
    ['#ffba63', '3'],
    ['#fff5c4', '4+'],
  ],
  note: 'Each batch of four sends one grain in each direction. All sites topple in parallel. The grid has open edges. Removed grains count as lost.',
  controls: {
    pile: slider('Center load', '', 4000, 0, 24000, 100),
    rain: slider('Added per tick', '', 8, 0, 32, 1),
  },
});
