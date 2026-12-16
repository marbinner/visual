import {
  blue,
  chart,
  fmt,
  gold,
  mint,
  panels,
  pct,
  purple,
  type Chart,
  type Extent,
} from '../../../rendering/chart.ts';
import type { ModelOf } from '../../../runtime/api.ts';
import { choice, handles, normalMath, slider, type Illustration } from '../../../runtime/lab.ts';
import { floats } from '../../../runtime/model.ts';

export const contract = {
  version: 1,
  functions: { ...normalMath, draw_normal: ['seed', 'count'] },
} as const;
export const settings = {
  seeded: true,
  layout: 'split',
  views: { '2d': 'Distribution' },
  display: {
    count: choice('Draws', [128, 1024, 8192, 65536], 8192),
    histogram: { label: 'Histogram', value: true },
  },
} as const;
export const shape = {
  mu: slider('Mean', 'μ', 0, -4, 4, 0.05),
  sigma: slider('Std. deviation', 'σ', 1, 0.2, 3, 0.05),
};

function below(data: Float32Array, x: number) {
  let lo = 0,
    hi = data.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (data[mid] < x) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

type Controls = { mu: number; sigma: number; seed: number; count: number; histogram: boolean };
type Guide = {
  kind: 'shape' | 'range' | 'score' | 'quantile' | 'tail';
  a: number;
  b: number;
  move: (x: number) => void;
  other?: (x: number) => void;
};

export function curves(model: ModelOf<typeof contract>) {
  let samples: Float32Array,
    previous = -1;
  return (
    { mu, sigma, seed, count, histogram }: Controls,
    { kind, a, b, move, other }: Guide,
  ): Illustration<unknown> => {
    if (previous !== seed || samples?.length !== count) {
      samples = floats(model, model.draw_normal(seed, count), count);
      previous = seed;
    }
    const z = (x: number) => (x - mu) / sigma;
    const x = (u: number) => mu + sigma * u;
    const pdf = (v: number) => model.density(z(v)) / sigma;
    const cdf = (v: number) => model.cumulative(z(v));
    const lo = Math.min(a, b),
      hi = Math.max(a, b);
    const mass = model.interval(z(lo), z(hi));
    const observed = below(samples, z(hi)) - below(samples, z(lo));
    const tail = kind === 'tail',
      shape = kind === 'shape',
      range = kind === 'range',
      score = kind === 'score';
    const q = tail ? lo : hi;
    const peak = pdf(mu);
    const radius = Math.max(
      5,
      Math.abs(mu) + sigma * 3.7,
      Math.abs(q) + 0.55,
      range ? Math.abs(lo) + 0.55 : 0,
    );
    const domain: Extent = tail ? [-3.5, 10.4] : [-radius, radius];
    const step = (8 * sigma) / (count < 1024 ? 32 : 72);
    const bins = Float32Array.from({ length: count < 1024 ? 32 : 72 }, (_, i) => {
      const start = x(-4) + i * step;
      return (below(samples, z(start + step)) - below(samples, z(start))) / (count * step);
    });
    const max = Math.max(peak * 1.22, Math.max(...bins) * 1.04, 0.52);
    const metrics: [string, string][] = [];
    if (shape)
      metrics.push(['Variance', fmt(sigma * sigma, 4)], ['Peak', fmt(peak)], ['μ ± σ', pct(mass)]);
    else if (tail)
      metrics.push(
        ['Right tail', fmt(mass, 5)],
        ['log₁₀ P', fmt(Math.log10(mass))],
        ['Expected', fmt(mass * count)],
      );
    else if (range)
      metrics.push(
        ['Width', fmt(hi - lo)],
        ['Area', pct(mass)],
        ['Mean density', fmt(lo === hi ? pdf(lo) : mass / (hi - lo))],
      );
    else metrics.push(['Cutoff x', fmt(q)], ['z-score', fmt(z(q))], ['P(X ≤ x)', pct(mass)]);
    metrics.push(['Observed', pct(observed / count)]);
    const name = shape
      ? 'Shape'
      : range
        ? 'Interval'
        : score
          ? 'Standardization'
          : tail
            ? 'Rare events'
            : 'Percentile';
    const formula = shape
      ? 'f(μ) = ' + fmt(peak, 5) + '   ·   ln f(μ) = ' + fmt(Math.log(peak))
      : tail
        ? 'P(Z ≥ ' + fmt(q) + ') = ' + fmt(mass, 6)
        : range
          ? 'P(' + fmt(lo) + ' ≤ X ≤ ' + fmt(hi) + ') = ' + fmt(mass, 5)
          : 'Φ((' + fmt(q) + ' − (' + fmt(mu) + ')) / ' + fmt(sigma) + ') = ' + fmt(mass, 5);
    let top: Chart, bottom: Chart;
    const targets: [number, (x: number) => void][] = [[shape ? mu : other ? a : q, move]];
    if (other) targets.push([b, other]);
    return {
      title: name,
      metrics,
      formula,
      evidence:
        observed + ' of ' + count + ' draws in the shaded region · Expected ' + fmt(count * mass, 2),
      hint: shape ? 'Drag peak or right shoulder' : range ? 'Drag either boundary' : 'Drag the cutoff',
      hit: (at) =>
        handles(at, top, targets) ?? handles(at, bottom, score ? [[z(q), (u) => move(x(u))]] : targets),
      draw(frame) {
        const [first, second] = panels(frame, 0.55);
        top = chart(frame, first, {
          title: 'Probability density',
          info: shape ? 'μ = ' + fmt(mu) + '    σ = ' + fmt(sigma) : 'Area  ' + pct(mass),
          x: domain,
          y: [0, max],
        });
        if (histogram) top.bars(bins, x(-4), step, blue + '50');
        top.curve(pdf, mint, 0, lo, hi, false, mint + '3d');
        if (!shape) top.line(mu, 0, mu, peak, blue, 1.3, true);
        top.curve(pdf);
        const guide = (c: Chart, v: number, y: number, color: string) => {
          c.line(v, c.y0, v, c.y1, color, 1.25, true);
          c.marker(v, Math.max(c.y0 + 6 / c.scaleY, y), color);
        };
        if (shape) {
          top.line(lo, 0, lo, pdf(lo), purple, 1, true);
          guide(top, mu, peak, gold);
          guide(top, hi, pdf(hi), purple);
        } else {
          if (range) guide(top, a, pdf(a), purple);
          guide(top, range ? b : q, pdf(range ? b : q), gold);
        }
        top.end();
        if (shape) {
          const log = (v: number) => Math.log(peak) - 0.5 * z(v) ** 2;
          bottom = chart(frame, second, {
            title: 'Log density',
            info: 'Curvature  −' + fmt(1 / (sigma * sigma)),
            color: purple,
            x: domain,
            y: [-9, 1.4],
          });
          bottom.curve(log, purple);
          guide(bottom, mu, log(mu), gold);
          guide(bottom, hi, log(hi), purple);
        } else if (tail) {
          const log = (v: number) => Math.log10(model.tail(v));
          bottom = chart(frame, second, {
            title: 'Right tail · log10 scale',
            info: fmt(mass, 5),
            color: gold,
            x: domain,
            y: [-24, 1],
          });
          bottom.curve(log, purple);
          bottom.line(bottom.x0, log(q), q, log(q), gold, 1.2, true);
          guide(bottom, q, log(q), gold);
          if (histogram) {
            const y = -Math.log10(count);
            bottom.line(bottom.x0, y, bottom.x1, y, blue, 1.2, true);
            bottom.label(bottom.x1 - 0.15, y, '1 draw expected', blue, 'right');
          }
        } else if (score) {
          bottom = chart(frame, second, {
            title: 'Standard normal · z',
            info: 'z = ' + fmt(z(q)),
            color: gold,
            x: [-Math.max(4.4, Math.abs(z(q)) + 0.6), Math.max(4.4, Math.abs(z(q)) + 0.6)],
            y: [0, Math.max(0.5, 1.05 * sigma * Math.max(...bins))],
          });
          if (histogram)
            bottom.bars(
              bins.map((b) => b * sigma),
              -4,
              step / sigma,
              blue + '50',
            );
          bottom.curve(model.density, purple, 0, bottom.x0, z(q), false, purple + '42');
          bottom.curve(model.density, purple);
          guide(bottom, z(q), model.density(z(q)), gold);
        } else {
          bottom = chart(frame, second, {
            title: 'Cumulative probability',
            info: range ? 'ΔF = ' + fmt(mass, 4) : 'p = ' + fmt(mass, 4),
            color: gold,
            x: domain,
            y: [0, 1.05],
          });
          if (histogram) bottom.curve((v) => below(samples, z(v)) / count, blue, 3.6);
          bottom.curve(cdf, purple);
          if (range) {
            bottom.rect(bottom.x0, cdf(lo), bottom.x1, cdf(hi), mint + '19');
            guide(bottom, a, cdf(a), purple);
          }
          for (const t of range ? [a, b] : [q])
            bottom.line(bottom.x0, cdf(t), t, cdf(t), gold, 1.2, true);
          guide(bottom, range ? b : q, cdf(range ? b : q), gold);
        }
        bottom.end();
      },
    };
  };
}
