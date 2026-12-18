export type Vec = [number, number, number];
export type Graph = {
  points: Vec[];
  links: number[][];
  faces?: Vec[][];
  source: (pitch: number, channel: number) => number;
  center: number;
};
export function graph(n: number): Graph {
  return {
    points: Array(n),
    links: Array.from({ length: n }, () => []),
    source: (p) => p % n,
    center: 0,
  };
}
export const circle = 2 * Math.PI;
export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const unit = ([x, y, z]: Vec): Vec => {
  const m = 1 / Math.hypot(x, y, z);
  return [x * m, y * m, z * m];
};
export function connect(g: Graph, a: number, b: number) {
  if (!g.links[a].includes(b)) {
    g.links[a].push(b);
    g.links[b].push(a);
  }
}
export function wells() {
  const g = graph(12);
  for (let i = 0; i < 12; i++) {
    const a = (i * circle) / 12;
    g.points[i] = [0.77 * Math.cos(a), 0.77 * Math.sin(a), 0.32 * Math.sin(3 * a)];
    connect(g, i, (i + 7) % 12);
  }
  return g;
}
