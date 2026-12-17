import {
  blue,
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
import { box, key, label, rect, timeWindow } from '../draw.ts';
import { percent, signed } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last, type Trace } from './model.ts';
import { groupName, members, nodes } from './world.ts';

function group() {
  const law = new Float64Array((last + 1) * 8);
  return {
    share: new Float64Array(last + 1),
    // A gap in the curve means that this conditioning event has zero mass.
    exit: new Float64Array(last + 1).fill(NaN),
    law,
    at: (t: number, i: number) => law[t * 8 + i],
  };
}

// Split the current population in S by membership one step earlier.
// Weight exit probabilities after normalizing each group separately.
export function histories(trace: Trace, region: number) {
  const entered = group(),
    stayed = group();
  const inside = members(region);
  const outside = Float64Array.from(nodes, (i) => 1 - ((region >> i) & 1));
  const exits = new Float64Array((last + 1) * 8);
  const pooled = { share: new Float64Array(last + 1), exit: new Float64Array(last + 1) };
  let before = trace.frame(0);
  for (let t = 0; t <= last; t++) {
    const now = t ? trace.frame(t) : before;
    const offset = t * 8;
    const leave = exits.subarray(offset, offset + 8);
    trace.apply(t, outside, leave, 'backward');
    // This equals outflow / occupancy. Normalize before multiplying so
    // tiny masses do not vanish or round up in individual outward flows.
    const mass = trace.at(t, 'mass');
    pooled.share[t] = mass;
    let pooledExit = 0;
    if (mass) for (const j of inside) pooledExit += (now.mass(j) / mass) * leave[j];
    pooled.exit[t] = mass ? pooledExit : NaN;
    if (!t) continue;
    for (const i of nodes) {
      const g = outside[i] ? entered : stayed;
      const p = before.mass(i);
      for (const j of inside) g.law[offset + j] += p * before.p(i, j);
    }
    before = now;
    for (const g of [entered, stayed]) {
      let total = 0;
      for (const j of inside) total += g.law[offset + j];
      if (total === 0) continue;
      g.share[t] = total;
      let chance = 0;
      for (const j of inside) {
        g.law[offset + j] /= total;
        chance += g.law[offset + j] * leave[j];
      }
      g.exit[t] = chance;
    }
  }
  // Round up to a readable axis shared by all histories and times.
  let high = 0;
  for (const g of [entered, stayed, pooled]) {
    for (const p of g.exit) if (p > high) high = p;
  }
  const ceiling = high ? ([0.01, 0.05, 0.1, 0.25, 0.5].find((v) => v >= high - 1e-13) ?? 1) : 1;
  return { entered, stayed, pooled, ceiling, exitFrom: (t: number, i: number) => exits[8 * t + i] };
}

const rate = (p: number) => (Number.isFinite(p) ? percent(p, 2) : '—');

export const memory: Setup = () => {
  let previous: Trace | undefined, result: ReturnType<typeof histories>;
  return ({ state: s, step: k, trace, set }) => {
    if (trace !== previous) {
      result = histories(trace, s.region);
      previous = trace;
    }
    const { entered, stayed, pooled, ceiling, exitFrom } = result;
    const selected = groupName(s.region),
      t = k.t;
    const a = entered.exit[t],
      b = stayed.exit[t],
      diff = a - b;
    const same = Math.abs(diff) < 1e-13;
    const gap = Number.isFinite(diff) ? signed(same ? 0 : 100 * diff, 2) + ' pp' : '—';
    const status =
      t === 0
        ? 'No previous step'
        : !trace.at(t, 'mass')
          ? 'No walks inside'
          : !entered.share[t]
            ? 'No new arrivals'
            : !stayed.share[t]
              ? 'All just entered'
              : '';
    const rows = [
      ['Just entered', entered, mint],
      ['Already inside', stayed, purple],
      ['All inside', pooled, blue],
    ] as const;
    const mass = percent(trace.at(t, 'mass'), 2);
    let time: Chart;
    const move = (x: number) => set('step', limit(Math.round(time.xAt(x)), 0, last));
    return {
      title: 'Leave ' + selected + ' next',
      map: 'region',
      rings: {
        title: 'Where each group is',
        inner: (i) => entered.at(t, i),
        outer: (i) => stayed.at(t, i),
        legend: 'Inner = entered   ·   Outer = already inside   ·   Gold = walk',
        caption: (i) => (s.region & (1 << i) ? 'Exit ' + percent(exitFrom(t, i)) : ''),
      },
      metrics: [
        ['Inside now', mass],
        ['If just entered', rate(a)],
        ['If already inside', rate(b)],
        ['All inside', rate(pooled.exit[t])],
        ['Exit gap', gap],
      ],
      formula: status || 'Exit if new ' + rate(a) + '   ·   If already in ' + rate(b),
      evidence:
        'At step ' +
        t +
        ', ' +
        mass +
        ' are in ' +
        selected +
        '. ' +
        (status
          ? status + '. A dash means a group is absent at this step or too rare to represent.'
          : 'Of all walks, ' +
            rate(entered.share[t]) +
            ' just entered and ' +
            rate(stayed.share[t]) +
            ' were already inside. Their chances of leaving on the next move are ' +
            rate(a) +
            ' and ' +
            rate(b) +
            '. Without that history, the prediction is ' +
            rate(pooled.exit[t]) +
            '. ' +
            (same
              ? 'Agreement at one step alone does not prove that the region process is Markov.'
              : 'Knowing the previous side helps predict the next one, even given the current side and time.')),
      hint: 'Select a region · Drag time',
      hit: (at) =>
        time?.inside(at, 3)
          ? { cursor: 'ew-resize', tap: () => move(at.x), drag: (p) => move(p.x) }
          : undefined,
      draw(frame, area) {
        const { from, to, axis } = timeWindow(k.t, last, s.span);
        const { ctx } = frame,
          { x, end, width, small } = box(area);
        const h = Math.min(area.h * 0.46, 188);
        const foot = small ? 20 : 30;
        const top = Math.min(h * 0.28, small ? 28 : 42);
        const size = small ? 10 : 13;
        const y = (r: number) => area.y + top + ((h - top) * (r + 0.5)) / 4;
        heading(ctx, area, 'Inside ' + selected, 't = ' + t + '   ·   ' + mass, gold);
        label(ctx, 'Group', x, y(0), dim, size, 'left', width * 0.32);
        label(ctx, 'Of all walks', x + width * 0.54, y(0), dim, size, 'right', width * 0.24);
        label(ctx, 'Leave next', end, y(0), dim, size, 'right', width * 0.39);
        rows.forEach(([name, g, color], i) => {
          const pos = y(i + 1),
            p = g.exit[t];
          if (i === 2) rect(ctx, x - 4, pos - (h - top) / 8, width + 8, (h - top) / 4, '#172a44', 3);
          key(ctx, x, pos, name, color, width * 0.33, size);
          label(
            ctx,
            t || g === pooled ? rate(g.share[t]) : '—',
            x + width * 0.54,
            pos,
            white,
            size,
            'right',
            width * 0.2,
            false,
            true,
          );
          if (Number.isFinite(p)) {
            rect(ctx, x + width * 0.59, pos - 3, width * 0.19, 6, '#263c57', 2);
            rect(ctx, x + width * 0.59, pos - 3, width * 0.19 * p, 6, color, 2);
          }
          label(ctx, rate(p), end, pos, color, size, 'right', width * 0.21, true, true);
        });
        const chartArea = { ...area, y: area.y + h, h: area.h - h - foot };
        const d = chart(frame, chartArea, {
          title: 'Chance of leaving',
          info: status || 'Gap ' + gap,
          color: gold,
          ...axis,
          y: [-0.05 * ceiling, 1.05 * ceiling],
          fixed: true,

          yTicks: chartArea.h < 118 ? [0, ceiling] : [0, ceiling / 2, ceiling],
          yLabel: (v) => percent(v, 1),
        });
        time = d;
        d.line(t, -0.05 * ceiling, t, 1.05 * ceiling, white, 1.2);
        // Periodic chains may have no members of a group on alternate
        // steps. Isolated data points still need a mark.
        for (const g of [pooled, entered, stayed]) {
          const color = g === pooled ? blue : g === entered ? mint : purple;
          d.run(
            to - from + 1,
            (j) => [from + j, g.exit[from + j]],
            color,
            g === entered ? 2.7 : 2,
            g === stayed,
          );
          ctx.fillStyle = color;
          for (let j = from; j <= to; j++) {
            if (
              Number.isFinite(g.exit[j]) &&
              (j === from || !Number.isFinite(g.exit[j - 1])) &&
              (j === to || !Number.isFinite(g.exit[j + 1]))
            ) {
              if (to - from <= 128) d.marker(j, g.exit[j], color, 2.8);
              else ctx.fillRect(d.px(j) - 0.8, d.py(g.exit[j]) - 1.15, 1.6, 2.3);
            }
          }
          if (Number.isFinite(g.exit[t])) d.marker(t, g.exit[t], color, g === entered ? 5 : 3.5);
        }
        d.end();
        rows.forEach(([name, , color], i) =>
          key(ctx, x + (i * width) / 3, area.y + area.h - foot * 0.55, name, color, width / 3, size),
        );
      },
    };
  };
};
