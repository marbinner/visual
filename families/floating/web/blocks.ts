import { all, fmt, type Format } from './formats.ts';
import { type Model } from './model.ts';
export const recipes = ['raw', 'tensor', 'mx', 'fine'] as const;
export type Recipe = (typeof recipes)[number];
// Dyadic values make every small entry reproducible. Only the last cell
// changes, so changes elsewhere must have passed through the shared scale.
export function weights(power: number) {
  const cycle = [
    0.125, 0.25, 0.6875, 0.875, 0.5625, 0.375, 0.25, 0.0625, -0.125, -0.5, -0.75, -1, -0.625, -0.375,
    -0.1875, -0.0625,
  ];
  return Array.from({ length: 64 }, (_, i) =>
    i === 63 ? 2 ** power : cycle[i % 16] * [0.125, 0.5, 1, 0.25][i >> 4],
  );
}
export function blocks(model: Model, f: Format, x: number[], recipe: Recipe) {
  const width = recipe === 'fine' ? 16 : recipe === 'mx' ? 32 : 64;
  const max = Math.abs(model.quantize(f.code, Infinity));
  const limit = f.clamps
    ? max
    : f.code === 510
      ? 65504
      : f.code === 807
        ? 3.3895313892515355e38
        : f.code === 823
          ? 3.4028234663852886e38
          : Number.MAX_VALUE;
  const peak = Math.max(...x.map(Math.abs));
  // Compare shared-scale designs using ideal scale arithmetic. The fine
  // recipe is specific to FP4. Its global factor rescales the E4M3 field.
  const global = recipe === 'fine' ? peak / (448 * 6) : 1;
  const target = recipe === 'fine' ? all.fp4 : f;
  const groups = Array.from({ length: x.length / width }, (_, i) => {
    const local = Math.max(...x.slice(i * width, (i + 1) * width).map(Math.abs));
    if (recipe === 'raw') return 1;
    if (recipe === 'fine') return global * model.quantize(all.e4m3.code, local / (6 * global));
    const raw = local / limit;
    const e = Math.max(-127, Math.min(127, Math.ceil(Math.log2(raw))));
    return 2 ** e;
  });
  const scales = x.map((_, i) => groups[Math.floor(i / width)]);
  const codes = x.map((v, i) => (scales[i] ? model.quantize(target.code, v / scales[i]) : 0));
  const y = x.map((_, i) => codes[i] * scales[i]);
  const lost = y.filter((v, i) => v === 0 && x[i] !== 0).length;
  const rms = Math.sqrt(y.reduce((sum, v, i) => sum + (v - x[i]) ** 2, 0) / x.length);
  return {
    x,
    y,
    width,
    global,
    scales,
    codes,
    lost,
    rms,
    target,
    bits: fmt(target.bits + (recipe === 'raw' ? 0 : 8 / width)),
  };
}
