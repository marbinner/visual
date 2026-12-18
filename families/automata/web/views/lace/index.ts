import { createView } from '../../board.ts';
import type { Artwork } from '../../config.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
import { ramp, percentage } from '../../pixels.ts';

const cold = ramp(0x061227, 0x342a71, 0xdc6a99),
  hot = ramp(0x43f8ef, 0x83efbd, 0xffedac);
const dye = Array.from(cold, (lo, j) => {
  const color = (v: number) => ((v & 255) << 16) + (v & 65280) + ((v >> 16) & 255);
  return ramp(color(lo), color(hot[j]));
});
const grey = ramp(0x081328, 0x78418b, 0xffedac);
const w = 144;
export const art: Artwork = {
  smooth: true,
  display: { memory: { label: 'Memory alone', value: false } },
  pixels(s, f, buf) {
    let active = 0,
      gap = 0,
      rising = 0;
    for (let i = 0; i < buf.length; i++) {
      const v = f.cells[i],
        m = f.aux[i],
        j = Math.round(255 * m);
      if (v > 0.5) active++;
      if (v > m + 0.2) rising++;
      gap += Math.abs(v - m);
      buf[i] = s.memory ? grey[j] : dye[j][Math.round(255 * v)];
    }
    return {
      formula: 'Rival offset ' + s.offset,
      rows: [
        ['Above ½', percentage(active / buf.length)],
        ['Ahead by > 0.2', percentage(rising / buf.length)],
        ['Mean |v − m|', (gap / buf.length).toFixed(3)],
      ],
    };
  },
  draw(g, s, f, i, u) {
    if (i < 0) return;
    const m = f.aux[i],
      r = +s.offset;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        if (!dx && !dy) continue;
        const corner = dx && dy;
        const x = ((i % w) + dx * r + w) % w,
          y = (Math.floor(i / w) + dy * r + w / 2) % (w / 2);
        g.beginPath();
        g.arc(
          (x + 0.5) * u,
          (y + 0.5) * u,
          2 + (corner ? m : 1 - m) * Math.max(2, u * 0.52),
          0,
          2 * Math.PI,
        );
        g.fillStyle = corner ? '#ffcb80' : '#8ee9ff';
        g.fill();
        g.lineWidth = 1.4;
        g.strokeStyle = '#061328';
        g.stroke();
      }
  },
  inspect(_, f, i) {
    const m = f.aux[i];
    return 'v ' + f.cells[i].toFixed(2) + ' · corners ' + percentage(m) + ' · axes ' + percentage(1 - m);
  },
  key(s) {
    return s.memory
      ? [
          ['#78418b', 'Neutral'],
          ['#ffedac', 'High memory'],
        ]
      : [
          ['#43f8ef', 'New'],
          ['#ffedac', 'Held'],
          ['#dc6a99', 'Fading'],
        ];
  },
};
export const { config, create } = createView({
  kind: 'lace',
  art,
  width: w,
  rate: 22,
  start: 78,
  last: 800,
  starts: ['Noise', 'Point', 'Bar', 'Uniform'],
  args: ['offset', 'contrast', 'fatigue'],
  tools: ['Neutral', 'Bright', 'Dark', 'Memory only'],
  brush: 3,
  presets: {
    Maze: { offset: 3, contrast: 146, fatigue: 114 },
    Pearls: { offset: 6, contrast: 118, fatigue: 150 },
    Tapestry: { offset: 5, contrast: 151, fatigue: 108, initial: 1 },
  },
  key: [],
  note: 'A bright past gives diagonal rivals more influence. Probe a cell to see their weights. Try Memory only on a uniform board, then advance one step.',
  controls: {
    offset: slider('Offset', 'r', 3, 2, 14, 1),
    contrast: slider('Contrast', 'k', 146, 0, 260, 1, (v) => (v / 100).toFixed(2)),
    fatigue: slider('Fatigue', 'F', 114, 0, 220, 1, (v) => (v / 100).toFixed(2)),
  },
});
