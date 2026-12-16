import { drawContours, ellipse, gaussianAxes } from '../../../../../rendering/gaussian.ts';
import { drawGrid } from '../../../../../rendering/grid.ts';
import { clip } from '../../../../../rendering/panels.ts';
import {
  position,
  project,
  type Bounds,
  type Camera,
  type Point,
} from '../../../../../rendering/projection.ts';
import { dot, gold } from '../../../../../rendering/series.ts';
import type { Context2D } from '../../../../../runtime/api.ts';
import type { PairState } from './config.ts';
import type { Pairs } from './pairs.ts';

const levels = [
  { mass: 0.5, color: '#6ce7d4' },
  { mass: 0.9, color: '#aea5ff' },
];
export function distribution(pairs: Pairs, state: PairState) {
  const { a, b, singular } = pairs.theory;
  if (singular) {
    if (!a && !b) return 'Both values are fixed';
    if (!a || !b) return (!a ? 'X(s)' : 'X(t)') + ' is fixed at zero';
    return 'Same time · X(s) = X(t)';
  }
  if (!pairs.continuous) return state.view === '3d' ? 'Relative frequency' : 'Discrete steps';
  return state.view === '3d' ? 'Relative density' : '';
}

export function scatterBox(panel: Bounds): Bounds {
  const top = panel.h < 270 ? 25 : 44;
  return {
    x: panel.x + 5,
    y: panel.y + top,
    w: Math.max(1, panel.w - 10),
    h: Math.max(1, panel.h - top - 4),
  };
}

export function drawScatter(
  ctx: Context2D,
  box: Bounds,
  dpr: number,
  camera: Camera,
  pairs: Pairs,
  state: PairState,
  limit: number,
) {
  const { w, h } = box;
  const { theory, points, continuous } = pairs;
  const spatial = state.view === '3d';
  const size = Math.min(w - 44, (h - 24) * (spatial ? 1.2 : 1));
  const f = project(
    w,
    h,
    dpr,
    state.view,
    camera,
    size / (2 * limit),
    spatial && !theory.singular ? 0.66 : 0.5,
  );
  const peak = spatial ? Math.min(h * 0.48, w * 0.55) * Math.cos(camera.tilt) * camera.zoom : 0;
  ctx.save();
  clip(ctx, box);
  ctx.translate(box.x, box.y);
  drawGrid(ctx, { ...f, extent: limit * 0.84, axes: ['X(s)', 'X(t)'] });
  const { a, b, rho } = theory;
  if (continuous && rho !== null) {
    const shape = { ...f, ...gaussianAxes(f, Math.sqrt(a), Math.sqrt(b), rho), peak };
    // Nested level sets give a wireframe of the relative density. They
    // remain cheap even when both markers move on every frame.
    if (spatial) {
      for (let i = 24; i >= 1; i--) {
        const r = i / 8;
        ellipse(ctx, shape, r, Math.exp((-r * r) / 2));
        ctx.fillStyle = '#348dce0d';
        ctx.fill();
        ctx.strokeStyle = '#70bfd746';
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }
    }
    if (state.contours) drawContours(ctx, shape, undefined, levels, false);
  } else if (theory.singular && (a || b)) {
    const x = a ? limit : 0,
      y = b ? limit : 0;
    ctx.beginPath();
    ctx.moveTo(...position(f, -x, -y));
    ctx.lineTo(...position(f, x, y));
    ctx.strokeStyle = '#69e0d1b8';
    ctx.lineWidth = 1.65;
    ctx.stroke();
  }
  const pixels: Point[] = points.map(({ x, y, height }) => {
    const p = position(f, x, y);
    p[1] -= height * peak;
    return p;
  });
  const radius = (w < 340 || h < 230 ? 2.8 : 3.6) * (state.count > 128 ? 0.77 : 1);
  const selected = state.path - 1;
  for (let i = 0; i < pixels.length; i++) {
    if (i === selected) continue;
    const p = pixels[i];
    if (spatial && !continuous && peak) {
      ctx.beginPath();
      ctx.moveTo(p[0], p[1] + points[i].height * peak);
      ctx.lineTo(...p);
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#8ec9f362';
      ctx.stroke();
    }
    dot(ctx, p, radius, '#95ceffdd', '#0d1a2f91');
  }
  const p = pixels[selected];
  const [baseX, baseY] = position(f, points[selected].x, points[selected].y);
  ctx.beginPath();
  if (spatial) {
    ctx.moveTo(baseX, baseY);
    ctx.lineTo(...p);
  } else {
    ctx.moveTo(f.cx, p[1]);
    ctx.lineTo(...p);
    ctx.lineTo(p[0], f.cy);
  }
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 4]);
  ctx.strokeStyle = gold + 'c9';
  ctx.stroke();
  ctx.setLineDash([]);
  dot(ctx, p, radius + 4.5, '#1a2334', gold);
  dot(ctx, p, radius + 0.7, gold);
  if (state.contours && continuous && w > 240 && h > 140) {
    ctx.font = '11px ui-monospace, monospace';
    ctx.textAlign = 'left';
    for (const [i, { mass, color }] of levels.entries()) {
      const x = w - 111 + i * 52;
      ctx.fillStyle = color;
      ctx.fillRect(x, 13, 14, 2);
      ctx.fillText(Math.round(mass * 100) + '%', x + 19, 18);
    }
  }
  ctx.restore();
  // Retain exact, projected coordinates for taps on both flat and lifted points.
  for (const p of pixels) {
    p[0] += box.x;
    p[1] += box.y;
  }
  return pixels;
}
