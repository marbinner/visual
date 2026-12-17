import type { Pointer } from '../../../runtime/api.ts';
import { choice, slider } from '../../../runtime/lab.ts';
import {
  blue,
  dim,
  edge,
  gold,
  mint,
  purple,
  tint,
  white,
  night,
  rect,
  mid,
  limit,
  num,
  type Board,
  type Point,
  type Bounds,
} from './draw.ts';
import { Program, type Model } from './model.ts';
import { lesson, button, element, write } from './ui.ts';

const views = { '2d': 'Directions and level lines' } as const;
const params = {
  origin: slider('Base point', 'a', 0.5, -1, 1, 0.05),
  stretch: slider('Stretch', 's', 1.5, -2, 2, 0.1),
  bend: slider('Bend', 'k', 0.8, -1, 1, 0.05),
  vx: slider('Input direction', 'v₁', 1, -1.5, 1.5, 0.05),
  vy: slider('Input direction', 'v₂', 0.5, -1.5, 1.5, 0.05),
};
const config = {
  layout: 'split',
  views,
  parameters: {
    ...params,
    amount: slider('Step size', 'h', 1, 0.05, 1, 0.05),
    ux: slider('Output weight', 'u₁', -0.5, -1.5, 1.5, 0.05),
    uy: slider('Output weight', 'u₂', 1, -1.5, 1.5, 0.05),
  },
  display: { mesh: choice('Grid', ['lines', 'off'], 'lines', ['Show', 'Hide']) },
} as const;
type Params = {
  origin: number;
  stretch: number;
  bend: number;
  vx: number;
  vy: number;
  ux?: number;
  uy?: number;
  amount?: number;
  mesh: string;
};
const scale = (v: Point, s: number): Point => [v[0] * s, v[1] * s];
const dot = (a: Point, b: Point) => a[0] * b[0] + a[1] * b[1];
const text = (a: Point) => '(' + num(a[0]) + ', ' + num(a[1]) + ')';
const mag = (v: Point) => Math.hypot(...v);

export function transport(model: Model) {
  const g = new Program();
  const x = g.input('x', 'i', [2], [0, 0]);
  const params = g.input('c', 'i', [2], [1, 0]);
  const square = g.tensor('q', '', [], () => [[x.cells[0], x.cells[0]]]).cells[0];
  const out = g.tensor('y', 'j', [2], (i) =>
    i === 0 ? [[x.cells[0], params.cells[0]]] : [[x.cells[1]], [square, params.cells[1]]],
  );
  const run = g.compile(model);
  return (p: Params) => {
    const v: Point = [p.vx, p.vy],
      u: Point = [p.ux ?? 0, p.uy ?? 0];
    const h = p.amount ?? 1;
    run.input(x.cells[0], p.origin);
    run.input(params.cells[0], p.stretch);
    run.input(params.cells[1], p.bend);
    x.cells.forEach((c, i) => run.push(c, v[i]));
    out.cells.forEach((c, i) => run.pull(c, u[i]));
    run.run();
    const take = (m: number[]): Point => [m[0], m[1]];
    const jv = take(out.cells.map(run.tangent));
    const grad = take(x.cells.map(run.grad));
    const start = out.cells.map(run.value);
    const hv = scale(v, h),
      prediction = scale(jv, h);
    x.cells.forEach((c, i) => run.input(c, hv[i] + (i === 0 ? p.origin : 0)));
    run.run();
    const change = take(out.cells.map((c, i) => run.value(c) - start[i]));
    run.input(x.cells[1], 0);
    const error = Math.hypot(change[0] - prediction[0], change[1] - prediction[1]);
    const left = dot(grad, v),
      right = dot(jv, u);
    // Coordinates relative to (a,0) and F(a,0). The bend term is
    // exactly the residual of the linear approximation for this map.
    function warp(z: Point, linear = false): Point {
      return [p.stretch * z[0], z[1] + 2 * p.bend * p.origin * z[0] + (linear ? 0 : p.bend * z[0] ** 2)];
    }
    return { p, v, u, jv, grad, h, hv, prediction, change, error, left, right, warp };
  };
}
type Example = ReturnType<ReturnType<typeof transport>>;

function plane(
  d: Board,
  area: Bounds,
  title: string,
  description: string,
  extent: number,
  compact: boolean,
) {
  const c = d.ctx;
  const header = compact ? 23 : 34,
    footer = compact ? 22 : 31;
  const plot = rect(area.x + 4, area.y + header, area.w - 8, area.h - header - footer);
  const [x, y] = mid(plot);
  const unit = (Math.min(plot.w, plot.h) - 9) / (2 * extent);
  const point = (p: Point): Point => [x + p[0] * unit, y - p[1] * unit];
  d.text(title, x, area.y + header * 0.5, white, compact ? 12 : 14, area.w - 12, 'center', 'bold');
  d.text(
    description,
    x,
    area.y + area.h - footer * 0.5,
    dim,
    compact ? 11 : 12,
    area.w - 9,
    'center',
    'mono',
  );
  c.save();
  c.beginPath();
  c.rect(plot.x, plot.y, plot.w, plot.h);
  c.clip();
  const segment = (a: Point, b: Point, color: string, width = 1) =>
    d.line(...point(a), ...point(b), color, width);
  const curve = (f: (t: number) => Point, begin: number, end: number, color: string, width: number) => {
    c.beginPath();
    for (let i = 0; i <= 96; i++) c.lineTo(...point(f(begin + ((end - begin) * i) / 96)));
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  };
  const grid = (map: (q: Point) => Point) => {
    for (let i = -10; i <= 10; i++) {
      const k = i * 0.5;
      for (const fixed of [true, false]) {
        const col = i === 0 ? '#527299' : i % 2 === 0 ? '#2b4261' : '#1c304a';
        curve((t) => map(fixed ? [k, t] : [t, k]), -6, 6, col, i === 0 ? 1.35 : 1);
      }
    }
  };
  const levels = (a: Point, dist: number) => {
    const m = mag(a);
    if (m < 1e-9) return;

    const n = Math.ceil((m * Math.hypot(plot.w, plot.h)) / (dist * unit * 2));
    const v: Point = [-a[1] / m, a[0] / m];
    for (let i = -n; i <= n; i++) {
      const t = scale(a, (i * dist) / (m * m));
      const b = scale(v, Math.hypot(plot.w, plot.h) / unit);
      segment(
        [t[0] - b[0], t[1] - b[1]],
        [t[0] + b[0], t[1] + b[1]],
        tint(purple, i ? 0.48 : 0.93),
        i ? 1.3 : 2.2,
      );
    }
  };
  const vector = (v: Point, color: string) => {
    const end = point(v);
    if (mag(v) * unit >= 9) {
      d.line(x, y, ...end, color, 2.5);
      const angle = Math.atan2(end[1] - y, end[0] - x);
      for (const a of [-0.55, 0.55])
        d.line(...end, end[0] - 11 * Math.cos(a + angle), end[1] - 11 * Math.sin(a + angle), color, 2.5);
    }
    d.dot(...end, 5.4, night);
    d.dot(...end, 3.9, color);
  };
  const drag = (set: (p: Point) => void, convert: (p: Pointer) => Point) => {
    const handle = (p: Pointer) => {
      const [a, b] = convert(p);
      set([(a - x) / unit, (y - b) / unit]);
    };
    d.target(plot, { cursor: 'crosshair', drag: handle });
  };
  return {
    grid,
    levels,
    point,
    segment,
    curve,
    vector,
    drag,
    plot,
    finish: () => {
      d.dot(x, y, 3, white);
      c.restore();
    },
  };
}

function geometry(d: Board, m: Example, pull: boolean, move: (a: Point, right: boolean) => void) {
  const { w, h } = d;
  const { p, v, u, jv, grad, hv, warp, change, prediction } = m;
  const stack = w < 510,
    compact = stack || h < 320;
  const tail = compact ? 62 : 78;
  const split = h - tail;
  const wide = stack ? w : w / 2,
    high = stack ? split / 2 : split;
  const rightBox = rect(stack ? 0 : wide, stack ? high : 0, wide, high);
  d.line(stack ? 0 : wide, stack ? high : 3, stack ? w : wide, stack ? high : split);
  const extent = (xs: Point[]) => Math.max(1.75, ...xs.flat().map((x) => Math.abs(x) * 1.18));
  const origin = (pos: Point) => pos;
  const input = plane(
    d,
    rect(0, 0, wide, high),
    pull ? 'Input directions' : 'Input step',
    pull ? 'v = ' + text(v) + '    Jᵀu = ' + text(grad) : 'hv = ' + text(hv),
    extent(pull ? [grad] : []),
    compact,
  );
  const pixels = Math.min(wide - 16, high - (compact ? 55 : 80)) / 2;
  const spacing = Math.max(
    0.25,
    2 **
      Math.ceil(Math.log2((18 * Math.max(mag(grad) * extent([grad]), mag(u) * extent([jv]))) / pixels)),
  );
  if (p.mesh === 'lines') input.grid(origin);
  if (pull) {
    input.levels(grad, spacing);
    input.vector(grad, purple);
  } else if (m.h < 1) {
    input.segment([0, 0], v, tint(blue, 0.58), 1.2);
    d.dot(...input.point(v), 5, tint(blue, 0.77));
  }
  input.vector(pull ? v : hv, blue);
  input.drag(
    (z) => move(z, false),
    (p) => d.world(p),
  );
  input.finish();
  const output = plane(
    d,
    rightBox,
    pull ? 'Output directions' : 'Output change',
    pull
      ? 'Jv = ' + text(jv) + '    u = ' + text(u)
      : 'hJv = ' + text(prediction) + '   ΔF = ' + text(change),
    extent(pull ? [jv] : [jv, warp(v)]),
    compact,
  );
  if (p.mesh === 'lines') output.grid(pull ? origin : (q) => warp(q));
  if (pull) {
    output.levels(u, spacing);
    output.vector(u, purple);
    output.vector(jv, blue);
    output.drag(
      (z) => move(z, true),
      (p) => d.world(p),
    );
  } else {
    output.curve((t) => warp(scale(v, t)), 0, m.h, gold, 2.7);
    output.segment(prediction, change, tint(gold, 0.84), 1.6);
    output.vector(prediction, blue);
    d.dot(...output.point(change), 4.2, gold);
  }
  output.finish();
  d.line(0, split, w, split, edge);
  const key = (x: number, s: string, col: string) => {
    const len = Math.min(w * 0.21, s.length * 3.4);
    d.dot(x - len - 8, split + tail * 0.28, 4, col);
    d.text(s, x, split + tail * 0.28, col, stack ? 11 : 13, w * 0.43);
  };
  key(w * 0.26, pull ? 'Directions v, Jv' : 'Linear prediction', blue);
  key(w * 0.74, pull ? 'Scores Jᵀu, u' : 'Actual change', pull ? purple : gold);
  d.text(
    pull
      ? '(Jᵀu)ᵀv = ' + num(m.left) + '    uᵀ(Jv) = ' + num(m.right)
      : 'Error = |k| h² v₁² = ' + num(m.error, 4),
    w / 2,
    split + tail * 0.72,
    mint,
    stack ? 13 : 16,
    w - 18,
    'center',
    'mono',
  );
}

export function geometric(pull: boolean) {
  const { origin, stretch, bend, vx, vy } = params;
  const { ux, uy, amount } = config.parameters;
  const spec = {
    ...config,
    parameters: pull
      ? { origin, stretch, bend, vx, vy, ux, uy }
      : { origin, stretch, bend, vx, vy, amount },
  };
  const create = lesson<typeof config>(({ set, model }, bar) => {
    const run = transport(model);
    let m: Example;
    const change = (a: Point, right = false) => {
      const snap = (x: number) => limit(Math.round(x * 20) / 20, -1.5, 1.5);
      set(right ? 'ux' : 'vx', snap(a[0]));
      set(right ? 'uy' : 'vy', snap(a[1]));
    };
    const status = element('span', '', 'ad-status');
    bar.append(
      button('Along x', () => change([1, 0])),
      button('Along y', () => change([0, 1])),
      button('Diagonal', () => change([1, 1])),
    );
    if (pull)
      bar.append(
        button('Zero score', () => {
          // Choose a perpendicular output weight with exact slider coordinates
          // at the simple shear used by this experiment.
          set('stretch', 1);
          set('bend', 1);
          set('origin', 0.5);
          change([1, 0]);
          change([-1, 1], true);
        }),
      );
    else bar.append(button('Reduce h', () => set('amount', Math.max(0.05, Math.round(m.h * 10) / 20))));
    bar.append(status);
    return {
      inspect(s) {
        m = run(s);
        write(status, 'J = [' + num(s.stretch) + ', 0  /  ' + num(2 * s.bend * s.origin) + ', 1]');
        const { v, jv, u, grad, left, right, change, error, prediction } = m;
        return pull
          ? {
              title: 'One scalar, two routes',
              rows: [
                ['Push Jv', text(jv)],
                ['Pull Jᵀu', text(grad)],
                ['Score in output', num(right)],
                ['Score in input', num(left)],
              ],
              formula: 'uᵀ J v = ' + num(left),
              evidence:
                'Purple arrows represent linear measurements. Lines perpendicular to each arrow have constant score. The blue directions have the same score on both sides.',
              hint: 'Drag the input to change v · Drag the output to change u',
              summary: 'v = ' + text(v) + '. u = ' + text(u),
            }
          : {
              title: 'Prediction and error',
              rows: [
                ['Direction v', text(v)],
                ['Derivative Jv', text(jv)],
                ['Predicted step', text(prediction)],
                ['Actual step', text(change)],
                ['Error', num(error, 5)],
              ],
              formula: '‖ΔF − hJv‖ = ' + num(error, 4),
              evidence:
                'The slope is local. Only the second coordinate bends. Its missing quadratic term is k h² v₁². Both plots use displacements from the unperturbed point.',
              hint: 'Drag the input to change v · Reduce h to test the local approximation',
            };
      },
      draw: (d) => geometry(d, m, pull, change),
    };
  });
  return { config: spec, create };
}
