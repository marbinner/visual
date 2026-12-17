import { Program, gate, type Cell, type Model, type Tensor } from '../model.ts';

// One row per training case. Keep those rows independent until the loss.
// Every displayed cell can serve as a tangent seed or receive an adjoint.
export const points = [
  [-1, -1],
  [-1, 1],
  [1, -1],
  [1, 1],
];
export const tasks = { xor: [0, 1, 1, 0], split: [0, 0, 1, 1] };
export const kinds = ['tanh', 'relu', 'linear'] as const;
type Kind = (typeof kinds)[number];
export type Problem = keyof typeof tasks;
export const last = 256;
export type Settings = {
  seed: number;
  activation: Kind;
  dataset: Problem;
  initial: number;
  rate: number;
};
export const sigmoid = (d: number) => 1 / (1 + Math.exp(-d));

function make(model: Model, { activation, dataset, initial, seed }: Settings) {
  const g = new Program();
  const zeros = (n: number) => Array<number>(n).fill(0);
  const input = g.input('X', 'bi', [4, 2], points.flat());
  const w = g.input('W', 'ih', [2, 3], zeros(6));
  const b = g.input('b', 'h', [3], zeros(3));
  const v = g.input('V', 'hj', [3, 2], zeros(6));
  const c = g.input('c', 'j', [2], zeros(2));
  const z = g.bias('Z', g.matmul('XW', input, w), b);
  const h = g.unary('H', z, activation === 'linear' ? gate.sum : gate[activation]);
  const s = g.bias('S', g.matmul('HV', h, v), c);
  // Log-sum-exp gives cross-entropy without ever taking log(0).
  const norm = g.tensor('N', 'b', [4], (i) => [[s.cells[2 * i]], [s.cells[2 * i + 1]]], gate.logsumexp);
  const labels = tasks[dataset];
  const error = g.tensor('E', 'b', [4], (i) => [
    [norm.cells[i]],
    [s.cells[2 * i + labels[i]], undefined, -1],
  ]);
  const loss = g.tensor('L', '', [], () => error.cells.map((t) => [t, undefined, 0.25])).cells[0];
  const run = g.compile(model);
  const parameters = [w, b, v, c];
  const weights = parameters.flatMap((t) => t.cells);
  for (const cell of weights) run.train(cell);
  run.initialize(seed, initial);
  run.pull(loss, 1);
  run.run();
  const prediction = (row: number) =>
    sigmoid(run.value(s.cells[row * 2 + 1]) - run.value(s.cells[row * 2]));
  function select(row = -1) {
    run.pull(loss, row < 0 ? 1 : 0);
    error.cells.forEach((e, i) => run.pull(e, Number(i === row)));
  }
  return {
    input,
    w,
    b,
    v,
    c,
    z,
    h,
    s,
    error,
    loss,
    run,
    parameters,
    weights,
    prediction,
    labels,
    select,
  };
}
export type Network = ReturnType<typeof make>;

export function train(model: Model, p: Settings) {
  const net = make(model, p);
  const { run, weights, loss, labels, prediction } = net;
  const n = weights.length;
  const path = new Float64Array((last + 1) * n);
  const losses = new Float64Array(last + 1),
    correct = new Uint8Array(last + 1);
  for (let step = 0; step <= last; step++) {
    if (step) run.advance(p.rate);
    losses[step] = run.value(loss);
    for (let i = 0; i < n; i++) path[step * n + i] = run.value(weights[i]);
    let ok = 0;
    for (let i = 0; i < 4; i++) if (Number(prediction(i) > 0.5) === labels[i]) ok++;
    correct[step] = ok;
  }
  function restore(step: number, example = -1) {
    net.select(example);
    for (let i = 0; i < n; i++) {
      run.input(weights[i], path[step * n + i]);
      run.push(weights[i], 0);
    }
    run.run();
  }
  return { ...net, path, losses, correct, n, restore };
}
export type History = ReturnType<typeof train>;

export function series(model: Model) {
  let history: History,
    previous = '';
  return (state: Settings & { step: number }, row = -1) => {
    const key = [state.activation, state.dataset, state.initial, state.rate, state.seed].join(':');
    if (previous !== key) {
      history = train(model, state);
      previous = key;
    }
    history.restore(state.step, row);
    return history;
  };
}

export function localTerm(net: Network, parameter: Cell, row: number) {
  // Return the exact input and preactivation cells for one example's
  // outer product. A bias is the same calculation with input 1.
  const head = parameter.tensor === net.v || parameter.tensor === net.c;
  const input = head ? net.h : net.input;
  const z = head ? net.s : net.z;
  const bias = parameter.tensor === net.b || parameter.tensor === net.c;
  const j = parameter.index % z.shape[1];
  const i = Math.floor(parameter.index / z.shape[1]);
  const src = bias ? undefined : input.cells[row * input.shape[1] + i];
  const dest = z.cells[row * z.shape[1] + j];
  return { src, dest, x: net.run.value(src), bar: net.run.grad(dest) };
}
export const maxAbs = (t: Tensor, read: (c: Cell) => number) =>
  Math.max(1e-12, ...t.cells.map((c) => Math.abs(read(c))));
