import { clip, contains } from '../../../../../rendering/panels.ts';
import {
  type PathFrame,
  gold,
  dot,
  markers,
  markerHit,
  drawTimeAxes,
} from '../../../../../rendering/series.ts';
import { trail } from '../../../../../rendering/trails/index.ts';
import type { Context2D, Hit, Pointer } from '../../../../../runtime/api.ts';
import type { PairState } from './config.ts';
// Fit once per ensemble and resize. Keep the same scale through the replay.
export function extent(data: Float32Array) {
  let max = 0;
  for (let i = 0; i < data.length; i += 4) max = Math.max(max, Math.abs(data[i]));
  return Math.max(1, Math.ceil((max + 0.04) * 4) / 4);
}
export function drawPath(
  ctx: Context2D,
  f: PathFrame,
  data: Float32Array,
  stride: number,
  state: PairState,
) {
  const box = f.clip;
  const start = (state.path - 1) * stride;
  const guides = markers(f, stride, state);
  drawTimeAxes(ctx, f, guides, stride - 1);
  ctx.save();
  ctx.save();
  clip(ctx, box);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#07162cd9';
  ctx.lineWidth = 4.5;
  trail(ctx, f, data, start, stride - 1);
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.1;
  ctx.stroke();
  ctx.restore();
  for (const { x, color, step } of guides) {
    const y = f.cy - data[(start + step) * 4] * f.scale;
    dot(ctx, [x, y], 5.4, gold, color);
  }
  ctx.restore();
}

export function pathHit(
  at: Pointer,
  f: PathFrame,
  data: Float32Array,
  stride: number,
  state: PairState,
  set: (field: 's' | 'step' | 'path', value: number) => void,
): Hit | undefined {
  const box = f.clip;
  const touch = at.type === 'touch';
  const guides = markers(f, stride, state);
  const { near, handle } = markerHit(at, f, guides, stride, set);
  if (handle) return handle;
  if (!contains(box, at)) return;
  const step = ((at.x - box.x) / box.w) * (stride - 1);
  const lower = Math.min(stride - 2, Math.floor(step));
  const part = step - lower;
  let best = touch ? 15 : 8,
    selected = 0;
  for (let path = 0; path < state.count; path++) {
    const i = (stride * path + lower) * 4;
    const y = f.cy - ((1 - part) * data[i] + part * data[i + 4]) * f.scale;
    if (Math.abs(at.y - y) < best) {
      best = Math.abs(at.y - y);
      selected = path + 1;
    }
  }
  if (selected) return { cursor: 'pointer', tap: () => set('path', selected) };
  return { cursor: 'crosshair', tap: () => set(near.field, Math.round(step)) };
}
