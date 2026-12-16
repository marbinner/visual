import { chart, panels, mint, gold, rose, purple, pct, fmt } from '../../../../../rendering/chart.ts';
import { choice, lab, slider } from '../../../../../runtime/lab.ts';
import { contract as rules, settings, size, trials, replicates } from '../../model.ts';

const parameters = {
  n: { ...size, value: 5 },
  method: choice('Interval', ['student', 'known', 'plugin'], 'student', [
    'Student’s t',
    'Known σ',
    'z with estimated σ',
  ]),
  confidence: slider('Confidence', '1 − α', 95, 75, 99, 1, (n) => n + '%'),
};
export const { config, contract, create } = lab(
  { ...settings, parameters, display: trials },
  rules,
  ({ model }) => {
    const source = replicates(model);
    return (s) => {
      const { seed, n, count, method } = s;
      const level = s.confidence / 100;
      const { mean, variance } = source(seed, n, count);
      const multiplier =
        method === 'student' ? model.critical(n - 1, level) : model.inverse(0.5 + 0.5 * level);
      const exact = method === 'plugin' ? model.t_mass(n - 1, multiplier) : level;
      const scale = multiplier / Math.sqrt(n);
      const widths = variance.map((v) => (method === 'known' ? scale : scale * Math.sqrt(v)));
      const counts = new Uint32Array(count);
      let minCoverage = 1,
        covered = 0,
        length = 0;
      for (let i = 0; i < count; i++) {
        if (Math.abs(mean[i]) <= widths[i]) covered++;
        counts[i] = covered;
        minCoverage = Math.min(minCoverage, covered / (i + 1));
        length += 2 * widths[i];
      }
      return {
        title: 'Coverage of μ = 0',
        metrics: [
          ['Nominal', pct(level)],
          ['Exact', pct(exact)],
          ['Observed', pct(covered / count)],
          ['Mean width', fmt(length / count)],
        ],
        formula:
          'Critical value ' +
          fmt(multiplier) +
          '   ·   ' +
          covered +
          ' / ' +
          count +
          ' = ' +
          pct(covered / count),
        evidence:
          count - covered + ' intervals missed μ · Expected misses ' + fmt(count * (1 - exact), 1),
        draw(frame) {
          const [first, second] = panels(frame, 0.48, true);
          const k = Math.max(15, Math.min(64, Math.floor((first.h - 55) / 6)));
          let range = scale * 1.5;
          for (let i = 0; i < k; i++) range = Math.max(range, (Math.abs(mean[i]) + widths[i]) * 1.05);
          const c = chart(frame, first, {
            title: 'First ' + k + ' intervals',
            info: 'μ = 0',
            x: [-range, range],
            y: [0, k + 1],
            yTicks: [],
          });
          c.line(0, 0, 0, k + 1, gold, 1.7);
          for (let i = 0; i < k; i++) {
            const good = Math.abs(mean[i]) <= widths[i],
              color = good ? mint : rose;
            c.line(mean[i] - widths[i], k - i, mean[i] + widths[i], k - i, color, good ? 1.6 : 2.8);
            c.marker(mean[i], k - i, color, 2.7);
          }
          c.end();
          const total = Math.log10(count);
          const plot = chart(frame, second, {
            title: 'Running coverage',
            info: pct(covered / count),
            x: [-0.04, total + 0.06],
            y: [Math.max(0, Math.min(minCoverage - 0.03, exact - 0.14)), 1.02],
            yLabel: (y) => pct(y, 1),
            xLabel: (x) => fmt(10 ** x, 0),
            xTicks: [0, 1, 2, 3, 4],
            color: gold,
          });
          plot.line(0, level, total, level, purple, 2, true);
          plot.line(0, exact, total, exact, mint, 1.7);
          const samples = Math.min(count, Math.max(Math.ceil(plot.box.w * 1.4), 160));
          plot.run(
            samples,
            (i) => {
              const n = Math.round(10 ** ((total * i) / (samples - 1)));
              return [Math.log10(n), counts[n - 1] / n];
            },
            gold,
            1.9,
          );
          plot.marker(total, covered / count);
          plot.end();
        },
      };
    };
  },
);
