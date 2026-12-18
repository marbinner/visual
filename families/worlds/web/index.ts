import { position } from '../../../rendering/projection.ts';
import { slider } from '../../../runtime/lab.ts';
import { setup } from './config.ts';
import { define, dot, ring, palette } from './view.ts';
export { contract } from './model.ts';

import { wells } from './graph.ts';
import { names } from './music/score.ts';
const configSpec = setup(
  'orbits',
  80,
  {
    pull: slider('Attraction', 'k', 41, 0, 100, 1),
    fade: slider('Power loss', 'd', 8, 1, 32, 1),
  },
  { wells: { label: 'Show wells', value: true }, threads: { label: 'Trails', value: true } },
);
export const { config, create } = define('orbits', configSpec, {
  kind: 5,
  shape: () => [],
  graph: wells,
  params: (s) => [+s.pull, +s.fade],
  note: 'Each dot orbits the center and feels two wells a fifth apart. Tap a note to pull its two groups of particles. Drag to orbit or press v for an overhead view.',
  mapping:
    'Pitch lights one of twelve wells. Stronger notes pull harder. Held notes replenish the force as it fades.',
  info(f) {
    let count = 0,
      strongest = 0,
      radius = 0;
    for (let i = 0; i < 12; i++) {
      if (f.data[4 * i]) count++;
      if (f.data[4 * i] > f.data[4 * strongest]) strongest = i;
    }
    for (let i = 0; i < f.particles.length; i += 9)
      radius += Math.hypot(f.particles[i], f.particles[i + 1], f.particles[i + 2]);
    return [
      ['Active wells', count],
      ['Strongest', count ? names[strongest] : '—'],
      ['Mean radius', (radius / 1440).toFixed(3)],
    ];
  },
  paint({ map, f, w, h, g, s, pin }) {
    const m = map(Math.min(w * 0.43, h * (s.view === '2d' ? 0.43 : 0.55)));
    const projected = f.graph.points.map((p) => position(m, ...p));
    if (s.wells) {
      g.lineWidth = 1;
      for (const radius of [0.36, 0.77, 1.08]) {
        g.beginPath();
        g.ellipse(m.cx, m.cy, m.scale * radius, m.tilt * m.scale * radius, 0, 0, Math.PI * 2);
        g.strokeStyle = '#29435c';
        g.stroke();
      }
      g.strokeStyle = '#253750';
      g.beginPath();
      for (let j = 0; j <= 12; j++) g.lineTo(...projected[(j * 7) % 12]);
      g.stroke();
    }
    const p = f.particles;
    g.save();
    g.globalCompositeOperation = 'source-over';
    g.lineCap = 'butt';
    for (let j = 0; j < 12; j++) {
      g.fillStyle = g.strokeStyle = palette[j];
      for (let pass = s.threads ? 0 : 1; pass < 2; pass++) {
        g.globalAlpha = pass ? 0.88 : 0.43;
        g.lineWidth = pass ? Math.max(1.1, Math.min(3, m.scale * 0.009)) : 1.15;
        g.beginPath();
        for (let i = 9 * j; i < p.length; i += 108) {
          const x = m.cx + m.xx * p[i] + m.yx * p[i + 1],
            y = m.cy + m.xy * p[i] + m.yy * p[i + 1] + m.zy * p[i + 2];
          if (pass) {
            g.fillRect(x, y, g.lineWidth, g.lineWidth);
            continue;
          }
          g.moveTo(x, y);
          g.lineTo(
            m.cx + m.xx * p[i + 6] + m.yx * p[i + 7],
            m.cy + m.xy * p[i + 6] + m.yy * p[i + 7] + m.zy * p[i + 8],
          );
        }
        if (!pass) g.stroke();
      }
    }
    g.restore();
    for (let j = 0; j < 12; j++) {
      const point = projected[j],
        power = f.data[j * 4] / 255;
      pin(j, point, 17);
      if (!s.wells) continue;
      const [x, y] = point,
        r = 4 + power * 6;
      if (power) {
        g.globalAlpha = 0.12 + power * 0.18;
        dot(g, x, y, 11 + power * 17, palette[j]);
        g.globalAlpha = 1;
      }
      dot(g, x, y, r + 1, '#071325');
      ring(g, x, y, r, palette[j], 1.4);
      if (power) dot(g, x, y, r - 2, palette[j]);
      g.textAlign = 'center';
      g.font = 'bold 11px system-ui';
      g.lineWidth = 3;
      g.strokeStyle = '#071325';
      g.fillStyle = '#e6f0ff';
      const labelY = y + (y > m.cy ? 1 : -1) * (r + 8);
      g.strokeText(names[j], x, labelY);
      g.fillText(names[j], x, labelY);
    }
  },
});
