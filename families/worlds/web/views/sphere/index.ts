import { position } from '../../../../../rendering/projection.ts';
import { choice } from '../../../../../runtime/lab.ts';
import { setup, gate, life, repeat } from '../../config.ts';
import { define, shade, depth, ring } from '../../view.ts';
export { contract } from '../../model.ts';

import { Mesh } from '../../mesh.ts';
import { sphere, flatten } from './graph.ts';
const mesh = new Mesh();
const settings = setup(
  'sphere',
  19,
  {
    portals: choice('Pentagons', [1, 0], 1, ['Linked', 'Local']),
    gate: gate(2),
    life: life(12),
    repeat: repeat(31),
  },
  { markers: { label: 'Mark pentagons', value: true } },
);
export const { config, create } = define('sphere', settings, {
  kind: 2,
  shape: (s) => [+s.portals],
  graph: sphere,
  params: (s) => [+s.gate, +s.life],
  note: 'Gold rings mark the twelve pentagons among 2,550 hexagons. Link each one to its opposite. Press v to see both hemispheres together.',
  mapping:
    'One pentagon per pitch class. Opposite cells relay a pulse in one tick when the gates are linked.',
  info(f) {
    let touched = 0;
    for (let i = 0; i < 12; i++) if (f.data[4 * i + 2]) touched++;
    return [['Gates reached', touched + ' / 12']];
  },
  paint({ map, f, w, h, g, pin, s }) {
    const flat = s.view === '2d',
      m = map(Math.min(flat ? w / 4.27 : w / 2.13, h / 2.13));
    const changed = mesh.prepare(f.graph, m, flat ? 2.15 : 1.02);
    for (const sign of flat ? [-1, 1] : [0]) {
      const x = m.cx + sign * 1.055 * m.scale,
        y = m.cy;
      g.save();
      g.beginPath();
      g.arc(x, y, m.scale, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = '#182e47';
      g.fillRect(0, 0, w, h);
      const index = (v: [number, number, number]) => (flat ? flatten(v, sign) : v);
      const pts = f.graph.points;
      for (let i = pts.length - 1; i >= 0; i--) {
        const p = pts[i],
          d = flat ? p[1] * sign : depth(m, p);
        if (d < -0.055) continue;
        const vertices = f.graph.faces![i];
        if (changed) mesh.tile(i, flat ? vertices.map(index) : vertices, m, 0.05);
        mesh.color(i, shade(f, i, i < 12 ? '#835640' : '#224465'));
        if (d >= 0) pin(i, position(m, ...index(p)), m.scale * 0.045);
      }
      mesh.draw(g);
      if (!flat) {
        const glow = g.createRadialGradient(
          x - 0.28 * m.scale,
          y - 0.4 * m.scale,
          0.02 * m.scale,
          x,
          y,
          m.scale,
        );
        glow.addColorStop(0, '#c8faff2b');
        glow.addColorStop(0.57, '#06132900');
        glow.addColorStop(1, '#010b20c2');
        g.fillStyle = glow;
        g.fillRect(0, 0, w, h);
      }
      if (s.markers)
        for (let j = 0; j < 12; j++) {
          const p = pts[j];
          if ((flat ? p[1] * sign : depth(m, p)) < 0) continue;
          ring(g, ...position(m, ...index(p)), Math.max(3.5, m.scale * 0.04), '#ffdf98', 1.8);
        }
      g.restore();
      ring(g, x, y, m.scale, '#5798b5', 1.2);
    }
  },
});
