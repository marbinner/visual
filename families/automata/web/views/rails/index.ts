import { createView } from '../../board.ts';
import type { Artwork } from '../../config.ts';
export { contract } from '../../model.ts';
import { slider } from '../../../../../runtime/lab.ts';
import { ramp, rgba } from '../../pixels.ts';

const wheel = ramp(0x1bccc4, 0x2859c4, 0xa75cde, 0xf0666e, 0xf6b752, 0x1bccc4);
const dye = Array.from(wheel, (color) =>
  Uint32Array.from({ length: 64 }, (_, j) => {
    const f = j / 64;
    return rgba(
      ((6 + f * ((color & 255) - 6)) << 16) |
        ((15 + f * (((color >> 8) & 255) - 15)) << 8) |
        Math.floor(33 + f * (((color >> 16) & 255) - 33)),
    );
  }),
);
export const art: Artwork = {
  smooth: true,
  display: { particles: { label: 'Show particles', value: true } },
  pixels(s, f, buf) {
    let sx = 0,
      sy = 0,
      ax = 0,
      ay = 0;
    const a = f.agents,
      n = a.length / 4;
    for (let i = 0; i < buf.length; i++) {
      const x = f.cells[i],
        y = f.aux[i];
      const mag = Math.sqrt(Math.sqrt(x * x + y * y));
      buf[i] =
        dye[Math.round((Math.atan2(y, x) / (2 * Math.PI) + 0.5) * 255)][
          Math.min(63, Math.round(57 * mag))
        ];
    }
    for (let i = 0; i < a.length; i += 4) {
      const x = a[i + 2],
        y = a[i + 3];
      sx += x;
      sy += y;
      ax += x * x - y * y;
      ay += 2 * x * y;
    }
    const order = Math.hypot(ax, ay) / n;
    return {
      formula: 'Retention ' + s.retention + '%',
      rows: [
        ['Axis order', order.toFixed(3)],
        ['Heading order', (Math.hypot(sx, sy) / n).toFixed(3)],
        ['Particles', n],
      ],
    };
  },
  draw(g, s, f, _, u) {
    if (!s.particles) return;
    const a = f.agents;
    // One batched path per direction, independent of the number of agents.
    for (const east of [false, true]) {
      g.beginPath();
      for (let i = 0; i < a.length; i += 4) {
        if (a[i + 2] >= 0 !== east) continue;
        const x = u * a[i],
          y = u * a[i + 1],
          dx = a[i + 2] * u,
          dy = a[i + 3] * u;
        g.moveTo(x + 0.76 * dx, y + 0.76 * dy);
        g.lineTo(x - 1.35 * dx - 0.27 * dy, y - 1.35 * dy + 0.27 * dx);
        g.lineTo(x - 1.35 * dx + 0.27 * dy, y - 1.35 * dy - 0.27 * dx);
        g.closePath();
      }
      g.fillStyle = east ? '#fff6b8' : '#d1fcff';
      g.fill();
    }
  },
  inspect(_, f, i) {
    const x = f.cells[i],
      y = f.aux[i],
      angle = (Math.atan2(y, x) * 90) / Math.PI;
    return (
      'Strength ' +
      Math.hypot(x, y).toFixed(3) +
      (x || y ? ' · axis ' + ((angle + 180) % 180).toFixed(1) + '°' : '')
    );
  },
  key(s) {
    return s.particles
      ? [
          ['#fff6b8', 'Eastward'],
          ['#d1fcff', 'Westward'],
        ]
      : [
          ['#cc61a2', 'Horizontal'],
          ['#1bccc4', 'Vertical'],
        ];
  },
};
export const { config, create } = createView({
  kind: 'rails',
  art,
  width: 144,
  rate: 38,
  start: 142,
  last: 1200,
  starts: ['Random', 'Opposing', 'Vortex'],
  args: ['steer', 'retention', 'bias'],
  tools: ['Erase field', 'Horizontal', 'Vertical', 'Swirl'],
  brush: 3,
  presets: {
    Currents: { initial: 0, steer: 148, retention: 91, bias: 0 },
    Counterflow: { initial: 1, steer: 148, retention: 91, bias: 0 },
    Orbit: { initial: 2, steer: 115, retention: 96, bias: 18 },
  },
  key: [],
  note: 'Color shows the axis left behind by traffic. Brighter means stronger. Draw a swirl in a busy patch. Watch how long it survives after the particles pass.',
  controls: {
    steer: slider('Steering', 'k', 148, 0, 300, 1, (v) => (v / 100).toFixed(2)),
    retention: slider('Retention', 'ρ', 91, 45, 99, 1, (v) => v + '%'),
    bias: slider('Bend', 'β', 0, 0, 180, 1, (v) => (v / 1000).toFixed(3)),
  },
});
