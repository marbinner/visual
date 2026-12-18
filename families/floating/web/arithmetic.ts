import { type Q, add, sub, mul, div, finite, scale, precise, show, abs, log2 } from './exact.ts';
import { encode, cut, p2, type Format, type Rule } from './formats.ts';
export const ops = { add: '+', sub: '−', mul: '×', div: '÷' } as const;
export type Op = keyof typeof ops;
export const apply = (op: Op, a: Q, b: Q, r: Rule = 'even') =>
  ({ add, sub, mul, div })[op](a, b, r === 'down');
export function operation(f: Format, op: Op, a: Q, b: Q, rule: Rule = 'even') {
  const first = encode(f, a, rule),
    second = encode(f, b, rule);
  const exact = apply(op, a, b, rule),
    before = apply(op, first.x, second.x, rule),
    result = encode(f, before, rule);
  const align = op === 'add' || op === 'sub';
  const exponent = (v: Q) => (v.d && v.n ? Math.max(f.emin, log2(v)) : f.emin);
  const i = exponent(first.x),
    j = exponent(second.x);
  const k = align ? Math.max(i, j) : op === 'mul' ? i + j : i - j;
  const tail = cut(f, before, rule);
  const special = !finite(first.x) || !finite(second.x) || !finite(before) || !finite(result.x);
  return { first, second, exact, before, result, align, i, j, k, tail, special };
}
export function binary(x: Q, k: number, len: number) {
  if (!finite(x)) return show(x);
  const v = scale(abs(x), -k);
  const b = (v.n / v.d).toString(2);
  const rest = (v.n % v.d) << BigInt(len);
  const frac = (rest / v.d).toString(2).padStart(len, '0');
  const body = frac.length > 22 ? frac.slice(0, 10) + '…' + frac.slice(-10) : frac;
  return (x.neg ? '−' : '+') + b + '.' + body + (rest % v.d ? '…' : '') + ' × ' + p2(k);
}
export function ledger(lines: [string, Q][]) {
  return lines.map(([label, x]) => label + ' = ' + precise(x)).join('. ') + '.';
}
export function fused(f: Format, a: Q, b: Q, c: Q) {
  const [A, B, C] = [a, b, c].map((x) => encode(f, x).x);
  const product = mul(A, B),
    p = encode(f, product).x;
  const split = encode(f, add(p, C)).x,
    once = encode(f, add(product, C)).x;
  return { A, B, C, product, p, split, once, ideal: add(mul(a, b), c) };
}
export function order(f: Format, a: Q, b: Q, c: Q) {
  const [A, B, C] = [a, b, c].map((x) => encode(f, x).x);
  const first = encode(f, add(A, B)).x,
    last = encode(f, add(B, C)).x;
  return {
    A,
    B,
    C,
    first,
    last,
    left: encode(f, add(first, C)).x,
    right: encode(f, add(A, last)).x,
    ideal: add(add(a, b), c),
  };
}
