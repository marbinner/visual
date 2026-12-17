import { Program, gate, type Model } from './model.ts';

export const activations = ['linear', 'tanh', 'relu'] as const;
export const layers = 32;
type Activation = (typeof activations)[number];
type Depth = {
  activation: Activation;
  gain: number;
  skip: 'plain' | 'residual';
  depth: number;
  turn: number;
  channel: number;
};
function stack(model: Model, activation: Activation) {
  const g = new Program();
  const w = g.input('W', 'ij', [2, 2], [0, 0, 0, 0]);
  const r = g.input('r', '', [], [0]).cells[0];
  const states = [g.input('h0', 'i', [2], [0.8, -0.3])];
  const steps = Array.from({ length: layers }, (_, i) => {
    const prev = states[i];
    const z = g.tensor('z' + (i + 1), 'i', [2], (j) => [
      [w.cells[2 * j], prev.cells[0]],
      [w.cells[2 * j + 1], prev.cells[1]],
    ]);
    const a = g.unary('a' + (i + 1), z, activation === 'linear' ? gate.sum : gate[activation]);
    const next = g.tensor('h' + (i + 1), 'i', [2], (j) => [[prev.cells[j], r], [a.cells[j]]]);
    states.push(next);
    return z.cells.map((c) => c.uses[0]);
  });
  const run = g.compile(model);
  return { run, w, r, states, steps, activation };
}

export function depthPass(model: Model) {
  let graph: ReturnType<typeof stack>;
  return (s: Depth) => {
    if (graph?.activation !== s.activation) graph = stack(model, s.activation);
    const { states, w, r, steps, run } = graph;
    const rad = (s.turn * Math.PI) / 180;
    const clean = (x: number) => (Math.abs(x) < 1e-14 ? 0 : x);
    const c = s.gain * clean(Math.cos(rad)),
      d = s.gain * clean(Math.sin(rad));
    const matrix = [c, -d, d, c];
    const skip = Number(s.skip === 'residual');
    run.reset();
    run.input(r, skip);
    w.cells.forEach((a, i) => run.input(a, matrix[i]));
    run.pull(states[s.depth].cells[s.channel], 1);
    run.run();
    const pass = states.slice(0, s.depth + 1).map((t) => {
      const h = t.cells.map(run.value);
      const grad = t.cells.map(run.grad);
      return { h, grad, signal: Math.hypot(...h), norm: Math.hypot(...grad) };
    });
    const block = (n: number) => {
      const slopes = steps[n - 1].map(run.slope);
      const jac = matrix.map((v, i) => slopes[Math.floor(i / 2)] * v + Number(i % 3 === 0) * skip);
      return { slopes, jac, prev: pass[n - 1], next: pass[n] };
    };
    return { pass, first: pass[0], last: pass[s.depth], block, matrix, skip };
  };
}
export type Flow = ReturnType<ReturnType<typeof depthPass>>;
