import { type Chart, type Extent, blue } from './chart.ts';

/** Histogram heights are densities over the original sample. Out-of-range
 * mass stays out of frame, it is never folded into edge bins or renormalized. */
export function histogram(values: ArrayLike<number>, domain: Extent, n = 56) {
  const [a, b] = domain;
  const width = (b - a) / n;
  const bins = new Float64Array(n);
  const scale = 1 / (values.length * width);
  let peak = 0,
    inside = 0;
  for (let i = 0; i < values.length; i++) {
    const x = values[i];
    const bin = Math.floor((x - a) / width);
    if (bin >= 0 && bin < n) {
      peak = Math.max(peak, (bins[bin] += scale));
      inside++;
    }
  }
  return {
    bins,
    width,
    peak,
    inside,
    draw: (c: Chart, color = blue + '66') => c.bars(bins, a, width, color),
  };
}

export function moments(values: ArrayLike<number>) {
  let mean = 0,
    m2 = 0;
  for (let i = 0; i < values.length; i++) {
    const delta = values[i] - mean;
    mean += delta / (i + 1);
    m2 += delta * (values[i] - mean);
  }
  const variance = m2 / values.length;
  return { mean, variance, sd: Math.sqrt(variance) };
}
export function empirical(sorted: ArrayLike<number>, p: number) {
  const i = (sorted.length - 1) * p,
    j = Math.floor(i);
  return sorted[j] + (i - j) * (sorted[Math.ceil(i)] - sorted[j]);
}
export function sequence(n: number, value: (i: number) => number) {
  const result = new Float64Array(n);
  for (let i = 0; i < n; i++) result[i] = value(i);
  return result;
}
