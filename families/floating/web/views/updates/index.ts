export { contract } from '../../model.ts';
import { choice, slider } from '../../../../../runtime/lab.ts';
import { dtype, fmt, p2 } from '../../formats.ts';
import { history, measure, tracks, nav, graph, delta } from '../../timeline.ts';
import { base, lesson, button } from '../../ui.ts';
export const config = {
  ...base,
  seeded: true,
  parameters: {
    dtype: dtype('bf16', 'Weight'),
    power: slider('Update size', 'δ', -10, -26, -6, 1, p2),
    replicas: choice('Stochastic', ['one', 'mean'], 'one', ['One run', '128-run mean']),
    measure,
  },
  timeline: { last: 256, rate: 30, start: 128, label: 'Updates' },
} as const;
export const create = lesson(config, (ctx, bar) => {
  const run = history(ctx.model),
    seek = (i: number) => ctx.set('step', i);
  nav(bar, seek, [1, 4, 5, 128, 256]);
  bar.append(
    button('Small updates', () => ctx.set('power', -10)),
    button('Smaller still', () => ctx.set('power', -25)),
  );
  return {
    inspect(s, f) {
      const i = s.step,
        a = run(2, f.code, 0, s.power, s.seed),
        j = s.replicas === 'one' ? 2 : 4;
      const seq = tracks(
        [a[0], a[1], a[j], a[3]],
        ['Ideal', 'Nearest', j === 2 ? 'Random' : 'Mean 128', 'FP32 copy'],
      );
      const half = 2 ** (-f.m - 1),
        p = Math.min(1, 2 ** (s.power + f.m));
      const near =
        f.m <= 23
          ? 'A separate FP32 master keeps small changes until the training copy crosses a midpoint.'
          : 'FP64 is more precise than this FP32 master.';
      return {
        title: 'Weight at update ' + i,
        formula: 'δ = ' + p2(s.power),
        hint: 'Space play · R resample · g G start or end · [ ] formats',
        rows: [
          ['Ideal', fmt(a[0][i], 10)],
          ['Nearest error', delta(a, i, 1)],
          ['Random mean', fmt(a[4][i], 10)],
          ['Master', fmt(a[5][i], 10)],
          ['Training copy', fmt(a[3][i], 10)],
          ['Half gap at 1.5', fmt(half)],
          ['First move chance', fmt(p * 100) + '%'],
        ],
        evidence:
          'Nearest stores after each subtraction. Random chooses a neighbor in proportion to proximity. ' +
          near +
          ' FP32 copy shows the master rounded for use in the chosen format. These are fixed updates with no gradient noise.',
        draw: (d) =>
          graph(
            d,
            seq,
            i,
            seek,
            s.measure === 'errors',
            f.name + ' · repeated updates',
            i
              ? fmt(a[1][i - 1], 9) +
                  ' − ' +
                  p2(s.power) +
                  ' = ' +
                  fmt(a[6][i], 10) +
                  ' → ' +
                  fmt(a[1][i], 9)
              : 'Initial weight    1.5',
          ),
      };
    },
  };
});
