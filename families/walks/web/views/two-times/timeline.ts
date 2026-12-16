import { clip, contains } from '../../../../../rendering/panels.ts';
import type { Bounds, Point } from '../../../../../rendering/projection.ts';
import { drawTrails, trail, type Trails } from '../../../../../rendering/trails/index.ts';
import type { Context2D, Hit, Pointer } from '../../../../../runtime/api.ts';
import { time, type PairState } from './config.ts';

const mint = '#67e5d5',
  violet = '#b4a8ff';
export const gold = '#ffc66f';
const border = '#102036';
const mono = '11px ui-monospace, monospace';

export function dot(ctx: Context2D, [x, y]: Point, r: number, fill: string, outline = border) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 2 * Math.PI);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = outline;
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

// Fit once per ensemble and resize. Keep the same scale through the replay.
export function extent(data: Float32Array) {
  let max = 0;
  for (let i = 0; i < data.length; i += 4) max = Math.max(max, Math.abs(data[i]));
  return Math.max(1, Math.ceil((max + 0.04) * 4) / 4);
}
export function pathFrame(w: number, h: number, dpr: number, panel: Bounds, limit: number) {
  const small = panel.h < 270;
  const left = panel.w < 340 ? 22 : 34;
  const top = small ? 51 : 78;
  const box = {
    x: panel.x + left,
    y: panel.y + top,
    w: Math.max(1, panel.w - left - (small ? 16 : 23)),
    h: Math.max(1, panel.h - top - (small ? 21 : 37)),
  };
  const scale = box.h / (2 * limit);
  return {
    w,
    h,
    dpr,
    cx: box.x,
    cy: box.y + box.h / 2,
    clip: box,
    scale,
    small,
    limit,
    x: [0, 0, 0, box.w],
    y: [-scale, 0, 0, 0],
  };
}
type PathFrame = ReturnType<typeof pathFrame>;
export function background() {
  const draw = drawTrails();
  let driver: Trails, vertices: Float32Array, frame: PathFrame;
  return (next: Trails, data: Float32Array<ArrayBuffer>, f: PathFrame, stride: number) => {
    // The separate base layer survives camera motion, selection and scrubbing.
    if (next === driver && data === vertices && frame === f) return;
    const count = data.length / 4 / stride;
    draw(next, data, f, stride, 1, Math.min(0.58, 0.32 * Math.sqrt(64 / count)));
    driver = next;
    vertices = data;
    frame = f;
  };
}

export function markers(f: PathFrame, stride: number, { s, step }: PairState) {
  const box = f.clip;
  const length = stride - 1;
  const labelY = box.y - (f.small ? 15 : 23);
  const width = f.small ? 62 : 74;
  const range = (x: number) =>
    Math.max(box.x + width / 2 - 8, Math.min(box.x + box.w - width / 2 + 8, x));
  const result = (
    [
      { field: 's', name: 's', step: s, color: mint },
      { field: 'step', name: 't', step, color: violet },
    ] as const
  ).map((m) => {
    const x = box.x + (box.w * m.step) / length;
    return { ...m, x, labelX: range(x), labelY, width };
  });
  const [left, right] = s <= step ? result : [result[1], result[0]];
  if (right.labelX - left.labelX < width + 4) {
    const center = (left.labelX + right.labelX) / 2;
    left.labelX = range(center - width / 2 - 2);
    right.labelX = range(left.labelX + width + 4);
    left.labelX = range(right.labelX - width - 4);
  }
  return result;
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
  ctx.save();
  ctx.font = mono;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  const spacing = f.scale < 25 ? 2 : f.scale > 115 ? 0.5 : 1;
  const max = Math.floor(f.limit / spacing);
  for (let n = -max; n <= max; n++) {
    const value = n * spacing;
    const y = f.cy - value * f.scale;
    ctx.fillStyle = '#9bafc9';
    ctx.fillText(String(value), box.x - 6, y);
    ctx.fillStyle = n === 0 ? '#91b0d481' : '#7396bd29';
    ctx.fillRect(box.x, y, box.w, 1);
  }
  ctx.textAlign = 'center';
  const ticks = box.w < 270 ? 2 : 4;
  for (let n = 0; n <= ticks; n++) {
    const x = box.x + (box.w * n) / ticks;
    ctx.fillStyle = '#9bafc9';
    ctx.fillText(String(n / ticks), x, box.y + box.h + (f.small ? 12 : 18));
    ctx.fillStyle = '#7396bd29';
    ctx.fillRect(x, box.y, 1, box.h);
  }
  for (const { x, color, labelX, labelY, width, step, name } of guides) {
    const height = f.small ? 19 : 24;
    ctx.beginPath();
    ctx.moveTo(labelX, labelY + height / 2);
    ctx.lineTo(x, box.y);
    ctx.lineTo(x, box.y + box.h);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = color + 'bb';
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(labelX - width / 2, labelY - height / 2, width, height, 5);
    ctx.fillStyle = color + '18';
    ctx.fill();
    ctx.strokeStyle = color + '6a';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.font = f.small ? mono : '12px ui-monospace, monospace';
    ctx.fillStyle = color;
    ctx.fillText(name + ' ' + time(step), labelX, labelY + 0.6);
  }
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
  const label = guides.find(
    (m) => Math.abs(at.x - m.labelX) <= m.width / 2 + 1 && Math.abs(at.y - m.labelY) < (touch ? 18 : 13),
  );
  const near = guides.reduce((a, b) => (Math.abs(at.x - a.x) < Math.abs(at.x - b.x) ? a : b));
  const guide =
    label ?? (contains(box, at, 6) && Math.abs(at.x - near.x) < (touch ? 16 : 8) ? near : undefined);
  if (guide) {
    const offset = at.x - guide.x;
    return {
      cursor: 'ew-resize',
      drag: ({ x }) => {
        const u = Math.min(1, Math.max(0, (x - offset - box.x) / box.w));
        set(guide.field, Math.round(u * (stride - 1)));
      },
    };
  }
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
