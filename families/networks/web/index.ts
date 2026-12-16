import { chart, fmt, panels, gold, purple, mint, type Chart } from '../../../rendering/chart.ts';
import { histogram } from '../../../rendering/stats.ts';
import { lab, slider, choice } from '../../../runtime/lab.ts';
import { floats, memo } from '../../../runtime/model.ts';
import { contract as rules, settings, width, timeline } from './model.ts';

const acts = ['relu', 'linear', 'leaky'] as const;
const parameters = {
  activation: choice('Activation', acts, 'relu', ['ReLU', 'Linear', 'Leaky ReLU · 0.2']),
  gain: slider('Fan-in × weight variance', 'g²', 2, 0.8, 3, 0.01),
  bias: slider('Bias SD', 'σᵦ', 0, 0, 1, 0.01),
  width,
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  rules,
  ({ model, set }) => {
    let graph: Chart;
    const source = memo((seed: number, n: number, kind: number, gain: number, bias: number) => {
      const stride = n + 3;
      const data = floats(model, model.propagate(seed, n, kind, gain, bias), stride * 65);
      const log = (x: number) => Math.log10(Math.max(1e-36, x));
      let min = -0.6,
        max = 0.6;
      for (let i = 0; i < 65; i++) {
        for (const offset of [0, 2]) {
          const u = log(data[stride * i + offset]);
          min = Math.min(min, u);
          max = Math.max(max, u);
        }
      }
      return { data, stride, log, min, max };
    });
    return (s) => {
      const { gain, bias, activation, width: n, seed, step } = s;
      const kind = acts.indexOf(activation),
        slope = [0, 1, 0.2][kind];
      const factor = (gain * (1 + slope * slope)) / 2;
      const { data, stride, log, min, max } = source(seed, n, kind, gain, bias);
      const offset = step * stride;
      const q = data[offset],
        conditional = data[offset + 1],
        observed = data[offset + 2];
      const std = Math.sqrt(conditional / q);
      const x = data.subarray(offset + 3, offset + stride).map((z) => std * z);
      const range = 3.6 * Math.max(1, std);
      const hist = histogram(
        x,
        [-range, range],
        Math.min(50, Math.max(10, Math.round(Math.sqrt(n) * 1.8))),
      );
      const move = (x: number) => set('step', Math.max(0, Math.min(64, Math.round(graph.xAt(x)))));
      return {
        title: 'Preactivation variance',
        metrics: [
          ['Multiplier', fmt(factor, 4)],
          ['Neutral g²', fmt(2 / (1 + slope * slope))],
          ['Mean field', fmt(q)],
          ['Observed 2nd moment', fmt(observed)],
        ],
        formula: 'qₗ₊₁ = ' + fmt(factor, 4) + ' qₗ + ' + fmt(bias ** 2, 4) + '   ·   q₀ = 1',
        evidence:
          'Layer ' +
          step +
          ' · Sample second moment / prediction = ' +
          fmt(observed / q) +
          ' · Conditional variance ' +
          fmt(conditional),
        hint: 'Select a layer',
        hit: (at) =>
          graph?.inside(at)
            ? { cursor: 'ew-resize', tap: () => move(at.x), drag: (p) => move(p.x) }
            : undefined,
        draw(frame) {
          const [one, two] = panels(frame, 0.54);
          const pad = 0.1 * (max - min);
          graph = chart(frame, one, {
            title: 'Second moment by depth · log10',
            info: activation === 'relu' && gain === 2 ? 'He' : gain === 1 ? 'Xavier' : 'g² = ' + gain,
            x: [-1, 65],
            y: [min - pad, max + pad],
          });
          graph.line(0, 0, 64, 0, purple, 1.4, true);
          graph.run(65, (i) => [i, log(data[i * stride])], mint, 2.2);
          graph.run(65, (i) => [i, log(data[i * stride + 2])], gold, 1.9);
          graph.line(step, graph.y0, step, graph.y1, gold, 1.2, true);
          graph.marker(step, log(q), mint);
          graph.marker(step, log(observed), gold);
          graph.end();
          const d = chart(frame, two, {
            title: 'Values divided by predicted SD',
            info: 'n = ' + n,
            x: [-range, range],
            y: [0, 1.15 * Math.max(hist.peak, model.density(0))],
          });
          hist.draw(d);
          d.curve((x) => model.density(x), mint, 2.3, -7, 7);
          if (std > 0) d.curve((x) => model.density(x / std) / std, gold, 1.8, -7 * std, 7 * std, true);
          d.end();
        },
      };
    };
  },
);
