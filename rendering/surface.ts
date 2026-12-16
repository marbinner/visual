import type { Point } from './projection.ts';

// A regular height field viewed from above can be painted in grid order,
// starting with the far corner on each axis. Store the triangle indices in
// that order so picking can visit the same triangles front to back.
export function faces(n: number, dx: number, dy: number) {
  const stride = n + 1;
  const indices = new Uint32Array(n * n * 6);
  let offset = 0;
  for (let row = 0; row < n; row++) {
    const j = dy < 0 ? n - 1 - row : row;
    for (let col = 0; col < n; col++) {
      const i = dx < 0 ? n - 1 - col : col;
      const a = j * stride + i,
        d = a + stride + 1;
      const first = dx + dy < 0 ? offset + 3 : offset;
      const second = dx + dy < 0 ? offset : offset + 3;
      indices[first] = a;
      indices[first + 1] = a + 1;
      indices[first + 2] = a + stride;
      indices[second] = d;
      indices[second + 1] = d - 1;
      indices[second + 2] = d - stride;
      offset += 6;
    }
  }
  return indices;
}

export type Surface = { grid: Point[]; sites: number[]; indices: Uint32Array };
export function surfaceCell(
  { grid, sites, indices }: Surface,
  { x, y }: { x: number; y: number },
): Point | undefined {
  const stride = sites.length;
  for (let k = indices.length - 3; k >= 0; k -= 3) {
    const a = indices[k],
      b = indices[k + 1],
      c = indices[k + 2];
    const [ax, ay] = grid[a],
      [bx, by] = grid[b],
      [cx, cy] = grid[c];
    if (
      x < Math.min(ax, bx, cx) ||
      x > Math.max(ax, bx, cx) ||
      y < Math.min(ay, by, cy) ||
      y > Math.max(ay, by, cy)
    )
      continue;
    const determinant = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(determinant) < 1e-8) continue;
    const u = ((x - ax) * (cy - ay) - (y - ay) * (cx - ax)) / determinant;
    const v = ((y - ay) * (bx - ax) - (x - ax) * (by - ay)) / determinant;
    if (u < -1e-8 || v < -1e-8 || u + v > 1.00000001) continue;
    // Each triangle starts at its right angle. The second and third
    // vertices are the horizontal and vertical neighbors respectively.
    const i = sites[a % stride],
      j = sites[Math.floor(a / stride)];
    return [
      Math.round(i + u * (sites[b % stride] - i)),
      Math.round(j + v * (sites[Math.floor(c / stride)] - j)),
    ];
  }
  return;
}

// Each regular cell is two triangles. Barycentric coordinates give both
// interpolated height and the pixel distance to either grid line. Painting
// directly into a reusable bitmap avoids thousands of Canvas draw calls.
export function raster(image: ImageData, colors: Uint32Array, dpr: number) {
  const { width, height } = image;
  const pixels = new Uint32Array(image.data.buffer);
  pixels.fill(0);
  const dim = colors.length / 3;
  function triangle(a: Point, b: Point, c: Point, z: number, p: number, q: number) {
    const x = a[0],
      y = a[1],
      bx = b[0] - x,
      by = b[1] - y,
      cx = c[0] - x,
      cy = c[1] - y;
    const determinant = bx * cy - by * cx;
    if (Math.abs(determinant) < 1e-8) return;
    const left = Math.max(0, Math.floor(Math.min(x, b[0], c[0])));
    const right = Math.min(width, Math.ceil(Math.max(x, b[0], c[0])));
    const top = Math.max(0, Math.floor(Math.min(y, b[1], c[1])));
    const bottom = Math.min(height, Math.ceil(Math.max(y, b[1], c[1])));
    if (left >= right || top >= bottom) return;
    const ux = cy / determinant,
      uy = -cx / determinant,
      vx = -by / determinant,
      vy = bx / determinant;
    const sx = 1 / (dpr * Math.sqrt(ux * ux + uy * uy)),
      sy = 1 / (dpr * Math.sqrt(vx * vx + vy * vy));
    const du = p - z,
      dv = q - z;
    for (let row = top; row < bottom; row++) {
      const dy = row + 0.5 - y;
      let u = (left + 0.5 - x) * ux + dy * uy,
        v = (left + 0.5 - x) * vx + dy * vy;
      let offset = row * width + left;
      for (let col = left; col < right; col++, offset++, u += ux, v += vx) {
        if (u < -1e-8 || v < -1e-8 || u + v > 1.00000001) continue;
        const edge = Math.min(u * sx, v * sy);
        const shade = edge > 0.72 ? 0 : edge > 0.34 ? dim : 2 * dim;
        const color = Math.max(0, Math.min(dim - 1, Math.round(z + du * u + dv * v)));
        pixels[offset] = colors[shade + color];
      }
    }
  }
  return triangle;
}
