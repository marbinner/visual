import { position } from '../../../../../rendering/projection.ts';
import { choice, slider } from '../../../../../runtime/lab.ts';
import { setup, gate, life, repeat } from '../../config.ts';
import { define, shade, path } from '../../view.ts';
export { contract } from '../../model.ts';

import type { Vec } from '../../graph.ts';
import { Mesh } from '../../mesh.ts';
import { crystal, mid, side, plane } from './graph.ts';
const settings = setup(
  'crystal',
  13,
  {
    boundary: choice('Edges', [0, 1], 0, ['Open', 'Wrap']),
    gate: gate(1),
    life: life(7),
    repeat: repeat(36),
    slice: slider('Top layer', 'z', 11, -11, 11, 1),
  },
  { cage: { label: 'Show boundary', value: true } },
);
function corners(k: number, sign: number, size: number) {
  return [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ].map(([a, b]) => {
    const v: Vec = [0, 0, 0];
    v[k] = sign * size;
    v[(k + 1) % 3] = a * size;
    v[(k + 2) % 3] = b * size;
    return v;
  });
}
const mesh = new Mesh();
export const { config, create } = define('crystal', settings, {
  kind: 0,
  shape: (s) => [+s.boundary],
  graph: crystal,
  params: (s) => [+s.gate, +s.life],
  note: 'View the crystal from any angle. Lower Top layer to cut it open. Press v for the exact slice at that height, including empty sites you can tap.',
  mapping:
    'Pitch classes run around a circle. Low pitches seed low layers. Higher velocities can ignite a whole group of neighbors.',
  info(f, s) {
    const n = (+s.slice + mid) * plane;
    let live = 0;
    for (let i = n; i < n + plane; i++) if (f.data[4 * i] === 1) live++;
    return [['Firing in slice', live]];
  },
  paint({ map, f, w, h, g, s, pin }) {
    const flat = s.view === '2d',
      m = map(Math.min(w, h) / (flat ? 25 : 39));
    const top = (+s.slice + mid + 1) * plane;
    if (flat) {
      for (let i = top - plane; i < top; i++) {
        const p = position(m, ...f.graph.points[i]);
        pin(i, p, m.scale * 0.72);
        g.fillStyle = shade(f, i);
        g.fillRect(p[0] - 0.47 * m.scale, p[1] - 0.47 * m.scale, 0.94 * m.scale, 0.94 * m.scale);
      }
      return;
    }
    if (s.cage) {
      g.lineWidth = 1;
      g.strokeStyle = '#537ba466';
      for (let k = 0; k < 3; k++)
        for (const sign of [-1, 1]) {
          path(g, m, corners(k, sign, side / 2));
          g.stroke();
        }
      if (+s.slice !== 11) {
        path(
          g,
          m,
          corners(2, 1, side / 2).map(([x, y]) => [x, y, +s.slice + 0.5]),
        );
        g.fillStyle = '#6bdcdf15';
        g.fill();
        g.strokeStyle = '#6bdcdf80';
        g.stroke();
      }
    }
    // Visit the voxels in back-to-front coordinate order. For each axis
    // only a face adjacent to air on the camera side can be visible.
    mesh.prepare(f.graph, m, 17, 3);
    const dx = m.yx >= 0 ? 1 : -1,
      dy = m.xx <= 0 ? 1 : -1;
    const faces = [corners(0, dx, 0.5), corners(1, dy, 0.5), corners(2, 1, 0.5)];
    let count = 0;
    for (let z = 0; z < top; z += plane)
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const i = z + (dy === 1 ? y : side - 1 - y) * side + (dx === 1 ? x : side - 1 - x);
          if (!f.data[4 * i]) continue;
          const openX = x === side - 1 || !f.data[(i + dx) * 4],
            openY = y === side - 1 || !f.data[(i + dy * side) * 4],
            openZ = i + plane >= top || !f.data[(i + plane) * 4];
          if (!openX && !openY && !openZ) continue;
          count++;
          const p = position(m, ...f.graph.points[i]);
          if (p[0] < -m.scale || p[0] > w + m.scale || p[1] < -m.scale || p[1] > h + m.scale) continue;
          const color = shade(f, i);
          for (let k = 0; k < 3; k++) {
            if (!(k === 0 ? openX : k === 1 ? openY : openZ)) continue;
            mesh.tile(3 * i + k, faces[k], m, 0.06, ...p);
            mesh.color(3 * i + k, color, k === 0 ? 0.61 : k === 1 ? 0.83 : 1);
          }
          pin(i, p, m.scale * 0.7);
        }
    mesh.draw(g);
    if (!count) {
      const i = top - 1 - Math.floor(plane / 2);
      pin(i, position(m, ...f.graph.points[i]), Math.min(w, h) * 0.38);
      g.textAlign = 'center';
      g.fillStyle = '#c5dbed';
      g.font = '13px system-ui';
      g.fillText('Empty cut · switch to Slice to plant a pulse', w / 2, h / 2);
    }
  },
});
