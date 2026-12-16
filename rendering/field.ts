import { clip, contains } from './panels.ts';
import {
  position,
  project,
  type Bounds,
  type Camera,
  type Point,
  type View,
  type Projection,
} from './projection.ts';
import { faces, raster, surfaceCell } from './surface.ts';
import type { Context2D } from './types.ts';

const palette = [
  [171, 139, 255],
  [85, 101, 182],
  [27, 48, 76],
  [31, 143, 158],
  [102, 222, 202],
  [243, 233, 150],
];
const stops = [-1, -0.42, 0, 0.25, 0.6, 1];
export function fieldColor(value: number) {
  const v = Math.max(-1, Math.min(1, value));
  let j = 1;
  while (v > stops[j]) j++;
  const t = (v - stops[j - 1]) / (stops[j] - stops[j - 1]);
  return palette[j].map((c, k) => Math.round(palette[j - 1][k] * (1 - t) + c * t));
}
const table = Array.from({ length: 513 }, (_, i) => fieldColor(i / 256 - 1));
// One palette for heatmaps and the surface, packed in ImageData byte order.
const paletteBytes = new Uint8ClampedArray(table.length * 3 * 4);
for (const [layer, shade] of [1, 0.86, 0.68].entries()) {
  table.forEach(([r, g, b], i) =>
    paletteBytes.set([r * shade, g * shade, b * shade, 255], 4 * (layer * table.length + i)),
  );
}
const colors = new Uint32Array(paletteBytes.buffer);
const inks = table.map((rgb) => 'rgb(' + rgb.join(',') + ')');
const index = (value: number) => Math.max(0, Math.min(512, Math.round(256 * (1 + value))));

export type FieldData = { values: Float32Array; size: number; revision: number; max: number };
function heatmap(canvas: HTMLCanvasElement, data: FieldData) {
  const { size, values, max } = data;
  if (canvas.width !== size) canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('Heatmap context unavailable');
  const pixels = ctx.createImageData(size, size);
  const packed = new Uint32Array(pixels.data.buffer);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      packed[j * size + i] = colors[index(values[(size - j - 1) * size + i] / max)];
    }
  }
  ctx.putImageData(pixels, 0, 0);
}

function location(f: Projection, { values, size, max }: FieldData, i: number, j: number) {
  const z = values[j * size + i] / max;
  return position(f, i / (size - 1) - 0.5, j / (size - 1) - 0.5, z * 0.5);
}

function surface(image: ImageData, f: Projection, data: FieldData, n: number, box: Bounds) {
  const stride = n + 1;
  const { values, size, max } = data;
  const grid: Point[] = [],
    screen: Point[] = [];
  const sites = Array.from({ length: stride }, (_, i) => Math.round((i / n) * (size - 1)));
  const rx = image.width / box.w,
    ry = image.height / box.h;
  const shades = new Float64Array(stride * stride);
  for (const j of sites)
    for (const i of sites) {
      const p = location(f, data, i, j);
      shades[grid.length] = 256 + values[j * size + i] * (256 / max);
      grid.push(p);
      screen.push([(p[0] - box.x) * rx, (p[1] - box.y) * ry]);
    }
  const triangle = raster(image, colors, rx);
  const indices = faces(n, f.xy, f.yy);
  for (let k = 0; k < indices.length; k += 3) {
    const a = indices[k],
      b = indices[k + 1],
      c = indices[k + 2];
    triangle(screen[a], screen[b], screen[c], shades[a], shades[b], shades[c]);
  }
  return { grid, sites, indices };
}

function axes(ctx: Context2D, f: Projection) {
  ctx.strokeStyle = '#98b9d68a';
  ctx.fillStyle = '#a7bdd6';
  ctx.font = '11px ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 1;
  if (f.surface) {
    const x = f.xy < 0 ? -0.5 : 0.5,
      y = f.yy < 0 ? -0.5 : 0.5;
    ctx.textAlign = 'center';
    for (const [axis, a, b] of [
      ['s', 0, 1.18 * y],
      ['t', 1.18 * x, 0],
    ] as const) {
      ctx.font = 'italic 16px Georgia,serif';
      ctx.fillText(axis, ...position(f, a, b));
    }
    return;
  }
  const left = f.cx - f.scale / 2,
    bottom = f.cy + f.scale / 2;
  ctx.strokeRect(left, bottom - f.scale, f.scale, f.scale);
  const ticks = f.scale < 180 ? 2 : 4;
  for (let k = 0; k <= ticks; k++) {
    const u = k / ticks;
    ctx.textAlign = 'center';
    ctx.fillText(String(u), left + u * f.scale, bottom + 13);
    ctx.textAlign = 'right';
    ctx.fillText(String(u), left - 6, bottom - u * f.scale);
  }
  ctx.font = 'italic 16px Georgia,serif';
  ctx.textAlign = 'center';
  ctx.fillText('s', left + f.scale + 12, bottom);
  ctx.fillText('t', left, bottom - f.scale - 12);
}

export function colorScale(ctx: Context2D, panel: Bounds, max: number) {
  const w = Math.min(166, panel.w - 128);
  if (w < 50) return;
  const x = panel.x + (panel.w - w) / 2,
    y = panel.y + panel.h - (panel.h < 270 ? 14 : 28);
  const ramp = ctx.createLinearGradient(x, y, x + w, y);
  for (const stop of stops) ramp.addColorStop((stop + 1) / 2, inks[index(stop)]);
  ctx.save();
  ctx.fillStyle = ramp;
  ctx.fillRect(x, y - 3, w, 6);
  ctx.fillStyle = '#b9cde1';
  ctx.fillRect(x + w / 2, y - 5, 1, 10);
  ctx.font = '11px ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'right';
  const label = max < 0.01 ? max.toExponential(1) : max.toFixed(2);
  ctx.fillText('−' + label, x - 7, y);
  ctx.textAlign = 'left';
  ctx.fillText(label, x + w + 7, y);
  ctx.restore();
}

export function fieldPlot() {
  const map = document.createElement('canvas'),
    mesh = document.createElement('canvas');
  let image: ImageData;
  let rasterRevision: number | undefined,
    surfaceKey = '',
    sampling: ReturnType<typeof surface>;
  return (ctx: Context2D, box: Bounds, data: FieldData, view: View, camera: Camera, motion: boolean) => {
    const spatial = view === '3d';
    const span = Math.min(box.w - (spatial ? 22 : 64), box.h - (spatial ? 14 : 42));
    const scale = spatial ? span * 0.68 : span;
    const f = project(box.w, box.h, 1, view, camera, scale, spatial ? 0.6 : 0.5);
    f.cx += box.x + (spatial ? 0 : 6);
    f.cy += box.y;
    ctx.save();
    clip(ctx, box);
    if (spatial) {
      const n = motion ? 32 : 64;
      const ratio = Math.min(ctx.getTransform().a, 2);
      const key = [data.revision, f.cx, f.cy, box.w, box.h, f.xx, f.yx, f.zy, n, ratio].join('/');
      if (key !== surfaceKey) {
        const width = Math.max(1, Math.round(box.w * ratio)),
          height = Math.max(1, Math.round(box.h * ratio));
        if (!image || image.width !== width || image.height !== height) {
          mesh.width = width;
          mesh.height = height;
          image = new ImageData(width, height);
        }
        const painter = mesh.getContext('2d');
        if (!painter) throw new Error('Surface context unavailable');
        sampling = surface(image, f, data, n, box);
        painter.putImageData(image, 0, 0);
        surfaceKey = key;
      }
      ctx.drawImage(mesh, box.x, box.y, box.w, box.h);
    } else {
      if (data.revision !== rasterRevision) {
        heatmap(map, data);
        rasterRevision = data.revision;
      }
      ctx.drawImage(map, f.cx - f.scale / 2, f.cy - f.scale / 2, f.scale, f.scale);
    }
    axes(ctx, f);
    ctx.restore();
    return {
      pixel: (i: number, j: number) => location(f, data, i, j),
      cell(at: { x: number; y: number }): Point | undefined {
        if (!contains(box, at)) return;
        if (!spatial) {
          const u = 0.5 + (at.x - f.cx) / f.scale,
            v = 0.5 - (at.y - f.cy) / f.scale;
          if (u < 0 || u > 1 || v < 0 || v > 1) return;
          return [Math.round(u * (data.size - 1)), Math.round(v * (data.size - 1))];
        }
        return surfaceCell(sampling, at);
      },
    };
  };
}
export type FieldPlot = ReturnType<ReturnType<typeof fieldPlot>>;
