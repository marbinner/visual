import { chart, fmt, panels, mint, purple, gold, pct, type Surface } from './chart.ts';
import { histogram } from './stats.ts';

/** Ordered eigenvalues of XXᵀ/n, or their square roots. The empirical zero
 * mass is reported separately, and the density integrates to rank / d. */
export function spectrum(eigen: Float32Array, n: number, singular = false) {
  const d = eigen.length;
  const gamma = d / n;
  const atom = Math.max(0, 1 - 1 / gamma);
  const lo = (1 - Math.sqrt(gamma)) ** 2,
    hi = (1 + Math.sqrt(gamma)) ** 2;
  const f = singular ? Math.sqrt : (x: number) => x;
  const a = f(lo),
    b = f(hi);
  const values = eigen.map(f);
  const max = values[d - 1],
    min = values[0];
  const total = eigen.reduce((a, v) => a + v, 0);
  const rank = Math.min(n, d);
  const end = 1.12 * Math.max(b, max);
  const bins = Math.min(58, Math.max(12, Math.round(Math.sqrt(rank) * 2.5)));
  const hist = histogram(values.subarray(d - rank), [0, end], bins);
  for (let i = 0; i < hist.bins.length; i++) hist.bins[i] *= rank / d;
  const density = (x: number) => {
    if (x <= a || x >= b) return 0;
    const y = singular ? x * x : x;
    const base = Math.sqrt((hi - y) * (y - lo)) / (2 * Math.PI * gamma * y);
    return singular ? 2 * x * base : base;
  };
  // For singular values the continuous density peaks at s² = |1−γ|.
  // In the square case its right limit at zero is 2/π.
  const height = singular
    ? gamma === 1
      ? 2 / Math.PI
      : density(Math.sqrt(Math.abs(1 - gamma)))
    : density(Math.max(a + hist.width * 0.4, (a + b) / 4));
  const peak = Math.max((hist.peak * rank) / d, height);
  return {
    gamma,
    a,
    b,
    min,
    max,
    rank,
    atom,
    mean: total / d,
    draw(frame: Surface) {
      const [left, right] = panels(frame, 0.52, true);
      const c = chart(frame, left, {
        title: singular ? 'Singular values by rank' : 'Eigenvalues by rank',
        info: 'd / n = ' + fmt(gamma, 2),
        x: [0, d + 1],
        y: [-0.05 * end, end],
      });
      c.rect(0.5, a, d + 0.5, b, mint + '16');
      c.line(0, a, d + 1, a, mint, 1.3, true);
      c.line(0, b, d + 1, b, mint, 1.3, true);
      c.line(0, 1, d + 1, 1, purple, 1.6, true);
      c.run(d, (i) => [i + 1, values[i]], gold, 2);
      const stride = Math.max(1, Math.ceil(d / 75));
      for (let i = 0; i < d; i += stride) c.marker(i + 1, values[i], gold, d < 64 ? 3.8 : 2.5);
      c.end();
      const z = chart(frame, right, {
        title: 'Positive spectrum',
        info: 'Zero mass ' + pct(atom, 1),
        x: [0, end],
        y: [0, peak * 1.32],
      });
      hist.draw(z);
      // A square matrix has an integrable divergence at the origin. Sample
      // densely at that edge without inventing a finite density at zero.
      z.run(
        321,
        (i) => [
          a + (b - a) * ((i + 0.01) / 320.01) ** 2,
          density(a + (b - a) * ((i + 0.01) / 320.01) ** 2),
        ],
        mint,
        2.3,
      );
      z.line(a, 0, a, z.y1, mint, 1.2, true);
      z.line(b, 0, b, z.y1, mint, 1.2, true);
      z.end();
    },
  };
}
