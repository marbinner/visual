import type { Chart } from './chart.ts';
import type { Context2D } from './types.ts';

// A single transparent layer serves all scatter panels on one canvas. Work
// in physical pixels so small movements and partial edge coverage survive.
const layers = new WeakMap<Context2D, { layer: Context2D; image: ImageData }>();
const maxPixels = 1_200_000;

function buffer(ctx: Context2D, width: number, height: number) {
  let cached = layers.get(ctx);
  if (
    cached &&
    cached.image.width >= width &&
    cached.image.height >= height &&
    cached.image.width * cached.image.height <= 4 * width * height
  )
    return cached;
  // Leave room for adjoining panels that differ by a pixel.
  const canvas = ctx.canvas.ownerDocument.createElement('canvas');
  canvas.width = Math.ceil(width / 32) * 32;
  canvas.height = Math.ceil(height / 32) * 32;
  const layer = canvas.getContext('2d');
  if (!layer) return;
  cached = { layer, image: layer.createImageData(canvas.width, canvas.height) };
  layers.set(ctx, cached);
  return cached;
}

export function rasterCloud(
  c: Chart,
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  color: string,
  stride: number,
  size: number,
) {
  const { ctx, box } = c;
  if (x.length < 3000 * stride || !/^#[a-f\d]{6}([a-f\d]{2})?$/i.test(color)) return false;
  const m = ctx.getTransform();
  if (
    m.b ||
    m.c ||
    m.a <= 0 ||
    m.d <= 0 ||
    ctx.globalAlpha !== 1 ||
    ctx.globalCompositeOperation !== 'source-over'
  )
    return false;
  const left = Math.floor(m.a * box.x + m.e);
  const top = Math.floor(m.d * box.y + m.f);
  const width = Math.ceil(m.a * (box.x + box.w) + m.e) - left;
  const height = Math.ceil(m.d * (box.y + box.h) + m.f) - top;
  // On large displays the upload can cost more than the native draw calls.
  if (width * height > Math.min(maxPixels, (180 * x.length) / stride)) return false;
  const cache = buffer(ctx, width, height);
  if (!cache) return false;
  const { layer, image } = cache;
  const red = parseInt(color.slice(1, 3), 16);
  const green = parseInt(color.slice(3, 5), 16);
  const blue = parseInt(color.slice(5, 7), 16);
  const alpha = color.length === 9 ? parseInt(color.slice(7), 16) / 255 : 1;
  const w = m.a * size,
    h = m.d * size;
  const data = image.data;
  data.fill(0);
  for (let i = 0; i < x.length; i += stride) {
    const u = c.px(x[i]) * m.a + m.e - left - w / 2;
    const v = c.py(y[i]) * m.d + m.f - top - h / 2;
    const right = Math.min(u + w, width),
      bottom = Math.min(v + h, height);
    for (let row = Math.max(0, Math.floor(v)); row < bottom; row++) {
      const opacity = alpha * (Math.min(row + 1, bottom) - Math.max(row, v));
      for (let col = Math.max(0, Math.floor(u)); col < right; col++) {
        const coverage = opacity * (Math.min(col + 1, right) - Math.max(col, u));
        const p = (row * image.width + col) * 4;
        data[p] = red;
        data[p + 1] = green;
        data[p + 2] = blue;
        // Same color, source over. Dense regions accumulate opacity.
        data[p + 3] += (255 - data[p + 3]) * coverage;
      }
    }
  }
  layer.putImageData(image, 0, 0);
  ctx.save();
  ctx.resetTransform();
  ctx.drawImage(layer.canvas, left, top);
  ctx.restore();
  return true;
}
