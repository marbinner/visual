import { chart, fmt, gold, panels, mint, purple, blue, type Chart } from '../../../rendering/chart.ts';
import { space, ring } from '../../../rendering/space.ts';
import { handles, lab, slider, snap } from '../../../runtime/lab.ts';
import { contract as model, settings } from './model.ts';

const parameters = { radius: slider('Disk radius', 'R', 1.8, 0, 5, 0.05) };
const tau = 2 * Math.PI;
const volume = (r: number) => -tau * Math.expm1(-0.5 * r * r);
const height = (r: number) => Math.exp(-0.5 * r * r);

export const { config, contract, create } = lab(
  { ...settings, parameters, views: { '3d': 'Surface', '2d': 'Rings' } },
  model,
  ({ model, set }) => {
    let graph: Chart;
    return ({ radius: r, seed, count, view }) => {
      const exact = volume(r);
      const estimate = model.disk(seed, count, r);
      const change = (x: number) => set('radius', snap(parameters.radius, x));
      return {
        title: 'Disk integral',
        metrics: [
          ['Volume', fmt(exact, 4)],
          ['Estimate', fmt(estimate, 4)],
          ['Full plane', fmt(tau, 4)],
          ['√(2π)', fmt(Math.sqrt(tau), 4)],
        ],
        formula: '2π (1 − exp(−' + fmt(0.5 * r * r, 4) + ')) = ' + fmt(exact, 5),
        evidence:
          'Uniform disk estimate ' +
          fmt(estimate, 5) +
          ' · Absolute error ' +
          fmt(Math.abs(estimate - exact), 5),
        hint: view === '2d' ? 'Drag the radius marker' : 'Drag to orbit · Move the gold dot',
        hit: (at) => handles(at, graph, [[r, change]]),
        draw(frame) {
          const [left, right] = panels(frame, 0.52, true);
          const limit = Math.max(3.6, r + 0.5);
          if (view === '3d') {
            const v = space(frame, left, 'Gaussian integral', 'R = ' + fmt(r), limit, 0.59);
            v.floor(3, 1);
            const circle = (radius: number, h: number) =>
              ring((t) => [radius * Math.cos(t), radius * Math.sin(t), h]);
            v.path(circle(r, 0), gold + '66', 1, gold + '15');
            // Circular cross-sections trace the mound. The gold ring selects
            // exactly the same radius as the integrated volume on the right.
            for (let i = 48; i > 0; i--) {
              const u = i * 0.1;
              v.path(
                circle(u, 2.25 * height(u)),
                u <= r ? mint + 'b0' : blue + '55',
                1.05,
                u <= r ? mint + '09' : '',
              );
            }
            for (let i = 0; i < 20; i++) {
              const t = (i * Math.PI) / 10;
              v.path(
                Array.from({ length: 49 }, (_, j) => [
                  j * 0.1 * Math.cos(t),
                  j * 0.1 * Math.sin(t),
                  2.25 * height(0.1 * j),
                ]),
                blue + '65',
                0.85,
              );
            }
            const z = 2.25 * height(r);
            for (let j = 0; j < 16; j++) {
              const t = (j * Math.PI) / 8,
                x = r * Math.cos(t),
                y = r * Math.sin(t);
              v.line([x, y, 0], [x, y, z], gold + '66', 1);
            }
            v.path(circle(r, z), gold, 2.7);
            v.end();
          } else {
            const c = chart(frame, left, {
              title: 'Concentric rings',
              info: 'R = ' + fmt(r),
              x: [-limit, limit],
              y: [-limit, limit],
              equal: true,
            });
            const { ctx } = frame;
            for (let i = 60; i >= 1; i--) {
              const u = i / 12;
              ctx.beginPath();
              ctx.arc(c.px(0), c.py(0), u * c.scaleX, 0, tau);
              ctx.fillStyle = u <= r ? mint + '0f' : blue + '06';
              ctx.fill();
              if (i % 6 === 0) {
                ctx.strokeStyle = u <= r ? mint + '88' : blue + '55';
                ctx.stroke();
              }
            }
            ctx.beginPath();
            ctx.arc(c.px(0), c.py(0), r * c.scaleX, 0, tau);
            ctx.lineWidth = 2;
            ctx.strokeStyle = gold;
            ctx.stroke();
            c.line(0, 0, r, 0, gold, 2);
            c.marker(r, 0);
            c.label(r / 2, 0, 'R', gold, 'center', -14);
            c.end();
          }
          const c = (graph = chart(frame, right, {
            title: 'Volume inside radius',
            info: '2π ≈ 6.283',
            x: [0, 5.3],
            y: [0, 7.1],
            fixed: view === '3d',
          }));
          c.line(0, tau, c.x1, tau, purple, 1.5, true);
          c.curve(volume, mint, 2.5, 0, c.x1);
          c.line(r, 0, r, exact, gold, 1.5, true);
          c.marker(r, estimate, purple, 7);
          c.marker(r, exact, gold, 4.5);
          c.end();
        },
      };
    };
  },
);
