import { fmt, panels, gold } from '../../../rendering/chart.ts';
import {
  axes,
  grid,
  sample2,
  scatter,
  contour,
  covarianceOf,
  type Matrix,
} from '../../../rendering/linear.ts';
import type { Point } from '../../../rendering/projection.ts';
import type { Formula } from '../../../runtime/api.ts';
import type { Illustration } from '../../../runtime/lab.ts';

export const timeline = {
  start: 100,
  last: 100,
  rate: 25,
  label: 'Transformation progress',
  format: (n: number) => n + '%',
};
export function blend(source: Matrix, target: Matrix, t: number): Matrix {
  return source.map((x, i) => (1 - t) * x + t * target[i]) as Matrix;
}
function near(x: number) {
  return x !== 0 && Math.abs(x) < 1e-6 ? '≈0' : fmt(x);
}
export function matrix(symbol: string, [a, b, c, d]: Matrix, t: number): Formula {
  return {
    symbol,
    rows: [
      [near(a), near(b)],
      [near(c), near(d)],
    ],
    suffix: 't = ' + t,
  };
}

export function compare(
  data: Float32Array,
  show: boolean,
  start: Matrix,
  end: Matrix,
  labels: [string, string],
  formula: Formula,
  shift: Point = [0, 0],
): Illustration<unknown> {
  const input = sample2(data, start);
  const output = sample2(data, end, shift);
  const { xx, xy, yy } = covarianceOf(end);
  const det = end[0] * end[3] - end[1] * end[2];
  const bound = ([a, b, c, d]: Matrix) => Math.max(Math.hypot(a, b), Math.hypot(c, d));
  const range = Math.max(
    2.6,
    bound(start) * 2.85,
    bound(end) * 2.85 + Math.max(Math.abs(shift[0]), Math.abs(shift[1])),
  );
  return {
    title: 'Output covariance',
    metrics: [
      ['Variance X', fmt(xx)],
      ['Variance Y', fmt(yy)],
      ['Covariance', near(xy)],
      ['√det Σ', near(Math.abs(det))],
    ],
    formula,
    evidence:
      'Sample variances ' +
      fmt(output.xx) +
      ' and ' +
      fmt(output.yy) +
      ' · Covariance ' +
      fmt(output.xy),
    draw(frame) {
      const [a, b] = panels(frame, 0.5, true);
      for (const [box, A, label, sample, origin] of [
        [a, start, labels[0], input, [0, 0] as Point],
        [b, end, labels[1], output, shift],
      ] as const) {
        const c = scatter(frame, box, label, '', range, show ? sample : undefined);
        grid(c, A, origin);
        contour(c, A, 2, undefined, origin);
        axes(c, A, origin);
        c.marker(...origin, gold, 3.5);
        if (show) c.marker(sample.x[0], sample.y[0], gold, 5.5);
        c.end();
      }
    },
  };
}
