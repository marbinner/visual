import { position } from '../../../../../rendering/projection.ts';
import { choice, slider } from '../../../../../runtime/lab.ts';
import { setup, gate, life, repeat } from '../../config.ts';
import { define, shade, depth, path } from '../../view.ts';
export { contract } from '../../model.ts';

import type { Projection } from '../../../../../rendering/projection.ts';
import type { Vec } from '../../graph.ts';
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
// One sprite per color and camera pose. All cubes have the same three
// visible faces under orthographic projection.
function cube(m: Projection, color: string) {
  const size = Math.ceil(2 * m.scale) + 4;
  const c = document.createElement('canvas');
  c.height = c.width = size;
  const g = c.getContext('2d')!;
  for (let k = 0; k < 3; k++) {
    const n: Vec = [0, 0, 0];
    n[k] = 1;
    const face = corners(k, depth(m, n) > 0 ? 1 : -1, 0.467);
    path(g, { ...m, cx: size / 2, cy: size / 2 }, face);
    g.fillStyle = color;
    g.fill();
    g.fillStyle = ['#020b235e', '#0812362c', '#ffffff35'][k];
    g.fill();
    g.strokeStyle = '#06172a9c';
    g.lineWidth = 0.6;
    g.stroke();
  }
  return c;
}
const sprites = new Map<string, HTMLCanvasElement>();
let pose = '';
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
    const key = [m.xx, m.xy, m.yx, m.yy, m.zy].join(',');
    if (key !== pose) {
      pose = key;
      sprites.clear();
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
    const cells: { i: number; d: number }[] = [];
    const dx = m.yx >= 0 ? 1 : -1,
      dy = m.xx <= 0 ? 1 : -1;
    for (let i = 0; i < top; i++) {
      if (!f.data[i * 4]) continue;
      const p = f.graph.points[i];
      if (
        p[0] !== mid * dx &&
        p[1] !== mid * dy &&
        i + plane < top &&
        f.data[(i + dx) * 4] &&
        f.data[(i + dy * side) * 4] &&
        f.data[(i + plane) * 4]
      )
        continue;
      cells.push({ i, d: depth(m, p) });
    }
    cells.sort((a, b) => a.d - b.d);
    for (const { i } of cells) {
      const p = position(m, ...f.graph.points[i]),
        color = shade(f, i);
      let sprite = sprites.get(color);
      if (!sprite) {
        sprite = cube(m, color);
        sprites.set(color, sprite);
      }
      g.drawImage(sprite, Math.round(p[0] - sprite.width / 2), Math.round(p[1] - sprite.height / 2));
      pin(i, p, m.scale * 0.7);
    }
    if (!cells.length) {
      const i = top - 1 - Math.floor(plane / 2);
      pin(i, position(m, ...f.graph.points[i]), Math.min(w, h) * 0.38);
      g.textAlign = 'center';
      g.fillStyle = '#c5dbed';
      g.font = '13px system-ui';
      g.fillText('Empty cut · switch to Slice to plant a pulse', w / 2, h / 2);
    }
  },
});
