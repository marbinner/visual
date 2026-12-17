import {
  blue,
  dim,
  gold,
  mint,
  night,
  purple,
  rose,
  white,
  type Surface,
} from '../../../../rendering/chart.ts';
import { clip, heading, nearest } from '../../../../rendering/panels.ts';
import type { Bounds, Point } from '../../../../rendering/projection.ts';
import { arrow, box, disk, label, line, rect } from '../draw.ts';
import { number, percent } from '../rules.ts';
import type { Context, Detail } from './lab.ts';
import { names, nodes, type World } from './world.ts';

const diamonds: Point[] = [
  [0, 0.5],
  [0.18, 0.03],
  [0.36, 0.5],
  [0.18, 0.97],
  [0.64, 0.5],
  [0.82, 0.03],
  [1, 0.5],
  [0.82, 0.97],
];
const cube: Point[] = [
  [0, 0.34],
  [0.62, 0.34],
  [0, 1],
  [0.62, 1],
  [0.38, 0],
  [1, 0],
  [0.38, 0.66],
  [1, 0.66],
];
function layout(g: World) {
  if (g.network === 'bridge' || g.network === 'bypass') return diamonds;
  if (g.network === 'cube') return cube;
  const hub = g.network === 'star';
  return nodes.map((i): Point => {
    if (hub && i === 0) return [0.5, 0.5];
    const a = (2 * Math.PI * (hub ? i - 1 : i)) / (hub ? 7 : 8) - Math.PI / 2;
    return [0.5 + 0.5 * Math.cos(a), 0.5 + 0.5 * Math.sin(a)];
  });
}
function projection(f: Surface, b: Bounds, c: Context, r: number) {
  const { camera: k } = f;
  const g = c.graph,
    spatial = c.state.view === '3d';
  const max = Math.max(...g.energy, 1),
    sx = b.w / 2 - r - 12,
    sy = b.h / 2 - r - 12;
  // Open nearly face-on so all eight labels are distinct, including on phones.
  const yaw = k.angle + 0.55,
    tilt = 0.36 + 0.78 * k.tilt;
  const ca = Math.cos(yaw),
    sa = Math.sin(yaw);
  const sin = Math.sin(tilt),
    cos = Math.cos(tilt);
  const map = (x: number, y: number, z: number): Point => {
    let u = x - 0.5,
      v = y - 0.5;
    if (spatial) {
      const depth = (sa * u + ca * v) * 0.76;
      u = (ca * u - sa * v) * 0.85;
      v = sin * depth - cos * (z / max - 0.5) * 0.54;
    }
    return [
      b.x + b.w * (0.5 + k.dx) + u * 2 * sx * k.zoom,
      b.y + b.h * (0.5 + k.dy) + v * 2 * sy * k.zoom,
    ];
  };
  const points: Point[] = [],
    base: Point[] = [];
  for (const [i, [x, y]] of layout(g).entries()) {
    points.push(map(x, y, g.energy[i]));
    base.push(map(x, y, 0));
  }
  return { points, base };
}
function ends(p: Point, q: Point, offset: number, distance = 0) {
  const dx = q[0] - p[0],
    dy = q[1] - p[1],
    len = Math.max(1, Math.hypot(dx, dy));
  const a: Point = [
    p[0] + (dx * offset - dy * distance) / len,
    p[1] + (dy * offset + dx * distance) / len,
  ];
  const b: Point = [
    q[0] - (dx * offset + dy * distance) / len,
    q[1] - (dy * offset - dx * distance) / len,
  ];
  return { a, b, len };
}
function history({ ctx }: Surface, b: Bounds, { trace, step: k }: Context) {
  const { x, width } = box(b);
  const y = b.y + b.h - 23;
  const amount = Math.min(15, Math.max(5, Math.floor((width - 54) / 30)));
  const start = Math.max(k.t - amount + 1, 0);
  label(ctx, 'Path', x, y, dim, 11, 'left');
  for (let t = start; t <= k.t; t++) {
    const i = trace.at(t, 'current'),
      xp = x + 51 + 30 * (t - start);
    const holds = t > 0 && trace.at(t - 1, 'current') === i;
    rect(ctx, xp - 12, y - 12, 24, 24, t === k.t ? gold : holds ? '#182941' : '#254358');
    label(ctx, names[i], xp, y, t === k.t ? night : holds ? dim : white, 12, 'center', 21, true);
  }
}
export function stateGraph(frame: Surface, b: Bounds, c: Context, d: Detail) {
  const { ctx } = frame,
    { graph: g, step: k, state: s } = c;
  const source = d.active ?? k.current,
    chosen = d.edge ?? k.candidate;
  const region = d.map === 'region' || d.map === 'flow';
  const spatial = s.view === '3d',
    mass = region || d.map === 'mass';
  const { small, x, width } = box(b);
  const probability = d.rings?.inner ?? k.mass;
  const outer = d.rings?.outer;
  const title = spatial
    ? 'Energy heights'
    : (d.rings?.title ?? (mass ? 'State probabilities' : 'State graph'));
  const info = mass
    ? 't = ' + s.step + '   ·   T = ' + number(k.temperature)
    : names[source] + '   ·   E = ' + g.energy[source];
  heading(ctx, b, title, info, gold);
  const top = small ? 29 : 42;
  const tall = b.h > 306;
  const foot = tall && !mass && !d.path ? 50 : 30;
  const area = { x: b.x, y: b.y + top, w: b.w, h: b.h - top - foot };
  const radius = Math.max(
    11,
    Math.min(30, Math.floor(Math.min(area.w / 17, area.h / 8) * (spatial ? 0.8 : 1))),
  );
  // Reserve space for a full probability halo even at a boundary node.
  const inset = mass && !outer && !spatial ? Math.max(0, radius * 0.53 - 5) : 0;
  const { points, base } = projection(frame, area, c, radius + inset);
  ctx.save();
  clip(ctx, area);
  ctx.lineCap = 'round';
  if (spatial) {
    for (const [i, j] of g.edges) line(ctx, base[i], base[j], '#26394f', 1.2);
    for (const i of nodes) {
      line(ctx, base[i], points[i], '#415877', 1);
      disk(ctx, base[i], 3, '#49617e', dim, 0);
    }
  }
  for (const [i, j] of g.edges) {
    const crossing = region && !!(s.region & (1 << i)) !== !!(s.region & (1 << j));
    const connected = region && !!(s.region & (1 << i)) && !!(s.region & (1 << j));
    if (crossing) ctx.setLineDash([4, 6]);
    line(
      ctx,
      points[i],
      points[j],
      connected ? '#387b78' : crossing ? '#997594' : '#405678',
      connected ? 3 : 2,
    );
    ctx.setLineDash([]);
  }
  if (d.path) {
    for (let i = 1; i < d.path.length; i++) {
      const { a, b } = ends(points[d.path[i - 1]], points[d.path[i]], radius + 3);
      arrow(ctx, a, b, gold, 3);
    }
  } else if (d.map === 'flow') {
    for (const [i, j] of g.edges) {
      if (!!(s.region & (1 << i)) === !!(s.region & (1 << j))) continue;
      for (const [u, v] of [
        [i, j],
        [j, i],
      ]) {
        const { a, b, len } = ends(points[u], points[v], radius + 4, 4);
        const w = k.mass(u) * k.p(u, v);
        if (len > 2 * radius + 18 && w > 0)
          arrow(ctx, a, b, s.region & (1 << v) ? mint : rose, Math.min(7, 1 + 18 * Math.sqrt(w)), 7);
      }
    }
  } else if (!mass) {
    for (const j of g.adjacent[source]) {
      const p = k.p(source, j);
      const { a, b, len } = ends(points[source], points[j], radius + 4);
      const color = j === chosen ? gold : p > 0 ? mint : '#9b819a';
      if (len < 2 * radius + 12) continue;
      if (!p) ctx.setLineDash([3, 4]);
      arrow(ctx, a, b, color, 1.6 + 4 * p, radius > 18 ? 9 : 6);
      ctx.setLineDash([]);
      if (!spatial && len > 2 * radius + 55 && g.network !== 'custom' && g.network !== 'cube') {
        const cx = (a[0] + b[0]) / 2,
          cy = (a[1] + b[1]) / 2;
        rect(ctx, cx - 23, cy - 10, 46, 20, '#132c40');
        label(ctx, percent(p), cx, cy, color, 11, 'center', 43, true);
      }
    }
  }
  for (const i of nodes) {
    const p = points[i],
      active = i === source,
      selected = !!(s.region & (1 << i));
    const chance = probability(i),
      adjacent = g.adjacent[source].includes(i);
    const color = mass
      ? region && selected
        ? mint
        : blue
      : active
        ? gold
        : d.path?.includes(i)
          ? gold
          : i === chosen
            ? gold
            : adjacent
              ? mint
              : '#6681a0';
    const fill = mass
      ? region && selected
        ? '#183e47'
        : '#182d48'
      : active
        ? gold
        : g.energy[i] === g.min
          ? '#35345a'
          : adjacent
            ? '#163849'
            : '#1a2e49';
    if (mass && chance > 0 && !outer)
      disk(ctx, p, radius + 5 + Math.sqrt(chance) * radius * 0.53, color + '2a', color + '4a', 1);
    disk(ctx, p, radius, fill, color, active || (region && selected) ? 2.4 : 1.5);
    if (mass) {
      function ring(prob: number, offset: number, stroke: string) {
        if (prob <= 0) return;
        ctx.beginPath();
        ctx.arc(...p, radius + offset, -Math.PI / 2, 2 * Math.PI * prob - Math.PI / 2);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
      ring(chance, 4, outer ? mint : color);
      if (outer) ring(outer(i), 9, purple);
    } else if (active) disk(ctx, p, radius + 5, '', gold + '80', 1.5);
    if (mass && i === k.current)
      disk(ctx, [p[0] + radius * 0.7, p[1] - radius * 0.7], Math.max(4, radius * 0.22), gold, night, 2);
    const lite = !mass && active;
    const text = lite ? night : white;
    const size = Math.max(10, Math.min(15, radius * 0.72));
    if (radius <= 15)
      label(ctx, names[i] + g.energy[i], p[0], p[1], text, 10, 'center', radius * 1.7, true);
    else {
      label(ctx, names[i], p[0], p[1] - size * 0.53, text, size, 'center', radius * 1.6, true);
      label(
        ctx,
        String(g.energy[i]),
        p[0],
        p[1] + size * 0.62,
        lite ? '#553c1d' : g.energy[i] === g.min ? purple : '#c6dbf2',
        size * 0.92,
        'center',
        radius * 1.7,
        false,
        true,
      );
    }
  }
  if (mass && !spatial && (!outer || d.rings?.caption) && radius > 13) {
    // Lay the short captions out after all nodes. A small star can put a
    // leaf caption directly over its hub if every label goes below.
    const used: Point[] = [];
    const extent = radius + (outer ? 10 : 5);
    const room = ([x, y]: Point) =>
      x >= area.x + 22 &&
      x <= area.x + area.w - 22 &&
      y >= area.y + 8 &&
      y <= area.y + area.h - 8 &&
      used.every(([a, b]) => Math.abs(a - x) >= 45 || Math.abs(b - y) >= 17) &&
      points.every(
        ([a, b]) =>
          Math.hypot(Math.max(0, Math.abs(x - a) - 22), Math.max(0, Math.abs(y - b) - 8)) >= extent,
      );
    for (const i of nodes) {
      const caption = d.rings?.caption?.(i) ?? percent(probability(i));
      if (!caption) continue;
      const [x, y] = points[i];
      const candidates: Point[] = [
        [x, y + extent + 9],
        [x, y - extent - 9],
        [x - extent - 24, y],
        [x + extent + 24, y],
        [x + extent + 24, y - extent],
        [x - extent - 24, y - extent],
        [x + extent + 24, y + extent],
        [x - extent - 24, y + extent],
      ];
      const p = candidates.find(room);
      if (!p) continue;
      used.push(p);
      rect(ctx, p[0] - 22, p[1] - 8, 44, 16, night);
      label(ctx, caption, p[0], p[1], region && s.region & (1 << i) ? mint : blue, 10, 'center', 42);
    }
  }
  ctx.restore();
  if (foot === 50) history(frame, b, c);
  else {
    const legend =
      d.rings?.legend ??
      (d.map === 'flow'
        ? 'Boundary flow   ·   Mint in   ·   Pink out'
        : d.path
          ? 'Gold path · numbers are energies'
          : region
            ? 'Mint = region   ·   Ring = probability   ·   Gold = walk'
            : mass
              ? 'Ring = probability   ·   Gold = walk'
              : 'Gold = current or proposed   ·   Number = energy');
    label(ctx, legend, x + width * 0.5, b.y + b.h - 14, dim, small ? 10 : 12, 'center', width);
  }
  return (p: { x: number; y: number }) => nearest(points, p, radius + 6);
}
