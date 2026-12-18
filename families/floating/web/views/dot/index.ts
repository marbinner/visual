export { contract } from '../../model.ts';
import { choice, slider } from '../../../../../runtime/lab.ts';
import { dtype, fmt, p2 } from '../../formats.ts';
import { history, measure, tracks, nav, graph, delta } from '../../timeline.ts';
import { base, lesson, button } from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype('e4m3', 'Input format'),
    pattern: choice('Weights', [0, 1, 2], 0, ['Positive', 'Alternating', 'Outliers']),
    power: slider('Input scale', '', 0, -16, 3, 1, p2),
    measure,
  },
  timeline: { last: 256, rate: 26, start: 192, label: 'Products' },
} as const;
export const create = lesson(config, (ctx, bar) => {
  const run = history(ctx.model),
    seek = (i: number) => ctx.set('step', i);
  nav(bar, seek, [1, 8, 32, 64, 128, 256]);
  bar.append(
    button('Tiny inputs', () => ctx.set('power', -10)),
    button('Unit scale', () => ctx.set('power', 0)),
  );
  return {
    inspect(s, f) {
      const i = s.step,
        a = run(1, f.code, s.pattern, s.power, 0);
      const seq = tracks(a, ['Ideal', 'All low', 'Wide sum', 'Wide both']);
      const value = (v: number) => fmt(v, 7);
      const x = a[5][i],
        y = a[6][i],
        store = (v: number) => ctx.model.quantize(f.code, v);
      return {
        title: 'Output after ' + i + ' terms',
        formula: 'Wide both  ' + value(a[3][i]),
        hint: 'Drag to inspect one product · Space play · [ ] input formats',
        rows: [
          ['Ideal', value(a[0][i])],
          ['All low error', delta(a, i, 1)],
          ['Wide sum error', delta(a, i, 2)],
          ['Wide both error', delta(a, i, 3)],
          ['Input effect', delta(a, i, 4)],
          ['Stored x × w', i ? value(store(x) * store(y)) : '—'],
        ],
        evidence:
          'All low rounds products and sums in the input format. Wide sum adds low products in FP32. Wide both adds unrounded products of stored inputs to FP32. Input effect uses an exact sum of those products. Lines stop at nonfinite results.',
        draw: (d) =>
          graph(
            d,
            seq,
            i,
            seek,
            s.measure === 'errors',
            f.name + ' · dot product',
            i
              ? value(x) + ' × ' + value(y) + '    →    ' + value(store(x)) + ' × ' + value(store(y))
              : 'Start at zero',
          ),
      };
    },
  };
});
