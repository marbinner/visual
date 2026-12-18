import { graph, connect, unit, dot, type Vec } from '../../graph.ts';

// Subdivide an icosahedron. A single midpoint belongs to both triangles
// sharing an edge. The 12 original vertices keep degree five.
export function sphere(gates: number) {
  const points: Vec[] = [],
    r = (1 + Math.sqrt(5)) / 2;
  for (const x of [-1, 1])
    for (const y of [-r, r]) points.push(unit([0, x, y]), unit([x, y, 0]), unit([y, 0, x]));
  let faces: Vec[] = [];
  for (let a = 0; a < 12; a++)
    for (let b = 0; b < a; b++)
      for (let c = 0; c < b; c++)
        if (
          dot(points[a], points[b]) > 0 &&
          dot(points[b], points[c]) > 0 &&
          dot(points[a], points[c]) > 0
        )
          faces.push([a, b, c]);
  for (let j = 0; j < 4; j++) {
    const cache = new Map<number, number>();
    function split(i: number, j: number) {
      const k = Math.min(i, j) * 4096 + Math.max(i, j),
        v = cache.get(k);
      if (v !== undefined) return v;
      const a = points[i],
        b = points[j];
      const p = points.push(unit([a[0] + b[0], a[1] + b[1], a[2] + b[2]])) - 1;
      cache.set(k, p);
      return p;
    }
    faces = faces.flatMap(([a, b, c]): Vec[] => {
      const x = split(a, b),
        y = split(b, c),
        z = split(c, a);
      return [
        [a, x, z],
        [x, b, y],
        [y, c, z],
        [x, y, z],
      ];
    });
  }
  const g = graph(points.length);
  g.points = points;
  g.faces = points.map(() => []);
  for (const [i, j, k] of faces) {
    connect(g, i, j);
    connect(g, j, k);
    connect(g, k, i);
    const a = points[i],
      b = points[j],
      c = points[k];
    const center = unit([a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]]);
    for (const v of [i, j, k]) g.faces[v].push(center);
  }
  points.forEach(([x, y, z], i) => {
    const u: Vec = y || x ? unit([y, -x, 0]) : [1, 0, 0];
    const v: Vec = [-u[1] * z, u[0] * z, x * u[1] - y * u[0]];
    const angle = (q: Vec) => Math.atan2(dot(q, v), dot(q, u));
    g.faces![i].sort((a, b) => angle(a) - angle(b));
  });
  if (gates)
    for (let i = 0; i < 12; i++)
      connect(
        g,
        i,
        points.findIndex((q) => dot(points[i], q) < -0.99999),
      );
  g.source = (p) => p % 12;
  g.center = 3; // a pentagon
  return g;
}
export function flatten([x, y, z]: Vec, sign: number): Vec {
  // Azimuthal equal-area hemispheres. Keep the back chart mirrored
  // horizontally so the two inner rims meet along the same meridian.
  const m = 1 / Math.sqrt(1 + Math.max(-0.15, y * sign));
  return [1.055 * sign + sign * x * m, z * m, 0];
}
