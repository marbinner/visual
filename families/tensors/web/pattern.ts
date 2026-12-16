/** Explicit-output Einstein notation. Every label has a single shared
 * extent. No expression evaluation or language-specific broadcasting. */
export interface Pattern {
  code: string;
  inputs: string[];
  output: string;
  labels: string;
  reduced: string;
}

export function parse(source: string): Pattern {
  const code = source.replace(/\s/g, '').replace('→', '->');
  const parts = code.split('->');
  if (parts.length !== 2)
    throw new Error('Use one arrow, for example ik,kj->ij. Leave the right side empty for a scalar.');
  const [left, output] = parts;
  const inputs = left.split(',');
  if (inputs.length > 3) throw new Error('Use at most three input tensors.');
  if (!inputs.every((s) => /^[a-z]{1,4}$/.test(s)) || !/^[a-z]{0,4}$/.test(output))
    throw new Error('Use one to four lowercase letters per input and at most four in the output.');
  const labels = [...new Set(inputs.join(''))].join('');
  if (labels.length > 6) throw new Error('Use at most six distinct index letters.');
  const unknown = [...output].find((s) => !labels.includes(s));
  if (unknown) throw new Error('The output label ' + unknown + ' must occur in an input.');
  if (new Set(output).size !== output.length) throw new Error('An output label may occur only once.');
  return {
    code,
    inputs,
    output,
    labels,
    reduced: [...labels].filter((s) => !output.includes(s)).join(''),
  };
}

export function canonical(p: Pattern) {
  return p.code.replace(/[a-z]/g, (letter) => String(p.labels.indexOf(letter)));
}
export type Plan = Pattern & { dimensions: Record<string, number> };
export function plan(p: Pattern, lengths: string): Plan {
  if (!/^[1-4]+$/.test(lengths) || lengths.length !== p.labels.length)
    throw new Error('Give each label one length from 1 to 4.');
  return { ...p, dimensions: Object.fromEntries([...p.labels].map((k, i) => [k, Number(lengths[i])])) };
}
export function decode(custom: string) {
  const parts = custom.split(':');
  if (parts.length !== 2) throw new Error('Missing axis lengths.');
  return plan(parse(parts[0]), parts[1]);
}
export function validCustom(value: string) {
  if (value.length > 36) return false;
  try {
    decode(value);
    return true;
  } catch {
    return false;
  }
}

export function shape(p: Plan, axes: string) {
  return Array.from(axes, (k) => p.dimensions[k]);
}
export function size(p: Plan, axes: string) {
  return shape(p, axes).reduce((n, d) => n * d, 1);
}
export function shapeText(p: Plan, axes: string) {
  return axes ? shape(p, axes).join(' × ') : 'scalar';
}
export function indices(p: Plan, axes: string, flat: number) {
  const result: number[] = [];
  for (let i = axes.length - 1; i >= 0; i--) {
    const d = p.dimensions[axes[i]];
    result[i] = flat % d;
    flat = Math.floor(flat / d);
  }
  return result;
}
export function offset(p: Plan, axes: string, coord: number[]) {
  return coord.reduce((s, v, i) => s * p.dimensions[axes[i]] + v, 0);
}
export function location(p: Plan, name: string, axes: string, flat: number) {
  return name + (axes ? '[' + indices(p, axes, flat).join(', ') + ']' : '');
}
export function bindings(p: Plan, axes: string, flat: number) {
  return indices(p, axes, flat)
    .map((v, i) => axes[i] + ' = ' + v)
    .join(', ');
}
export function productText(factors: number[]) {
  return factors
    .map((value) => (value < 0 && factors.length > 1 ? '(' + value + ')' : String(value)))
    .join(' × ');
}
