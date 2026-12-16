import {
  chart,
  fmt,
  panels,
  gold,
  mint,
  blue,
  purple,
  type Chart,
} from '../../../../../rendering/chart.ts';
import { cloud } from '../../../../../rendering/linear.ts';
import { choice, slider, lab, handles, snap } from '../../../../../runtime/lab.ts';
import { settings, contract as rules, display, draws, activation, labels } from '../../model.ts';

const acts = ['relu', 'sign', 'sin', 'square'] as const;
const parameters = {
  activation: choice('Activation', acts, 'relu', labels.slice(0, 4)),
  correlation: slider('Input correlation', 'c', 0.7, -1, 1, 0.01),
  pair: choice('Sample pair', ['both', 'nonlinear', 'gaussian'], 'both', [
    'Overlay',
    'Nonlinear',
    'Gaussian',
  ]),
};

function statistics(name: (typeof acts)[number]) {
  const pi = Math.PI;
  switch (name) {
    case 'relu':
      return {
        mean: 1 / Math.sqrt(2 * pi),
        linear: 0.5,
        exact: (c: number) => (Math.sqrt(1 - c * c) + (pi - Math.acos(c)) * c - 1) / (2 * pi),
      };
    case 'sign':
      return { mean: 0, linear: Math.sqrt(2 / pi), exact: (c: number) => (2 / pi) * Math.asin(c) };
    case 'sin':
      return { mean: 0, linear: Math.exp(-0.5), exact: (c: number) => Math.exp(-1) * Math.sinh(c) };
    case 'square':
      return { mean: 1, linear: 0, exact: (c: number) => 2 * c * c };
  }
}

export const { config, contract, create } = lab(
  { ...settings, parameters, display },
  rules,
  ({ model, set }) => {
    const sample = draws(model);
    let graph: Chart;
    return ({ activation: name, seed, count, correlation: c, pair }) => {
      const f = activation(name),
        { mean, linear, exact } = statistics(name);
      const residual = Math.sqrt(exact(1) - linear ** 2);
      const approximate = (t: number) => linear ** 2 * t;
      const z = sample(seed, count * 4);
      const scale = Math.sqrt(1 - c * c);
      let actual = 0,
        gaussian = 0;
      const x = new Float32Array(count),
        y = new Float32Array(count),
        u = new Float32Array(count),
        v = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const j = 4 * i,
          a = z[j],
          b = c * a + scale * z[j + 1];
        x[i] = f(a);
        y[i] = f(b);
        u[i] = mean + linear * a + residual * z[j + 2];
        v[i] = mean + linear * b + residual * z[j + 3];
        actual += (x[i] - mean) * (y[i] - mean);
        gaussian += (u[i] - mean) * (v[i] - mean);
      }
      const radius = 3.4 * Math.sqrt(exact(1)),
        bound = 1.16 * exact(1);
      const lo = mean - radius,
        hi = mean + radius;
      return {
        title: 'Matching two moments',
        metrics: [
          ['Mean', fmt(mean, 4)],
          ['Variance', fmt(exact(1), 4)],
          ['Residual variance', fmt(residual ** 2, 4)],
          ['Covariance gap', fmt(exact(c) - approximate(c), 5)],
        ],
        formula: 'Cov(f₁, f₂) = ' + fmt(exact(c), 5) + '   ·   Cov(g₁, g₂) = ' + fmt(approximate(c), 5),
        evidence:
          'Sample covariance at the known mean · Nonlinear ' +
          fmt(actual / count, 5) +
          ' · Gaussian ' +
          fmt(gaussian / count, 5),
        hint: 'Drag the correlation guide',
        hit: (at) =>
          handles(at, graph, [[c, (t) => set('correlation', snap(parameters.correlation, t))]]),
        draw(frame) {
          const [a, b] = panels(frame, 0.5, true);
          const dots = chart(frame, a, {
            title: 'Paired features',
            info: 'c = ' + c,
            x: [lo, hi],
            y: [lo, hi],
            equal: true,
          });
          const stride = frame.motion ? Math.ceil(count / 3000) : 1;
          if (pair !== 'nonlinear') cloud(dots, u, v, gold + '5c', stride);
          if (pair !== 'gaussian') cloud(dots, x, y, mint + '8f', stride);
          // Sign outputs concentrate at four atoms. Mark them even for a dense overlay.
          if (name === 'sign' && pair !== 'gaussian') {
            for (const p of [-1, 1])
              for (const q of [-1, 1]) if (1 + p * q * c > 0) dots.marker(p, q, mint, 4);
          }
          dots.end();
          graph = chart(frame, b, {
            title: 'Covariance vs c',
            info: 'a₁ = ' + fmt(linear),
            x: [-1.04, 1.04],
            y: [-bound, bound],
          });
          graph.curve(exact, mint, 2.7, -1, 1);
          graph.curve(approximate, gold, 2.2, -1, 1, true);
          graph.line(c, -bound, c, bound, purple, 1.5, true);
          graph.line(c, exact(c), c, approximate(c), blue, 3);
          graph.marker(c, exact(c), mint);
          graph.marker(c, approximate(c), gold, 4);
          graph.end();
        },
      };
    };
  },
);
