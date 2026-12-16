import { colorScale, type FieldPlot } from '../../../rendering/field.ts';
import { clip } from '../../../rendering/panels.ts';
import type { Bounds } from '../../../rendering/projection.ts';
import { dot, drawTimeAxes, gold, markers, type PathFrame } from '../../../rendering/series.ts';
import type { Context2D } from '../../../runtime/api.ts';
import type { GPState } from './config.ts';
import { pixels } from './editor.ts';
import type { Prediction } from './model.ts';
import { steps } from './observations.ts';

export const meanColor = '#fff2be';
export const bandColor = '#61e0d3';

export function range(band: Float32Array) {
  let top = 2.75;
  for (let i = 0; i < band.length; i += 2)
    top = Math.max(top, Math.abs(band[i]) + 1.96 * band[i + 1] + 0.12);
  return Math.ceil(top * 4) / 4;
}

export function functions(
  ctx: Context2D,
  f: PathFrame,
  fit: Prediction,
  selected: number,
  state: GPState,
) {
  const { band, points } = fit;
  const guides = markers(f, steps + 1, { s: state.s, step: state.t });
  drawTimeAxes(ctx, f, guides, steps);
  const x = (i: number) => f.cx + (i * f.clip.w) / steps;
  const y = (i: number, n = 0) => f.cy - (band[2 * i] + n * band[2 * i + 1]) * f.scale;
  ctx.save();
  clip(ctx, f.clip);
  if (state.band) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) ctx.lineTo(x(i), y(i, 1.96));
    for (let i = steps; i >= 0; i--) ctx.lineTo(x(i), y(i, -1.96));
    ctx.closePath();
    ctx.fillStyle = bandColor + '25';
    ctx.fill();
    ctx.strokeStyle = bandColor + '90';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) ctx.lineTo(x(i), y(i));
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4.4;
  ctx.strokeStyle = '#09192abd';
  ctx.stroke();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = meanColor;
  ctx.stroke();
  ctx.restore();
  for (const { step, color } of guides) dot(ctx, [x(step), y(step)], 3.7, color);
  const observed = pixels(points, f);
  for (const [j, p] of observed.entries()) if (j !== selected) dot(ctx, p, 5.3, gold);
  if (observed[selected]) {
    dot(ctx, observed[selected], 8.8, '#132440', gold);
    dot(ctx, observed[selected], 5.1, gold);
  }
}
export function fieldBox(panel: Bounds): Bounds {
  const small = panel.h < 270;
  const top = small ? 24 : 44;
  return {
    x: panel.x + 4,
    y: panel.y + top,
    w: Math.max(1, panel.w - 8),
    h: Math.max(1, panel.h - top - (small ? 22 : 48)),
  };
}
export function inspect(
  ctx: Context2D,
  box: Bounds,
  plot: FieldPlot,
  state: GPState,
  panel: Bounds,
  max: number,
) {
  const { s, t } = state;
  ctx.save();
  clip(ctx, box);
  const p = plot.pixel(s, t);
  if (state.view === '2d') {
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(...plot.pixel(s, 0));
    ctx.lineTo(...plot.pixel(s, steps));
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(...plot.pixel(0, t));
    ctx.lineTo(...plot.pixel(steps, t));
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  dot(ctx, p, 6, '#0d1a2f', '#fff');
  dot(ctx, p, 3.2, gold);
  ctx.restore();
  colorScale(ctx, panel, max);
}
