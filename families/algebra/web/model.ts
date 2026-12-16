import { chart, fmt, mint, purple, gold, type Extent, type Surface } from '../../../rendering/chart.ts';
import type { Bounds } from '../../../rendering/projection.ts';
import { histogram, moments, sequence } from '../../../rendering/stats.ts';
import type { ModelOf } from '../../../runtime/api.ts';
import { choice, normalMath, slider } from '../../../runtime/lab.ts';
import { floats } from '../../../runtime/model.ts';

export const contract = {
  version: 1,
  functions: { ...normalMath, transform: ['seed', 'count', 'kind', 'a', 'sx', 'b', 'sy', 'k', 'rho'] },
} as const;
export const settings = {
  views: { '2d': 'Laws' },
  layout: 'split',
  seeded: true,
  display: {
    count: choice('Draws', [256, 2048, 8192, 32768], 8192),
    points: { label: 'Samples', value: true },
  },
} as const;

export const pair = {
  a: slider('Mean X', 'μ₁', -1, -3, 3, 0.05),
  sx: slider('Spread X', 'σ₁', 1, 0.25, 2.5, 0.05),
  b: slider('Mean Y', 'μ₂', 1, -3, 3, 0.05),
  sy: slider('Spread Y', 'σ₂', 0.75, 0.25, 2.5, 0.05),
};
type Inputs = { a: number; sx: number; b: number; sy: number; seed: number; count: number };
export type Model = ModelOf<typeof contract>;
export function sample(
  model: Model,
  p: Inputs,
  operation: 'affine' | 'sum' | 'convolution' | 'product' | 'mixture',
  k = 1,
  rho = 0,
) {
  const { seed, count, a, sx, b, sy } = p;
  const kind = { affine: 0, sum: 1, convolution: 2, product: 3, mixture: 4 }[operation];
  const data = floats(model, model.transform(seed, count, kind, a, sx, b, sy, k, rho), 3 + 4 * count);
  const column = (j: number) => sequence(count, (i) => data[3 + i * 4 + j]);
  const values = column(2),
    mean = data[0],
    sd = data[1];
  const pdf = (m: number, s: number) => (x: number) => model.density((x - m) / s) / s;
  const stats = moments(values);
  const report =
    'Sample mean ' + fmt(stats.mean) + ' · Sample SD ' + fmt(stats.sd) + ' · ' + count + ' draws';
  return {
    values,
    column,
    stats,
    mean,
    sd,
    f: pdf(a, sx),
    g: pdf(b, sy),
    density: pdf(mean, sd),
    overlap: data[2],
    report,
  };
}

export function extent(...laws: [number, number][]): Extent {
  return [
    Math.min(...laws.map(([m, s]) => m - 3.8 * s)),
    Math.max(...laws.map(([m, s]) => m + 3.8 * s)),
  ];
}
export function distribution(
  frame: Surface,
  box: Bounds,
  title: string,
  show: boolean,
  law: { values: Float64Array; mean: number; sd: number; density: (x: number) => number },
  x: Extent,
  selected?: number,
) {
  const { values, mean, sd, density } = law;
  const hist = histogram(values, x);
  const point = sd < 1e-7;
  const max = point ? 1.15 : Math.max(density(mean), show ? hist.peak : 0) * 1.21;
  const c = chart(frame, box, {
    title,
    info: point ? 'Point mass' : 'μ = ' + fmt(mean) + '   σ = ' + fmt(sd),
    x,
    y: [0, max],
  });
  if (point) {
    c.line(mean, 0, mean, 1, mint, 3);
    c.marker(mean, 1, gold);
    c.label(mean + 10 / c.scaleX, 1, 'P = 1', mint, 'left', 0);
  } else {
    if (show) hist.draw(c);
    c.curve(density, mint);
    c.line(mean, 0, mean, density(mean), purple, 1.3, true);
    if (selected !== undefined) {
      c.line(selected, 0, selected, density(selected), gold, 1.4, true);
      c.marker(selected, density(selected), gold);
    }
  }
  c.end();
  return c;
}
