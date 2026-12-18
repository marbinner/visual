import { position } from '../../../../../rendering/projection.ts';
import { slider, choice } from '../../../../../runtime/lab.ts';
import { setup, gate, life, repeat } from '../../config.ts';
import { define, shade, ring } from '../../view.ts';
export { contract } from '../../model.ts';

import { Mesh } from '../../mesh.ts';
import { disk } from './graph.ts';
const mesh = new Mesh();
const settings = setup(
  'disk',
  6,
  {
    shells: slider('Shells', 'R', 6, 2, 6, 1),
    echo: choice('Outer rim', [1, 0], 1, ['Echo once', 'Absorb']),
    gate: gate(2),
    life: life(7),
    repeat: repeat(29),
  },
  { rings: { label: 'Shade by shell', value: true } },
);
export const { config, create } = define('disk', settings, {
  kind: 3,
  shape: (s) => [+s.shells],
  graph: disk,
  params: (s) => [+s.gate + 4 * +s.echo, +s.life],
  note: 'Each heptagon has seven neighbors in the infinite tiling. Tiles look smaller toward the rim. Tap the center, then watch the number of firing cells grow.',
  mapping:
    'Notes seed one of the seven inner neighbors. At the rim, a tile can fire again after its first recovery.',
  info(f, s) {
    const count = f.graph.points.filter((p) => p[2] === s.shells).length;
    return [
      ['Rim size', count],
      ['On rim', ((count * 100) / f.graph.points.length).toFixed(1) + '%'],
    ];
  },
  paint({ map, f, w, h, g, pin, s }) {
    const m = map(Math.min(w, h) * 0.48);
    const changed = mesh.prepare(f.graph, m, 1);
    const base = ['#284763', '#1b344e', '#223b5b'];
    for (const [i, p] of f.graph.points.entries()) {
      if (changed)
        mesh.tile(i, f.graph.faces![i], m, Math.min(0.23, 0.008 / (1 - p[0] ** 2 - p[1] ** 2)));
      mesh.color(i, shade(f, i, base[s.rings ? p[2] % 3 : 1]));
      pin(i, position(m, ...p), m.scale * (1 - p[0] ** 2 - p[1] ** 2) * 0.31);
    }
    mesh.draw(g);
    ring(g, m.cx, m.cy, m.scale, '#637e9b');
  },
});
