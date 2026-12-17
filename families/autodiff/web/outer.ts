import type { Model } from './model.ts';
import { algebra } from './operations.ts';
export const pairs = ['independent', 'same', 'opposite', 'parallel'] as const;
export type Pair = (typeof pairs)[number];

// Matrices here are 3 × 2 with small integer entries. The 2 × 2 minors
// give the exact rank without a numerical tolerance or a library.
export function rank(a: number[]) {
  if (a.every((x) => x === 0)) return 0;
  for (let i = 0; i < 3; i++)
    for (let j = i + 1; j < 3; j++) if (a[2 * i] * a[2 * j + 1] !== a[2 * i + 1] * a[2 * j]) return 2;
  return 1;
}
export function contributions(model: Model) {
  const { a, b, y, g } = algebra('linear');
  const run = g.compile(model);
  const w = b!;
  return (pair: Pair, amount: number) => {
    const first = [1, 2, -1];
    const x = [first, pair === 'same' || pair === 'opposite' ? first : [2, -1, 3]];
    const incoming = [2, -1];
    const u = [
      incoming,
      (pair === 'opposite' ? [-2, 1] : pair === 'independent' ? [1, 3] : incoming).map(
        (n) => amount * n,
      ),
    ];
    const gradients = (which: number) => {
      for (let k = 0; k < 2; k++) {
        x[k].forEach((v, i) => run.input(a.cells[k * 3 + i], v));
        u[k].forEach((v, j) => run.pull(y.cells[k * 2 + j], k === which || which === 2 ? v : 0));
      }
      run.run();
      return w.cells.map(run.grad);
    };
    const parts = [gradients(0), gradients(1), gradients(2)];
    const dot = parts[0].reduce((s, v, i) => s + v * parts[1][i], 0);
    return { x, u, parts, ranks: parts.map(rank), dot };
  };
}
export type Decomposition = ReturnType<ReturnType<typeof contributions>>;
