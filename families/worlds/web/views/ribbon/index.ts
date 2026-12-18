import { position } from '../../../../../rendering/projection.ts';
import { choice } from '../../../../../runtime/lab.ts';
import { setup, gate, life, repeat } from '../../config.ts';
import { define, shade, depth } from '../../view.ts';
export { contract } from '../../model.ts';

import { Mesh } from '../../mesh.ts';
import { ribbon, rows, columns } from './graph.ts';
const mesh = new Mesh();
const settings = setup(
  'ribbon',
  79,
  {
    twist: choice('Seam', [1, 0], 1, ['Half twist', 'Straight']),
    stride: choice('Branch every', [0, 2, 4, 8, 16], 4, [
      'Never',
      '2 columns',
      '4 columns',
      '8 columns',
      '16 columns',
    ]),
    gate: gate(1),
    life: life(28),
    repeat: repeat(44),
  },
  { seam: { label: 'Mark seam', value: true } },
);
export const { config, create } = define('ribbon', settings, {
  kind: 1,
  shape: (s) => [+s.twist, +s.stride],
  graph: ribbon,
  params: (s) => [+s.gate, +s.life],
  note: 'A pulse moves one column per tick. Branch columns also send to adjacent lanes. Press v to unroll the strip. Cross the gold seam and check the lane number.',
  mapping:
    'Pitch sets the lane. Four channel groups enter at different quarter turns. A half twist swaps high and low lanes on every lap.',
  info(f) {
    const lanes = new Set<number>();
    for (let i = 0; i < f.data.length; i += 4) if (f.data[i] === 1) lanes.add((i / 4) % rows);
    return [['Live lanes', lanes.size === 1 ? String([...lanes][0]) : lanes.size + ' of ' + rows]];
  },
  paint({ map, f, w, h, g, pin, s }) {
    const flat = s.view === '2d',
      m = map(flat ? Math.min(w / 123, h / 34) : Math.min(w / 3.18, h / 2.1));
    const pts = f.graph.points;
    if (flat) {
      const u = m.scale;
      for (let i = 0; i < pts.length; i++) {
        const p = position(m, Math.floor(i / rows) - 55.5, (i % rows) - 10);
        pin(i, p, u * 0.71);
        g.fillStyle = shade(f, i, Math.floor(i / rows) % 8 === 0 ? '#1e3853' : '#152a42');
        g.fillRect(p[0] - u * 0.49, p[1] - u * 0.49, u * 0.98, u * 0.98);
      }
      if (s.seam)
        for (const side of [-1, 1]) {
          const [x, y] = position(m, (side * columns) / 2, 10.5);
          g.fillStyle = '#ffc56d';
          g.fillRect(x - 1, y, 2, rows * u);
          g.font = '11px system-ui';
          g.textAlign = side === 1 ? 'right' : 'left';
          g.fillText(side === 1 && s.twist ? '20 → 0' : 'Lane 20', x, y - 10);
          g.fillText(side === 1 && s.twist ? '0 → 20' : 'Lane 0', x, y + rows * u + 12);
        }
      return;
    }
    const changed = mesh.prepare(f.graph, m, 1.6);
    const order = pts.map((p, i) => ({ i, d: depth(m, p) })).sort((a, b) => a.d - b.d);
    for (const { i, d } of order) {
      const col = Math.floor(i / rows),
        edge = i % rows === 0 || i % rows === rows - 1;
      const base =
        col === 0 && s.seam ? '#ecb756' : edge ? '#85b2c9' : col % 8 === 0 ? '#37577c' : '#234268';
      if (changed) mesh.tile(i, f.graph.faces![i], m, 0.025);
      mesh.color(i, shade(f, i, base), Math.min(1, 0.86 + 0.14 * d));
      pin(i, position(m, ...pts[i]), m.scale * 0.036);
    }
    mesh.draw(g);
  },
});
