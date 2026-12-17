import { Program, type Tensor, type Expression } from './model.ts';

export const operations = {
  reshape: [
    'Reshape',
    'reshape 2×3 → 3×2',
    'Read A in row-major order. Write two entries per new row.',
    'transpose',
  ],
  transpose: [
    'Transpose',
    'ij → ji',
    'Swap the coordinates. Each old column becomes a row.',
    'transpose',
  ],
  outer: [
    'Outer product',
    'i, j → ij',
    'Each coordinate of a pairs with every coordinate of b. Keep both indices.',
    'outer',
  ],
  hadamard: [
    'Elementwise',
    'i, i → i',
    'Match positions. Keep each product in its own output entry.',
    'hadamard',
  ],
  dot: [
    'Dot product',
    'i, i → scalar',
    'Match the same positions, then add the products. All indices disappear.',
    'dot',
  ],
  kron: [
    'Kronecker product',
    'ij, kl → ikjl',
    'Each entry of A scales a copy of B. Merge (i,k) into a row and (j,l) into a column.',
    'outer',
  ],
  tensor: [
    'Tensor product',
    'ij, kl → ijkl',
    'Keep the four independent coordinates. Each block fixes i and j and contains all choices of k and l.',
    'outer',
  ],
  matvec: [
    'Matrix × vector',
    'ij, j → i',
    'Each row of A takes a dot product with the same vector.',
    'matvec',
  ],
  matmul: [
    'Matrix × matrix',
    'ik, kj → ij',
    'Pick one row of A and one column of B. Sweep the shared index k.',
    'matmul',
  ],
  single: [
    'One contraction',
    'bik, kj → bij',
    'One weight matrix acts on every row of both examples. Only k is summed.',
    'contract',
  ],
  batch: [
    'Batched product',
    'bik, bkj → bij',
    'Match b and keep it. Each example gets its own matrix. Only k disappears.',
    'batch',
  ],
  double: [
    'Double contraction',
    'ijk, jkl → il',
    'Fix i and l. Match j and k together and sum over both axes.',
    'double',
  ],
  trace: [
    'Trace',
    'ii → scalar',
    'The repeated label picks the diagonal. Summing it produces a scalar.',
    'trace',
  ],
  diagonal: [
    'Diagonal',
    'ii → i',
    'The repeated label picks the diagonal. Keep its entries separate.',
    'diagonal',
  ],
  sum: ['Sum rows', 'ij → j', 'Each row contributes once to the total of its column.', 'reduce'],
  mean: [
    'Mean of rows',
    'ij → j  ÷ 3',
    'Divide the sum in each column by the number of rows.',
    'reduce',
  ],
  linear: [
    'Two examples',
    'bi, ij → bj',
    'A batch row is one example. Every row uses the same weight matrix.',
    'matmul',
  ],
  example: [
    'One example',
    'bi, ij → bj',
    'There is one row of features. Each weight gets one contribution.',
    'matmul',
  ],
  bias: [
    'Add bias',
    'Y[n,j] = X[n,j] + b[j]',
    'One bias entry is reused across the batch. It contributes to one column of Y.',
    'scale',
  ],
  scale: [
    'Scale features',
    'nj, j → nj',
    'Each column has a shared multiplier. The same feature index appears in both inputs and in Y.',
    'scale',
  ],
  conv: [
    'Stride 1',
    'Y[t] = Σₖ X[t+k] W[k]',
    'The same three kernel coefficients slide across the input. The windows overlap.',
    'matvec',
  ],
  stride: [
    'Stride 2',
    'Y[t] = Σₖ X[2t+k] W[k]',
    'Skip one start position at each move. A kernel weight is still shared across windows.',
    'matvec',
  ],
  embedding: [
    'Repeated word',
    'Y[t,d] = E[id[t],d]',
    'IDs [0, 2, 0] read the first embedding twice. Row 1 is unused.',
    'reduce',
  ],
  unique: [
    'Distinct words',
    'Y[t,d] = E[id[t],d]',
    'IDs [0, 2, 1] reorder the embedding rows. Each is selected once.',
    'transpose',
  ],
} as const;
export type Operation = keyof typeof operations;
export type Algebra = { g: Program; a: Tensor; b?: Tensor; y: Tensor };
const range = (n: number, map: (i: number) => Expression) => Array.from({ length: n }, (_, i) => map(i));
const A = [1, 2, -1, 2, -1, 3],
  B = [2, -1, 1, 3, -2, 2];
export function algebra(op: Operation): Algebra {
  const g = new Program();
  const input = g.input.bind(g);
  const tensor = g.tensor.bind(g);
  switch (op) {
    case 'reshape':
    case 'transpose': {
      const a = input('A', 'ij', [2, 3], [0, 1, 2, 3, 4, 5]);
      const y = tensor('Y', op === 'reshape' ? 'rs' : 'ji', [3, 2], (i) => [
        [a.cells[op === 'reshape' ? i : (i % 2) * 3 + Math.floor(i / 2)]],
      ]);
      return { g, a, y };
    }
    case 'outer':
    case 'dot':
    case 'hadamard': {
      const a = input('a', 'i', [3], [2, -1, 3]),
        b = input('b', op === 'outer' ? 'j' : 'i', [3], [1, 4, -2]);
      const y =
        op === 'outer'
          ? tensor('Y', 'ij', [3, 3], (i) => [[a.cells[Math.floor(i / 3)], b.cells[i % 3]]])
          : op === 'dot'
            ? tensor('Y', '', [], () => range(3, (i) => [a.cells[i], b.cells[i]]))
            : tensor('Y', 'i', [3], (i) => [[a.cells[i], b.cells[i]]]);
      return { g, a, b, y };
    }
    case 'kron':
    case 'tensor': {
      const a = input('A', 'ij', [2, 2], [1, 2, -2, 3]),
        b = input('B', 'kl', [2, 2], [1, -1, 2, 0]);
      const calc = (i: number): Expression[] => [
        [
          a.cells[Math.floor(i / 8) * 2 + Math.floor((i % 4) / 2)],
          b.cells[Math.floor((i % 8) / 4) * 2 + (i % 2)],
        ],
      ];
      const y =
        op === 'kron'
          ? tensor('Y', 'rs', [4, 4], calc)
          : tensor('Y', 'ijkl', [2, 2, 2, 2], (i) => [[a.cells[Math.floor(i / 4)], b.cells[i % 4]]]);
      return { g, a, b, y };
    }
    case 'matvec': {
      const a = input('A', 'ij', [2, 3], A),
        b = input('x', 'j', [3], [2, 1, -2]);
      const y = tensor('Y', 'i', [2], (i) => range(3, (j) => [a.cells[3 * i + j], b.cells[j]]));
      return { g, a, b, y };
    }
    case 'matmul':
    case 'example':
    case 'linear': {
      const net = op !== 'matmul';
      const rows = op === 'example' ? 1 : 2;
      const a = input(net ? 'X' : 'A', net ? 'bi' : 'ik', [rows, 3], A.slice(0, rows * 3)),
        b = input(net ? 'W' : 'B', net ? 'ij' : 'kj', [3, 2], B);
      return { g, a, b, y: g.matmul('Y', a, b) };
    }
    case 'single':
    case 'batch': {
      const a = input('X', 'bik', [2, 2, 3], [...A, 1, -1, 2, -2, 1, 0]);
      const b =
        op === 'single'
          ? input('W', 'kj', [3, 2], B)
          : input('W', 'bkj', [2, 3, 2], [...B, 1, 1, 2, 0, -1, 3]);
      const y = tensor('Y', 'bij', [2, 2, 2], (p) =>
        range(3, (k) => [
          a.cells[Math.floor(p / 2) * 3 + k],
          b.cells[(op === 'single' ? 0 : Math.floor(p / 4) * 6) + k * 2 + (p % 2)],
        ]),
      );
      return { g, a, b, y };
    }
    case 'double': {
      const a = input('A', 'ijk', [2, 2, 2], [1, 2, 0, -1, 3, 2, 1, 2]);
      const b = input('B', 'jkl', [2, 2, 2], [2, 3, -1, 2, 4, 3, 2, -2]);
      const y = tensor('Y', 'il', [2, 2], (p) =>
        range(4, (q) => [a.cells[Math.floor(p / 2) * 4 + q], b.cells[2 * q + (p % 2)]]),
      );
      return { g, a, b, y };
    }
    case 'sum':
    case 'mean':
    case 'trace':
    case 'diagonal': {
      const diag = op === 'trace' || op === 'diagonal';
      const a = input('A', diag ? 'ii' : 'ij', [3, 3], [1, 2, 3, -1, 0, 1, 2, 1, -2]);
      const y =
        op === 'trace'
          ? tensor('Y', '', [], () => range(3, (i) => [a.cells[i * 4]]))
          : op === 'diagonal'
            ? tensor('Y', 'i', [3], (i) => [[a.cells[i * 4]]])
            : tensor('Y', 'j', [3], (j) =>
                range(3, (i) => [a.cells[i * 3 + j], undefined, op === 'mean' ? 1 / 3 : 1]),
              );
      return { g, a, y };
    }
    case 'bias':
    case 'scale': {
      const a = input('X', 'nj', [3, 3], [1, 2, 3, -1, 0, 1, 2, 1, -2]),
        b = input(op === 'bias' ? 'b' : 's', 'j', [3], [2, -1, 3]);
      const y =
        op === 'bias'
          ? g.bias('Y', a, b)
          : tensor('Y', 'nj', [3, 3], (i) => [[a.cells[i], b.cells[i % 3]]]);
      return { g, a, b, y };
    }
    case 'conv':
    case 'stride': {
      const a = input('X', 's', [7], [2, 1, 3, -1, 0, 1, 2]),
        b = input('W', 'k', [3], [1, 0, -1]);
      const y = tensor('Y', 't', [op === 'conv' ? 5 : 3], (i) =>
        range(3, (k) => [a.cells[i * (op === 'conv' ? 1 : 2) + k], b.cells[k]]),
      );
      return { g, a, b, y };
    }
    case 'embedding':
    case 'unique': {
      const a = input('E', 'vd', [3, 3], [2, 1, 0, 3, -1, 1, -1, 2, 3]);
      const ids = op === 'embedding' ? [0, 2, 0] : [0, 2, 1];
      const y = tensor('Y', 'td', [3, 3], (i) => [[a.cells[ids[Math.floor(i / 3)] * 3 + (i % 3)]]]);
      return { g, a, y };
    }
  }
}
