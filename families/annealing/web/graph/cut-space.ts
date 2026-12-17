import { blue, dim, gold, mint, white } from '../../../../rendering/chart.ts';
import { heading, nearest } from '../../../../rendering/panels.ts';
import type { Point } from '../../../../rendering/projection.ts';
import { box, key, label } from '../draw.ts';
import { network, ring } from '../network.ts';
import { percent, signed } from '../rules.ts';
import type { Setup } from './lab.ts';
import { names, cutEdges, side } from './world.ts';

const total = cutEdges.reduce<number>((s, [, , w]) => s + w, 0);
const values = (x: number) => [0, 1, 2, 3].map((i) => side(x, i));
const bits = (x: number) => names[x] + ' · ' + values(x).slice(1).join('');
export const cutSpace: Setup =
  () =>
  ({ step: k, graph: g, set, trace }) => {
    const i = k.current,
      j = k.candidate,
      vertex = 1 + Math.log2(i ^ j);
    const change = 'Flip ' + (vertex + 1) + '   ·   ' + bits(i) + ' → ' + bits(j);
    let pos: Point[] = [],
      radius = 0;
    return {
      title: 'Cut at ' + bits(i),
      metrics: [
        ['Uncut weight', String(g.energy[i])],
        ['Cut weight', total - g.energy[i] + ' / ' + total],
        ['Candidate', names[j] + ' · ' + g.energy[j]],
        ['Accept', percent(k.chance, 2)],
        ['At an optimum', percent(trace.at(k.t, 'optimum'), 2)],
      ],
      formula: names[i] + ' → ' + names[j] + '   ·   ΔE = ' + signed(k.delta) + '   ·   ' + k.decision,
      evidence:
        'The three bits of ' +
        bits(i) +
        ' give the sides of vertices 2, 3 and 4. Flipping vertex ' +
        (vertex + 1) +
        ' gives ' +
        bits(j) +
        '. Uncut weight changes from ' +
        g.energy[i] +
        ' to ' +
        g.energy[j] +
        '. The chance of moving there is ' +
        percent(k.p(i, j), 2) +
        '.',
      hint: 'Pick a state · Flip a numbered vertex',
      hit: (at) => {
        const v = nearest(pos, at, radius + 5);
        if (v < 1) return;
        return {
          cursor: 'pointer',
          tap: () => {
            set('step', 0);
            set('start', i ^ (1 << (v - 1)));
            set('probe', -1);
          },
        };
      },
      draw(frame, b) {
        const { ctx } = frame,
          { x, width, bottom, small } = box(b);
        const top = b.y + (small ? 46 : 69),
          foot = small ? 60 : 92;
        const available = b.h - foot - (top - b.y);
        heading(ctx, b, 'Weighted graph', 'Cut ' + (total - g.energy[i]) + ' / ' + total, gold);
        key(ctx, x, top - 9, 'Side 0', blue, width / 3);
        key(ctx, x + width / 3, top - 9, 'Side 1', mint, width / 3);
        key(ctx, x + (width * 2) / 3, top - 9, 'Flip ' + (vertex + 1), gold, width / 3);
        radius = Math.max(11, Math.min(25, available * 0.115));
        const ry = available / 2 - radius - 7,
          rx = Math.min(width * 0.36, ry * 1.7);
        pos = ring(4, b.x + b.w / 2, top + available / 2, Math.SQRT2 * rx, Math.SQRT2 * ry);
        network(ctx, pos, radius, values(i), cutEdges, [vertex], true);
        label(
          ctx,
          change,
          b.x + b.w / 2,
          bottom - (small ? 27 : 39),
          white,
          small ? 12 : 15,
          'center',
          width,
          true,
          true,
        );
        label(
          ctx,
          'Mint crosses the cut   ·   Dashed adds energy',
          b.x + b.w / 2,
          bottom,
          dim,
          small ? 10 : 12,
          'center',
          width,
        );
      },
    };
  };
