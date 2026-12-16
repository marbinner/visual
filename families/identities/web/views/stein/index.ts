import {
  chart,
  panels,
  mint,
  purple,
  gold,
  fmt,
  type Chart,
  type Extent,
} from '../../../../../rendering/chart.ts';
import { choice, lab, slider, snap, handles } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings, source } from '../../model.ts';

const parameters = {
  function: choice('Test function', ['tanh', 'sine', 'softplus'], 'tanh', [
    'tanh(βz)',
    'sin(βz)',
    'ln(1 + exp(βz))',
  ]),
  beta: slider('Scale', 'β', 1.2, 0.1, 3, 0.05),
  cutoff: slider('Integrate up to', 'a', 0.8, -4, 4, 0.01),
};
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const samples = source(model);
  const integrals = memo((kind: string, beta: number) => {
    const f = (z: number) =>
      kind === 'tanh'
        ? Math.tanh(beta * z)
        : kind === 'sine'
          ? Math.sin(beta * z)
          : Math.log1p(Math.exp(beta * z));
    const derivative = (z: number) =>
      beta *
      (kind === 'tanh'
        ? 1 - Math.tanh(beta * z) ** 2
        : kind === 'sine'
          ? Math.cos(beta * z)
          : 1 / (1 + Math.exp(-beta * z)));
    const a = (z: number) => z * f(z) * model.density(z),
      b = (z: number) => derivative(z) * model.density(z);
    // Simpson on 0.01-wide panels from −9 to each slider position.
    const integrate = (g: (z: number) => number) => {
      const sum = new Float64Array(1801);
      for (let i = 1; i < sum.length; i++) {
        const x = (i - 900) / 100;
        sum[i] = sum[i - 1] + (g(x - 0.01) + 4 * g(x - 0.005) + g(x)) / 600;
      }
      return sum;
    };
    const A = integrate(a),
      B = integrate(b);
    const range = (g: (i: number) => number, h: (i: number) => number): Extent => {
      let low = 0,
        high = 0;
      for (let i = 0; i <= 800; i++) {
        low = Math.min(low, g(i), h(i));
        high = Math.max(high, g(i), h(i));
      }
      return [low - 0.1 * (high - low), high + 0.12 * (high - low)];
    };
    const domain = range(
      (i) => a(i / 100 - 4),
      (i) => b(i / 100 - 4),
    );
    const totals = range(
      (i) => A[i + 500],
      (i) => B[i + 500],
    );
    return { f, derivative, a, b, A, B, domain, totals };
  });
  const evaluate = memo((seed: number, count: number, kind: string, beta: number) => {
    const raw = samples(seed, count);
    const { f, derivative } = integrals(kind, beta);
    let sum = 0,
      right = 0;
    for (let i = 0; i < count; i++) {
      const z = raw[2 * i];
      sum += z * f(z);
      right += derivative(z);
    }
    return (
      'Full-sample averages · Zf(Z) ' + fmt(sum / count, 4) + ' · Derivative ' + fmt(right / count, 4)
    );
  });
  let top: Chart, bottom: Chart;
  return (s) => {
    const { cutoff: x, beta } = s;
    const { f, a, b, A, B, domain, totals } = integrals(s.function, beta);
    const index = 900 + Math.round(100 * x);
    const move = (v: number) => set('cutoff', snap(parameters.cutoff, v));
    const boundary = f(x) * model.density(x);
    return {
      title: 'Integration by parts',
      metrics: [
        ['Left integral', fmt(A[index], 4)],
        ['Right integral', fmt(B[index], 4)],
        ['Boundary fφ', fmt(boundary, 4)],
        ['Full expectation', fmt(A[1800], 4)],
      ],
      formula: 'Right − left = ' + fmt(B[index] - A[index], 4) + '   ·   f(a)φ(a) = ' + fmt(boundary, 4),
      evidence: evaluate(s.seed, s.count, s.function, beta),
      hint: 'Drag the upper limit',
      hit: (at) => handles(at, top, [[x, move]]) ?? handles(at, bottom, [[x, move]]),
      draw(frame) {
        const [first, second] = panels(frame, 0.5);
        top = chart(frame, first, {
          title: 'Integrands · zfφ and f′φ',
          info: 'a = ' + x,
          x: [-4.25, 4.25],
          y: domain,
        });
        top.curve(a, mint, 2.2, top.x0, x, false, mint + '22');
        top.curve(a, mint, 2.2, x);
        top.curve(b, purple, 2.2, top.x0, x, false, purple + '24');
        top.curve(b, purple, 2.2, x);
        top.line(x, top.y0, x, top.y1, gold, 1.5);
        top.marker(x, a(x), mint);
        top.marker(x, b(x), purple);
        top.end();
        bottom = chart(frame, second, {
          title: 'Integrals up to a',
          info: 'Gap ' + fmt(boundary, 3),
          color: gold,
          x: [-4.25, 4.25],
          y: totals,
        });
        for (const [values, color] of [
          [A, mint],
          [B, purple],
        ] as const) {
          bottom.run(901, (i) => [(i - 450) / 50, values[2 * i]], color, 2.4);
        }
        bottom.line(x, bottom.y0, x, bottom.y1, gold, 1.2, true);
        bottom.line(x, A[index], x, B[index], gold, 3.5);
        bottom.marker(x, A[index], mint);
        bottom.marker(x, B[index], purple);
        bottom.end();
      },
    };
  };
});
