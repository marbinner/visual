import { Program, gate, type Model } from './model.ts';

export type Transform = 'softmax' | 'norm';
export const entries = ['first', 'second', 'third'] as const;
export type Input = Record<(typeof entries)[number], number> & {
  shift: number;
  target: number;
  exponent?: number;
};

// In both maps a change to one entry affects the entire vector.
// Read a Jacobian column by sending one basis direction forward.
// Independently send the loss gradient back to the three input cells.
export function coupling(model: Model, kind: Transform) {
  const g = new Program();
  const soft = kind === 'softmax';
  const x = g.input(soft ? 'z' : 'x', 'i', [3], [0, 0, 0]);
  const select = g.input('a', 'i', [3], [0, 0, 0]);
  function classification() {
    const probs = g.softmax('p', x);
    const logZ = g.tensor('log Z', '', [], () => x.cells.map((c) => [c]), gate.logsumexp);
    const correct = g.tensor('score', '', [], () => x.cells.map((c, i) => [c, select.cells[i]]));
    const loss = g.tensor('L', '', [], () => [[logZ.cells[0]], [correct.cells[0], undefined, -1]]);
    return { y: probs, loss: loss.cells[0] };
  }
  function normalize() {
    const eps = g.input('ε', '', [], [0]);
    const mean = g.tensor('μ', '', [], () => x.cells.map((c) => [c, undefined, 1 / 3]));
    const diff = g.tensor('d', 'i', [3], (i) => [[x.cells[i]], [mean.cells[0], undefined, -1]]);
    const variance = g.tensor('v', '', [], () => diff.cells.map((c) => [c, c, 1 / 3]));
    const inv = g.tensor('r', '', [], () => [[variance.cells[0]], [eps.cells[0]]], gate.rsqrt);
    const y = g.tensor('y', 'i', [3], (i) => [[diff.cells[i], inv.cells[0]]]);
    const loss = g.tensor('L', '', [], () => y.cells.map((c, i) => [c, select.cells[i]]));
    return { y, loss: loss.cells[0], eps, mean, variance };
  }
  const norm = soft ? undefined : normalize();
  const { y, loss } = norm ?? classification();
  const run = g.compile(model);
  run.pull(loss, 1);
  return (s: Input) => {
    if (norm) run.input(norm.eps.cells[0], 10 ** -(s.exponent ?? 4));
    for (const [i, key] of entries.entries()) {
      run.input(x.cells[i], s[key] + s.shift);
      run.input(select.cells[i], Number(i === s.target));
    }
    const jac = Array<number>(9);
    for (const [j, c] of x.cells.entries()) {
      run.push(c, 1);
      run.run();
      run.push(c, 0);
      y.cells.forEach((out, i) => (jac[3 * i + j] = run.tangent(out)));
    }
    const input = x.cells.map(run.value),
      output = y.cells.map(run.value),
      grad = x.cells.map(run.grad);
    return {
      input,
      output,
      grad,
      jac,
      value: run.value(loss),
      mean: norm ? run.value(norm.mean.cells[0]) : 0,
      variance: norm ? run.value(norm.variance.cells[0]) : 0,
      sum: grad.reduce((a, b) => a + b, 0),
      radial: grad.reduce((a, b, i) => a + b * s[entries[i]], 0),
    };
  };
}
export type Snapshot = ReturnType<ReturnType<typeof coupling>>;
