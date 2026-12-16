import { chart, fmt, panels, mint, purple, gold, blue } from '../../../../../rendering/chart.ts';
import { moments, sequence } from '../../../../../rendering/stats.ts';
import { lab, slider } from '../../../../../runtime/lab.ts';
import { floats } from '../../../../../runtime/model.ts';
import { contract as model, settings } from '../../model.ts';

const parameters = {
  rows: slider('Rows', 'n', 18, 4, 40, 1),
  bias: slider('Right probability', 'p', 0.5, 0.05, 0.95, 0.01),
};
const timeline = {
  start: 100,
  last: 100,
  rate: 22,
  label: 'Progress through the board',
  format: (i: number) => i + '%',
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  model,
  ({ model }) => {
    let previous = '',
      paths: Float32Array,
      endpoints: Float64Array;
    return ({ rows: n, bias: p, count, seed, step }) => {
      const key = [seed, n, p, count].join('/');
      if (previous !== key) {
        paths = floats(model, model.galton(seed, count, n, p), count * (n + 1));
        endpoints = sequence(count, (i) => paths[(i + 1) * (n + 1) - 1]);
        previous = key;
      }
      const theory = new Float64Array(n + 1);
      theory[0] = (1 - p) ** n;
      for (let j = 1; j <= n; j++) theory[j] = (((theory[j - 1] * (n - j + 1)) / j) * p) / (1 - p);
      const observed = new Float64Array(n + 1);
      for (const k of endpoints) observed[k] += 1 / count;
      const stats = moments(endpoints);
      const mean = n * p,
        sd = Math.sqrt(n * p * (1 - p));
      const row = (step * n) / 100;
      const value = (i: number, j: number) => paths[i * (n + 1) + j] + (n - j) / 2;
      return {
        title: 'Final bins',
        metrics: [
          ['Mean', fmt(mean)],
          ['Observed', fmt(stats.mean)],
          ['Variance', fmt(sd * sd)],
          ['Observed', fmt(stats.variance)],
        ],
        formula: 'np = ' + fmt(mean) + '   ·   np(1 − p) = ' + fmt(sd * sd),
        evidence: count + ' landings · Sample mean ' + fmt(stats.mean) + ' · Sample SD ' + fmt(stats.sd),
        hint: 'Space to replay',
        draw(frame) {
          const [top, bottom] = panels(frame, 0.59);
          const c = chart(frame, top, {
            title: 'Galton board',
            info: 'Row  ' + Math.floor(row) + ' / ' + n,
            x: [-1, n + 1],
            y: [-1, n + 1],
            axes: false,
          });
          const { ctx } = frame;
          ctx.fillStyle = '#8da4c4';
          for (let j = 0; j < n; j++)
            for (let i = 0; i <= j; i++) {
              const [x, y] = c.point(i + (n - j) / 2, n - j - 0.24);
              ctx.beginPath();
              ctx.arc(x, y, Math.min(2.7, c.scaleX * 0.13, c.scaleY * 0.13), 0, 2 * Math.PI);
              ctx.fill();
            }
          const through = Math.floor(row);
          const dx = row - through;
          const position = (i: number) =>
            value(i, through) * (1 - dx) + value(i, Math.min(n, through + 1)) * dx;
          for (let i = 79; i >= 0; i--) {
            c.run(
              through + 2,
              (j) => (j <= through ? [value(i, j), n - j] : [position(i), n - row]),
              i ? blue + '19' : gold,
              i ? 1 : 2,
            );
          }
          ctx.fillStyle = mint + '66';
          for (let i = 1; i < Math.min(200, count); i++) {
            const [x, y] = c.point(position(i), n - row);
            ctx.fillRect(x - 2, y - 2, 4, 4);
          }
          c.marker(position(0), n - row, gold, 4.8);
          c.end();
          const b = chart(frame, bottom, {
            title: 'Landings · right turns',
            info: 'Exact in mint · Normal in violet',
            x: [-1, n + 1],
            y: [0, Math.max(...theory, ...observed, model.density(0) / sd) * 1.22],
          });
          b.bars(observed, -0.5, 1);
          b.curve((x) => model.density((x - mean) / sd) / sd, purple, 2, b.x0, b.x1, true);
          b.run(n + 1, (i) => [i, theory[i]], mint, 1.6);
          for (let i = 0; i <= n; i++) b.marker(i, theory[i], mint, 3);
          b.marker(endpoints[0], observed[endpoints[0]], gold, 4);
          b.end();
        },
      };
    };
  },
);
