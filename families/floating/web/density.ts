import { type Q, q, abs, scale, sub } from './exact.ts';
import { decode, encode, type Format } from './formats.ts';

// Positive finite bit patterns are sorted by their unsigned magnitude.
// Reflect that order for negative values. Both signed zeros share rank max.
export function below(f: Format, x: Q) {
  const v = encode(f, abs(x), 'zero', true);
  if (x.neg) return f.max - v.mag;
  return f.max + v.mag + (sub(x, v.x).n ? 1n : 0n);
}
export function atRank(f: Format, r: bigint) {
  return decode(f, r < f.max ? f.sign | (f.max - r) : r - f.max);
}
export const indexOK = (s: string) => /^-?\d{1,650}$/.test(s);
export function ruler(f: Format, base: bigint, e: number) {
  const values = Array.from({ length: 17 }, (_, i) => scale(q(base + BigInt(i)), e));
  const ranks = values.map((x) => below(f, x));
  const bins = ranks.slice(0, 16).map((r, i) => ranks[i + 1] - r);
  return { values, ranks, bins, total: ranks[16] - ranks[0] };
}
// Locate actual marks without first converting a tiny absolute coordinate
// to binary64. At high density stop subdividing once the span is subpixel.
export function ticks(f: Format, base: bigint, e: number, ranks: bigint[]) {
  const spans: [number, number][] = [];
  const position = (r: bigint) => {
    const local = scale(atRank(f, r).x, -e);
    const numerator = (local.neg ? -local.n : local.n) - base * local.d;
    return Number((numerator << 32n) / local.d) / 2 ** 32;
  };
  function split(tile: bigint, power: number, a: bigint, b: bigint, depth: number) {
    if (b <= a) return;
    if (b - a <= 4n) {
      for (let r = a; r < b; r++) {
        const x = position(r);
        spans.push([x, x]);
      }
    } else if (depth === 0) spans.push([position(a), position(b - 1n)]);
    else {
      const mid = below(f, scale(q(tile * 2n + 1n), power - 1));
      split(tile * 2n, power - 1, a, mid, depth - 1);
      split(tile * 2n + 1n, power - 1, mid, b, depth - 1);
    }
  }
  for (let i = 0; i < 16; i++) split(base + BigInt(i), e, ranks[i], ranks[i + 1], 5);
  return spans;
}
