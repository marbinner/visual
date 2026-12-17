import type { ModelOf, StateOf } from '../../../runtime/api.ts';
import { choice } from '../../../runtime/lab.ts';
import { floats } from '../../../runtime/model.ts';
import { decode, indices, parse, plan, shape, size, validCustom, type Plan } from './pattern.ts';

export const operations = {
  contract: [
    'Tensor × matrix',
    'ijk,kl->ijl',
    'Fix i, j and l. Pair the last axis of A with the first axis of B, then add the products over k.',
  ],
  matmul: [
    'Matrix product',
    'ik,kj->ij',
    'Use row i of A and column j of B. Multiply matching entries and sum over k.',
  ],
  dot: [
    'Dot product',
    'i,i->',
    'Multiply matching vector entries, then add all the products to get a scalar.',
  ],
  outer: [
    'Outer product',
    'i,j->ij',
    'Choose one entry from each vector. Keep both labels, so there is no sum.',
  ],
  matvec: ['Matrix × vector', 'ij,j->i', 'For each row i, take its dot product with the vector.'],
  trace: [
    'Trace',
    'ii->',
    'A repeated label picks the diagonal. Omitting i from the output sums that diagonal.',
  ],
  diagonal: [
    'Diagonal',
    'ii->i',
    'Both axes use the same i. Keeping i in the output returns the diagonal as a vector.',
  ],
  transpose: [
    'Transpose',
    'ij->ji',
    'Interchange the positions of the two labels. No values are added.',
  ],
  permute: [
    'Permute axes',
    'ijk->kij',
    'The last axis becomes the first. Match each letter to its old position.',
  ],
  reduce: ['Sum an axis', 'ijk->ik', 'Keep i and k fixed and add along the omitted middle axis j.'],
  hadamard: [
    'Elementwise',
    'ij,ij->ij',
    'Both input labels survive. Multiply corresponding entries with no sum.',
  ],
  scale: [
    'Scale columns',
    'ij,j->ij',
    'The shared label j stays in the result. Each column of A gets one multiplier.',
  ],
  double: [
    'Double contraction',
    'ijk,jkl->il',
    'For each i and l, multiply matching entries of the two j by k slices and sum over both labels.',
  ],
  frobenius: [
    'Frobenius product',
    'ij,ij->',
    'Multiply matching matrix entries and sum over both axes to get a scalar.',
  ],
  batch: [
    'Batched product',
    'bik,bkj->bij',
    'Use the same batch b in both factors. Each batch has an independent matrix product over k.',
  ],
  scores: [
    'Attention scores',
    'bqd,bkd->bqk',
    'Within batch b, take the dot product of query q and key k over feature d. These are unscaled scores.',
  ],
  rankfour: [
    'Rank-four output',
    'ijk,klm->ijlm',
    'Only k is removed. The other four labels stay in the specified order.',
  ],
  bilinear: [
    'Bilinear form',
    'i,ij,j->',
    'Take one entry from each vector and the matrix. Sum all the triple products over i and j.',
  ],
  chain: [
    'Three matrices',
    'ij,jk,kl->il',
    'For fixed i and l, sum over every pair j and k to form one entry of the three-matrix product.',
  ],
  custom: [
    'Custom einsum',
    '',
    'Read the output left to right. Fix its labels, multiply the matching input entries, and sum over all omitted labels.',
  ],
} as const;
export type Operation = keyof typeof operations;
export const keys = Object.keys(operations) as Operation[];
export const drills = ['entry', 'shape', 'axes', 'terms', 'notation'] as const;
export type Drill = (typeof drills)[number];
export const config = {
  layout: 'practice',
  views: { '2d': 'Tensor slices' },
  seeded: true,
  parameters: {
    operation: choice(
      'Operation',
      keys,
      'contract',
      keys.map((k) => operations[k][0]),
    ),
    task: choice('Exercise', [...drills, 'fill', 'mixed', 'explore', 'gradient'], 'entry', [
      'Find an entry',
      'Output shape',
      'Summed indices',
      'Count terms',
      'Write einsum',
      'Fill the output',
      'Mixed practice',
      'Explore',
      'Find a gradient',
    ]),
  },
  display: {
    values: choice('Values', ['positive', 'signed', 'binary'], 'positive', [
      '1 to 4',
      '−3 to 3',
      '0 or 1',
    ]),
    shuffle: { label: 'Shuffle operations', value: false },
  },
  storage: {
    wrt: choice('Differentiate with respect to', [0, 1, 2], 0),
    incoming: choice('Incoming gradient', ['values', 'ones', 'first'], 'values'),
    custom: { value: 'ijk,kl->ijl:2232', accept: validCustom },
    cell: { value: -1, min: -1, max: 255, step: 1 },
    term: { value: 0, min: 0, max: 4095, step: 1 },
  },
} as const;
export type State = StateOf<typeof config>;
const args = ['seed', 'entries', 'dimensions', 'a', 'b', 'c', 'output', 'selected'] as const;
export const contract = {
  version: 1,
  functions: {
    contract: args,
    pullback: [...args, 'source', 'incoming'],
  },
} as const;

// Reproducible shapes and target cells independent of the model's value stream.
export function pick(seed: number, salt: number, n: number) {
  let x = Math.imul(seed ^ salt, 0x9e3779b1);
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) % n;
}
export function problem(s: Readonly<State>) {
  if (s.operation === 'custom') return decode(s.custom);
  const p = parse(operations[s.operation][1]);
  const lengths = [...p.labels]
    .map((k, i) => {
      if (s.seed === 42 && s.operation === 'contract') return k === 'k' ? 3 : 2;
      // Two summed axes already provide plenty of arithmetic.
      return 2 + pick(s.seed, 101 + i, p.reduced.length > 1 && p.reduced.includes(k) ? 2 : 3);
    })
    .join('');
  return plan(p, lengths);
}

// The forward problem stays intact for sharing and editing. In a reverse
// pass the incoming G occupies the differentiated operand's slot. Its
// axes come from Y. The original operand becomes the destination.
function transpose(p: Plan, which: number): Plan {
  const inputs = p.inputs.slice();
  const output = inputs[which];
  inputs[which] = p.output;
  return { ...p, inputs, output, reduced: [...p.labels].filter((k) => !output.includes(k)).join('') };
}

export function compute(model: ModelOf<typeof contract>, original: Plan, s: Readonly<State>) {
  const wrt = s.task === 'gradient' ? (s.wrt < original.inputs.length ? s.wrt : 0) : -1;
  const p = wrt < 0 ? original : transpose(original, wrt);
  const names = p.inputs.map((_, i) => (i === wrt ? 'G' : 'ABC'[i]));
  const destination = wrt < 0 ? 'Y' : '∇' + 'ABC'[wrt];
  const count = size(p, p.output);
  const cell = s.cell < 0 ? (s.task === 'fill' ? 0 : pick(s.seed, 41, count)) : s.cell % count;
  // Repeated labels in the original operand impose equality constraints.
  // Cells outside those diagonals have no forward uses.
  const coordinate = indices(p, p.output, cell);
  const valid = coordinate.every((x, i) => x === coordinate[p.output.indexOf(p.output[i])]);
  const terms = valid ? size(p, p.reduced) : 0;
  const term = terms ? s.term % terms : 0;
  const pack = (xs: number[]) => xs.reduceRight((acc, v) => acc * 16 + v, 0);
  const code = (axes: string) => pack(Array.from(axes, (k) => original.labels.indexOf(k) + 1));
  const codes = original.inputs.map(code);
  const params = [
    s.seed,
    config.display.values.options.indexOf(s.values),
    pack(shape(original, original.labels)),
    codes[0],
    codes[1] ?? 0,
    codes[2] ?? 0,
    code(original.output),
    cell,
  ] as const;
  const address =
    wrt < 0
      ? model.contract(...params)
      : model.pullback(...params, wrt, config.storage.incoming.options.indexOf(s.incoming));
  const lengths = p.inputs.map((axes) => size(p, axes));
  const n = lengths.reduce((a, b) => a + b, 0);
  const data = floats(model, address, n + count + terms * lengths.length);
  let cursor = 0;
  const inputs = lengths.map((len) => data.subarray(cursor, (cursor += len)));
  const result = data.subarray(n, n + count);
  const trace = data.subarray(n + count);
  const at = (t: number, i: number) => trace[t * inputs.length + i];
  const factors = (t: number) => inputs.map((values, i) => values[at(t, i)]);
  return { p, original, wrt, names, destination, cell, term, terms, count, inputs, result, at, factors };
}
export type Calculation = ReturnType<typeof compute>;
