import { edits } from './edits.ts';
import { Program, type Model } from './model.ts';

function head(model: Model, causal: boolean) {
  const g = new Program();
  const q = g.input('Q', 'id', [3, 2], [1, 0, 1, 1, 0, 2]);
  const k = g.input('K', 'jd', [3, 2], [2, 0, 0, 2, -1, 1]);
  const v = g.input('V', 'jc', [3, 2], [2, -1, 0, 2, -2, 1]);
  const inputs = [...q.cells, ...k.cells, ...v.cells];
  const inv = g.input('1/τ', '', [], [1]).cells[0];
  const dot = g.matmul('D', q, k, true, 1 / Math.SQRT2);
  const score = g.tensor('S', 'ij', [3, 3], (i) => [[dot.cells[i], inv]]);
  const weight = g.softmax('A', score, causal);
  const out = g.matmul('O', weight, v);
  const run = g.compile(model);
  const list = [q, k, score, weight, v, out];
  return { causal, q, k, v, score, weight, out, run, inv, inputs, list };
}
type Head = ReturnType<typeof head>;
type Parameters = {
  mask: 'causal' | 'all';
  tau: number;
  cell: number;
  source: number;
  edits: string;
  edit: number;
};
export function attention(model: Model) {
  let h: Head;
  return (s: Parameters) => {
    const causal = s.mask === 'causal';
    if (!h || causal !== h.causal) h = head(model, causal);
    const { run, inv, inputs, score, weight, v, out } = h;
    run.reset();
    run.input(inv, 1 / s.tau);
    for (const [i, n] of edits(s.edits)) if (inputs[i]) run.input(inputs[i], n);
    const target = out.cells[s.cell];
    const row = Math.floor(s.cell / 2),
      col = s.cell % 2,
      j = s.source;
    run.pull(target, 1);
    run.run();
    const terms = Array.from({ length: 3 }, (_, i) => {
      const a = weight.cells[3 * row + i];
      const link = score.cells[3 * row + i];
      const src = v.cells[2 * i + col];
      return {
        a,
        link,
        src,
        blocked: causal && i > row,
        p: run.value(a),
        value: run.value(src),
        partial: run.grad(link),
      };
    });
    return {
      ...h,
      target,
      row,
      col,
      j,
      terms,
      term: terms[j],
      editing: inputs[s.edit],
      result: run.value(target),
    };
  };
}
export type Mix = ReturnType<ReturnType<typeof attention>>;
