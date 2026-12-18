import { circle, connect, graph, type Vec } from '../../graph.ts';

// Regular {7,3} tiling in the Poincaré disk. Build in each tile's own
// coordinates, then carry it to c with z -> (z+c)/(1+conj(c)z).
function translate(x: number, y: number, a: number, b: number): Vec {
  const u = 1 + x * a + y * b,
    v = x * b - y * a,
    d = u * u + v * v;
  return [((x + a) * u + (y + b) * v) / d, ((y + b) * u - (x + a) * v) / d, 0];
}
const p = Math.PI / 7,
  q = Math.PI / 3;
const apothem = Math.acosh(Math.cos(q) / Math.sin(p));
const jump = Math.tanh(apothem),
  centerToCorner = Math.tanh(0.5 * Math.acosh(1 / (Math.tan(p) * Math.tan(q))));
const rim = Math.tanh(0.5 * apothem);
export function disk(depth: number) {
  const g = graph(0);
  g.faces = [];
  const angles: number[] = [],
    ids = new Map<string, number>();
  function add(x: number, y: number, shell: number, angle: number) {
    const key = Math.round(x * 1e7) + ',' + Math.round(y * 1e7);
    const old = ids.get(key);
    if (old !== undefined) return old;
    const i = g.points.length;
    ids.set(key, i);
    g.points.push([x, y, shell]);
    g.links.push([]);
    angles.push(angle);
    return i;
  }
  add(0, 0, 0, 0);
  for (let i = 0; i < g.points.length; i++) {
    const [x, y, shell] = g.points[i];
    const verts: Vec[] = [];
    for (let k = 0; k < 7; k++) {
      const a = angles[i] + (circle * k) / 7,
        c = Math.cos(a),
        s = Math.sin(a);
      const [u, v] = translate(x, y, jump * c, jump * s);
      const [bx, by] = translate(-u, -v, x, y);
      if (shell < depth) connect(g, i, add(u, v, shell + 1, Math.atan2(by, bx)));
      else {
        const j = ids.get(Math.round(u * 1e7) + ',' + Math.round(v * 1e7));
        if (j !== undefined) connect(g, i, j);
      }
      verts.push(
        translate(x, y, centerToCorner * Math.cos(a - p), centerToCorner * Math.sin(a - p)),
        translate(x, y, rim * c, rim * s),
      );
    }
    g.faces.push(verts);
  }
  g.source = (p) => 1 + (p % 7);
  return g;
}
