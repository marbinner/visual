import { circle, graph, type Vec } from '../../graph.ts';
export const columns = 112,
  rows = 21;
export function ribbon(twist: number, stride: number) {
  const g = graph(rows * columns);
  const point = (x: number, y: number): Vec => {
    const a = (x / columns - 0.25) * circle,
      b = (twist * (a + circle / 4)) / 2;
    const l = 0.86 * (y / rows - 0.5),
      r = 0.98 + l * Math.sin(b);
    return [r * Math.cos(a), r * Math.sin(a), l * Math.cos(b)];
  };
  g.faces = [];
  for (let x = 0; x < columns; x++)
    for (let y = 0; y < rows; y++) {
      const i = x * rows + y;
      g.points[i] = point(x + 0.5, y + 0.5);
      g.faces[i] = [point(x, y), point(x + 1, y), point(x + 1, y + 1), point(x, y + 1)];
      const next = (x + 1) % columns;
      for (const offset of stride && next % stride === 0 ? [-1, 0, 1] : [0]) {
        const j = y + offset;
        if (j >= 0 && j < rows) g.links[i].push(next * rows + (!next && twist ? rows - 1 - j : j));
      }
    }
  g.center = 4;
  g.source = (p, c) =>
    (c % 4) * 28 * rows + Math.max(0, Math.min(rows - 1, Math.round((p - 60) / 2) + 10));
  return g;
}
