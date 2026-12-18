import { createView } from '../../board.ts';
import type { Artwork } from '../../config.ts';
export { contract } from '../../model.ts';
import { slider, choice } from '../../../../../runtime/lab.ts';
import { floats } from '../../../../../runtime/model.ts';
import { rgba, ramp, dark } from '../../pixels.ts';

const ink = ramp(0x193058, 0x296fa3, 0x47ebd2),
  knot = rgba(0xf594bb),
  tip = rgba(0xffde87);
const turn = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
const bits = (v: number) => v.toString(2).padStart(8, '0').split('').reverse().join('');
export const art: Artwork = {
  panel(ctx, container) {
    const title = document.createElement('p');
    const row = document.createElement('div');
    row.className = 'ca-variants';
    container.append(title, row);
    const size = 43;
    let last = '',
      word = 0;
    const buttons = Array.from({ length: 8 }, (_, i) => {
      const b = document.createElement('button'),
        map = document.createElement('canvas'),
        label = document.createElement('span');
      map.width = map.height = size;
      map.setAttribute('aria-hidden', 'true');
      b.append(map, label);
      b.onclick = () => {
        ctx.pause();
        ctx.set('word', word ^ (1 << i));
        ctx.focusPlot();
      };
      row.append(b);
      const g = map.getContext('2d', { alpha: false })!,
        image = g.createImageData(size, size);
      return { b, g, label, image, pixels: new Uint32Array(image.data.buffer) };
    });
    return (s) => {
      const sig = [s.word, s.lifetime, s.flip].join(',');
      if (last === sig) return;
      last = sig;
      word = +s.word;
      title.textContent = 'Flip one bit · previews at t = 19';
      // Read immediately. Any subsequent Wasm call can relocate memory.
      const atlas = floats(ctx.model, ctx.model.variants(word, +s.lifetime, +s.flip), 8 * size * size);
      buttons.forEach(({ b, g, label, image, pixels }, bit) => {
        const alt = word ^ (1 << bit);
        b.title = 'Flip bit ' + bit + ' to load program ' + alt;
        b.setAttribute('aria-label', b.title);
        label.textContent = bit + ' ' + ((word >> bit) & 1 ? 'Y→↑' : '↑→Y');
        for (let i = 0; i < pixels.length; i++) {
          const v = atlas[bit * size * size + i];
          pixels[i] = v > 0 ? tip : v === -2049 ? knot : v < 0 ? ink[255] : rgba(dark);
        }
        g.putImageData(image, 0, 0);
      });
    };
  },
  pixels(s, f, buf) {
    let tips = 0,
      knots = 0,
      programs = 0;
    const seen = new Uint8Array(256);
    const scale = 255 / +s.lifetime;
    for (let i = 0; i < buf.length; i++) {
      const v = f.cells[i];
      if (v > 0) {
        tips++;
        const word = (v - 1) >> 3;
        if (!seen[word]) {
          programs++;
          seen[word] = 1;
        }
        buf[i] = tip;
      } else if (v === -2049) {
        knots++;
        buf[i] = knot;
      } else buf[i] = v < 0 ? ink[Math.round(f.aux[i] * scale)] : rgba(dark);
    }
    return {
      formula: 'Read ' + bits(+s.word) + ' →',
      rows: [
        ['Tips', tips],
        ['Live programs', programs],
        ['Knots', knots],
      ],
    };
  },
  inspect(_, f, i) {
    const v = f.cells[i],
      code = Math.abs(v) - 1;
    if (!v) return 'Empty · open for growth';
    if (v === -2049) return 'Collision · clears in ' + f.aux[i];
    return (
      turn[code & 7] +
      ' ' +
      bits(code >> 3) +
      ' · ' +
      (v > 0 ? (code & 8 ? 'fork ±45°' : 'straight') : 'trail for ' + f.aux[i])
    );
  },
};
export const { config, create } = createView({
  kind: 'script',
  art,
  width: 160,
  rate: 13,
  start: 34,
  last: 640,
  starts: ['Twins', 'Single', 'Scatter', 'Blank'],
  args: ['word', 'lifetime', 'flip'],
  tools: ['Erase', 'Plant', 'Complement'],
  brush: 1,
  presets: {
    Coral: { word: 96, lifetime: 18, flip: 6, step: 34 },
    Tiles: { word: 21, lifetime: 50, flip: 8, step: 38 },
    Swarm: { word: 33, lifetime: 9, flip: 0, step: 65 },
  },
  key: [
    ['#ffde87', 'Tip'],
    ['#47ebd2', 'Trail'],
    ['#f594bb', 'Knot'],
  ],
  note: 'Read left to right. ↑ goes straight and Y forks. Each thumbnail grows a single seed with one instruction changed. Tap one to adopt its program.',
  controls: {
    word: slider('Program', 'w', 96, 0, 255, 1),
    lifetime: slider('Trail life', 'L', 18, 1, 120, 1),
    flip: choice('Right fork flips', [0, 1, 2, 3, 4, 5, 6, 7, 8], 6, [
      'Bit 0',
      'Bit 1',
      'Bit 2',
      'Bit 3',
      'Bit 4',
      'Bit 5',
      'Bit 6',
      'Bit 7',
      'Copy',
    ]),
  },
});
