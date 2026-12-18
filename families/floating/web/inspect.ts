import { decimal, decimalOK, finite, show, precise, err, relative, type Q } from './exact.ts';
import { all, decode, hex, keys, type Format, type Key, type Entry } from './formats.ts';
export function accepts(input: string) {
  if (decimalOK(input) || ['Infinity', '-Infinity', 'NaN'].includes(input)) return true;
  const match = /^([a-z0-9]+):(0x[a-f0-9]{1,16})$/i.exec(input);
  return !!match && keys.includes(match[1] as Key) && BigInt(match[2]) <= all[match[1] as Key].mask;
}
export function parse(input: string): Q {
  if (input === 'NaN' || input.endsWith('Infinity'))
    return { n: input === 'NaN' ? 0n : 1n, d: 0n, neg: input[0] === '-' };
  if (!input.includes(':')) return decimal(input);
  const [key, v] = input.split(':');
  return decode(all[key as Key], BigInt(v)).x;
}
export const source = (key: Key, w: bigint) => {
  const f = all[key],
    v = decode(f, w);
  const text = show(v.x, 19, true);
  return finite(v.x) && !text.startsWith('≈') ? text.replace('−', '-') : key + ':' + hex(f, v.word);
};
export const exactText = (x: Q, v: Entry) => {
  const value = v.x;
  return (
    'Input = ' +
    precise(x) +
    '. Stored = ' +
    precise(value) +
    (finite(value) ? ' = ' + show(value, 1100) : '') +
    '.'
  );
};
export function conversion(f: Format, v: Entry, x: Q) {
  if (v.kind === 'invalid')
    return 'No encoding for NaN exists in this finite-only format. Flip a bit to start with zero.';
  if (v.kind === 'NaN')
    return 'This pattern means “not a number”. It has no position on a real number line. Try changing a fraction bit.';
  if (v.kind === 'infinity')
    return 'Infinity has an all-ones exponent and a zero fraction here. Flip a fraction bit to make NaN.';
  if (!finite(x)) return 'This conversion saturates an infinite input at the last finite magnitude.';
  if (v.kind === 'zero')
    return x.n
      ? 'The magnitude is at or below half the first step. Nearest-even gives signed zero.'
      : 'Both signs of zero compare equal. Their signs matter in operations such as 1 ÷ (−0).';
  if (v.kind === 'subnormal')
    return 'Exponent field zero removes the implicit 1. The scale stays fixed, letting the last nonzero fractions approach zero evenly.';
  if (v.mag === f.max && f.clamps)
    return 'Last finite magnitude. This model clamps values that round beyond the range of a small format.';
  return err(x, v.x) === '0'
    ? 'Exact fit. The exponent sets the scale. Each fraction bit from left to right adds half as much as its predecessor.'
    : 'The closest stored value differs by ' +
        err(x, v.x) +
        ' (absolute relative error ' +
        relative(x, v.x) +
        '). A short decimal can need infinitely many binary digits.';
}
