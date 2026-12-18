import { graph, connect, circle } from '../../graph.ts';
export const side = 23,
  plane = side * side,
  mid = 11;
export function crystal(wrap: number) {
  const g = graph(plane * side);
  g.center = (g.points.length - 1) / 2;
  for (let i = 0; i < g.points.length; i++) {
    const x = i % side,
      y = Math.floor(i / side) % side,
      z = Math.floor(i / plane);
    g.points[i] = [x - mid, y - mid, z - mid];
    for (let j = 0, d = 1; j < 3; j++, d *= side) {
      if (g.points[i][j] < mid) connect(g, i, i + d);
      else if (wrap) connect(g, i, i - 2 * mid * d);
    }
  }
  g.source = (p) => {
    const a = ((p % 12) * circle) / 12;
    return (
      g.center +
      Math.round(5 * Math.cos(a)) +
      side * Math.round(5 * Math.sin(a)) +
      plane * Math.max(-9, Math.min(9, Math.round((p - 60) / 4)))
    );
  };
  return g;
}
