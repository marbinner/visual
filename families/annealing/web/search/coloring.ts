import type { Puzzle } from './board.ts';
import { choice, draw } from './networks.ts';
const colors = ['Blue', 'Mint', 'Violet'];
export const coloring: Puzzle = {
  kind: 'coloring',
  title: '3-coloring',
  metric: 'Conflicts',
  size: 'Vertices',
  count: 15,
  sizes: [6, 9, 12, 15, 18],
  neighborhoods: ['Recolor one', 'One or two'],
  temp: 1.5,
  limit: 8,
  move: (_, k) =>
    k.i === k.j ? 'Vertex ' + choice(k) + ' → ' + colors[k.proposed[k.i]] : 'Recolor ' + choice(k),
  caption: (_, k) =>
    k.value === 0
      ? 'All adjacent vertices have different colors'
      : k.preview
        ? 'Dashed = conflict   ·   Gold = recolor'
        : 'Dashed edges join vertices of the same color',
  extra: (r, k) => ['Valid edges', String(r.edges.length - k.value) + ' / ' + r.edges.length],
  draw,
};
