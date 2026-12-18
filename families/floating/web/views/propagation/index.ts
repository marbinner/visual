export { contract } from '../../model.ts';
import { choice } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { show, relative } from '../../exact.ts';
import { dtype, all, type Key } from '../../formats.ts';
import { propagate } from '../../recurrence.ts';
import { tracks, nav, graph } from '../../timeline.ts';
import { base, lesson, button } from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype('fp16'),
    gain: choice('Gain', [0.5, -0.5, 1, 1.125, -1.125], 1.125),
    increment: choice('Increment', ['0.1', '0.001', '0.25', '0.0078125'], '0.1'),
  },
  timeline: { last: 64, rate: 6, start: 12, label: 'Iterations' },
} as const;
export const create = lesson(config, (ctx, bar) => {
  const run = memo((key: Key, g: number, b: string) => propagate(all[key], g, b));
  const seek = (i: number) => ctx.set('step', i);
  nav(bar, seek, [1, 2, 8, 32, 64]);
  bar.append(
    button('Damp', () => ctx.set('gain', 0.5)),
    button('Preserve', () => ctx.set('gain', 1)),
    button('Amplify', () => ctx.set('gain', 1.125)),
  );
  return {
    inspect(s, f) {
      const i = s.step,
        m = run(s.dtype, s.gain, s.increment),
        seq = tracks([new Float64Array(65), ...m.series], ['Zero', 'Total', 'Inherited', 'Local']);
      const inherited = show(m.inherited[i], 5),
        local = show(m.local[i], 5),
        e = show(m.errors[i], 5);
      return {
        title: 'Error at step ' + i,
        formula: 'e = ' + e,
        hint: 'Drag to select an iteration · Space play · [ ] formats',
        rows: [
          ['Ideal state', show(m.ideal[i], 9, true)],
          ['Stored state', show(m.stored[i], 9, true)],
          ['Inherited', inherited],
          ['Local', local],
          ['Total', e],
          ['Relative error', relative(m.ideal[i], m.stored[i])],
          ['First error', m.first ? String(m.first) : 'None'],
        ],
        evidence:
          'The model applies ' +
          s.gain +
          ' × state + ' +
          s.increment +
          ' exactly, rounding only the new state. The inherited term multiplies the previous error by the gain. The local term is the new rounding error. Their signed sum gives total error.',
        draw: (d) =>
          graph(
            d,
            seq,
            i,
            seek,
            false,
            f.name + ' · signed errors',
            inherited + '  +  (' + local + ')  ≈  ' + e,
          ),
      };
    },
  };
});
