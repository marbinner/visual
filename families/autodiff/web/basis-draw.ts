import type { Basis } from './basis.ts';
import {
  blue,
  purple,
  edge,
  gold,
  mint,
  white,
  night,
  rose,
  rect,
  mid,
  limit,
  tint,
  tile,
  small,
  type Board,
  type Bounds,
  type Point,
} from './draw.ts';

const digits = (a: number) => small(a, 3);
const relation = (values: number[]) =>
  values.every((x) => Math.abs(x - Number(digits(x).replace('−', '-'))) < 1e-10) ? ' = ' : ' ≈ ';
export const pairName = (v: readonly number[]) => '(' + v.map(digits).join(', ') + ')';
type Actions = { move: (v: Point, which: 'u' | 'v') => void; pick: (k: number) => void };
type Options = { tile: number; table: 'matrix' | 'terms'; point: 'u' | 'v'; area: boolean };

function plane(d: Board, b: Bounds, p: Basis, transformed: boolean, s: Options, act: Actions) {
  const { base, two } = p;
  const [a, t] = transformed ? p.basis : [1, 0];
  const c = d.ctx,
    [ox, oy] = mid(b);
  const k = Math.min(b.w, b.h) * 0.198;
  const project = ([x, y]: Point): Point => [ox + k * x, oy - k * y];
  const origin: Point = [ox, oy];
  const line = (x: number, y: number, u: number, v: number, col: string, thick = 1) =>
    d.line(...project([x, y]), ...project([u, v]), col, thick);
  const arrow = (v: Point, col: string, thick = 2) => d.arrow(origin, project(v), col, thick);
  const { u, v } = base;
  c.save();
  c.beginPath();
  c.rect(b.x, b.y, b.w, b.h);
  c.clip();
  const reach = Math.max(b.w, b.h) / k;
  const n = Math.ceil((reach * (1 + Math.abs(t))) / a);
  for (let i = -n; i <= n; i++)
    line(a * i - t * reach, -reach, a * i + t * reach, reach, i === 0 ? '#536986' : edge);
  for (let j = -Math.ceil(reach); j <= reach; j++) line(-reach, j, reach, j, j === 0 ? '#536986' : edge);
  if (!two) {
    // Level sets of the covector (1, 2) are independent of the grid.
    for (let level = -12; level <= 12; level++) {
      line(
        -reach,
        (level + reach) / 2,
        reach,
        (level - reach) / 2,
        tint(purple, level === 0 ? 0.57 : 0.25),
        level === 0 ? 1.5 : 1,
      );
    }
    line(-reach, (p.value + reach) / 2, reach, (p.value - reach) / 2, purple, 2);
  } else if (s.area) {
    c.beginPath();
    for (const xy of [origin, project(u), project([u[0] + v[0], u[1] + v[1]]), project(v)])
      c.lineTo(...xy);
    c.closePath();
    c.fillStyle = tint(mint, 0.13);
    c.fill();
    c.strokeStyle = mint;
    c.lineWidth = 1.1;
    c.stroke();
  }
  const split = transformed ? p.changed : base;
  const bridge: Point = [a * split.v[0], 0];
  c.setLineDash([4, 4]);
  d.line(...origin, ...project(bridge), tint(gold, 0.7), 1.7);
  d.line(...project(bridge), ...project(v), tint(gold, 0.75), 1.7);
  c.setLineDash([]);
  arrow([a, 0], blue);
  arrow([t, 1], mint);
  const label = (v: Point, text: string, ink: string, dx: number, dy: number) => {
    const [x, y] = project(v);
    d.text(text, x + dx, y + dy, ink, b.w < 220 ? 10 : 12, 50, 'center', 'bold');
  };
  label([a, 0], 'b₁', blue, 5, 11);
  label([t, 1], 'b₂', mint, -10, -9);
  const handle = (coord: Point, ink: string, tag: 'u' | 'v') => {
    const end = project(coord);
    arrow(coord, ink, s.point === tag ? 3 : 2);
    d.dot(...end, 6.8, night);
    d.dot(...end, 5, ink);
    label(coord, tag, ink, tag === 'v' ? 9 : -10, tag === 'v' ? -10 : 10);
    d.target(rect(end[0] - 15, end[1] - 15, 30, 30), drag(tag));
  };
  function drag(tag: 'u' | 'v') {
    return {
      cursor: 'crosshair',
      drag: (pointer: Parameters<Board['world']>[0]) => {
        const [x, y] = d.world(pointer);
        const round = (x: number) => Math.round(limit(x, -2, 2) * 4) / 4;
        act.move([round((x - ox) / k), round((oy - y) / k)], tag);
      },
    };
  }
  d.target(b, drag(s.point));
  if (two && s.point === 'u') {
    handle(v, gold, 'v');
    handle(u, rose, 'u');
  } else {
    if (two) handle(u, rose, 'u');
    handle(v, gold, 'v');
  }
  c.restore();
}

function table(d: Board, b: Bounds, p: Basis['base'], s: Options, act: Actions) {
  const phone = b.w < 265;
  const height = Math.min(43, (b.h - 38) / 2),
    width = Math.min(80, (b.w - 37) / 2);
  const start = b.x + (b.w - 2 * width + 25) / 2;
  const size = phone ? 10 : 13;
  const top = b.y + (b.h - 2 * height - 4) / 2;
  const isTerm = s.table === 'terms';
  for (let k = 0; k < 4; k++) {
    const i = k >> 1,
      j = k % 2;
    if (!i)
      d.text(
        digits(p.v[j]),
        start + width * (j + 0.5),
        top - 8,
        gold,
        size,
        width - 3,
        'center',
        'mono',
      );
    if (!j)
      d.text(
        digits(p.u[i]),
        start - 3,
        top + height * (i + 0.5),
        rose,
        size,
        Math.min(55, start - b.x - 4),
        'right',
        'mono',
      );
    const a = rect(start + width * j, top + height * i, width, height);
    const number = isTerm ? p.terms[k] : p.matrix[k];
    tile(
      d,
      a,
      {
        label: digits(number),
        color: isTerm ? mint : blue,
        active: k === s.tile,
        tap: () => act.pick(k),
      },
      phone ? 13 : 16,
    );
  }
  const k = s.tile;
  const line =
    digits(p.u[k >> 1]) +
    ' × ' +
    digits(p.matrix[k]) +
    ' × ' +
    digits(p.v[k % 2]) +
    relation([p.u[k >> 1], p.v[k % 2], p.matrix[k], p.terms[k]]) +
    digits(p.terms[k]);
  d.text(line, b.x + b.w / 2, b.y + b.h - 9, white, phone ? 10 : 13, b.w - 7, 'center', 'mono');
}

export function showBasis(d: Board, p: Basis, s: Options, act: Actions) {
  const { w, h } = d,
    smallScreen = w < 560;
  const width = w / 2;
  const bottom = h - (p.two ? Math.min(140, h * 0.43) : smallScreen ? 82 : 91);
  const y = smallScreen ? 28 : 33;
  d.line(width, 0, width, h, edge);
  d.line(0, bottom, w, bottom, edge);
  for (const side of [0, 1]) {
    const a = side ? p.changed : p.base;
    const x = width * (side + 0.5);
    const title = side ? 'Changed basis' : 'Standard basis';
    const size = smallScreen ? 11 : 14;
    d.text(title, x, y / 2, white, size, width - 12, 'center', 'bold');
    plane(d, rect(side * width + 2, y, width - 4, bottom - y), p, !!side, s, act);
    if (p.two) {
      table(d, rect(side * width, bottom, width, h - bottom), a, s, act);
    } else {
      const suffix = side ? '′' : '';
      const lines = [
        ['v' + suffix + ' = ' + pairName(a.v), gold],
        ['α' + suffix + ' = ' + pairName(a.dv), purple],
        [
          a.terms.map(digits).join(' + ').replace('+ −', '− ') +
            relation([...a.terms, a.total]) +
            digits(a.total),
          mint,
        ],
      ];
      lines.forEach(([label, color], i) =>
        d.text(
          label,
          x,
          bottom + ((i + 0.5) * (h - bottom)) / 3,
          color,
          smallScreen ? 12 : 15,
          width - 10,
          'center',
          'mono',
        ),
      );
    }
  }
}
