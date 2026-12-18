import { position } from '../../../../../rendering/projection.ts';
import { slider } from '../../../../../runtime/lab.ts';
import { setup, life, repeat } from '../../config.ts';
import { define, shade, dot, ring } from '../../view.ts';
export { contract } from '../../model.ts';

import { relays, cluster } from './graph.ts';
const settings = setup(
  'relay',
  39,
  {
    stride: slider('Rotate by', 'k', 1, 0, 5, 1),
    life: life(4),
    repeat: repeat(9),
  },
  { wires: { label: 'Local edges', value: true } },
);
export const { config, create } = define('relay', settings, {
  kind: 4,
  shape: () => [],
  graph: relays,
  params: (s) => [+s.stride, +s.life],
  note: 'Each hub sends along its gold arrow, then changes the destination. Tap a large node to send a pulse. Probe shows local neighbors and the next remote target.',
  mapping: 'Pitch and channel choose a hub. Every note can change the route later notes will take.',
  info(f) {
    let used = 0;
    for (let k = 0; k < 7; k++) if (f.data[4 * cluster * k + 2]) used++;
    return [['Hubs reached', used + ' / 7']];
  },
  paint({ map, f, w, h, g, pin, s }) {
    const m = map(Math.min(w / 2.9, h / 2.65));
    const nodes = f.graph.points.map((p) => position(m, ...p));
    const r = Math.max(1.9, 0.038 * m.scale);
    if (s.wires) {
      g.lineWidth = 1;
      g.strokeStyle = '#32506f';
      g.beginPath();
      f.graph.links.forEach((row, i) => {
        for (const j of row)
          if (j < i) {
            g.moveTo(...nodes[i]);
            g.lineTo(...nodes[j]);
          }
      });
      g.stroke();
    }
    for (let k = 0; k < 7; k++) {
      const i = k * cluster,
        target = (k + 1 + f.data[i * 4 + 3]) % 7;
      const [x, y] = nodes[i],
        [a, b] = nodes[target * cluster];
      const u = 0.5 * (x + a) + 0.26 * (y - b),
        v = 0.5 * (y + b) + 0.26 * (a - x);
      const point = (t: number) => [
        (1 - t) ** 2 * x + 2 * t * (1 - t) * u + t * t * a,
        (1 - t) ** 2 * y + 2 * t * (1 - t) * v + t * t * b,
      ];
      const [px, py] = point(0.6),
        [nx, ny] = point(0.61);
      g.strokeStyle = f.data[4 * i] === 1 ? '#fff8bd' : '#d8a260';
      g.lineWidth = f.data[4 * i] === 1 ? 2.6 : 1.35;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(u, v, a, b);
      g.stroke();
      g.save();
      g.translate(px, py);
      g.rotate(Math.atan2(ny - py, nx - px));
      g.fillStyle = g.strokeStyle;
      g.beginPath();
      g.moveTo(6, 0);
      g.lineTo(-5, -4);
      g.lineTo(-5, 4);
      g.fill();
      g.restore();
    }
    for (const [i, p] of nodes.entries()) {
      const hub = i % cluster === 0,
        rr = hub ? r * 2 : r;
      dot(g, ...p, rr + 1, '#061322');
      dot(g, ...p, rr, shade(f, i, hub ? '#75513c' : '#356287'));
      if (hub) {
        ring(g, ...p, rr, '#ffdc99', 1.4);
        g.font = 'bold ' + Math.min(13, rr * 1.35) + 'px system-ui';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillStyle = f.data[i * 4] === 1 ? '#041324' : 'white';
        g.fillText(String(i / cluster), ...p);
      }
      pin(i, p, rr * 1.55);
    }
  },
});
