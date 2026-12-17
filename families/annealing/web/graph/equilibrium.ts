import { blue, chart, dim, gold, mint, purple, white } from '../../../../rendering/chart.ts';
import { heading } from '../../../../rendering/panels.ts';
import { box, key, label, rect } from '../draw.ts';
import { number, percent, thermal } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last } from './model.ts';
import { names, nodes } from './world.ts';

export const equilibrium: Setup =
  () =>
  ({ state: s, step: k, trace, graph: g, set }) => {
    const reversible = thermal(s.rule);
    const title = !reversible
      ? 'Gibbs reference'
      : s.proposal === 'raw'
        ? 'Degree-weighted'
        : 'Frozen Gibbs';
    const distance = trace.at(k.t, 'tv');
    const tv = distance < 1e-14 ? 0 : distance;
    const entropy = (p: (i: number) => number) =>
      -nodes.reduce((v, i) => v + (p(i) > 0 ? p(i) * Math.log2(p(i)) : 0), 0);
    let time: ReturnType<typeof chart>;
    const seek = (x: number) => set('step', Math.max(0, Math.min(last, Math.round(time.xAt(x)))));
    return {
      title: 'Current vs frozen',
      map: 'mass',
      metrics: [
        ['TV distance', percent(tv, 2)],
        ['Mean energy', number(trace.at(k.t, 'mean'), 3)],
        ['At a minimum', percent(trace.at(k.t, 'optimum'), 2)],
        ['Entropy now', number(entropy(k.mass), 3) + ' bits'],
      ],
      formula: 'TV = ' + number(tv, 4) + '   ·   H(π) = ' + number(entropy(k.reference), 3) + ' bits',
      evidence:
        'The current law differs from ' +
        title +
        ' by ' +
        percent(tv, 2) +
        ' in total variation. ' +
        (reversible
          ? 'Compare the two bars for each node. The purple bars depend on the current T, the blue bars on the whole history.'
          : 'This acceptance rule does not generally preserve the Gibbs law.'),
      hint: 'Click a node to restart · Drag time',
      hit: (at) =>
        time?.inside(at, 2)
          ? { cursor: 'ew-resize', tap: () => seek(at.x), drag: (p) => seek(p.x) }
          : undefined,
      draw(frame, b) {
        const { ctx } = frame,
          { x, width, small } = box(b);
        heading(ctx, b, 'Mass by node', 'T = ' + number(k.temperature), gold);
        const top = b.y + (small ? 43 : 63),
          start = b.y + b.h * 0.55;
        const base = start - 24;
        const dx = width / 8;
        const high = Math.max(...nodes.map(k.mass), ...nodes.map(k.reference));
        const bar = Math.max(3, Math.min(dx * 0.31, 23)),
          scale = (base - top - 12) / high;
        key(ctx, x, top - 6, 'Current law', blue, width * 0.48);
        key(ctx, x + width * 0.48, top - 6, title, purple, width * 0.52);
        rect(ctx, x, base, width, 1, '#365071', 0);
        for (const i of nodes) {
          const cx = x + (i + 0.5) * dx;
          const actual = k.mass(i),
            target = k.reference(i);
          rect(ctx, cx - bar - 1, base - actual * scale, bar, actual * scale, blue, 1.7);
          rect(ctx, cx + 1, base - target * scale, bar, target * scale, purple, 1.7);
          label(
            ctx,
            names[i],
            cx,
            base + 11,
            g.energy[i] === g.min ? gold : dim,
            small ? 10 : 12,
            'center',
            dx,
          );
          if (b.h > 337)
            label(
              ctx,
              percent(target),
              cx,
              base - Math.max(target, actual) * scale - 8,
              white,
              10,
              'center',
              dx - 1,
            );
        }
        const height = b.y + b.h - start;
        time = chart(
          frame,
          { x: b.x, y: start, w: b.w, h: height },
          {
            title: 'TV distance',
            info: percent(tv, 2),
            x: [0, last],
            y: [-0.02, 1.02],
            fixed: true,
            yTicks: height < 145 ? [0, 1] : [0, 0.5, 1],
            yLabel: (v) => percent(v),
            xTicks: [0, 128, 256, 384, 512],
          },
        );
        time.run(last + 1, (t) => [t, trace.at(t, 'tv')], mint, 2.3);
        time.line(k.t, 0, k.t, 1, gold, 1.5, true);
        time.marker(k.t, tv, gold, 4.5);
        time.end();
      },
    };
  };
