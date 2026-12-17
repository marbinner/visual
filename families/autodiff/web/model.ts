import type { ModelOf } from '../../../runtime/api.ts';
import { doubles } from '../../../runtime/model.ts';

export const contract = {
  version: 1,
  functions: {
    plan: ['cells', 'products'],
    compile: [],
    evaluate: [],
    initialize: ['seed', 'scale'],
    advance: ['rate'],
    slopes: [],
  },
} as const;
export type Model = ModelOf<typeof contract>;

// A scalar node is an entry of a tensor. Keeping its parents explicit lets
// the inspector display precisely which numbers the Wasm program used.
export const gate = { input: 0, sum: 1, tanh: 2, relu: 3, rsqrt: 4, logsumexp: 5, softmax: 6 } as const;
export type Tensor = {
  name: string;
  axes: string;
  shape: number[];
  cells: Cell[];
};
export type Cell = {
  tensor: Tensor;
  index: number;
  id: number;
  gate: number;
  parts: Part[];
  uses: Use[];
  initial: number;
};
export type Part = { a?: Cell; b?: Cell; scale: number; id: number };
export type Use = { to: Cell; part: Part; side: 0 | 1 };
export type Expression = [a: Cell | undefined, b?: Cell, scale?: number];
export const product = (a: number, b: number) => a * b;
export function address(shape: readonly number[], index: number) {
  const coords: number[] = [];
  for (let i = shape.length - 1; i >= 0; i--) {
    coords[i] = index % shape[i];
    index = Math.floor(index / shape[i]);
  }
  return coords;
}
export const shape = (t: Tensor) => t.shape.join('×') || 'scalar';
export const at = (c: Cell) =>
  c.tensor.name + (c.tensor.axes ? '[' + address(c.tensor.shape, c.index).join(',') + ']' : '');

export class Program {
  readonly cells: Cell[] = [];
  readonly tensors: Tensor[] = [];
  readonly parts: Part[] = [];

  private add(
    name: string,
    axes: string,
    shape: number[],
    recipe: (index: number) => { op: number; terms: Expression[]; value?: number },
  ) {
    if (axes.length !== shape.length || shape.some((n) => !Number.isSafeInteger(n) || n < 1))
      throw Error('Invalid shape for ' + name);
    const tensor: Tensor = { name, axes, shape, cells: [] };
    this.tensors.push(tensor);
    const n = shape.reduce(product, 1);
    for (let i = 0; i < n; i++) {
      const { op, terms, value = 0 } = recipe(i);
      const cell: Cell = {
        id: this.cells.length,
        tensor,
        index: i,
        gate: op,
        initial: value,
        parts: [],
        uses: [],
      };
      for (const [a, b, scale = 1] of terms) {
        const part: Part = { a, b, scale, id: this.parts.length };
        a?.uses.push({ to: cell, part, side: 0 });
        b?.uses.push({ to: cell, part, side: 1 });
        this.parts.push(part);
        cell.parts.push(part);
      }
      tensor.cells.push(cell);
      this.cells.push(cell);
    }
    return tensor;
  }
  input(name: string, axes: string, shape: number[], values: readonly number[]) {
    if (shape.reduce(product, 1) !== values.length) throw Error('Wrong number of entries in ' + name);
    return this.add(name, axes, shape, (i) => ({ op: gate.input, terms: [], value: values[i] }));
  }
  tensor(
    name: string,
    axes: string,
    shape: number[],
    terms: (i: number) => Expression[],
    op: number = gate.sum,
  ) {
    return this.add(name, axes, shape, (i) => ({ op, terms: terms(i) }));
  }
  unary(name: string, x: Tensor, op: number) {
    return this.tensor(name, x.axes, x.shape, (i) => [[x.cells[i]]], op);
  }
  softmax(name: string, x: Tensor, causal = false) {
    const n = x.shape.at(-1)!;
    return this.add(name, x.axes, x.shape, (i) => {
      const k = i % n,
        row = Math.floor(i / n);
      const end = causal ? Math.min(n, (row % n) + 1) : n;
      if (k >= end) return { op: gate.sum, terms: [] };
      return { op: gate.softmax + k, terms: x.cells.slice(i - k, i - k + end).map((a) => [a]) };
    });
  }
  // Row vectors on the left. The optional transpose is convenient for Q K^T.
  matmul(name: string, x: Tensor, w: Tensor, transpose = false, scale = 1) {
    const [m, k] = x.shape,
      n = w.shape[transpose ? 0 : 1];
    if (x.shape.length !== 2 || w.shape.length !== 2 || w.shape[transpose ? 1 : 0] !== k)
      throw Error('Incompatible shapes');
    return this.tensor(name, x.axes[0] + w.axes[transpose ? 0 : 1], [m, n], (p) =>
      Array.from({ length: k }, (_, i) => [
        x.cells[Math.floor(p / n) * k + i],
        w.cells[transpose ? (p % n) * k + i : i * n + (p % n)],
        scale,
      ]),
    );
  }
  bias(name: string, x: Tensor, b: Tensor) {
    if (b.shape.length !== 1 || x.shape.at(-1) !== b.shape[0]) throw Error('Invalid broadcast');
    return this.tensor(name, x.axes, x.shape, (i) => [[x.cells[i]], [b.cells[i % b.shape[0]]]]);
  }
  // Compilation can grow Wasm memory. A presentation owns one live
  // executable at a time. All subsequent passes reuse its storage.
  compile(model: Model) {
    const n = this.cells.length,
      m = this.parts.length;
    const code = doubles(model, model.plan(n, m), n * 2 + 3 * m);
    let k = 0;
    for (const c of this.cells) {
      code[k++] = c.gate;
      code[k++] = c.parts.length;
    }
    for (const p of this.parts) {
      code[k++] = p.a?.id ?? -1;
      code[k++] = p.b?.id ?? -1;
      code[k++] = p.scale;
    }
    const seeds = doubles(model, model.compile(), 4 * n);
    const reset = () => {
      seeds.fill(0);
      for (const c of this.cells) seeds[c.id * 4] = c.initial;
    };
    reset();
    const results = doubles(model, model.evaluate(), 4 * n);
    const partials = m ? doubles(model, model.slopes(), 2 * m) : new Float64Array(0);
    return {
      reset,
      train: (c: Cell, include = true) => {
        seeds[c.id * 4 + 3] = Number(include);
      },
      initialize: (seed: number, scale: number) => {
        model.initialize(seed, scale);
      },
      advance: (rate: number) => {
        model.advance(rate);
      },
      run: () => {
        model.evaluate();
      },
      input: (c: Cell, v: number) => {
        seeds[c.id * 4] = v;
      },
      push: (c: Cell, v: number) => {
        seeds[c.id * 4 + 1] = v;
      },
      pull: (c: Cell, v: number) => {
        seeds[c.id * 4 + 2] = v;
      },
      value: (c?: Cell) => (c ? results[c.id * 4] : 1),
      tangent: (c: Cell) => results[c.id * 4 + 1],
      grad: (c: Cell) => results[c.id * 4 + 2],
      curvature: (c: Cell) => results[c.id * 4 + 3],
      slope: (u: Use) => partials[2 * u.part.id + u.side],
    };
  }
}
export type Run = ReturnType<Program['compile']>;
