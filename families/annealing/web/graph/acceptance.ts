import {
  chart,
  blue,
  dim,
  gold,
  mint,
  purple,
  rose,
  white,
  limit,
} from '../../../../rendering/chart.ts';
import { box, label, line } from '../draw.ts';
import { number, percent, rules, ruleIndex, ruleNames, signed } from '../rules.ts';
import type { Setup } from './lab.ts';
import { names } from './world.ts';

const colors = [mint, blue, purple, rose, '#ccd6e5'];
export const acceptance: Setup =
  (model) =>
  ({ state: s, step: k, graph: g, set }) => {
    const i = k.current,
      y = k.candidate;
    const following = s.gap < -15;
    const gap = following ? k.delta : s.gap;
    const ratio = s.proposal === 'hastings' && y !== i ? k.q(y, i) / k.q(i, y) : 1;
    const log = Math.log(ratio);
    const accept = (id: number, d: number) => model.acceptance(id, d, k.temperature, log);
    const active = ruleIndex(s.rule);
    const span = Math.max(6, Math.max(...g.energy) - g.min, s.temperature, Math.ceil(Math.abs(gap)));
    const move = (x: number) => set('gap', limit(Math.round(plot.xAt(x) * 20) / 20, -span, span));
    let plot: ReturnType<typeof chart>;
    return {
      title: 'If ΔE = ' + signed(gap),
      metrics: rules.map((_, id) => [ruleNames[id], percent(accept(id, gap), 2)]),
      formula:
        'ΔE = ' + signed(gap) + '   ·   ' + ruleNames[active] + '   ' + percent(accept(active, gap), 2),
      evidence:
        (following
          ? y === i
            ? 'The sampler proposes itself. The crosshair tests a hypothetical equal-energy move.'
            : names[i] + ' → ' + names[y] + ' changes energy by ' + signed(gap) + '.'
          : 'This is a hypothetical cost change. It leaves the sampled chain intact.') +
        ' Each curve uses T = ' +
        number(k.temperature) +
        ' and proposal multiplier ' +
        number(ratio) +
        '.',
      hint: 'Drag ΔE · Arrow keys adjust it',
      hit: (at) =>
        plot?.inside(at, 3)
          ? { cursor: 'ew-resize', tap: () => move(at.x), drag: (p) => move(p.x) }
          : undefined,
      draw(frame, b) {
        const { ctx } = frame,
          { x, width, small } = box(b);
        const height = Math.min(128, Math.max(68, b.h * 0.3)),
          compact = height < 100;
        plot = chart(
          frame,
          { ...b, h: b.h - height },
          {
            title: 'Acceptance vs ΔE',
            info: 'T = ' + number(k.temperature),
            color: gold,
            x: [-span, span],
            y: [-0.045, 1.045],
            yTicks: b.h < 300 ? [0, 0.5, 1] : [0, 0.25, 0.5, 0.75, 1],
            yLabel: (n) => percent(n),
            fixed: true,
          },
        );
        for (const id of [...colors.keys()].filter((i) => i !== active).concat(active)) {
          const color = colors[id],
            weight = id === active ? 3 : 1.6;
          if (id >= 3 || k.temperature === 0) {
            const cut = id === 3 ? k.temperature : 0;
            const high = accept(id, -span);
            plot.line(-span, high, cut, high, color, weight, id !== active);
            plot.line(cut, 0, span, 0, color, weight, id !== active);
            plot.line(cut, 0, cut, high, color, 1, true);
            // At T=0 a tie can sit strictly between both one-sided limits.
            plot.marker(cut, accept(id, cut), color, id === active ? 4.2 : 3);
          } else {
            // Always sample the bend at r=1, even at very low temperatures.
            const bend = limit(k.temperature * log, -span, span);
            const curve = (d: number) => accept(id, d);
            plot.curve(curve, color, weight, -span, bend, id !== active);
            plot.curve(curve, color, weight, bend, span, id !== active);
          }
        }
        plot.line(gap, -0.045, gap, 1.045, gold, 1.7, true);
        for (const id of colors.keys())
          if (id !== active) plot.marker(gap, accept(id, gap), colors[id], 3.4);
        plot.marker(gap, accept(active, gap), gold, 5);
        plot.end();
        const top = b.y + b.h - height,
          row = (height - 7) / 3;
        const values = rules.map((_, id) => [ruleNames[id], percent(accept(id, gap)), colors[id]]);
        values.push([following ? 'Proposal ΔE' : 'Probe ΔE', signed(gap), gold]);
        values.forEach(([name, value, color], id) => {
          const left = x + (id % 2) * (width * 0.52),
            y = top + row * (Math.floor(id / 2) + 0.5),
            size = compact || small ? 10 : 12;
          if (id < 5) line(ctx, [left, y], [left + 10, y], color, id === active ? 4 : 2);
          label(
            ctx,
            name,
            left + 14,
            y,
            id === active ? white : dim,
            size,
            'left',
            width * 0.29 - 8,
            id === active,
          );
          label(ctx, value, left + width * 0.475, y, color, size, 'right', width * 0.16, true, true);
        });
      },
    };
  };
