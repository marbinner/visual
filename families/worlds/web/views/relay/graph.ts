import { circle, graph, connect } from '../../graph.ts';
export const cluster = 37;
export function relays() {
  const g = graph(7 * cluster);
  for (let k = 0; k < 7; k++) {
    const a = (circle * (k - 1)) / 6,
      start = k * cluster;
    let i = start;
    for (let r = 0; r <= 3; r++)
      for (let y = -r; y <= r; y++)
        for (let x = -r; x <= r; x++) {
          if (Math.max(Math.abs(x), Math.abs(y), Math.abs(x + y)) !== r) continue;
          g.points[i] = [
            (k ? Math.cos(a) : 0) + (x + y * 0.5) * 0.116,
            (k ? Math.sin(a) : 0) + y * 0.116 * Math.sqrt(0.75),
            r,
          ];
          for (let j = start; j < i; j++) {
            const [u, v] = g.points[j];
            if (Math.hypot(u - g.points[i][0], v - g.points[i][1]) < 0.12) connect(g, i, j);
          }
          i++;
        }
  }
  g.source = (pitch, channel) => ((pitch + channel) % 7) * cluster;
  return g;
}
