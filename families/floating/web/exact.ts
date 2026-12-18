// A sign and two nonnegative integers. A zero denominator represents the
// exceptional values. Keeping the sign separate preserves negative zero.
export type Q = { n: bigint; d: bigint; neg: boolean };
export const q = (n: bigint, d = 1n, neg = false): Q => ({
  n: n < 0n ? -n : n,
  d,
  neg: n < 0n ? !neg : neg,
});
export const zero = q(0n),
  one = q(1n),
  nan = q(0n, 0n);
export const finite = (x: Q) => x.d !== 0n;
export const isNaNQ = (x: Q) => !x.d && !x.n;
export const negate = (x: Q) => ({ ...x, neg: !x.neg });
export const abs = (x: Q) => ({ ...x, neg: false });
export const signed = (x: Q) => (x.neg ? -x.n : x.n);
export const scale = (x: Q, k: number) =>
  q(x.n << BigInt(Math.max(0, k)), x.d << BigInt(Math.max(0, -k)), x.neg);
export const pow = (e: number) => scale(one, e);
export const mul = (a: Q, b: Q) => q(a.n * b.n, a.d * b.d, a.neg !== b.neg);
export const div = (a: Q, b: Q) => mul(a, q(b.d, b.n, b.neg));
export function add(a: Q, b: Q, down = false) {
  if (isNaNQ(a) || isNaNQ(b) || (!a.d && !b.d && a.neg !== b.neg)) return nan;
  if (!a.d) return a;
  if (!b.d) return b;
  const n = signed(a) * b.d + signed(b) * a.d;
  return q(n, a.d * b.d, !n && (a.neg === b.neg ? a.neg : down));
}
export const sub = (a: Q, b: Q, down = false) => add(a, negate(b), down);
export function log2(x: Q) {
  const k = x.n.toString(2).length - x.d.toString(2).length;
  const u = scale(x, -k);
  return u.n < u.d ? k - 1 : k;
}
export const decimalOK = (s: string) =>
  s.length <= 80 && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d{1,3})?$/i.test(s);
export function decimal(s: string): Q {
  const [digits, ex = '0'] = s.toLowerCase().replace(/^[+-]/, '').split('e');
  const [whole, fraction = ''] = digits.split('.');
  const k = Number(ex) - fraction.length;
  return q(
    BigInt(whole + fraction) * 10n ** BigInt(Math.max(0, k)),
    10n ** BigInt(Math.max(0, -k)),
    s[0] === '-',
  );
}
// Never narrow either side of the ratio to a Number before formatting.
// Round significant digits for display and mark inexact readings explicitly.
export function show(x: Q, p = 7, mark = false): string {
  const sign = x.neg ? '−' : '';
  if (!x.d) return x.n ? sign + '∞' : 'NaN';
  if (!x.n) return sign + '0';
  let e = x.n.toString().length - x.d.toString().length;
  if (x.n * 10n ** BigInt(Math.max(0, -e)) < x.d * 10n ** BigInt(Math.max(0, e))) e--;
  const k = p - 1 - e,
    n = x.n * 10n ** BigInt(Math.max(0, k)),
    d = x.d * 10n ** BigInt(Math.max(0, -k));
  let digits = ((2n * n + d) / (2n * d)).toString();
  if (digits.length > p) {
    e++;
    digits = digits.slice(0, p);
  }
  const sci = e >= Math.max(p, 6) || e < -4;
  const i = sci ? 1 : e + 1;
  const a = i <= 0 ? '0' : digits.slice(0, i).padEnd(i, '0');
  const b = ('0'.repeat(Math.max(0, -i)) + digits.slice(Math.max(0, i))).replace(/0+$/, '');
  return (mark && n % d ? '≈ ' : '') + sign + a + (b ? '.' + b : '') + (sci ? 'e' + e : '');
}
export function precise(x: Q) {
  if (!x.d || !x.n) return show(x);
  let a = x.n,
    b = x.d;
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  const n = x.n / a,
    d = x.d / a;
  return (x.neg ? '−' : '') + n + (d === 1n ? '' : ' / ' + d);
}
export const ratio = (x: Q) => Number(show(x, 16).replace('−', '-'));
export const err = (x: Q, y: Q) => (finite(x) && finite(y) ? show(sub(y, x), 6) : '—');
export const relative = (x: Q, y: Q) =>
  finite(x) && finite(y) && x.n ? show(mul(q(100n), abs(div(sub(y, x), x))), 5) + '%' : '—';
