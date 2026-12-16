import {
  chart,
  panels,
  mint,
  gold,
  purple,
  fmt,
  rose,
  type Chart,
  type Extent,
} from '../../../../../rendering/chart.ts';
import { cloud } from '../../../../../rendering/linear.ts';
import { sequence } from '../../../../../rendering/stats.ts';
import { choice, lab, slider, handles, snap } from '../../../../../runtime/lab.ts';
import { contract as rules, settings, source } from '../../model.ts';

const parameters = {
  comparison: choice('Compare', ['kl', 'transport'], 'kl', ['Information', 'Optimal transport']),
  mu: slider('Mean of P', 'μₚ', -0.8, -3, 3, 0.05),
  sigma: slider('SD of P', 'σₚ', 0.75, 0.25, 2, 0.05),
  other: slider('Mean of Q', 'μᵩ', 0.9, -3, 3, 0.05),
  spread: slider('SD of Q', 'σᵩ', 1.3, 0.25, 2, 0.05),
};
function kl(delta: number, p: number, q: number) {
  return Math.log(q / p) + 0.5 * ((delta ** 2 + p * p) / (q * q) - 1);
}
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const samples = source(model);
  let top: Chart;
  return (s) => {
    const { mu: a, other: b, sigma: p, spread: q, seed, count } = s;
    const delta = a - b;
    const forward = kl(delta, p, q),
      backward = kl(delta, q, p);
    const entropy = 0.5 * Math.log(2 * Math.PI * Math.E * p * p);
    const w2 = delta ** 2 + (p - q) ** 2;
    const transport = s.comparison === 'transport';
    const lo = Math.min(a - 3.7 * p, b - 3.7 * q),
      hi = Math.max(a + 3.7 * p, b + 3.7 * q);
    const domain: Extent = [lo, hi];
    const P = (x: number) => model.density((x - a) / p) / p;
    const Q = (x: number) => model.density((x - b) / q) / q;
    const logRatio = (x: number) => Math.log(q / p) + 0.5 * (((x - b) / q) ** 2 - ((x - a) / p) ** 2);
    const f = (x: number) => P(x) * logRatio(x);
    const T = (x: number) => b + (q * (x - a)) / p;
    const raw = samples(seed, count);
    const x = sequence(count, (i) => a + p * raw[2 * i]),
      y = x.map(T);
    let sum = 0;
    for (let i = 0; i < count; i++) sum += transport ? (x[i] - y[i]) ** 2 : logRatio(x[i]);
    let low = 0,
      high = 0;
    for (let i = 0; i <= 256; i++) {
      const v = f(lo + ((hi - lo) * i) / 256);
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    const pad = Math.max(0.12 * (high - low), 0.02);
    return {
      title: 'Information and distance',
      metrics: [
        ['Entropy P', fmt(entropy) + ' nats'],
        ['KL(P ∥ Q)', fmt(forward)],
        ['KL(Q ∥ P)', fmt(backward)],
        ['W₂', fmt(Math.sqrt(w2))],
      ],
      formula: transport
        ? 'W₂² = ' + fmt(w2) + '   ·   Scale σᵩ/σₚ = ' + fmt(q / p)
        : 'H(P,Q) − h(P) = ' + fmt(entropy + forward) + ' − (' + fmt(entropy) + ') = ' + fmt(forward),
      evidence:
        (transport ? 'Mean squared displacement ' : 'Mean log density ratio ') +
        fmt(sum / count, 4) +
        ' · Exact ' +
        fmt(transport ? w2 : forward, 4),
      hint: 'Drag either peak',
      hit: (at) =>
        handles(at, top, [
          [a, (x) => set('mu', snap(parameters.mu, x))],
          [b, (x) => set('other', snap(parameters.other, x))],
        ]),
      draw(frame) {
        const [first, second] = panels(frame, 0.5);
        top = chart(frame, first, {
          title: 'P and Q',
          info: 'W₂ = ' + fmt(Math.sqrt(w2)),
          x: domain,
          y: [0, 1.16 * Math.max(P(a), Q(b))],
        });
        top.curve(P, mint, 2.5, top.x0, top.x1, false, mint + '1d');
        top.curve(Q, purple, 2.5, top.x0, top.x1, false, purple + '1d');
        top.marker(a, P(a), mint);
        top.marker(b, Q(b), purple);
        top.end();
        if (transport) {
          const c = chart(frame, second, {
            title: 'Equal quantiles · Q against P',
            info: 'Cost ' + fmt(w2),
            x: domain,
            y: domain,
            color: gold,
          });
          c.line(c.x0, c.x0, c.x1, c.x1, purple, 1.3, true);
          cloud(c, x, y, undefined, Math.ceil(count / 1800));
          c.line(c.x0, T(c.x0), c.x1, T(c.x1), gold, 2.2);
          for (const z of [-2, -1, 0, 1, 2]) {
            const v = a + z * p;
            c.line(v, v, v, T(v), mint, 1.6);
            c.marker(v, T(v), gold, 3.8);
          }
          c.end();
        } else {
          const c = chart(frame, second, {
            title: 'Signed KL contribution',
            info: fmt(forward) + ' nats',
            x: domain,
            y: [low - pad, high + pad],
            color: gold,
          });
          c.curve((x) => Math.max(f(x), 0), gold, 0, c.x0, c.x1, false, gold + '52');
          c.curve((x) => Math.min(f(x), 0), rose, 0, c.x0, c.x1, false, rose + '55');
          c.curve(f, gold, 2.2);
          c.end();
        }
      },
    };
  };
});
