import { chart, dim, gold, mint, rose, white } from '../../../../rendering/chart.ts';
import { box, key, label, rect, timeWindow } from '../draw.ts';
import { percent, signed } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last } from './model.ts';
import { groupName } from './world.ts';

export const flow: Setup =
  () =>
  ({ state: s, step: k, graph: g, trace, set }) => {
    const into = trace.at(k.t, 'inflow'),
      out = trace.at(k.t, 'outflow');
    const value = trace.at(k.t, 'mass');
    // A subtraction can erase a tiny incoming flow if nearly everyone
    // leaves. Read the propagated mass directly where available.
    const next = k.t < last ? trace.at(k.t + 1, 'mass') : Math.max(0, value - out) + into;
    const boundary = g.edges.filter(([i, j]) => !!(s.region & (1 << i)) !== !!(s.region & (1 << j)));
    let high = 0;
    for (let t = 0; t <= last; t++) high = Math.max(high, trace.at(t, 'inflow'), trace.at(t, 'outflow'));
    const scale = high ? Math.min(1, Math.sqrt(high) * 1.08) : 1;
    let time: ReturnType<typeof chart>;
    const seek = (x: number) => set('step', Math.max(0, Math.min(last, Math.round(time.xAt(x)))));
    return {
      title: 'Across the boundary',
      map: 'flow',
      metrics: [
        ['Crossing edges', String(boundary.length)],
        ['Entering', percent(into, 3)],
        ['Leaving', percent(out, 3)],
        ['Next occupancy', percent(next, 2)],
      ],
      formula:
        'Δμ(S) ≈ ' +
        percent(into, 3) +
        ' − ' +
        percent(out, 3) +
        ' ≈ ' +
        signed(100 * (into - out), 3) +
        ' pp',
      evidence: boundary.length
        ? 'Mass in ' +
          groupName(s.region) +
          ' changes from ' +
          percent(value, 3) +
          ' to ' +
          percent(next, 3) +
          ' in one step. Edge width encodes traffic in that direction.'
        : 'No edge crosses this boundary. The probability of the region cannot change.',
      hint: 'Click a node to move the boundary',
      hit: (at) =>
        time?.inside(at, 2)
          ? { cursor: 'ew-resize', tap: () => seek(at.x), drag: (p) => seek(p.x) }
          : undefined,
      draw(frame, b) {
        const { from, to, axis } = timeWindow(k.t, last, s.span);
        const { ctx } = frame,
          { x, width, small, end, bottom } = box(b);
        const reserve = small ? 64 : 92;
        time = chart(
          frame,
          { ...b, h: b.h - reserve },
          {
            title: 'Boundary flow',
            info: '√ scale',
            color: dim,
            ...axis,
            y: [0, scale],
            fixed: true,
            yTicks: [0, scale * 0.25, scale * 0.5, scale * 0.75, scale],
            yLabel: (v) => percent(v * v, 2),
          },
        );
        for (const [id, color] of [
          ['inflow', mint],
          ['outflow', rose],
        ] as const) {
          time.run(
            to - from + 1,
            (j) => [from + j, Math.sqrt(trace.at(from + j, id))],
            color,
            2.1,
            id === 'outflow',
          );
          time.marker(k.t, Math.sqrt(trace.at(k.t, id)), color, 4.5);
        }
        time.line(k.t, 0, k.t, scale, gold, 1.3, true);
        time.end();
        const y = b.y + b.h - reserve + (small ? 10 : 14);
        key(ctx, x, y, 'In ' + percent(into, 2), mint, width / 2);
        key(ctx, x + width * 0.5, y, 'Out ' + percent(out, 2), rose, width / 2);
        rect(ctx, x, bottom - 6, width, 6, '#30435f', 3);
        rect(ctx, x, bottom - 6, width * Math.max(0, next), 6, mint, 3);
        rect(ctx, x + width * value - 1, bottom - 9, 2, 12, gold, 1);
        label(
          ctx,
          'Now  ' + percent(value, 2),
          x,
          bottom - 21,
          gold,
          small ? 11 : 13,
          'left',
          width * 0.47,
        );
        label(
          ctx,
          'Next  ' + percent(next, 2),
          end,
          bottom - 21,
          white,
          small ? 11 : 13,
          'right',
          width * 0.47,
        );
      },
    };
  };
