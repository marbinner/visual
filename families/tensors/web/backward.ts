import { node } from './elements.ts';
import type { Calculation, State, Operation } from './model.ts';

const lessons = {
  contract: 'contraction',
  matmul: 'matmul',
  dot: 'products',
  outer: 'products',
  matvec: 'matmul',
  trace: 'sums',
  diagonal: 'sums',
  transpose: 'layout',
  permute: 'layout',
  reduce: 'sums',
  hadamard: 'products',
  scale: 'broadcast',
  double: 'contraction',
  frobenius: 'contraction',
  batch: 'contraction',
  scores: 'attention',
  rankfour: 'kronecker',
  bilinear: 'form',
  chain: 'linear',
  custom: 'contraction',
} as const satisfies Record<Operation, string>;
const demo: Partial<Record<Operation, string>> = {
  contract: 'single',
  dot: 'dot',
  outer: 'outer',
  matvec: 'matvec',
  trace: 'trace',
  diagonal: 'diagonal',
  transpose: 'transpose',
  reduce: 'sum',
  hadamard: 'hadamard',
  scale: 'scale',
  double: 'double',
  batch: 'batch',
};
export function tutor(s: Readonly<State>, c: Calculation) {
  const backward = c.wrt >= 0;
  const topic =
    backward && s.operation === 'matmul'
      ? 'linear'
      : backward && s.operation === 'scores'
        ? 'attention-backward'
        : backward && s.operation === 'custom'
          ? 'vjp'
          : lessons[s.operation];
  const query = new URLSearchParams();
  const op = demo[s.operation];
  if (op) query.set('operation', op);
  if (backward && (op || (topic === 'linear' && s.operation === 'matmul'))) {
    query.set('direction', c.wrt === 1 ? 'right' : 'left');
    if (s.incoming !== 'values') query.set('upstream', s.incoming);
  }
  return '#/tensor-' + topic + (query.size ? '?' + query : '');
}

// Write the reversed sum explicitly. It may broadcast or scatter to
// the diagonal, neither of which needs a fictitious einsum output.
export function gradientRule(c: Calculation) {
  const label = (name: string, axes: string) => name + (axes ? '[' + axes + ']' : '');
  const { p } = c;
  const sum = p.reduced ? 'Σ(' + p.reduced + ') ' : '';
  const factors = p.inputs.map((axes, i) => label(c.names[i], axes)).join(' ');
  return (
    label(c.destination, p.output) +
    ' = ' +
    sum +
    factors +
    (new Set(p.output).size < p.output.length ? ' on diagonal' : '')
  );
}

export function explain(c: Calculation) {
  if (!c.terms)
    return 'This entry is outside a required diagonal. No output uses it, so its derivative is zero.';
  const x = c.destination.slice(1);
  const sum = c.p.reduced.length
    ? 'Sum over ' + [...c.p.reduced].join(', ') + '.'
    : 'This cell has one use.';
  return (
    'For every use of ' +
    x +
    ', take the incoming gradient G at the corresponding output' +
    (c.inputs.length === 1 ? '' : ' times the remaining factors') +
    '. ' +
    sum
  );
}

type Adjust = { wrt: (v: State['wrt']) => void; incoming: (v: State['incoming']) => void };
export function backwardControls(action: Adjust) {
  const wrt = node('select', 'tensor-source');
  wrt.setAttribute('aria-label', 'Gradient to find');
  wrt.onchange = () => action.wrt(Number(wrt.value) as State['wrt']);
  const incoming = node('select', 'tensor-incoming');
  incoming.setAttribute('aria-label', 'Incoming gradient G');
  for (const [key, name] of [
    ['values', 'G · sampled'],
    ['ones', 'G · all ones'],
    ['first', 'G · first only'],
  ])
    incoming.add(new Option(name, key));
  incoming.onchange = () => action.incoming(incoming.value as State['incoming']);
  return {
    wrt,
    incoming,
    show(s: Readonly<State>, c: Calculation) {
      wrt.hidden = incoming.hidden = c.wrt < 0;
      if (c.wrt < 0) return;
      if (wrt.length !== c.inputs.length) {
        wrt.replaceChildren();
        for (const i of c.inputs.keys()) wrt.add(new Option('∇' + 'ABC'[i], String(i)));
      }
      wrt.disabled = c.inputs.length === 1;
      wrt.value = String(c.wrt);
      incoming.value = s.incoming;
    },
  };
}
