import { chart, dim, gold, mint, rose } from '../../../../rendering/chart.ts';
import { box, label } from '../draw.ts';
import { number, percent, ruleIndex, ruleNames } from '../rules.ts';
import type { Setup } from './lab.ts';
import { names, nodes, type World } from './world.ts';

// Sweep energy levels from low to high. The first level where a
// breadth-first path exists minimizes its highest energy, then its length.
export function lowPass(g: World, start: number, region: number) {
  for (const ceiling of [...new Set(g.energy)].sort((a, b) => a - b)) {
    if (ceiling < g.energy[start]) continue;
    const parent = nodes.map(() => -1);
    parent[start] = start;
    const queue = [start];
    for (const v of queue) {
      if (region & (1 << v)) {
        const path = [v];
        for (let i = v; i !== start; i = parent[i]) path.push(parent[i]);
        return { path: path.reverse(), ceiling, rise: ceiling - g.energy[start] };
      }
      for (const j of g.adjacent[v]) {
        if (parent[j] === -1 && g.energy[j] <= ceiling) {
          queue.push(j);
          parent[j] = v;
        }
      }
    }
  }
  return;
}
export const barriers: Setup =
  (model) =>
  ({ state: s, graph: g, step: k, trace }) => {
    const pass = lowPass(g, s.start, s.region);
    const message = s.region ? 'No connecting path' : 'Select a target';
    const { path = [], ceiling = 0, rise = 0 } = pass ?? {};
    const route = path.map((i) => names[i]).join(' → ');
    const reached = trace.at(k.t, 'hit');
    // Contrast the probability of one hypothetical proposal with the
    // first-hit probability over every allowed route, including detours.
    const rule = ruleIndex(s.rule);
    const factor = model.acceptance(rule, rise, k.temperature, 0);
    return {
      title: 'Lowest barrier',
      map: 'region',
      path,
      metrics: [
        ['Start', names[s.start] + ' · ' + g.energy[s.start]],
        ['Peak energy', pass ? number(ceiling) : '—'],
        ['Rise', pass ? number(rise) : '—'],
        ['One climb · equal q', pass ? percent(factor, 2) : '—'],
        ['Hit by t', percent(reached, 2)],
      ],
      formula: pass
        ? 'B = ' +
          ceiling +
          ' − ' +
          g.energy[s.start] +
          ' = ' +
          rise +
          '   ·   Hit by t = ' +
          percent(reached, 2)
        : message,
      evidence: pass
        ? route +
          ' reaches the selected set without going above ' +
          ceiling +
          '. For a single proposed rise of ' +
          rise +
          ' with equal proposal probabilities in each direction, ' +
          ruleNames[rule] +
          ' accepts with probability ' +
          percent(factor, 2) +
          ' at the current temperature. A route can require several moves.'
        : message + '. Change the selected nodes or add an edge in Edit graph.',
      hint: 'Select target nodes · Edit the graph',
      draw(frame, b) {
        const { ctx } = frame,
          { small, x, width, bottom } = box(b);
        if (!pass) {
          label(ctx, message, x + width / 2, b.y + b.h / 2 - 11, rose, 16, 'center', width, true);
          label(
            ctx,
            'Click a target or add an edge with Edit graph.',
            x + width / 2,
            b.y + b.h / 2 + 17,
            dim,
            12,
            'center',
            width,
          );
          return;
        }
        const high = Math.max(2, Math.max(...g.energy));
        const d = chart(
          frame,
          { ...b, h: b.h - (small ? 29 : 41) },
          {
            title: 'Energy along a path',
            info: 'Rise ' + rise,
            x: [-0.35, path.length - 0.65],
            y: [-0.45, high + 0.8],
            fixed: true,
            xTicks: path.map((_, i) => i),
            xLabel: (i) => names[path[i]],
          },
        );
        d.line(-0.35, g.energy[s.start], path.length - 0.65, g.energy[s.start], mint, 1.6, true);
        d.line(-0.35, ceiling, path.length - 0.65, ceiling, rose, 1.6, true);
        d.run(path.length, (i) => [i, g.energy[path[i]]], gold, 2.5);
        path.forEach((v, i) => {
          d.marker(i, g.energy[v], g.energy[v] === ceiling ? rose : gold, 5.5);
          if (b.h > 300) d.label(i, g.energy[v], String(g.energy[v]), gold, 'center', -16);
        });
        d.end();
        label(
          ctx,
          route + '   ·   Best possible peak ' + ceiling,
          x + width / 2,
          bottom,
          dim,
          small ? 11 : 13,
          'center',
          width,
        );
      },
    };
  };
