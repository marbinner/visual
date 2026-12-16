import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { uniforms } from '../families/probability/web/geometry.ts';
import { frame } from '../families/probability/web/plot.ts';

const camera = { angle: 0, tilt: 0, dx: 0, dy: 0, zoom: 1 };

test('Wasm samples projected through the plot matrix have the requested covariance', async () => {
  const bytes = await readFile(new URL('../dist/families/probability/model.wasm', import.meta.url));
  const {
    instance: { exports: model },
  } = await WebAssembly.instantiate(bytes);
  const count = 100_000;
  const address = model.sample(count, 0);
  const samples = new Float32Array(model.memory.buffer, address, 3 * count);
  for (const rho of [-0.98, -0.7, 0, 0.7, 0.98]) {
    const f = frame(991, 678, 1, { view: '2d', sx: 2, sy: 0.5, rho }, camera);
    let xx = 0,
      xy = 0,
      yy = 0;
    for (let i = 0; i < samples.length; i += 3) {
      const x = (f.x[0] * samples[i] + f.y[0] * samples[i + 1]) / f.scale;
      const y = -(f.x[1] * samples[i] + f.y[1] * samples[i + 1]) / f.scale;
      xx += x * x;
      xy += x * y;
      yy += y * y;
    }
    assert.ok(Math.abs(xx / count - 4) < 0.025);
    assert.ok(Math.abs(xy / count - rho) < 0.025);
    assert.ok(Math.abs(yy / count - 0.25) < 0.025);
  }
});

test('GPU uniforms put the surface, contours and samples in the same coordinates', () => {
  for (const angle of [-3.5, -0.5, 0, 2.1]) {
    const f = frame(
      1080,
      720,
      1.5,
      { view: '3d', sx: 1.4, sy: 0.9, rho: -0.72 },
      { ...camera, angle, tilt: 0.46 },
    );
    const m = uniforms(new Float32Array(16), f, 1.8, 0.6);
    const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-4, a + ' vs ' + b);
    const u = 0.8,
      v = -1.3;
    const height = Math.exp(-0.5 * (u * u + v * v));
    const x = f.x[0] * u + f.y[0] * v;
    const y = f.x[1] * u + f.y[1] * v;
    close(((1 + m[0] + m[4] * u + m[6] * v) * f.w) / 2, f.cx + x);
    close(((1 - m[1] - m[5] * u - m[7] * v - m[11] * height) * f.h) / 2, f.cy + y - f.peak * height);
    // The surface uses a rotated standard normal. Inverting that rotation
    // must preserve both the Mahalanobis radius and the density.
    const depth = (-2 * y) / (f.h * m[10]);
    const across = ((2 * x) / f.w - m[9] * depth) / m[8];
    close(across * across + depth * depth, u * u + v * v);
  }
});
