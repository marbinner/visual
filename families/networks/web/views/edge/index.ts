import {
  chart,
  fmt,
  panels,
  gold,
  mint,
  purple,
  rose,
  type Chart,
} from '../../../../../rendering/chart.ts';
import { choice, lab, slider, snap, handles } from '../../../../../runtime/lab.ts';
import { floats, memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings, timeline } from '../../model.ts';

const parameters = {
  activation: choice('Activation', ['erf', 'sin'], 'erf', ['erf(βz)', 'sin(βz)']),
  beta: slider('Scale', 'β', 1.5, 0.2, 3, 0.05),
  bias: slider('Bias variance share', 'b', 0.25, 0, 0.95, 0.001),
  digits: slider('Initial gap', '1 − c₀', 4, 1, 8, 1, (n) => '10⁻' + '⁰¹²³⁴⁵⁶⁷⁸'[n]),
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  rules,
  ({ model, set }) => {
    let curve: Chart;
    const jacobian = memo((seed: number, beta: number, sine: boolean) => {
      const q = beta * beta;
      const alpha = (2 * q) / (1 + 2 * q);
      const signal = sine ? -0.5 * Math.expm1(-2 * q) : (2 * Math.asin(alpha)) / Math.PI;
      const transfer = (c: number) =>
        sine ? Math.sinh(q * c) / Math.sinh(q) : Math.asin(alpha * c) / Math.asin(alpha);
      const gain = sine ? q / Math.tanh(q) : alpha / (Math.sqrt(1 - alpha * alpha) * Math.asin(alpha));
      // Draws here estimate E[φ′(Z)²] independently of the analytic map.
      const z = floats(model, model.contributions(seed, 2, 2, 4096), 8192);
      let sum = 0;
      for (const x of z)
        sum += sine ? q * Math.cos(beta * x) ** 2 : (4 * q * Math.exp(-2 * q * x * x)) / Math.PI;
      return { transfer, gain, estimate: sum / z.length / signal };
    });
    return (s) => {
      const { beta, bias: b, digits, step: l, seed } = s;
      const { transfer, gain, estimate } = jacobian(seed, beta, s.activation === 'sin');
      const critical = 1 - 1 / gain,
        chi = (1 - b) * gain;
      const log = Math.log10(chi);
      const gaps = new Float64Array(65);
      gaps[0] = 10 ** -digits;
      for (let i = 1; i < 65; i++) gaps[i] = Math.max(0, (1 - b) * (1 - transfer(1 - gaps[i - 1])));
      const move = (x: number) => set('bias', snap(parameters.bias, x));
      return {
        title:
          Math.abs(chi - 1) < 0.002
            ? 'Near criticality'
            : chi > 1
              ? 'Expanding small gaps'
              : 'Contracting small gaps',
        metrics: [
          ['Local gain χ', fmt(chi, 4)],
          ['Critical b', fmt(critical, 4)],
          ['Gap at layer ' + l, gaps[l] < 1e-14 ? '< 1e−14' : fmt(gaps[l], 6)],
          ['Linear gain χᴸ', fmt(chi ** l)],
        ],
        formula: 'χ = (1 − b) × ' + fmt(gain, 4) + ' = ' + fmt(chi, 4),
        evidence:
          'Estimated gain from 8,192 squared derivatives ' +
          fmt((1 - b) * estimate, 4) +
          ' · Exact ' +
          fmt(chi, 4),
        hint: 'Drag the bias fraction',
        hit: (at) => handles(at, curve, [[b, move]]),
        draw(frame) {
          const [one, two] = panels(frame, 0.49, true);
          curve = chart(frame, one, {
            title: 'Gain vs bias fraction',
            info: 'χ = ' + fmt(chi, 3),
            color: gold,
            x: [-0.03, 1.03],
            y: [0, 1.17 * gain],
          });
          curve.rect(0, 0, critical, curve.y1, rose + '17');
          curve.rect(critical, 0, 1, curve.y1, mint + '15');
          curve.line(critical, 0, critical, curve.y1, purple, 1.5, true);
          curve.line(0, 1, 1, 1, purple, 1.7, true);
          curve.line(0, gain, 1, 0, mint, 2.5);
          curve.line(b, 0, b, chi, gold, 2);
          curve.marker(b, chi, gold, 5.8);
          curve.end();
          const d = chart(frame, two, {
            title: 'Gap by depth · log10',
            info: 'Layer ' + l,
            x: [-1, 65],
            y: [-14.5, 0.65],
          });
          d.line(0, -digits, 64, 64 * log - digits, purple, 2, true);
          d.run(65, (i) => [i, Math.log10(Math.max(1e-14, gaps[i]))], mint, 2.4);
          d.line(l, d.y0, l, d.y1, gold, 1.2, true);
          d.marker(l, Math.log10(Math.max(1e-14, gaps[l])));
          d.end();
        },
      };
    };
  },
);
