import type { State } from './config.ts';
import type { History } from './program.ts';
export const intervals = 160;

// Probe a frozen parameter vector. Numerical differences and the curve
// see the same loss as training. No optimizer step occurs here.
export function inspectPoint(
  n: History,
  s: Pick<State, 'weight' | 'offset' | 'activation'>,
  second: boolean,
) {
  const { run, weights, loss, z } = n;
  const active = weights[s.weight];
  const base = run.value(active);
  const value = base + s.offset;
  const move = (delta: number) => {
    run.input(active, value + delta);
    run.run();
    return run.value(loss);
  };
  const y = move(0);
  const slope = run.grad(active);
  const gates = z.cells.map(run.value);
  const relu = s.activation === 'relu';
  const crossed = () => relu && z.cells.some((c, i) => run.value(c) > 0 !== gates[i] > 0);
  const checks = second
    ? []
    : Array.from({ length: 16 }, (_, power) => {
        const h = 10 ** -power;
        const hi = move(h);
        const right = crossed();
        const lo = move(-h);
        const left = crossed();
        const forward = (hi - y) / h,
          central = (hi - lo) / (2 * h);
        return {
          h,
          hi,
          lo,
          forward,
          central,
          right,
          left,
          fError: Math.abs(slope - forward),
          cError: Math.abs(slope - central),
        };
      });
  const radius = second ? 2 : 3;
  const xAt = (i: number) => radius * ((2 * i) / intervals - 1);
  const curve = Array.from({ length: intervals + 1 }, (_, i) => move(xAt(i) - s.offset));
  move(0);
  const hessian: Float64Array[] = [];
  if (second) {
    // Differentiate the reverse pass in one basis direction at a time.
    // The grid needs all columns. One HVP alone takes a single pass.
    for (const c of weights) {
      run.push(c, 1);
      run.run();
      hessian.push(Float64Array.from(weights, run.curvature));
      run.push(c, 0);
    }
    run.run();
  }
  const curvature = hessian[s.weight]?.[s.weight] ?? 0;
  const linear = (x: number) => y + (x - s.offset) * slope;
  const quadratic = (x: number) => linear(x) + 0.5 * (x - s.offset) ** 2 * curvature;
  return {
    value,
    base,
    active,
    y,
    slope,
    checks,
    hessian,
    curvature,
    curve,
    xAt,
    radius,
    linear,
    quadratic,
    relu,
  };
}
export type Probe = ReturnType<typeof inspectPoint>;
