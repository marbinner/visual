import {
  chart,
  blue,
  gold,
  mint,
  purple,
  rose,
  white,
  type Chart,
  type Surface,
} from '../../../../rendering/chart.ts';
import type { Bounds } from '../../../../rendering/projection.ts';
import { box, key } from '../draw.ts';
import { number, percent, scheduleNames, schedules as clocks, scheduleIndex } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last, scores, projection } from './model.ts';
import { groupName } from './world.ts';

const colors = [blue, mint, rose, purple, gold, '#c2d7ed'];
export const schedules: Setup = (model) => {
  // Keep a single exact trajectory per clock. Scrubbing and changing the
  // objective only look up values in the six arrays.
  const runs = clocks.map((_, i) => projection(model, i));
  return ({ state: s, set, graph: g, trace }) => {
    const traces = runs.map((run, i) => (clocks[i] === s.schedule ? trace : run(s, g)));
    const metric = s.score as keyof typeof scores;
    const selected = scheduleIndex(s.schedule),
      active = traces[selected];
    const style = metric === 'mean' ? (v: number) => number(v) : (v: number) => percent(v);
    const value = (i: number) => style(traces[i].at(s.step, metric));
    const aim = scores[metric];
    const region = metric === 'mass' || metric === 'hit';
    let left: Chart | undefined, right: Chart | undefined;
    const draw = (frame: Surface, b: Bounds, temperature: boolean) => {
      const { ctx } = frame,
        { x, width, small } = box(b);
      const max = temperature
        ? Math.max(0.05, s.temperature)
        : metric === 'mean'
          ? Math.max(1, ...g.energy)
          : 1;
      const channel = temperature ? 'temperature' : metric;
      const yLabel =
        temperature || metric === 'mean' ? (v: number) => number(v) : (v: number) => percent(v, 0);
      const title = temperature ? 'Temperature' : aim + (region ? ' · ' + groupName(s.region) : '');
      const footer = small ? 45 : 58;
      const d = chart(
        frame,
        { ...b, h: b.h - footer },
        {
          title,
          info: temperature ? scheduleNames[selected] : value(selected),
          color: colors[selected],
          x: [0, last],
          y: [-0.02 * max, max * 1.04],
          fixed: true,
          yTicks: [0, 0.25 * max, 0.5 * max, 0.75 * max, max],
          yLabel,
          xTicks: [0, 128, 256, 384, 512],
        },
      );
      const order = [...colors.keys()].filter((i) => i !== selected).concat(selected);
      for (const i of order) {
        ctx.globalAlpha = i === selected ? 1 : 0.75;
        d.run(
          last + 1,
          (t) => [t, traces[i].at(t, channel)],
          colors[i],
          i === selected ? 3 : 1.65,
          i === 5,
        );
      }
      ctx.globalAlpha = 1;
      d.line(s.step, 0, s.step, max, white, 1.1, true);
      for (const i of order)
        d.marker(s.step, traces[i].at(s.step, channel), colors[i], i === selected ? 5.2 : 3);
      d.end();
      colors.forEach((color, i) => {
        const title = temperature ? scheduleNames[i] : value(i);
        const pos = x + (width / 3) * (i % 3),
          y = b.y + b.h - footer + (i < 3 ? 0.23 : 0.66) * footer;
        if (i === selected) {
          ctx.fillStyle = '#254058';
          ctx.fillRect(pos - 4, y - 9, width / 3 - 3, 18);
        }
        key(ctx, pos, y, title, color, width / 3, small ? 10 : 12);
      });
      return d;
    };
    return {
      title: aim + ' at step ' + s.step,
      metrics: clocks.map((_, i) => [scheduleNames[i], value(i)]),
      formula:
        scheduleNames[selected] +
        '   ·   T = ' +
        number(active.at(s.step, 'temperature'), 3) +
        '   ·   ' +
        value(selected),
      evidence:
        'At step ' +
        s.step +
        ' for ' +
        aim.toLowerCase() +
        ', ' +
        scheduleNames.map((n, i) => n + ' ' + value(i)).join(', ') +
        '. Each schedule starts at the same node and uses the same acceptance rule.',
      map: region ? 'region' : 'mass',
      hint: 'Drag time · Change the objective',
      hit: (at) => {
        const d = left?.inside(at, 3) ? left : right?.inside(at, 3) ? right : undefined;
        if (!d) return;
        const move = (x: number) => set('step', Math.max(0, Math.min(last, Math.round(d.xAt(x)))));
        return { cursor: 'ew-resize', tap: () => move(at.x), drag: (p) => move(p.x) };
      },
      alternate:
        s.view === '2d'
          ? (frame, b) => {
              left = draw(frame, b, true);
            }
          : undefined,
      draw(frame, b) {
        right = draw(frame, b, false);
      },
    };
  };
};
