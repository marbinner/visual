import { createView } from '../../board.ts';
import type { Artwork } from '../../config.ts';
export { contract } from '../../model.ts';
import { slider, choice } from '../../../../../runtime/lab.ts';
import { dark, rgba, percentage } from '../../pixels.ts';

const w = 176,
  h = w / 2;
const pair = [dark, 0x50e8d6, 0x956de0, 0xffd578].map(rgba);
export const art: Artwork = {
  display: { difference: { label: 'Show differences on right', value: false } },
  pixels(s, f, buf) {
    let changed = 0,
      bits = 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < h; x++) {
        const i = y * w + x,
          j = i + h;
        const l = f.cells[i] + 2 * f.aux[i],
          r = f.cells[j] + 2 * f.aux[j];
        const delta = l ^ r;
        if (delta) changed++;
        bits += (delta & 1) + (delta >> 1);
        buf[i] = pair[l];
        buf[j] = pair[s.difference ? delta : r];
      }
    return {
      formula:
        f.t < 64
          ? 'Scramble · ' + (64 - f.t) + ' to turn'
          : f.t === 64
            ? 'Turn · ' + s.defects + (s.defects === 1 ? ' flip' : ' flips')
            : 'Inverse · ' + (128 - f.t) + ' left',
      rows: [
        ['Unequal bits', bits],
        ['Unequal sites', changed],
        [
          'Area affected',
          changed > 0 && changed < 8
            ? ((100 * changed) / (h * h)).toFixed(2) + '%'
            : percentage(changed / (h * h)),
        ],
      ],
    };
  },
  draw(g, s, f, cell, u) {
    const side = h * u;
    g.fillStyle = '#071325';
    g.fillRect(side - 2, 0, 4, side);
    // At the turn a single erroneous bit may be only two pixels wide.
    // Outline actual differences, including manual edits, on the test side.
    if (f.t === 64) {
      g.beginPath();
      let count = 0;
      for (let i = 0; i < f.cells.length && count <= 8; i++) {
        if (i % w < h || (f.cells[i] === f.cells[i - h] && f.aux[i] === f.aux[i - h])) continue;
        const x = ((i % w) + 0.5) * u,
          y = (Math.floor(i / w) + 0.5) * u,
          r = Math.max(7, 1.6 * u);
        count++;
        g.moveTo(x + r, y);
        g.arc(x, y, r, 0, 2 * Math.PI);
      }
      if (count <= 8) {
        g.lineWidth = 4;
        g.strokeStyle = '#071325';
        g.stroke();
        g.lineWidth = 1.6;
        g.strokeStyle = '#ffed9a';
        g.stroke();
      }
    }
    g.font = 'bold 11px system-ui';
    g.textBaseline = 'middle';
    for (const half of [0, 1]) {
      const label = half ? (s.difference ? 'Difference' : 'Test') : 'Reference';
      const x = half * side + 5;
      g.fillStyle = '#071325e6';
      g.fillRect(x, 5, g.measureText(label).width + 14, 20);
      g.fillStyle = half ? '#ffda8d' : '#99f4ed';
      g.fillText(label, x + 7, 15);
      if (cell >= 0) {
        g.strokeStyle = '#fff1ad';
        g.lineWidth = 2;
        g.strokeRect(half * side + ((cell % h) - 1) * u, (Math.floor(cell / w) - 1) * u, u * 3, u * 3);
      }
    }
  },
  inspect(_, f, cell) {
    const i = Math.floor(cell / w) * w + (cell % h);
    const state = (at: number) => '' + f.cells[at] + f.aux[at];
    return 'Now, past · left ' + state(i) + ' · right ' + state(i + h);
  },
};
export const { config, create } = createView({
  kind: 'rewind',
  art,
  width: w,
  rate: 16,
  start: 128,
  last: 128,
  starts: ['Rosette', 'Point', 'Checker', 'Blank'],
  args: ['gate', 'defects', 'plane'],
  tools: ['Erase both', 'Flip right', 'Ink both', 'Flip past'],
  brush: 1,
  presets: {
    Clean: { gate: 0, defects: 0, plane: 0, step: 128 },
    'One bit': { gate: 0, defects: 1, plane: 0, step: 128 },
    Linear: { gate: 1, defects: 1, plane: 0, step: 128 },
    Turn: { step: 64 },
  },
  key: [
    ['#50e8d6', 'Now'],
    ['#956de0', 'Past'],
    ['#ffd578', 'Both'],
  ],
  note: 'Space replays both halves. The test flips bits at step 64. Try Turn, enable differences, then step forward with . to see how far one error travels.',
  controls: {
    gate: choice('Gate', [0, 1, 2], 0, ['Hinge', 'Linear', 'Union']),
    defects: slider('Flips at turn', 'n', 1, 0, 8, 1),
    plane: choice('Flip in', [0, 1], 0, ['Now', 'Past']),
  },
});
