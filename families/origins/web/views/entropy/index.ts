import { chart, fmt, panels, mint, purple, gold } from '../../../../../rendering/chart.ts';
import { histogram } from '../../../../../rendering/stats.ts';
import { choice, lab, slider } from '../../../../../runtime/lab.ts';
import { floats } from '../../../../../runtime/model.ts';
import { contract as model, settings } from '../../model.ts';
const parameters = {
  law: choice('Alternative', [0, 1], 0, ['Laplace', 'Uniform']),
  fraction: slider('Alternative weight', 'w', 0.8, 0, 1, 0.01),
  sigma: slider('Std. deviation', 'σ', 1, 0.4, 3, 0.05),
};
const standard = 0.5 * Math.log(2 * Math.PI * Math.E);
export const { config, contract, create } = lab(
  { ...settings, parameters },
  model,
  ({ model }) =>
    (s) => {
      const { law, fraction, sigma, count, seed } = s;
      const data = floats(model, model.entropy_stats(seed, count, law, fraction), count + 2);
      const target = standard + Math.log(sigma);
      const gap = data[0];
      const h = target - gap,
        measured = data[1] + Math.log(sigma);

      const p = (x: number) => model.density(x / sigma) / sigma;
      const q = (x: number) => model.mix_pdf(x / sigma, law, fraction) / sigma;
      const loss = (x: number) => {
        const f = q(x),
          g = p(x);
        return (
          (f > 0 ? f * (Math.log(f * sigma * Math.sqrt(2 * Math.PI)) + 0.5 * (x / sigma) ** 2) : 0) -
          f +
          g
        );
      };
      const a = 4.5 * sigma;
      const hist = histogram(
        data.subarray(2).map((x) => x * sigma),
        [-a, a],
        64,
      );
      let peak = 0;
      for (let i = 0; i <= 256; i++) peak = Math.max(peak, loss((i * a) / 256));
      return {
        title: 'Entropy · nats',
        metrics: [
          ['Gaussian', fmt(target, 4)],
          ['Mixture', fmt(h, 4)],
          ['Gap', fmt(gap, 5)],
          ['Estimate', fmt(measured, 4)],
        ],
        formula: '½ ln(2πeσ²) − h(q) = ' + fmt(gap, 5) + ' nats',
        evidence: 'Mean −ln q(X) = ' + fmt(measured, 5) + ' · Integrated entropy = ' + fmt(h, 5),
        draw(frame) {
          const [first, second] = panels(frame, 0.58);
          const top = chart(frame, first, {
            title: 'Equal variance densities',
            info: 'Normal in mint',
            x: [-a, a],
            y: [0, 1.15 * Math.max(hist.peak, p(0), q(0))],
          });
          hist.draw(top);
          top.curve(q, purple, 2.4);
          top.curve(p, mint, 2.4);
          top.end();
          const c = chart(frame, second, {
            title: 'Local contribution to gap',
            info: 'Area  ' + fmt(gap, 5),
            color: gold,
            x: [-a, a],
            y: [0, Math.max(0.015 / sigma, 1.2 * peak)],
          });
          c.curve(loss, gold, 2.2, c.x0, c.x1, false, gold + '33');
          c.end();
        },
      };
    },
);
