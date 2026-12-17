import { chart, gold, limit, mint, purple, white, type Chart } from '../../../../rendering/chart.ts';
import { box, key } from '../draw.ts';
import { number, percent, signed } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last, type Trace } from './model.ts';
import { groupName, nodes } from './world.ts';

// Only the order of the first m moves changes. Both chains use P_m from
// step m on, so any later difference comes entirely from earlier moves.
export function reversed(trace: Trace, m: number, region: number) {
  const law = new Float64Array((last + 1) * 8);
  const mass = new Float64Array(last + 1);
  const original = trace.frame(0);
  const temperature = (t: number) => trace.at(index(t), 'temperature');
  const index = (t: number) => (t < m ? m - 1 - t : t);
  for (const i of nodes) law[i] = original.mass(i);
  let row = law.subarray(0, 8);
  for (let t = 0; t <= last; t++) {
    for (let i = 0; i < 8; i++) if (region & (1 << i)) mass[t] += row[i];
    if (t === last) break;
    const next = law.subarray((t + 1) * 8, (t + 2) * 8);
    trace.apply(index(t), row, next, 'forward');
    row = next;
  }
  return {
    temperature,
    mass,
    at: (t: number, i: number) => law[t * 8 + i],
  };
}

export const order: Setup = () => {
  let previous: Trace | undefined, count: number, other: ReturnType<typeof reversed>;
  return ({ state: s, step: k, trace, set }) => {
    const m = s.reverse ?? 128;
    if (trace !== previous || m !== count) {
      other = reversed(trace, m, s.region);
      previous = trace;
      count = m;
    }
    const forward = trace.at(k.t, 'mass'),
      backward = other.mass[k.t];
    const mass = (i: number) => other.at(k.t, i);
    let tv = 0,
      maxGap = 0;
    for (const i of nodes) {
      const diff = k.mass(i) - mass(i);
      if (diff > 0) maxGap |= 1 << i;
      tv += Math.abs(diff) / 2;
    }
    // Round off floating point noise when the two laws coincide.
    if (tv < 1e-13) {
      tv = 0;
      maxGap = s.region;
    }
    const group = groupName(s.region);
    const gap = signed(Math.abs(forward - backward) < 1e-13 ? 0 : 100 * (forward - backward), 2) + ' pp';
    let upper: Chart, lower: Chart;
    return {
      title: 'Region ' + group,
      map: 'region',
      rings: {
        title: 'The two distributions',
        legend: 'Inner = forward   ·   Outer = reversed   ·   Gold = forward walk',
        inner: k.mass,
        outer: mass,
      },
      maxGap,
      metrics: [
        ['Forward', percent(forward, 2)],
        ['Reversed', percent(backward, 2)],
        ['Difference', gap],
        ['Largest gap', number(tv * 100, 2) + ' pp'],
      ],
      formula: 'Forward ' + percent(forward, 2) + '   ·   Reversed ' + percent(backward, 2),
      evidence:
        'At step ' +
        k.t +
        ' the probability gap for ' +
        group +
        ' is ' +
        gap +
        '. ' +
        (k.t >= m
          ? 'The first ' +
            m +
            ' moves used the same temperatures in opposite orders. Both chains now use the same matrices. '
          : 'The first ' + m + ' moves use the same list of temperatures in opposite orders. ') +
        (tv === 0
          ? 'The distributions coincide.'
          : 'Selecting ' +
            groupName(maxGap) +
            ' gives a largest gap of ' +
            number(tv * 100, 2) +
            ' percentage points.'),
      hint: 'Drag either plot · Max gap selects a region',
      hit: (at) => {
        const d = upper?.inside(at, 3) ? upper : lower?.inside(at, 3) ? lower : undefined;
        if (!d) return;
        const move = (x: number) => set('step', limit(Math.round(d.xAt(x)), 0, last));
        return { cursor: 'ew-resize', tap: () => move(at.x), drag: (p) => move(p.x) };
      },
      draw(frame, b) {
        const { ctx } = frame,
          { small, width, x } = box(b);
        const foot = small ? 22 : 32,
          h = (b.h - foot) * 0.46;
        const max = Math.max(0.05, s.temperature),
          xTicks = [0, 128, 256, 384, 512];
        const graphs: Chart[] = [];
        for (const heat of [true, false]) {
          const high = heat ? max : 1;
          const area = heat ? { ...b, h } : { ...b, y: b.y + h, h: b.h - h - foot };
          const d = chart(frame, area, {
            title: heat ? 'Temperature' : 'Inside ' + group,
            info: heat ? 'Reverse ' + m + ' steps' : gap,
            color: gold,
            x: [0, last],
            y: [-0.05 * high, high * 1.05],
            fixed: true,
            xTicks,
            yTicks: area.h < 119 ? [0, high] : [0, high / 2, high],
            yLabel: (v) => (heat ? number(v, 3) : percent(v, 0)),
          });
          d.rect(0, -0.05 * high, m, high * 1.05, purple + '10');
          d.line(m, 0, m, high, purple, 1.2, true);
          const a = (t: number) => trace.at(t, heat ? 'temperature' : 'mass');
          const r = heat ? other.temperature : (t: number) => other.mass[t];
          // T_t governs the move from t to t + 1. Draw its jumps at the
          // integer boundary, especially where the shared schedule resumes.
          for (const otherWay of [false, true]) {
            const value = otherWay ? r : a;
            d.run(
              heat ? last * 2 + 1 : last + 1,
              (i) => (heat ? [Math.ceil(i / 2), value(i >> 1)] : [i, value(i)]),
              otherWay ? purple : mint,
              otherWay ? 2 : 2.6,
              otherWay,
            );
          }
          d.line(k.t, -0.05 * high, k.t, 1.05 * high, white, 1.25);
          d.marker(k.t, a(k.t), mint, 5);
          d.marker(k.t, r(k.t), purple, 3.5);
          d.end();
          graphs.push(d);
        }
        [upper, lower] = graphs;
        const y = b.y + b.h - foot * 0.55;
        key(ctx, x, y, 'Forward', mint, width * 0.36, small ? 10 : 12);
        key(ctx, x + width * 0.36, y, 'First ' + m + ' reversed', purple, width * 0.64, small ? 10 : 12);
      },
    };
  };
};
