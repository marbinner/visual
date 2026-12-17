import { chart } from '../../../../rendering/chart.ts';
import {
  mint,
  dim,
  white,
  rose,
  purple,
  blue,
  gold,
  rect,
  limit,
  edge,
  tint,
  num,
  type Board,
  type Bounds,
} from '../draw.ts';
import { at } from '../model.ts';
import type { Presenter, Actions, State } from './config.ts';
import { inspectPoint, intervals, type Probe } from './probe.ts';
import type { History } from './program.ts';

function section(d: Board, b: Bounds, s: State, p: Probe, actions: Actions, second: boolean) {
  const r = p.radius;
  const min = Math.min(...p.curve, p.y),
    max = Math.max(...p.curve, p.y);
  const margin = Math.max((max - min) * 0.13, 0.002);
  const x = s.offset;
  const plot = chart(d.frame, b, {
    title: 'Loss vs δ',
    info: at(p.active) + '   ' + num(p.value),
    x: [-r, r],
    y: [Math.max(0, min - margin), max + margin],
    fixed: true,
    xTicks: second ? [-2, -1, 0, 1, 2] : [-3, -2, 0, 2, 3],
  });
  plot.line(-r, p.linear(-r), r, p.linear(r), blue, 1.9, true);
  if (second) plot.run(intervals + 1, (i) => [p.xAt(i), p.quadratic(p.xAt(i))], purple, 2, true);
  plot.run(intervals + 1, (i) => [p.xAt(i), p.curve[i]], mint, 2.3);
  plot.line(x, plot.y0, x, plot.y1, gold, 1, true);
  if (!second) {
    const c = p.checks[s.power];
    plot.line(x - c.h, c.lo, x + c.h, c.hi, purple, 2.1);
    plot.marker(x - c.h, c.lo, purple, 4);
    plot.marker(x + c.h, c.hi, purple, 4);
  }
  plot.marker(x, p.y, gold, 4);
  plot.end();
  d.target(plot.box, { cursor: 'ew-resize', drag: (t) => actions.adjust(plot.xAt(d.world(t)[0])) });
}
const log = (error: number) => Math.max(-16, Math.log10(Math.max(error, 1e-16)));
function errors(d: Board, b: Bounds, s: State, p: Probe, actions: Actions) {
  const top = Math.max(0, Math.ceil(log(Math.max(...p.checks.flatMap((a) => [a.cError, a.fError])))));
  const plot = chart(d.frame, b, {
    title: 'Absolute error',
    info: 'h = 10^−' + s.power,
    x: [0, 15],
    y: [-16.5, top + 0.45],
    xTicks: [0, 3, 6, 9, 12, 15],
    xLabel: (n) => '1e' + -n,
    yTicks: [-16, -12, -8, -4, 0],
    yLabel: (n) => '1e' + n,
    fixed: true,
  });
  plot.line(s.power, plot.y0, s.power, plot.y1, gold, 1.4, true);
  for (const [key, color] of [
    ['fError', rose],
    ['cError', purple],
  ] as const) {
    plot.run(16, (i) => [i, log(p.checks[i][key])], color, 2);
    p.checks.forEach((c, i) => plot.marker(i, log(c[key]), color, i === s.power ? 4.7 : 2.4));
  }
  plot.end();
  d.target(plot.box, { cursor: 'ew-resize', drag: (t) => actions.precision(plot.xAt(d.world(t)[0])) });
}
function matrix(d: Board, b: Bounds, s: State, p: Probe, n: History, actions: Actions) {
  const m = n.n;
  const width = Math.min(b.w - 45, b.h - 51);
  const step = width / m;
  const x0 = b.x + (b.w - width) * 0.5 + 7;
  const y0 = b.y + 32;
  const vmax = Math.max(1e-14, ...p.hessian.map((col) => Math.max(...col.map(Math.abs))));
  const entry = p.hessian[s.weight][s.response];
  d.text('Hessian   ·   17 × 17', b.x + b.w / 2, b.y + 10, white, 12, b.w - 10, 'center', 'bold');
  for (let c = 0; c < m; c++)
    for (let r = 0; r < m; r++) {
      const val = p.hessian[c][r];
      const color = val < 0 ? rose : blue;
      const x = x0 + c * step,
        y = y0 + r * step;
      d.ctx.fillStyle = tint(color, 0.04 + 0.91 * Math.sqrt(Math.abs(val) / vmax));
      d.ctx.fillRect(x + 0.37, y + 0.37, step - 0.74, step - 0.74);
    }
  for (const t of n.parameters) {
    const i = n.weights.indexOf(t.cells[0]);
    const a = (i + t.cells.length * 0.5) * step;
    d.text(t.name, x0 + a, y0 - 7, dim, 10);
    d.text(t.name, x0 - 11, y0 + a, dim, 10);
    if (i) {
      d.line(x0 + step * i, y0, x0 + step * i, y0 + width, dim, 0.7);
      d.line(x0, y0 + step * i, x0 + width, y0 + step * i, dim, 0.7);
    }
  }
  const x = x0 + s.weight * step,
    y = y0 + s.response * step;
  d.ctx.strokeStyle = tint(gold, 0.65);
  d.ctx.lineWidth = 1;
  d.ctx.strokeRect(x, y0, step, width);
  d.ctx.strokeRect(x0, y, width, step);
  d.ctx.strokeStyle = gold;
  d.ctx.lineWidth = 2;
  d.ctx.strokeRect(x, y, step, step);
  const a = at(n.weights[s.weight]),
    f = at(n.weights[s.response]);
  d.text(
    'H[' + f + ', ' + a + '] = ' + num(entry, 4),
    b.x + b.w / 2,
    b.y + b.h - 8,
    gold,
    12,
    b.w - 12,
    'center',
    'mono',
  );
  d.target(rect(x0, y0, width, width), {
    cursor: 'crosshair',
    drag: (t) => {
      const [x, y] = d.world(t);
      const col = limit(Math.floor((x - x0) / step), 0, m - 1);
      if (s.weight !== col) actions.choose(col);
      actions.response(limit(Math.floor((y - y0) / step), 0, m - 1));
    },
  });
}
const mix = (d: Board, y: number, items: [string, string][]) => {
  const w = Math.min(d.w / items.length, 151);
  items.forEach(([label, color], i) => {
    const x = d.w / 2 + (i - (items.length - 1) * 0.5) * w;
    d.dot(x - Math.min(label.length * 3.1, w * 0.36) - 6, y, 3.4, color);
    d.text(label, x + 4, y, color, d.w < 600 ? 10 : 12, w - 20);
  });
};
export function diagnostics(second: boolean): Presenter {
  return (s, n, actions) => {
    const p = inspectPoint(n, s, second);
    const m = p.checks[s.power];
    const h = p.hessian[s.weight]?.[s.response] ?? 0;
    const field = at(n.weights[s.weight]),
      other = at(n.weights[s.response]);
    const details = second
      ? 'Blue is positive and pink negative. Brightness follows the square root of the magnitude. A column describes how the entire gradient changes per unit change of one parameter.'
      : 'Blue follows the autodiff slope. Smaller h reduces truncation error until subtraction loses precision. The plot floors errors below 10⁻¹⁶.';
    const extra = p.relu
      ? m?.left || m?.right
        ? ' The two samples cross a ReLU boundary.'
        : ' ReLU uses slope zero at a kink. A classical second derivative may not exist there.'
      : '';
    const rows: [string, string][] = second
      ? [
          ['Loss', num(p.y, 5)],
          ['Slope', num(p.slope, 5)],
          ['Curvature', num(p.curvature, 5)],
          ['Gradient entry', other],
          ['Mixed partial', num(h, 5)],
        ]
      : [
          ['Autodiff', num(p.slope, 6)],
          ['Forward Δ', num(m.forward, 6)],
          ['Central Δ', num(m.central, 6)],
          ['Central error', num(m.cError, 5)],
          ['Step h', num(m.h, 5)],
        ];
    return {
      title: second ? 'Change in the gradient' : 'Compare slopes',
      rows,
      evidence: details + extra,
      formula: second ? '∂²L / ∂θ² = ' + num(p.curvature, 5) : '∂L / ∂θ = ' + num(p.slope, 6),
      summary:
        'Selected ' +
        field +
        '. ' +
        (second ? 'Column ' + p.hessian[s.weight].join(', ') : 'Forward error ' + num(m.fError, 5)),
      hint: second
        ? 'Select a Hessian entry · Drag the curve to perturb one weight'
        : 'Drag the loss plot and error plot · u d adjust h',
      draw(d) {
        const { w, h } = d,
          stack = w < 625;
        const tail = stack ? 54 : 67;
        const split = h - tail;
        const left = stack ? rect(0, 0, w, split * 0.47) : rect(0, 0, w * 0.5, split);
        const right = stack ? rect(0, split * 0.47, w, split * 0.53) : rect(w * 0.5, 0, w * 0.5, split);
        section(d, left, s, p, actions, second);
        d.line(right.x, right.y, stack ? w : right.x, stack ? right.y : split, edge);
        if (second) matrix(d, right, s, p, n, actions);
        else errors(d, right, s, p, actions);
        d.line(0, split, w, split, edge);
        mix(
          d,
          split + tail * 0.27,
          second
            ? [
                ['Loss', mint],
                ['Linear', blue],
                ['Quadratic', purple],
              ]
            : [
                ['Loss', mint],
                ['Tangent', blue],
                ['Forward', rose],
                ['Central', purple],
              ],
        );
        const text = second
          ? 'Slope ' + num(p.slope, 4) + '     Curvature ' + num(p.curvature, 4)
          : 'Backprop ' + num(p.slope, 5) + '    Central ' + num(m.central, 5);
        d.text(text, w / 2, split + tail * 0.72, white, stack ? 12 : 15, w - 14, 'center', 'mono');
      },
    };
  };
}
