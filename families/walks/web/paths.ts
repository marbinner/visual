import { project, type Camera } from '../../../rendering/projection.ts';
import { color, component, trail } from '../../../rendering/trails/index.ts';
import type { WalkState } from './config.ts';

export function frame(w: number, h: number, dpr: number, state: WalkState, cam: Camera) {
  const { sigma, drift, view } = state;
  const f = project(w, h, dpr, view, cam, Math.min((w - 32) / 6.8, (h - 32) / 5.4));
  const { xx, xy, yx, yy, zy } = f;
  // Transform a raw [x,y,z,t] vertex in one dot product per screen axis.
  const x = [xx * sigma, yx * sigma, 0, xx * drift];
  const y = [xy * sigma, yy * sigma, zy * sigma, xy * drift];
  return { ...f, x, y, extent: 2.75 };
}

export function statistics(
  data: Float32Array,
  stride: number,
  { view, drift, sigma, step, count, kind }: WalkState,
) {
  const t = step / (stride - 1);
  const dimensions = view === '3d' ? 3 : 2;
  let sum = 0;
  for (let path = 0; path < count; path++) {
    const i = (stride * path + step) * 4;
    const x = data[i] * sigma + drift * t;
    const y = data[i + 1] * sigma;
    const z = dimensions === 3 ? data[i + 2] * sigma : 0;
    sum += x * x + y * y + z * z;
  }
  const variance = sigma * sigma * t * (kind === 'bridge' ? 1 - t : 1);
  const theoretical = Math.sqrt(dimensions * variance + (drift * t) ** 2);
  return { t, theoretical, observed: Math.sqrt(sum / count) };
}

export function overlay(
  ctx: CanvasRenderingContext2D,
  f: ReturnType<typeof frame>,
  data: Float32Array,
  stride: number,
  state: WalkState,
  rms: number,
) {
  const { cx, cy, scale, zy } = f;
  const { count, step, kind, drift } = state;
  ctx.save();
  if (f.surface) {
    ctx.strokeStyle = '#8ca8cb65';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - zy * 2.5);
    ctx.lineTo(cx, cy + zy * 2.5);
    ctx.stroke();
    ctx.fillStyle = '#c1d4eb';
    ctx.font = 'italic 17px Georgia, serif';
    ctx.fillText('z', cx + 7, cy + zy * 2.5);
  }
  if (state.radius && rms > 0) {
    // Orthographic projection of the theoretical RMS sphere's silhouette.
    ctx.beginPath();
    ctx.arc(cx, cy, scale * rms, 0, 2 * Math.PI);
    ctx.setLineDash([5, 5]);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = '#b5d2f69c';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (kind === 'bridge') {
    ctx.strokeStyle = '#f5f8ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx + f.xx * drift, cy + f.xy * drift, 7, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0d1a2f99';
  ctx.lineWidth = 4;
  trail(ctx, f, data, 0, step);
  ctx.strokeStyle = color(0);
  ctx.lineWidth = 2;
  ctx.stroke();

  function dot(x: number, y: number, r: number, fill: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.strokeStyle = '#0d1a2f';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (state.tips && step) {
    for (let path = count - 1; path >= 0; path--) {
      const i = (stride * path + step) * 4;
      dot(cx + component(f.x, data, i), cy + component(f.y, data, i), path ? 3.1 : 4.2, color(path));
    }
  }
  dot(cx, cy, 3.4, '#f5f8ff');
  ctx.restore();
}
