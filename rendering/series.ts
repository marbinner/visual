import { contains, split } from './panels.ts';
import type { Bounds, Point } from './projection.ts';
import { drawTrails, type Trails } from './trails/index.ts';
import type { Context2D } from './types.ts';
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

export function pathFrame(w: number, h: number, dpr: number, panel: Bounds, limit: number) {
  const small = panel.h < 270;
  const top = small ? 51 : 78;
  // Exact interpolation of nearby targets can produce very large excursions.
  // Size the margin for a signed tick at the current scale.
  const margin = panel.w < 340 ? 22 : 34;
  const left = Math.max(margin, 16 + 7 * String(Math.floor(limit)).length);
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
export type PathFrame = ReturnType<typeof pathFrame>;

export type LinkedPanels = ReturnType<typeof split> & { paths: PathFrame };

// Render the fixed path ensemble in the first panel. Reuse its layout for
// annotations, pointer hits and the linked plot in the second panel.
export function linkedPaths() {
  const draw = drawTrails();
  let driver: Trails, vertices: Float32Array, panels: LinkedPanels;
  return (
    { renderer, w, h, dpr }: { renderer: { driver: Trails }; w: number; h: number; dpr: number },
    data: Float32Array<ArrayBuffer>,
    stride: number,
    limit: number,
  ) => {
    const f = panels?.paths;
    const resize = !f || f.w !== w || f.h !== h || f.dpr !== dpr || f.limit !== limit;
    if (resize) {
      const layout = split(w, h);
      panels = { ...layout, paths: pathFrame(w, h, dpr, layout.first, limit) };
    }
    if (resize || renderer.driver !== driver || vertices !== data) {
      const count = data.length / 4 / stride;
      draw(renderer.driver, data, panels.paths, stride, 1, Math.min(0.58, 0.32 * Math.sqrt(64 / count)));
      driver = renderer.driver;
      vertices = data;
    }
    return panels;
  };
}

export function markers(f: PathFrame, stride: number, { s, step }: { s: number; step: number }) {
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

export function drawTimeAxes(
  ctx: Context2D,
  f: PathFrame,
  guides: ReturnType<typeof markers>,
  steps: number,
) {
  const box = f.clip;
  ctx.save();
  ctx.font = mono;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  // Round large ticks to a multiple of 1, 2 or 5 instead of the nearest pixel.
  const target = 32 / f.scale;
  const power = 10 ** Math.floor(Math.log10(target));
  const factor = target / power;
  const spacing =
    f.scale < 12
      ? power * (factor <= 1 ? 1 : factor <= 2 ? 2 : factor <= 5 ? 5 : 10)
      : f.scale < 25
        ? 2
        : f.scale > 115
          ? 0.5
          : 1;
  const max = Math.floor(f.limit / spacing);
  for (let n = -max; n <= max; n++) {
    const value = n * spacing;
    const y = f.cy - value * f.scale;
    ctx.fillStyle = '#9bafc9';
    ctx.fillText(String(value), box.x - 6, y, box.x - 8);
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
    ctx.fillText(name + ' ' + (step / steps).toFixed(3), labelX, labelY + 0.6);
  }
  ctx.restore();
}

export function markerHit(
  at: { x: number; y: number; type: string },
  f: PathFrame,
  guides: ReturnType<typeof markers>,
  stride: number,
  set: (field: 's' | 'step', value: number) => void,
) {
  const box = f.clip,
    touch = at.type === 'touch';
  const label = guides.find(
    (m) => Math.abs(at.x - m.labelX) <= m.width / 2 + 1 && Math.abs(at.y - m.labelY) < (touch ? 18 : 13),
  );
  const near = guides.reduce((a, b) => (Math.abs(at.x - a.x) < Math.abs(at.x - b.x) ? a : b));
  const guide =
    label ?? (contains(box, at, 6) && Math.abs(at.x - near.x) < (touch ? 16 : 8) ? near : undefined);
  if (guide) {
    const offset = at.x - guide.x;
    return {
      near,
      handle: {
        cursor: 'ew-resize',
        drag: ({ x }: { x: number }) => {
          const u = Math.min(1, Math.max(0, (x - offset - box.x) / box.w));
          set(guide.field, Math.round(u * (stride - 1)));
        },
      },
    };
  }

  return { near };
}
