import { num, factor } from './draw.ts';
import { Program, gate, type Model, type Cell } from './model.ts';
export const branches = ['square', 'tanh', 'relu'] as const;
export type Branch = (typeof branches)[number];
export function scalar(model: Model, kind: Branch) {
  const g = new Program();
  const x = g.input('x', '', [], [0]);
  const target = g.input('t', '', [], [0]);
  const q =
    kind === 'square'
      ? g.tensor('q', '', [], () => [[x.cells[0], x.cells[0]]])
      : g.unary('q', x, gate[kind]);
  const y = g.tensor('y', '', [], () => [[q.cells[0]], [x.cells[0]]]);
  const r = g.tensor('r', '', [], () => [[y.cells[0]], [target.cells[0], undefined, -1]]);
  const loss = g.tensor('L', '', [], () => [[r.cells[0], r.cells[0], 0.5]]);
  const nodes = [x, q, y, r, loss].map((t) => t.cells[0]);
  const run = g.compile(model);
  run.push(nodes[0], 1);
  run.pull(nodes[4], 1);
  const op = kind === 'square' ? 'x²' : kind === 'tanh' ? 'tanh(x)' : 'ReLU(x)';
  const rule = kind === 'square' ? '2x' : kind === 'tanh' ? '1 − q²' : '1[x > 0]';
  return (input: number, t: number, step: number) => {
    run.input(nodes[0], input);
    run.input(target.cells[0], t);
    run.run();
    const values = nodes.map(run.value);
    const tangents = nodes.map(run.tangent);
    const local = (c: Cell, to: Cell) =>
      c.uses.reduce((s, u) => (u.to === to ? s + run.slope(u) : s), 0);
    const derivative = local(nodes[0], nodes[1]);
    const direct = run.grad(nodes[2]);
    const indirect = run.grad(nodes[1]) * derivative;
    // A partial adjoint contains only the uses reached so far by reverse
    // traversal. Reconstruct it even when the viewer seeks backwards.
    const received = nodes.map((node, i) => {
      if (step < 5) return undefined;
      if (i === 4) return 1;
      const reached = node.uses.filter((u) => step >= 10 - nodes.indexOf(u.to));
      return reached.length ? reached.reduce((s, u) => s + run.grad(u.to) * run.slope(u), 0) : undefined;
    });
    const gradient = run.grad(nodes[0]);
    const [xv, qv, yv, rv, lv] = values.map((n) => num(n, 4));
    const [title, math, why] = [
      [
        'Start with the input',
        'x = ' + xv + '     t = ' + num(t),
        'The computation will use x twice. One branch applies a function and one carries x directly to the sum. The target t is held fixed.',
      ],
      [
        'Evaluate the branch',
        'q = ' + op + ' = ' + qv,
        'Save the input and the branch output. They will determine the local derivative on the way back.',
      ],
      [
        'Meet at the sum',
        'y = ' + qv + ' + ' + factor(input) + ' = ' + yv,
        'The sum joins two paths from the same input. A change to either path changes y.',
      ],
      [
        'Compare with the target',
        'r = ' + yv + ' − ' + factor(t) + ' = ' + rv,
        'The sign tells you which side of the target the prediction landed on.',
      ],
      [
        'Compute the loss',
        'L = ½ × ' + factor(values[3]) + '² = ' + lv,
        'The forward pass has produced one number. Now ask how much this loss changes per unit change in x.',
      ],
      [
        'Seed the backward pass',
        '∂L/∂L = 1',
        'A one-unit change in the loss is a one-unit change in itself. This seed starts the reverse calculation.',
      ],
      [
        'Move through the square',
        '∂L/∂r = 1 × r = ' + rv,
        'The derivative of half the squared residual is r. Its sign recovers information the square hid.',
      ],
      [
        'Move through subtraction',
        '∂L/∂y = ' + rv + ' × 1 = ' + rv,
        'Subtracting a fixed target has slope one with respect to y. The incoming derivative passes through unchanged.',
      ],
      [
        'Send the gradient down both paths',
        '∂L/∂q = ' + rv + '     direct = ' + rv,
        'The sum has two inputs with slope one. The direct path has reached x. Its derivative is still partial because q also depends on x.',
      ],
      [
        'Add both contributions',
        '∂L/∂x = ' + rv + ' + ' + factor(direct) + ' × ' + factor(derivative) + ' = ' + num(gradient, 4),
        'The branch slope ' +
          rule +
          ' is ' +
          num(derivative, 4) +
          '. Multiply by its incoming gradient, then add the direct contribution.' +
          (kind === 'relu' && input === 0
            ? ' At the ReLU kink the implementation chooses slope zero.'
            : ''),
      ],
    ][step];
    return {
      kind,
      op,
      values,
      tangents,
      received,
      derivative,
      direct,
      indirect,
      gradient,
      title,
      math,
      why,
      step,
    };
  };
}
export type Pass = ReturnType<ReturnType<typeof scalar>>;
