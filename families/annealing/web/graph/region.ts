import { chart, blue, gold, mint, purple } from '../../../../rendering/chart.ts';
import { box, key, timeWindow } from '../draw.ts';
import { percent, thermal } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last, type Channel } from './model.ts';
import { groupName, names } from './world.ts';

export const region: Setup =
  () =>
  ({ state: s, step: k, trace, set }) => {
    const read = (c: Channel) => trace.at(k.t, c);
    const now = read('mass'),
      ever = read('hit'),
      ref = read('reference');
    const benchmark = thermal(s.rule)
      ? s.proposal === 'raw'
        ? 'Degree law'
        : 'Frozen π'
      : 'Gibbs ref.';
    const selected = groupName(s.region);
    let time: ReturnType<typeof chart>;
    const move = (x: number) => set('step', Math.max(0, Math.min(last, Math.round(time.xAt(x)))));
    return {
      title: 'Region ' + selected,
      map: 'region',
      metrics: [
        ['In region', percent(now, 2)],
        ['Ever visited', percent(ever, 2)],
        [benchmark, percent(ref, 2)],
        ['Single walk', names[k.current] + (s.region & (1 << k.current) ? ' · inside' : ' · outside')],
      ],
      formula: 'μₜ(S) = ' + percent(now, 2) + '   ·   Hit by t = ' + percent(ever, 2),
      evidence:
        'For ' +
        selected +
        ', ' +
        percent(ever) +
        ' of runs have visited by step ' +
        k.t +
        '. ' +
        percent(now) +
        ' are there now. Resampling changes the single walk and leaves both probabilities unchanged.',
      hint: 'Click nodes to change the region',
      hit: (at) =>
        time?.inside(at, 2)
          ? { cursor: 'ew-resize', tap: () => move(at.x), drag: (p) => move(p.x) }
          : undefined,
      draw(frame, b) {
        const { from, to, axis } = timeWindow(k.t, last, s.span);
        const { ctx } = frame,
          { small, x, width } = box(b);
        const footer = small ? 23 : 31;
        time = chart(
          frame,
          { ...b, h: b.h - footer },
          {
            title: 'Region ' + selected,
            info: 'T = ' + trace.at(k.t, 'temperature').toFixed(2),
            color: gold,
            ...axis,
            y: [-0.02, 1.02],
            fixed: true,
            yTicks: [0, 0.25, 0.5, 0.75, 1],
            yLabel: (v) => Math.round(v * 100) + '%',
          },
        );
        const series = [
          ['reference', purple, benchmark],
          ['hit', blue, 'Ever visited'],
          ['mass', mint, 'Inside now'],
        ] as const;
        for (const [id, color] of series)
          time.run(
            to - from + 1,
            (j) => [from + j, trace.at(from + j, id)],
            color,
            id === 'mass' ? 2.8 : 2,
            id === 'reference',
          );
        time.line(k.t, -0.02, k.t, 1.02, gold, 1.5, true);
        for (const [id, color] of series) time.marker(k.t, read(id), color, 4);
        time.end();
        series.forEach(([, color, text], i) =>
          key(
            ctx,
            x + (width / 3) * i,
            b.y + b.h - footer * 0.55,
            text,
            color,
            width / 3,
            small ? 10 : 12,
          ),
        );
      },
    };
  };
