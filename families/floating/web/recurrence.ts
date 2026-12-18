import { decimal, add, q, sub, div, mul, ratio, finite, zero } from './exact.ts';
import { type Format, encode } from './formats.ts';
// The affine map itself is exact. Only the state is quantized, so the
// signed error splits into inherited and local terms without a residual.
export function propagate(f: Format, gain: number, increment: string) {
  const a = div(q(BigInt(gain * 8)), q(8n)),
    c = decimal(increment);
  const ideal = [zero],
    stored = [zero],
    inherited = [zero],
    local = [zero],
    errors = [zero];
  const apply = (v: typeof zero) => add(mul(a, v), c);
  let first = 0;
  for (let i = 1; i <= 64; i++) {
    const before = apply(stored[i - 1]),
      result = encode(f, before).x;
    stored.push(result);
    ideal.push(apply(ideal[i - 1]));
    inherited.push(mul(a, errors[i - 1]));
    local.push(sub(result, before));
    errors.push(sub(result, ideal[i]));
    if (!first && errors[i].n) first = i;
  }
  const series = [errors, inherited, local].map((col) =>
    Float64Array.from(col, (x) => (finite(x) ? ratio(x) : NaN)),
  );
  return { series, ideal, stored, local, inherited, errors, first };
}
