import {
  chart,
  dim,
  gold,
  limit,
  mint,
  purple,
  white,
  type Chart,
} from '../../../../rendering/chart.ts';
import { heading } from '../../../../rendering/panels.ts';
import { box, key, label, rect } from '../draw.ts';
import { percent } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last, type Trace } from './model.ts';
import { groupName, names, nodes } from './world.ts';

// Occupancy at the deadline is known if we know the terminal state. Work
// backwards to put an exact value on every possible intermediate state.
export function forecastTable(trace: Trace, region: number) {
  const values = new Float64Array((last + 1) * 8);
  let next = values.subarray(last * 8);
  for (const i of nodes) next[i] = (region >> i) & 1;
  for (let t = last - 1; t >= 0; t--) {
    const row = values.subarray(8 * t, 8 * t + 8);
    trace.apply(t, next, row, 'backward');
    next = row;
  }
  return (t: number, i: number) => values[t * 8 + i];
}

export const forecast: Setup = () => {
  let previous: Trace | undefined, value: ReturnType<typeof forecastTable>;
  return ({ state: s, step: k, trace, graph: g, set }) => {
    if (previous !== trace) {
      value = forecastTable(trace, s.region);
      previous = trace;
    }
    const group = groupName(s.region),
      end = k.t === last;
    const i = k.current,
      y = k.candidate;
    const here = (j: number) => value(k.t, j);
    const next = (j: number) => value(Math.min(k.t + 1, last), j);
    const average = trace.at(last, 'mass');
    const choices = [i, ...g.adjacent[i]];
    const now = percent(here(i), 2);
    const finish = 'Finish in ' + group;
    const result = here(i) ? 'Inside the target' : 'Outside the target';
    let time: Chart | undefined;
    const move = (x: number) => set('step', limit(Math.round(time!.xAt(x)), 0, last));
    return {
      title: finish + ' at t = ' + last,
      map: 'region',
      rings: {
        title: 'Chance to finish in target',
        legend: 'Mint = target   ·   Ring = chance from here   ·   Gold = walk',
        inner: here,
      },
      metrics: [
        ['From ' + names[i] + ' now', now],
        [
          i === y ? 'Chance to stay' : 'If staying',
          end ? '—' : i === y ? percent(k.p(i, i), 2) : percent(next(i), 2),
        ],
        [end ? 'Next move' : 'If next at ' + names[y], end ? '—' : percent(next(y), 2)],
        ['All walks', percent(average, 2)],
      ],
      formula: end
        ? result + '   ·   ' + now
        : 'From ' +
          names[i] +
          '   ' +
          now +
          '   ·   If next at ' +
          names[y] +
          '   ' +
          percent(next(y), 2),
      evidence:
        (end
          ? result + ' at step ' + last + '. '
          : 'The forecast from ' +
            names[i] +
            ' at step ' +
            k.t +
            ' is ' +
            now +
            '. ' +
            choices.map((j) => names[j] + ' contributes ' + percent(k.p(i, j) * next(j), 2)).join(', ') +
            '. ') +
        'Averaged over all walks, the chance of finishing in ' +
        group +
        ' remains ' +
        percent(average, 2) +
        '.',
      hint: 'Select a target · Step through a proposal',
      hit: (at) =>
        time?.inside(at, 3)
          ? { cursor: 'ew-resize', tap: () => move(at.x), drag: (p) => move(p.x) }
          : undefined,
      draw(frame, b) {
        const { ctx } = frame,
          { small, x, width } = box(b);
        const foot = small ? 22 : 30;
        const head = small ? 29 : 42;
        const count = choices.length + 1;
        const row = Math.max(14, Math.min(34, Math.floor((b.h * 0.5 - head) / count)));
        const height = end ? head + 6 : head + row * count + 7;
        const room = b.h - height - foot;
        const showChart = room >= 89;
        const top = { ...b, h: height };
        heading(
          ctx,
          top,
          end ? result : 'Next step from ' + names[i],
          (end ? 'Outcome ' : 'Sum ') + now,
          gold,
        );
        if (!end) {
          const size = Math.max(10, Math.min(small ? 11 : 13, row * 0.68));
          const cols = [0, 0.36, 0.7, 1];
          const text = (v: string, c: number, r: number, color: string, bold = false) =>
            label(
              ctx,
              v,
              x + width * cols[c],
              b.y + head + (r + 0.5) * row,
              color,
              size,
              c === 0 ? 'left' : 'right',
              width * (c === 0 ? 0.13 : c === 1 ? 0.22 : c === 2 ? 0.32 : 0.28),
              bold,
              r > 0,
            );
          ['To', 'Move', 'Finish if there', 'Product'].forEach((word, c) => text(word, c, 0, dim));
          choices.forEach((j, r) => {
            const p = k.p(i, j);
            if (j === y) rect(ctx, x - 5, b.y + head + (r + 1) * row, width + 10, row - 1, '#3b302a', 4);
            [names[j], percent(p), percent(next(j)), percent(p * next(j), 2)].forEach((v, c) =>
              text(v, c, r + 1, j === y ? gold : c === 3 ? mint : white, c === 0 || c === 3),
            );
          });
        }
        if (!showChart) {
          time = undefined;
          label(
            ctx,
            'All walks   ' + percent(average, 2),
            x + width / 2,
            b.y + b.h - 15,
            purple,
            12,
            'center',
            width,
          );
          return;
        }
        const d = chart(
          frame,
          { ...b, y: b.y + height, h: room },
          {
            title: finish,
            info: 't = ' + last,
            x: [0, last],
            y: [-0.05, 1.05],
            fixed: true,
            xTicks: [0, 128, 256, 384, 512],
            yTicks: room < 123 ? [0, 1] : [0, 0.5, 1],
            yLabel: (v) => percent(v, 0),
          },
        );
        time = d;
        const walk = (t: number) => value(t, trace.at(t, 'current'));
        d.line(0, average, last, average, purple, 2, true);
        d.run(last + 1, (t) => [t, walk(t)], mint + '70', 1.5);
        d.run(k.t + 1, (t) => [t, walk(t)], mint, 2.5);
        d.line(k.t, -0.05, k.t, 1.05, white, 1.2);
        d.marker(k.t, here(i), gold, 4.5);
        d.end();
        const yKey = b.y + b.h - foot * 0.55;
        key(ctx, x, yKey, 'Walk forecast', mint, width * 0.49, small ? 10 : 12);
        key(
          ctx,
          x + width * 0.49,
          yKey,
          'All walks  ' + percent(average),
          purple,
          width * 0.51,
          small ? 10 : 12,
        );
      },
    };
  };
};
