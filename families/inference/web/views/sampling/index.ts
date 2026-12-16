import { chart, fmt, panels, mint, gold, purple, type Extent } from '../../../../../rendering/chart.ts';
import { cloud } from '../../../../../rendering/linear.ts';
import { histogram, moments } from '../../../../../rendering/stats.ts';
import { choice, lab } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings, size, trials, replicates } from '../../model.ts';

const parameters = {
  n: size,
  statistic: choice('Statistic', ['mean', 'variance', 't'], 'mean', [
    'Mean',
    'Scaled variance',
    'Student’s t',
  ]),
};
const timeline = {
  start: 0,
  last: 255,
  rate: 4,
  label: 'Selected sample',
  format: (i: number) => 'Set ' + (i + 1),
};
export const { config, contract, create } = lab(
  { ...settings, parameters, display: trials, timeline },
  rules,
  ({ model }) => {
    const generate = replicates(model);
    const source = memo((seed: number, n: number, count: number, statistic: string) => {
      const df = n - 1;
      const { mean, variance, t } = generate(seed, n, count);
      const scale = Math.sqrt(n),
        bound = 3.6 / scale;
      const range: Extent =
        statistic === 't'
          ? [-5, 5]
          : statistic === 'mean'
            ? [-bound, bound]
            : [Math.max(0, df - 4 * Math.sqrt(2 * df)), df + 4.5 * Math.sqrt(2 * df)];
      const values = statistic === 't' ? t : statistic === 'mean' ? mean : variance.map((v) => v * df);
      const pdf = (x: number) =>
        statistic === 't'
          ? model.t_density(df, x)
          : statistic === 'mean'
            ? model.density(x * scale) * scale
            : model.chi_density(df, x);
      const hist = histogram(values, range, 56);
      let cross = 0;
      const avg = moments(mean),
        varstats = moments(variance);
      for (let i = 0; i < count; i++) cross += (mean[i] - avg.mean) * (variance[i] - varstats.mean);
      const r = cross / (count * avg.sd * varstats.sd);
      const peak = pdf(statistic === 'variance' ? df - 2 : 0);
      return { mean, variance, values, pdf, range, hist, bound, r, peak };
    });
    return (s) => {
      const { n, count, statistic, step, seed } = s,
        df = n - 1;
      const { mean, variance, values, pdf, range, hist, bound, r, peak } = source(
        seed,
        n,
        count,
        statistic,
      );
      const title =
        statistic === 'mean'
          ? 'Sample mean'
          : statistic === 't'
            ? 'Student’s t'
            : 'Scaled sample variance';
      const ref = statistic === 'mean' ? 'SD = ' + fmt(1 / Math.sqrt(n)) : 'ν = ' + df;
      return {
        title: 'Selected sample',
        metrics: [
          ['Mean', fmt(mean[step])],
          ['Variance', fmt(variance[step])],
          ['Statistic', fmt(values[step])],
          ['Sample corr.', fmt(r)],
        ],
        formula:
          ref +
          '   ·   ' +
          (statistic === 'mean' ? 'x̄' : statistic === 't' ? 't' : '(n−1)s²') +
          ' = ' +
          fmt(values[step]),
        evidence:
          'Correlation of means and variances over ' +
          count +
          ' replicates ' +
          fmt(r, 4) +
          ' · Population 0',
        hint: 'Play to link samples',
        draw(frame) {
          const [a, b] = panels(frame, 0.5, true);
          const sy = Math.sqrt(2 / df);
          const c = chart(frame, a, {
            title: 'Variance vs mean',
            info: 'r = ' + fmt(r),
            x: [-bound, bound],
            y: [Math.max(0, 1 - 3.8 * sy), 1 + 4.5 * sy],
          });
          cloud(c, mean, variance, undefined, Math.ceil(count / 6000));
          c.line(c.x0, 1, c.x1, 1, mint, 1.4, true);
          c.line(0, c.y0, 0, c.y1, mint, 1.4, true);
          c.marker(mean[step], variance[step], gold, 6);
          c.end();
          const d = chart(frame, b, {
            title,
            info: ref,
            x: range,
            y: [0, 1.2 * Math.max(hist.peak, peak)],
            color: gold,
          });
          hist.draw(d);
          if (statistic === 't') d.curve((x) => model.density(x), purple, 1.7, d.x0, d.x1, true);
          d.curve(pdf, mint, 2.4, statistic === 'variance' ? Math.max(0, d.x0) : d.x0, d.x1);
          const x = values[step];
          d.line(x, 0, x, d.y1, gold, 1.5);
          d.marker(x, pdf(x));
          d.end();
        },
      };
    };
  },
);
