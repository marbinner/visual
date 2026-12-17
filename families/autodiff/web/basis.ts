import type { Point } from './draw.ts';
import { Program, type Model } from './model.ts';

export const forms = {
  dot: [1, 0, 0, 1],
  area: [0, 1, -1, 0],
  product: [1, -1, 1, -1],
  hessian: [2, 1, 1, -1],
} as const;
export type Slots = {
  stretch: number;
  shear: number;
  vx: number;
  vy: number;
  ux?: number;
  uy?: number;
  form?: keyof typeof forms;
};
const pair = (a: number[]): Point => [a[0], a[1]];

// Columns of B are the new basis arrows, in standard coordinates.
// Differentiate with respect to both representations of each vector.
// The displayed partial derivatives are the components of covectors.
export function inBasis(model: Model, two: boolean) {
  const g = new Program();
  const b = g.input('B', 'il', [2, 2], [1, 0, 0, 1]);
  const m = g.input('M', 'ij', [2, 2], forms.dot);
  const a = g.input('a', 'i', [2], [1, 2]);
  function vector(name: string) {
    const coords = g.input(name + '′', 'k', [2], [0, 0]);
    const world = g.tensor(name, 'i', [2], (i) => [
      [b.cells[i * 2], coords.cells[0]],
      [b.cells[i * 2 + 1], coords.cells[1]],
    ]);
    return { coords, world };
  }
  const u = vector('u'),
    v = vector('v');
  const mt = g.tensor('BᵀM', 'kj', [2, 2], (p) =>
    [0, 1].map((i) => [b.cells[2 * i + Math.floor(p / 2)], m.cells[2 * i + (p % 2)]]),
  );
  const local = g.matmul('M′', mt, b);
  const mv = g.tensor('Mv', 'i', [2], (i) => [
    [m.cells[i * 2], v.world.cells[0]],
    [m.cells[i * 2 + 1], v.world.cells[1]],
  ]);
  const loss = g.tensor('L', '', [], () =>
    [0, 1].map((i) => (two ? [u.world.cells[i], mv.cells[i]] : [a.cells[i], v.world.cells[i]])),
  ).cells[0];
  const run = g.compile(model);
  run.pull(loss, 1);
  return (s: Slots) => {
    const { stretch: x, shear: y } = s;
    const basis = [x, y, 0, 1];
    b.cells.forEach((c, i) => run.input(c, basis[i]));
    m.cells.forEach((c, i) => run.input(c, forms[s.form ?? 'dot'][i]));
    function bind(t: typeof u, dx: number, dy: number) {
      // Solve Bc = (dx, dy). The UI guarantees x > 0.
      run.input(t.coords.cells[0], (dx - y * dy) / x);
      run.input(t.coords.cells[1], dy);
    }
    bind(u, s.ux ?? 0, s.uy ?? 0);
    bind(v, s.vx, s.vy);
    run.run();
    function view(transformed: boolean) {
      const key = transformed ? 'coords' : 'world';
      const first = pair(u[key].cells.map(run.value));
      const second = pair(v[key].cells.map(run.value));
      const du = pair(u[key].cells.map(run.grad));
      const dv = pair(v[key].cells.map(run.grad));
      const matrix = (transformed ? local : m).cells.map(run.value);
      const terms = two
        ? matrix.map((entry, k) => first[Math.floor(k / 2)] * entry * second[k % 2])
        : dv.map((entry, k) => entry * second[k]);
      return { u: first, v: second, du, dv, matrix, terms, total: terms.reduce((a, b) => a + b) };
    }
    return { basis, two, value: run.value(loss), base: view(false), changed: view(true) };
  };
}
export type Basis = ReturnType<ReturnType<typeof inBasis>>;
