import type { GaussianFrame } from './plot.ts';
// A fixed mesh of the standard Gaussian. Orbiting and changing covariance
// move its vertices with uniforms, without rebuilding or uploading the mesh.
export function surfaceMesh() {
  const n = 112;
  const side = n + 1;
  const positions = new Float32Array(side * side * 3);
  const indices = new Uint16Array(n * n * 6);
  let index = 0;
  for (let j = 0; j <= n; j++) {
    // Far to near. Positive camera depth projects toward the top of the plot.
    const v = 3.25 - (6.5 * j) / n;
    for (let i = 0; i <= n; i++) {
      const u = (6.5 * i) / n - 3.25;
      const k = j * side + i;
      positions[k * 3] = u;
      positions[k * 3 + 1] = v;
      positions[k * 3 + 2] = Math.exp(-0.5 * (u * u + v * v));
      if (i === n || j === n) continue;
      indices[index++] = k;
      indices[index++] = k + side;
      indices[index++] = k + 1;
      indices[index++] = k + 1;
      indices[index++] = k + side;
      indices[index++] = k + side + 1;
    }
  }
  return { positions, indices };
}

// Identical 64-byte frame layout for WebGL2 and WebGPU. Convert screen
// coordinates to clip space once, including the screen-space y inversion.
export function uniforms(
  out: Float32Array<ArrayBuffer>,
  { w, h, cx, cy, x, y, peak, dpr }: GaussianFrame,
  radius: number,
  alpha: number,
) {
  const depth = Math.hypot(x[1], y[1]);
  const skew = -(x[0] * x[1] + y[0] * y[1]) / depth;
  const width = Math.abs(x[0] * y[1] - x[1] * y[0]) / depth;
  const rows = Math.max(18, Math.min(40, Math.round(depth * 1.3)));
  out[0] = (2 * cx) / w - 1;
  out[1] = 1 - (2 * cy) / h;
  out[2] = (2 * radius) / w;
  out[3] = (2 * radius) / h;
  out[4] = (2 * x[0]) / w;
  out[5] = (-2 * x[1]) / h;
  out[6] = (2 * y[0]) / w;
  out[7] = (-2 * y[1]) / h;
  out[8] = (2 * width) / w;
  out[9] = (2 * skew) / w;
  out[10] = (2 * depth) / h;
  out[11] = (2 * peak) / h;
  out[12] = rows / 3.2;
  out[13] = alpha;
  out[14] = dpr;
  out[15] = 2 * radius * dpr;
  return out;
}
