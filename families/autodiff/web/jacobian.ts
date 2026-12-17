import { gate, type Model, type Cell } from './model.ts';
import { algebra } from './operations.ts';

export const activations = ['linear', 'tanh', 'relu'] as const;
export const directions = ['unit', 'ones', 'signed'] as const;
type Activation = (typeof activations)[number];
type Direction = (typeof directions)[number];
const vector = (cells: Cell[], pos: number, v: Direction) =>
  cells.map((_, i) => (v === 'unit' ? Number(i === pos) : v === 'signed' ? [1, -1, 2, -1, 1, 0][i] : 1));
export function jacobian(model: Model, activation: Activation, weights: boolean) {
  const { a: x, b: w, g, y: z } = algebra('linear');
  const y = activation === 'linear' ? z : g.unary('Y', z, gate[activation]);
  const source = weights ? w! : x;
  const run = g.compile(model);
  // Only this lesson materializes the dense Jacobian, one seed per column.
  // The two products below use separate automatic differentiation passes.
  const columns = source.cells.map((c) => {
    run.reset();
    run.push(c, 1);
    run.run();
    return y.cells.map(run.tangent);
  });
  const matrix = y.cells.flatMap((_, i) => columns.map((col) => col[i]));
  const input = source.cells.map(run.value),
    output = y.cells.map(run.value);
  const pre = z.cells.map(run.value);
  const factors = weights ? x.cells.map(run.value) : w!.cells.map(run.value);
  return (row: number, col: number, dir: Direction) => {
    const v = vector(source.cells, col, dir),
      u = vector(y.cells, row, dir);
    run.reset();
    source.cells.forEach((c, i) => run.push(c, v[i]));
    y.cells.forEach((c, i) => run.pull(c, u[i]));
    run.run();
    const jv = y.cells.map(run.tangent),
      jtu = source.cells.map(run.grad);
    const left = jtu.reduce((val, k, i) => val + k * v[i], 0);
    const right = jv.reduce((val, k, i) => val + k * u[i], 0);
    const b = Math.floor(row / 2),
      j = row % 2;
    const shared = weights ? col % 2 === j : Math.floor(col / 3) === b;
    const factor = weights ? b * 3 + Math.floor(col / 2) : (col % 3) * 2 + j;
    const entry = matrix[row * 6 + col];
    const slope =
      activation === 'linear' ? 1 : activation === 'tanh' ? 1 - output[row] ** 2 : Number(pre[row] > 0);
    return {
      weights,
      activation,
      dir,
      source,
      y,
      input,
      output,
      factors,
      pre,
      matrix,
      jv,
      jtu,
      u,
      v,
      left,
      right,
      shared,
      factor,
      entry,
      slope,
      row,
      col,
    };
  };
}
export type Jacobian = ReturnType<ReturnType<typeof jacobian>>;
