import type { Canvas, GL, GPU } from '../types.ts';

// Rows x and y map the homogeneous world point (u,v,w,1) to CSS pixels.
// A highlighted slab in the third coordinate follows the camera exactly.
export interface CloudFrame {
  width: number;
  height: number;
  dpr: number;
  x: [number, number, number, number];
  y: [number, number, number, number];
  center: number;
  half: number;
  opacity: number;
  radius: number;
}
export interface CloudDriver {
  upload(data: Float32Array<ArrayBuffer>): void;
  draw(frame: CloudFrame): void;
}
export function uniforms(f: CloudFrame) {
  return new Float32Array([
    ...f.x,
    ...f.y,
    2 / f.width,
    -2 / f.height,
    f.dpr,
    f.radius,
    f.center,
    f.half,
    f.opacity,
    0,
  ]);
}

function software({ canvas, ctx }: Canvas): CloudDriver {
  let image: ImageData, source: Float32Array;
  return {
    upload(data) {
      source = data;
    },
    draw({ x, y, dpr, center, half, opacity, radius }) {
      const { width, height } = canvas;
      if (image?.width !== width || image.height !== height) image = new ImageData(width, height);
      const rgba = image.data;
      // Opaque dark background, filled as packed RGBA without reading Canvas.
      const color = new Uint8Array([13, 26, 47, 255]);
      new Uint32Array(rgba.buffer).fill(new Uint32Array(color.buffer)[0]);
      const [a, b, c, d] = x.map((t) => t * dpr),
        [e, f, g, h] = y.map((t) => t * dpr);
      const size = Math.max(1, Math.round(1.45 * radius * dpr));
      const shift = size / 2;
      for (let i = 0; i < source.length; i += 3) {
        const u = source[i],
          v = source[i + 1],
          w = source[i + 2];
        const px = Math.round(a * u + b * v + c * w + d - shift),
          py = Math.round(e * u + f * v + g * w + h - shift);
        if (px < 0 || py < 0 || px + size > width || py + size > height) continue;
        const hit = Math.abs(w - center) <= half;
        const alpha = hit ? Math.min(0.98, opacity * 3) : opacity;
        const r = hit ? 255 : 79,
          t = hit ? 196 : 190,
          k = hit ? 119 : 249;
        for (let j = 0; j < size; j++) {
          let index = ((py + j) * width + px) * 4;
          for (let l = 0; l < size; l++, index += 4) {
            rgba[index] += (r - rgba[index]) * alpha;
            rgba[index + 1] += (t - rgba[index + 1]) * alpha;
            rgba[index + 2] += (k - rgba[index + 2]) * alpha;
          }
        }
      }
      ctx.putImageData(image, 0, 0);
    },
  };
}

export const cloudRenderers = {
  canvas: software,
  webgl2: async (c: GL) => (await import('./webgl.ts')).webgl(c),
  webgpu: async (c: GPU) => (await import('./webgpu.ts')).webgpu(c),
};
