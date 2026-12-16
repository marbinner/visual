import type { Bounds } from '../projection.ts';
import type { Canvas, GL, GPU } from '../types.ts';

// All backends project an [x,y,z,time] point with two dot products.
export type TrailFrame = {
  w: number;
  h: number;
  dpr: number;
  cx: number;
  cy: number;
  x: readonly number[];
  y: readonly number[];
  clip?: Bounds;
};
export interface Trails {
  upload(data: Float32Array<ArrayBuffer>): void;
  draw(frame: TrailFrame, stride: number, count: number, time: number, opacity: number): void;
}
export const palette = ['#ffc66f', '#5be0d2', '#73a8ff', '#9e9afd', '#59d0fa'];
export const color = (path: number) => (path === 0 ? palette[0] : palette[1 + ((path - 1) % 4)]);

export function component(axis: readonly number[], p: Float32Array, i: number) {
  return axis[0] * p[i] + axis[1] * p[i + 1] + axis[2] * p[i + 2] + axis[3] * p[i + 3];
}

export function trail(
  ctx: CanvasRenderingContext2D,
  f: TrailFrame,
  data: Float32Array,
  start: number,
  step: number,
) {
  ctx.beginPath();
  ctx.moveTo(f.cx + component(f.x, data, start * 4), f.cy + component(f.y, data, start * 4));
  const end = (start + step) * 4;
  for (let i = start * 4 + 4; i <= end; i += 4) {
    ctx.lineTo(f.cx + component(f.x, data, i), f.cy + component(f.y, data, i));
  }
  ctx.stroke();
}

function canvas({ ctx }: Canvas): Trails {
  let data: Float32Array<ArrayBuffer>;
  return {
    upload(vertices) {
      data = vertices;
    },
    draw(f, stride, count, time, opacity) {
      const step = Math.round(time * (stride - 1));

      ctx.fillStyle = '#0d1a2f';
      ctx.fillRect(0, 0, f.w, f.h);
      ctx.save();
      if (f.clip) {
        const { x, y, w, h } = f.clip;
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
      }
      // Firefox can stroke thin trails much faster than wide, joined lines.
      // Dense bundles and background paths share one-device-pixel strokes.
      // Give individual foreground trails a minimum readable CSS width.
      const width = Math.max(
        count >= 48 || (f.clip && count >= 8) ? 0 : 0.85,
        Math.min(1.4, 0.99 / f.dpr),
      );
      ctx.lineWidth = width;
      ctx.lineJoin = 'round';
      ctx.globalAlpha = Math.min(1, opacity * Math.sqrt(1.4 / width));
      for (let path = 0; path < count; path++) {
        ctx.strokeStyle = color(path + 1);
        trail(ctx, f, data, path * stride, step);
      }
      ctx.restore();
    },
  };
}

// Cache the uploaded view by driver identity and input buffer. Weak keys
// avoid retaining a lost device when a fallback replaces it.
export function drawTrails(skip = 0) {
  const uploaded = new WeakMap<Trails, Float32Array>();
  return (
    driver: Trails,
    data: Float32Array<ArrayBuffer>,
    f: TrailFrame,
    stride: number,
    time: number,
    opacity: number,
  ) => {
    if (uploaded.get(driver) !== data) {
      driver.upload(data.subarray(skip * stride * 4));
      uploaded.set(driver, data);
    }
    driver.draw(f, stride, data.length / (4 * stride) - skip, time, opacity);
  };
}
export const trailRenderers = {
  canvas,
  webgl2: async (options: GL) => (await import('./webgl.ts')).webgl(options),
  webgpu: async (options: GPU) => (await import('./webgpu.ts')).webgpu(options),
};
