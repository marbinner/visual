import { createView } from '../../board.ts';
import type { Artwork } from '../../config.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
import { ramp, phases, percentage, rgba } from '../../pixels.ts';

const w = 144,
  h = w / 2;
const listeners = ramp(0x061126, 0x244269, 0x289bb3, 0x79f6d6, 0xffda81, 0xff6863);
const dx = new Int16Array(64),
  dy = new Int16Array(64);
let last = -1;
function offsets(r: number) {
  if (last === r) return;
  last = r;
  for (let j = 0; j < 64; j++) {
    const angle = (2 * Math.PI * j) / 64;
    dx[j] = Math.round(Math.cos(angle) * r);
    dy[j] = Math.round(Math.sin(angle) * r);
  }
}
function next(v: Float32Array, i: number) {
  const j = (v[i] * 64) & 63;
  return ((Math.floor(i / w) + dy[j] + h) % h) * w + (((i % w) + dx[j] + w) % w);
}
// Follow the directed graph frozen at this tick. Every path on a finite
// board must revisit a site, even when no global phase order exists.
function trace(v: Float32Array, start: number) {
  const chain: number[] = [],
    seen = new Map<number, number>();
  let i = start;
  while (!seen.has(i)) {
    seen.set(i, chain.length);
    chain.push(i);
    i = next(v, i);
  }
  const first = seen.get(i)!;
  return { chain, first, period: chain.length - first };
}
// Reuse the graph buffers across ticks. Peel off sites with no listeners,
// then their successors. The surviving sites are exactly those on loops.
const target = new Uint16Array(w * h),
  counts = new Uint8Array(w * h),
  queue = new Uint16Array(w * h);
function peel() {
  let end = 0;
  for (let i = 0; i < counts.length; i++) if (!counts[i]) queue[end++] = i;
  for (let j = 0; j < end; j++) {
    const k = target[queue[j]];
    if (--counts[k] === 0) queue[end++] = k;
  }
  return counts.length - end;
}
export const art: Artwork = {
  smooth: true,
  display: {
    audience: { label: 'Count listeners', value: false },
    loops: { label: 'Highlight all loops', value: false },
  },
  pixels(s, f, buf) {
    offsets(+s.reach);
    counts.fill(0);
    let none = 0,
      single = 0,
      peak = 0;
    for (let i = 0; i < buf.length; i++) {
      target[i] = next(f.cells, i);
      counts[target[i]]++;
    }
    for (let i = 0; i < buf.length; i++) {
      const n = counts[i];
      if (!n) none++;
      if (n === 1) single++;
      peak = Math.max(peak, n);
      buf[i] = s.audience ? listeners[Math.min(255, 51 * n)] : phases[Math.round(255 * f.cells[i])];
    }
    const members = peel();
    if (s.loops)
      for (let i = 0; i < buf.length; i++) {
        buf[i] = counts[i] ? rgba(0xffdd7c) : 0xff000000 | ((buf[i] >>> 2) & 0x3f3f3f);
      }
    return {
      formula: 'Listen ' + s.reach + ' cells away',
      rows: [
        ['No listeners', percentage(none / buf.length)],
        ['One listener', percentage(single / buf.length)],
        ['Largest audience', peak],
        ['Sites on loops', members],
      ],
    };
  },
  draw(g, s, f, cell, u) {
    if (cell < 0) return;
    offsets(+s.reach);
    const { chain, first } = trace(f.cells, cell);
    for (let k = chain.length - 1; k >= 0; k--) {
      const i = chain[k],
        j = (f.cells[i] * 64) & 63;
      const x = ((i % w) + 0.5) * u,
        y = (Math.floor(i / w) + 0.5) * u;
      const a = dx[j] * u,
        b = dy[j] * u;
      const color = k >= first ? '#ffe27a' : '#f1ffff';
      // Duplicate boundary-crossing edges at the other side of the torus.
      const sx = x + a < 0 ? w : x + a >= w * u ? -w : 0,
        sy = y + b < 0 ? h : y + b >= h * u ? -h : 0;
      g.beginPath();
      for (const ox of sx ? [0, sx] : [0])
        for (const oy of sy ? [0, sy] : [0]) {
          const tx = x + u * ox,
            ty = y + u * oy;
          g.moveTo(tx, ty);
          g.lineTo(tx + a, ty + b);
          if (u > 2) {
            const d = Math.min(0.3, 5 / Math.hypot(a, b));
            g.lineTo(tx + (1 - d) * a - d * b * 0.6, ty + (1 - d) * b + d * a * 0.6);
            g.moveTo(tx + a, ty + b);
            g.lineTo(tx + (1 - d) * a + d * b * 0.6, ty + (1 - d) * b - d * a * 0.6);
          }
        }
      g.strokeStyle = '#111933';
      g.lineWidth = 3.5;
      g.stroke();
      g.strokeStyle = color;
      g.lineWidth = 1.7;
      g.stroke();
    }
  },
  inspect(s, f, i) {
    offsets(+s.reach);
    const { first, period } = trace(f.cells, i);
    return 'Phase ' + f.cells[i].toFixed(3) + ' · ' + first + ' hops to loop of ' + period;
  },
  key(s) {
    if (s.loops) return [['#ffdd7c', 'On a loop']];
    return s.audience
      ? [
          ['#244269', '1'],
          ['#79f6d6', '3'],
          ['#ff6863', '5+'],
        ]
      : [
          ['#58edc4', '0 turns'],
          ['#4454bf', '⅓'],
          ['#ff746f', '⅔'],
        ];
  },
};
export const { config, create } = createView({
  kind: 'choir',
  art,
  width: w,
  rate: 24,
  start: 125,
  last: 900,
  starts: ['Noise', 'Spiral', 'Rings', 'Unison'],
  args: ['reach', 'listen', 'local'],
  tools: ['Zero', 'Vortex', 'Scramble'],
  brush: 1,
  presets: {
    Whorls: { reach: 4, listen: 18, local: 36, initial: 0 },
    Solo: { reach: 4, listen: 18, local: 36, initial: 1 },
    Static: { reach: 8, listen: 90, local: 50, initial: 0 },
  },
  key: [],
  note: 'Press i. The white path follows each clock’s chosen neighbor until it closes a gold loop. Step once. The whole chain can change.',
  controls: {
    reach: slider('Reach', 'r', 4, 1, 24, 1),
    listen: slider('Distant pull', 'k', 18, 0, 100, 1, (v) => (v / 100).toFixed(2)),
    local: slider('Local pull', 'b', 36, 0, 100, 1, (v) => (v / 100).toFixed(2)),
  },
});
