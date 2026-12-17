import type { Puzzle } from './board.ts';
import { choice, draw, selected } from './networks.ts';
export const maxcut: Puzzle = {
  kind: 'maxcut',
  title: 'Max-Cut',
  metric: 'Uncut',
  size: 'Vertices',
  count: 14,
  sizes: [4, 6, 8, 10, 12, 14, 16],
  neighborhoods: ['Flip one', 'One or two'],
  temp: 6,
  limit: 20,
  move: (r, k) => {
    const flipped = selected(k);
    let across = 0,
      same = 0;
    for (const [i, j, w] of r.edges) {
      if (flipped.includes(i) === flipped.includes(j)) continue;
      if (k.current[i] === k.current[j]) same += w;
      else across += w;
    }
    return 'Flip ' + choice(k) + '   ·   ' + across + ' − ' + same;
  },
  caption: (r, k) =>
    'Cut ' + (r.total - k.value) + ' / ' + r.total + '   ·   Mint = cut   ·   Dashed = uncut',
  extra: (r, k) => ['Cut weight', String(r.total - k.value) + ' / ' + r.total],
  draw,
};
