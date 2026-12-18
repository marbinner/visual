import { createView } from '../../board.ts';
import type { Artwork } from '../../config.ts';
export { contract } from '../../model.ts';
import { slider, choice } from '../../../../../runtime/lab.ts';
import { ramp, rgba } from '../../pixels.ts';

const charge = ramp(0xe48bff, 0x5745a2, 0x061329, 0x135795, 0x4ae6db);
const rays = Array.from({ length: 16 }, (_, i) => i.toString(2).split('1').length - 1);
const hands = ['Charge', 'Clockwise', 'Tiles'];
export const art: Artwork = {
  display: { beams: { label: 'Show rays', value: true } },
  pixels(s, f, buf) {
    let total = 0,
      turning = 0,
      marked = 0;
    const scale = 127 / +s.threshold;
    for (let i = 0; i < buf.length; i++) {
      const bits = f.cells[i],
        q = f.aux[i],
        count = rays[bits & 15];
      total += count;
      if (bits & 16) turning += count;
      if (q) marked++;
      buf[i] =
        s.beams && count
          ? rgba(bits & 16 ? 0xff765c : count > 1 ? 0xfffaeb : 0xffcc65)
          : charge[128 + Math.round(q * scale)];
    }
    return {
      formula: 'Turn at |q| ≥ ' + s.threshold,
      rows: [
        ['Rays', total],
        ['Just turned', turning],
        ['Charged sites', marked],
      ],
    };
  },
  inspect(_, f, i) {
    const bits = f.cells[i],
      lanes = ['↑', '→', '↓', '←'].filter((_, j) => bits & (1 << j)).join('');
    return 'q = ' + f.aux[i] + ' · ' + (lanes || 'empty') + (bits & 16 ? ' after turn' : '');
  },
  key(s) {
    return s.beams
      ? [
          ['#ffcc65', 'Rays'],
          ['#ff765c', 'Turn'],
          ['#4ae6db', '+q'],
          ['#e48bff', '−q'],
        ]
      : [
          ['#4ae6db', 'Horizontal (+)'],
          ['#e48bff', 'Vertical (−)'],
        ];
  },
};
export const { config, create } = createView({
  kind: 'glass',
  art,
  width: 144,
  rate: 14,
  start: 41,
  last: 720,
  starts: ['Crossing', 'Scatter', 'Parcels', 'Blank'],
  args: ['threshold', 'hand', 'leak'],
  tools: ['Erase', 'North', 'East', 'South', 'West'],
  brush: 2,
  presets: {
    Curl: { threshold: 7, hand: 0, leak: 0, step: 41 },
    Mirror: { threshold: 7, hand: 1, leak: 0, step: 41 },
    Prism: { threshold: 7, hand: 2, leak: 0, step: 36 },
  },
  key: [],
  note: 'Horizontal arrivals add charge. Vertical arrivals subtract it. Hide rays to see the paths that can bend the next beam. A white site carries several rays.',
  controls: {
    threshold: slider('Threshold', 'K', 7, 2, 40, 1),
    hand: choice('Turn by', [0, 1, 2], 0, hands),
    leak: slider('Leak interval', 'L', 0, 0, 24, 1, (v) => (v ? String(v) : 'Off')),
  },
});
