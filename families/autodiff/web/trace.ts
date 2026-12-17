import { cycle, num, factor, mint, blue, purple } from './draw.ts';
import { at, shape, type Cell, type Run, type Tensor } from './model.ts';
import type { Algebra, Operation } from './operations.ts';

export type Direction = 'value' | 'left' | 'right';
export type Seeds = 'ones' | 'pattern' | 'first' | 'cancel';
export const upstream = (rule: Seeds, i: number) =>
  rule === 'first'
    ? Number(i === 0)
    : rule === 'ones'
      ? 1
      : rule === 'cancel'
        ? [1, 1, 1, -1, -1, -1, 0, 0, 0][i % 9]
        : [2, -1, 1, 3, 1, -2, -1, 2, 3][i % 9];
export const edits = (s: string) =>
  s === 'none'
    ? new Map<number, number>()
    : new Map(
        s.split(',').map((pair) => {
          const [i, v] = pair.split('.');
          return [+i, +v] as const;
        }),
      );
export const validEdits = (s: string) =>
  s === 'none' ||
  (s.length <= 310 && /^(?:[0-9]|[1-4][0-9])\.-?[0-9](?:,(?:[0-9]|[1-4][0-9])\.-?[0-9])*$/.test(s));
export function encode(m: Map<number, number>) {
  return Array.from(m, ([key, v]) => key + '.' + v).join(',') || 'none';
}
type Term = { factors: Cell[]; scale: number; value: number };
export type TraceState = {
  direction: Direction;
  cell: number;
  part: number;
  upstream: Seeds;
  edits: string;
  edit: number;
};

// Transpose the actual list of uses instead of hand-coding a gradient
// expression per operation. Each input receives one term per outgoing edge.
export function trace(graph: Algebra, run: Run, s: TraceState) {
  const { a, b, y } = graph;
  const back = s.direction === 'right' && b ? b : s.direction === 'left' ? a : undefined;
  const goal = back ?? y;
  const target = goal.cells[cycle(s.cell, goal.cells.length)];
  run.reset();
  const changes = edits(s.edits);
  const inputs = [...a.cells, ...(b?.cells ?? []), ...y.cells];
  for (const c of inputs) {
    const v = changes.get(c.id);
    if (c.tensor === y) run.pull(c, v ?? upstream(s.upstream, c.index));
    else if (v !== undefined) run.input(c, v);
  }
  run.run();
  const grad = (c: Cell) => c.tensor === back || Boolean(back && c.tensor === y);
  const value = (c: Cell) => (grad(c) ? run.grad(c) : run.value(c));
  const name = (t: Tensor) => (t === back ? '∇' + t.name : back && t === y ? 'G' : t.name);
  const label = (c: Cell) => name(c.tensor) + at(c).slice(c.tensor.name.length);
  const terms: Term[] = back
    ? target.uses.map((u) => {
        const other = u.side ? u.part.a : u.part.b;
        const factors = other ? (back === b ? [other, u.to] : [u.to, other]) : [u.to];
        return { factors, scale: u.part.scale, value: run.grad(u.to) * run.slope(u) };
      })
    : target.parts.map((p) => ({
        factors: [p.a, p.b].filter((c): c is Cell => !!c),
        scale: p.scale,
        value: p.scale * run.value(p.a) * run.value(p.b),
      }));
  const reverseOther = back === a ? b : a;
  const fields: Tensor[] = !back
    ? [a, ...(b ? [b] : [])]
    : !reverseOther || back.cells.every((c) => c.uses.every((u) => !u.part.b))
      ? [y]
      : back === a
        ? [y, reverseOther]
        : [reverseOther, y];
  const part = cycle(s.part, terms.length || 1),
    term = terms[part];
  const expr = (term: Term, ids = false) => {
    const parts = term.factors.map((c) => (ids ? label(c) : factor(value(c))));
    return parts.join(' × ') + (term.scale === 1 ? '' : ' ÷ ' + num(1 / term.scale));
  };
  const text = term
    ? expr(term, true) + ' = ' + expr(term) + ' = ' + num(term.value)
    : 'No path from this entry to Y';
  const candidates = fields.flatMap((t) => t.cells);
  const editing = candidates.find((c) => c.id === s.edit) ?? term?.factors[0] ?? candidates[0];
  const result = value(target);
  const loss = y.cells.reduce((p, c) => p + run.grad(c) * run.value(c), 0);
  const symbol = !back && b && target.parts.length === 2 && !target.parts[0].b ? '+' : '×';
  const color = (t: Tensor) => (t === goal ? mint : t === fields[0] ? blue : purple);
  return {
    a,
    b,
    y,
    fields,
    goal,
    back,
    target,
    result,
    loss,
    editing,
    candidates,
    label,
    name,
    color,
    value,
    terms,
    term,
    part,
    expr,
    text,
    symbol,
    resultText: label(target) + ' = ' + num(result),
    shape: shape(goal),
  };
}
export type Trace = ReturnType<typeof trace>;
export function viewCell(t: Tensor, i: number) {
  if (t.shape.length !== 4) return i;
  // Display Y[i,j,k,l] as a 2×2 grid of 2×2 matrices. This is the same
  // coordinate permutation used to pack the Kronecker matrix.
  return Math.floor(i / 8) * 8 + (i % 2) + (Math.floor(i / 2) % 2) * 4 + (Math.floor(i / 4) % 2) * 2;
}
export function explanation(op: Operation, t: Trace) {
  if (!t.back) return '';
  if (!t.terms.length)
    return 'This input has no path to any output. Its derivative is zero even when the incoming gradient G is nonzero.';
  switch (op) {
    case 'reshape':
    case 'transpose':
      return 'Undo the index map to send each incoming gradient to the original address.';
    case 'trace':
    case 'diagonal':
      return 'Only diagonal entries were read. The other entries receive zero gradient.';
    case 'sum':
    case 'mean':
      return (
        'Each input feeds one column total. Send that column’s gradient back to every contributing row.' +
        (op === 'mean' ? ' Divide by the number of rows.' : '')
      );
    case 'embedding':
    case 'unique':
      return 'Read the rows selected by the token IDs. On the way back, add each token’s gradient into its embedding row.';
    case 'bias':
      return t.back === t.b
        ? 'One bias is used by every example. Sum G down its column. Positive and negative contributions can cancel.'
        : 'Each input reaches one output with derivative 1. The gradient is a copy of G.';
    case 'single':
    case 'batch':
      return t.back === t.b
        ? op === 'single'
          ? 'This weight is shared across examples. Contributions arrive from both batches.'
          : 'Only outputs of this batch use this weight. Sum over the rows in this batch.'
        : 'A row receives gradients only from the outputs at its own batch and row.';
    case 'conv':
    case 'stride':
      return t.back === t.b
        ? 'A kernel weight contributes wherever the window visits. Pair each incoming gradient with the input it saw.'
        : 'All windows containing this input send a contribution. Count the overlaps by comparing edge and central entries.';
    case 'example':
    case 'linear':
    case 'matmul':
      return t.back === t.b
        ? 'Each batch row uses this weight. Multiply each incoming gradient by the input it saw and sum over rows.'
        : 'One input can feed several output units. Weight their incoming gradients by its connections and add.';
    default:
      return 'For each use of this entry, multiply the incoming gradient by the other factor. Sum over all its uses.';
  }
}
