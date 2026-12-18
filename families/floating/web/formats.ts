import { choice } from '../../../runtime/lab.ts';
import { abs, finite, isNaNQ, log2, nan, pow, q, scale, type Q } from './exact.ts';
export const keys = ['fp4', 'e2m3', 'e3m2', 'e4m3', 'e5m2', 'fp16', 'bf16', 'fp32', 'fp64'] as const;
export type Key = (typeof keys)[number];
function layout(name: string, e: number, m: number, style: 'finite' | 'fn' | 'ieee' = 'ieee') {
  const bits = 1 + e + m,
    bias = 2 ** (e - 1) - 1,
    emin = 1 - bias,
    emax = bias + Number(style !== 'ieee');
  const sign = 1n << BigInt(bits - 1),
    unit = 1n << BigInt(m);
  const max = sign - 1n - (style === 'ieee' ? unit : style === 'fn' ? 1n : 0n);
  return {
    name,
    e,
    m,
    style,
    bits,
    bias,
    emin,
    emax,
    sign,
    unit,
    max,
    mask: sign * 2n - 1n,
    code: e * 100 + m,
    clamps: bits <= 8,
  };
}
export const all = {
  fp4: layout('FP4 E2M1', 2, 1, 'finite'),
  e2m3: layout('FP6 E2M3', 2, 3, 'finite'),
  e3m2: layout('FP6 E3M2', 3, 2, 'finite'),
  e4m3: layout('FP8 E4M3', 4, 3, 'fn'),
  e5m2: layout('FP8 E5M2', 5, 2),
  fp16: layout('FP16', 5, 10),
  bf16: layout('BF16', 8, 7),
  fp32: layout('FP32', 8, 23),
  fp64: layout('FP64', 11, 52),
};
export type Format = (typeof all)[Key];
export const dtype = (key: Key = 'e4m3', label = 'Format') =>
  choice(
    label,
    keys,
    key,
    keys.map((k) => all[k].name),
  );
export const rules = ['even', 'zero', 'up', 'down'] as const;
export type Rule = (typeof rules)[number];
export const rounding = choice('Rounding', rules, 'even', ['Nearest even', 'To zero', 'To +∞', 'To −∞']);
export function decode(f: Format, raw: bigint) {
  const word = raw & f.mask,
    neg = Boolean(word & f.sign),
    mag = word & (f.sign - 1n);
  const E = Number(mag / f.unit),
    F = mag % f.unit,
    k = Math.max(1, E) - f.bias;
  const kind = mag > f.max ? (F ? 'NaN' : 'infinity') : E ? 'normal' : F ? 'subnormal' : 'zero';
  const x = mag > f.max ? q(F ? 0n : 1n, 0n, neg) : scale(q(F + (E ? f.unit : 0n), 1n, neg), k - f.m);
  return { word, E, F, k, neg, x, kind, mag };
}
export type Entry = ReturnType<typeof decode>;
export const gap = (f: Format, e: number) => pow(Math.max(f.emin, e) - f.m);
export function cut(f: Format, x: Q, rule: Rule) {
  const k = x.n && x.d ? Math.max(f.emin, log2(x)) : f.emin;
  const u = scale(abs(x), f.m - k),
    d = u.d || 1n;
  const a = u.n / d,
    r = u.n % d;
  const inc =
    !!r &&
    (rule === 'even' ? 2n * r > d || (2n * r === d && !!(a & 1n)) : rule === (x.neg ? 'down' : 'up'));
  const tail = (4n * r) / d;
  return { k, a, r, d, inc, grs: String(tail >> 1n) + String(tail & 1n) + ((4n * r) % d ? '1' : '0') };
}
// Round the quotient once, including a carry into a higher exponent or
// from the subnormal grid to the first normal. OVF is optional for FP8.
export function encode(f: Format, x: Q, rule: Rule = 'even', sat = f.clamps, flush = false): Entry {
  const sign = x.neg ? f.sign : 0n;
  const raw = (v: bigint) => decode(f, sign | v);
  if (isNaNQ(x)) {
    if (f.style === 'finite') return { ...raw(0n), x: nan, kind: 'invalid' };
    return raw(f.style === 'fn' ? f.sign - 1n : f.max + 1n + f.unit / 2n);
  }
  const { a, k, inc } = cut(f, x, rule);
  let mag = BigInt(k - f.emin) * f.unit + a + BigInt(inc);
  if (!finite(x) || mag > f.max) {
    const toward = rule === 'zero' || rule === (x.neg ? 'up' : 'down');
    mag = f.style === 'finite' || sat || (finite(x) && toward) ? f.max : f.max + 1n;
  }
  if (flush && mag < f.unit) mag = 0n;
  return raw(mag);
}
export function neighbor(f: Format, v: Entry, dir: number) {
  if (isNaNQ(v.x)) return;
  const next = (v.neg ? -v.mag : v.mag) + BigInt(dir);
  const mag = next < 0n ? -next : next;
  if (mag > f.max + BigInt(f.style === 'ieee')) return;
  return decode(f, mag | (next < 0n || (!next && v.neg) ? f.sign : 0n));
}
export const hex = (f: Format, word: bigint) =>
  '0x' +
  word
    .toString(16)
    .padStart(Math.ceil(f.bits / 4), '0')
    .toUpperCase();
export const bits = (v: bigint, n: number) => v.toString(2).padStart(n, '0');
export const p2 = (e: number) =>
  '2' + [...String(e)].map((v) => (v === '-' ? '⁻' : '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(v)])).join('');
export const fmt = (n: number, p = 5) =>
  Number.isFinite(n)
    ? String(Number(n.toPrecision(p))).replace(/^-/, '−')
    : Number.isNaN(n)
      ? 'NaN'
      : n < 0
        ? '−∞'
        : '∞';
