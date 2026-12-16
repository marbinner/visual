import type { Canvas } from '../../../runtime/api.ts';
import type { GaussianModel } from './model.ts';
import type { GaussianDriver } from './plot.ts';
// Only one opaque bitmap crosses the Wasm boundary. Reuse the view unless
// a resize or Wasm memory growth invalidates its backing store.
export function software({ canvas, ctx, model }: Canvas<GaussianModel>): GaussianDriver {
  let image: ImageData;
  return {
    draw({ dpr, cx, cy, x, y, peak }, radius, alpha) {
      const { width, height } = canvas;
      const address = model.rasterize(
        width,
        height,
        cx * dpr,
        cy * dpr,
        x[0] * dpr,
        x[1] * dpr,
        y[0] * dpr,
        y[1] * dpr,
        peak * dpr,
        dpr,
        radius * dpr,
        alpha,
      );
      if (!address) throw new Error('Unsupported bitmap dimensions');
      if (
        image?.width !== width ||
        image.height !== height ||
        image.data.buffer !== model.memory.buffer ||
        image.data.byteOffset !== address
      ) {
        const pixels = new Uint8ClampedArray(model.memory.buffer, address, 4 * width * height);
        image = new ImageData(pixels, width, height);
      }
      ctx.putImageData(image, 0, 0);
    },
  };
}
