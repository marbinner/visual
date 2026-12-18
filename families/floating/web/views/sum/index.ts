export { contract } from '../../model.ts';
import { choice } from '../../../../../runtime/lab.ts';
import { dtype, fmt } from '../../formats.ts';
import { history, measure, tracks, nav, graph, delta, firstMismatch } from '../../timeline.ts';
import { base, lesson, button } from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype('bf16'),
    sequence: choice('Terms', [0, 1, 2, 3], 0, ['All ones', 'Tenths', '1 then 1/512', 'Alternating']),
    measure,
    thirdline: choice('Compare', ['kahan', 'fp32'], 'kahan', ['Kahan', 'FP32 sum']),
  },
  timeline: { last: 4096, rate: 280, start: 257, label: 'Terms added' },
} as const;
export const create = lesson(config, (ctx, bar) => {
  const run = history(ctx.model),
    seek = (i: number) => ctx.set('step', i);
  let first = -1;
  const jump = button('First error', () => {
    if (first > 0) seek(first);
  });
  bar.append(jump);
  nav(bar, seek, [1, 16, 256, 257, 2049, 4096]);
  return {
    inspect(s, f) {
      const i = s.step,
        a = run(0, f.code, s.sequence, 0, 0),
        j = s.thirdline === 'kahan' ? 3 : 4,
        third = j === 3 ? 'Kahan' : 'FP32 sum';
      first = firstMismatch(a);
      jump.disabled = first < 0;
      const seq = tracks([a[0], a[1], a[2], a[j]], ['Target', 'In order', 'Pairwise', third]);
      const added = i
        ? fmt(a[1][i - 1], 8) + ' + ' + fmt(a[5][i], 8) + ' → ' + fmt(a[1][i], 8)
        : 'Start at zero';
      return {
        title: 'After ' + i + ' additions',
        formula: 'In order  ' + fmt(a[1][i], 10),
        hint: 'Space play · drag chart · g G start or end · [ ] formats',
        rows: [
          ['Ideal sum', fmt(a[0][i], 10)],
          ['In-order error', delta(a, i, 1)],
          ['Pairwise error', delta(a, i, 2)],
          [third + ' error', delta(a, i, j)],
          ['First difference', first < 0 ? 'None' : String(first)],
          [j === 3 ? 'Kahan carry' : 'Stored term', fmt(a[j === 3 ? 6 : 5][i], 7)],
        ],
        evidence:
          [
            'Each term is 1.',
            'Each 0.1 is stored first. The ideal sum is n/10 rounded to FP64.',
            'One large term precedes a stream of 1/512.',
            'Repeat 1, 1/1024, −1, 1/1024.',
          ][s.sequence] +
          ' Pairwise merges neighboring terms. ' +
          (j === 3
            ? 'Kahan subtracts the previous rounding residue from the next term.'
            : 'FP32 adds already stored inputs.') +
          ' Select Signed errors to separate close paths.',
        draw: (d) =>
          graph(
            d,
            seq,
            i,
            seek,
            s.measure === 'errors',
            f.name + ' · running sums',
            'In order    ' + added,
          ),
      };
    },
  };
});
