import { type Surface, chart, type Chart, mint, blue, purple, gold } from './chart.ts';
import { rasterCloud } from './points.ts';
import type { Point, Bounds } from './projection.ts';

/** Row-major 2 × 2 matrix, applied to column vectors. */
export type Matrix = [number, number, number, number];
export const unit: Matrix = [1, 0, 0, 1];
export function multiply([a, b, c, d]: Matrix, [x, y, u, v]: Matrix): Matrix {
  return [a * x + b * u, a * y + b * v, c * x + d * u, c * y + d * v];
}
export function rotate(theta: number): Matrix {
  const c = Math.cos(theta),
    s = Math.sin(theta);
  return [c, -s, s, c];
}
export function map([a, b, c, d]: Matrix, x: number, y: number, shift: Point = [0, 0]): Point {
  return [a * x + b * y + shift[0], c * x + d * y + shift[1]];
}
export function covarianceOf([a, b, c, d]: Matrix) {
  return { xx: a * a + b * b, xy: a * c + b * d, yy: c * c + d * d };
}
export function sample2(data: Float32Array, [a, b, c, d]: Matrix, [dx, dy]: Point = [0, 0]) {
  const n = data.length / 3;
  const x = new Float64Array(n),
    y = new Float64Array(n);
  let sx = 0,
    sy = 0,
    xx = 0,
    xy = 0,
    yy = 0;
  for (let i = 0; i < n; i++) {
    const u = data[i * 3],
      v = data[i * 3 + 1];
    const p = (x[i] = a * u + b * v + dx),
      q = (y[i] = c * u + d * v + dy);
    sx += p;
    sy += q;
    xx += p * p;
    yy += q * q;
    xy += p * q;
  }
  const mx = sx / n,
    my = sy / n;
  return { x, y, mx, my, xx: xx / n - mx * mx, xy: xy / n - mx * my, yy: yy / n - my * my };
}
export type Sample = ReturnType<typeof sample2>;

export function cloud(
  c: Chart,
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  color = blue + '65',
  stride = 1,
) {
  const { ctx } = c;
  const w = x.length > 4000 ? 1.8 : x.length > 800 ? 2.4 : 3.2;
  if (rasterCloud(c, x, y, color, stride, w)) return;
  ctx.fillStyle = color;
  for (let i = 0; i < x.length; i += stride) {
    ctx.fillRect(c.px(x[i]) - w / 2, c.py(y[i]) - w / 2, w, w);
  }
}
export function contour(
  c: Chart,
  matrix: Matrix,
  r: number,
  color = mint,
  shift: Point = [0, 0],
  width = 1.6,
  dashed = false,
) {
  c.run(
    129,
    (i) => {
      const t = (i * Math.PI) / 64;
      return map(matrix, r * Math.cos(t), r * Math.sin(t), shift);
    },
    color,
    width,
    dashed,
  );
}
export function grid(c: Chart, A: Matrix, shift: Point = [0, 0], size = 2) {
  for (let i = -size; i <= size; i++) {
    const start = map(A, -size, i, shift),
      end = map(A, size, i, shift);
    c.line(...start, ...end, mint + '4f', 1);
    c.line(...map(A, i, -size, shift), ...map(A, i, size, shift), purple + '61', 1);
  }
}
export function vector(c: Chart, from: Point, to: Point, color = gold, marker = 4.5) {
  c.line(...from, ...to, color, 2);
  c.marker(...to, color, marker);
}
export function axes(c: Chart, A: Matrix, shift: Point = [0, 0]) {
  vector(c, shift, map(A, 1, 0, shift), mint);
  vector(c, shift, map(A, 0, 1, shift), purple);
}
export function scatter(
  frame: Surface,
  box: Bounds,
  title: string,
  info: string,
  range: number,
  points?: Pick<Sample, 'x' | 'y'>,
) {
  const c = chart(frame, box, { title, info, x: [-range, range], y: [-range, range], equal: true });
  if (points) cloud(c, points.x, points.y);
  return c;
}
