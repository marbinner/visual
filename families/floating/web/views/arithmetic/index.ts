export { contract } from '../../model.ts';
import { choice } from '../../../../../runtime/lab.ts';
import { operation, binary, ledger, ops, type Op } from '../../arithmetic.ts';
import { decimal, show, err, relative } from '../../exact.ts';
import { dtype, rounding, p2 } from '../../formats.ts';
import {
  base,
  lesson,
  edit,
  button,
  box,
  mint,
  blue,
  white,
  dim,
  gold,
  rose,
  pair,
  guide,
  limit,
  edge,
  decimalField,
  links,
} from '../../ui.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype(),
    op: choice('Operation', ['add', 'sub', 'mul', 'div'], 'add', [
      '+   Add',
      '−   Subtract',
      '×   Multiply',
      '÷   Divide',
    ]),
    rounding,
  },
  storage: {
    left: decimalField('1.5'),
    right: decimalField('0.1875'),
    phase: choice('Stage', [0, 1, 2, 3], 1),
  },
} as const;
export const create = lesson(config, (ctx, bar) => {
  const a = edit('A', (t) => ctx.set('left', t)),
    b = edit('B', (t) => ctx.set('right', t));
  let stage = 0;
  const seek = (i: number) => ctx.set('phase', limit(i, 0, 3) as 0 | 1 | 2 | 3);
  const preset = (x: string, y: string, op: Op) => {
    ctx.set('left', x);
    ctx.set('right', y);
    ctx.set('op', op);
    seek(3);
  };
  bar.append(
    a.line,
    b.line,
    button('‹', () => seek(stage - 1), 'Previous stage'),
    button('›', () => seek(stage + 1), 'Next stage'),
    button('0.1 + 0.2', () => preset('0.1', '0.2', 'add')),
    button('1 ÷ 3', () => preset('1', '3', 'div')),
    links(ctx, { 'float-cancellation': 'Subtract nearby values', 'float-fma': 'Fuse a product' }),
  );
  return {
    shortcuts: [
      pair('Previous or next stage', (n) => seek(stage + n)),
      guide('Edit operand A', () => a.input.select()),
    ],
    inspect(s, f) {
      stage = s.phase;
      a.show(s.left);
      b.show(s.right);
      const x = decimal(s.left),
        y = decimal(s.right);
      const { first, second, exact, before, result, align, i, j, k, tail, special } = operation(
        f,
        s.op,
        x,
        y,
        s.rounding,
      );
      const short = (v: typeof x) => show(v, 17, true);
      const shift = align
        ? 'Shift ' + (i >= j ? 'B' : 'A') + ' right by ' + Math.abs(i - j) + ' bits'
        : s.op === 'mul'
          ? 'Add exponents'
          : 'Subtract exponents';
      const msg = [
        'Round the inputs separately. A stored decimal can already differ from the number you typed.',
        align
          ? 'Match exponents before adding or subtracting. Shifting a significand right and increasing its exponent by the same amount preserves its value.'
          : s.op === 'mul'
            ? 'Multiply the significands and add the exponents. Two numbers in [1, 2) can give a product as large as almost four.'
            : 'Divide the significands and subtract the exponents. A remainder can generate more digits than will fit.',
        'Shift the leading 1 back to the units position where possible. The tail records the guard, round and sticky bits after the last place.',
        tail.r
          ? tail.inc
            ? 'Increment the retained magnitude by one step.'
            : 'Keep the retained magnitude and discard the tail.'
          : 'No tail remains. Check the input effect to see whether any error came from storing A or B.',
      ][stage];
      const lines = ['Store', 'Align', 'Normalize', 'Round'];
      if (!align) lines[1] = 'Combine';
      const tip = special
        ? 'This operation encounters a special value. Check if an input overflowed or the stored divisor is zero. A finite-only format has no code for NaN.'
        : msg;
      const input = (v: typeof first, e: number) =>
        binary(v.x, stage === 1 && align ? k : e, f.m + (stage === 1 ? 3 : 0));
      return {
        title: lines[stage] + ' · ' + f.name,
        formula: 'result ' + (result.kind === 'invalid' ? 'undefined' : short(result.x)),
        hint: 'Select a stage · , . step · i edit · [ ] formats',
        rows: [
          ['Exact target', short(exact)],
          ['Input effect', err(exact, before)],
          ['Final rounding', err(before, result.x)],
          ['Total error', err(exact, result.x)],
          ['Relative error', relative(exact, result.x)],
        ],
        evidence: tip + ' FP8 saturates. An ellipsis skips digits.',
        extra: ledger([
          ['Stored A', first.x],
          ['Stored B', second.x],
          ['Exact target', exact],
          ['Before rounding', before],
          ['Result', result.x],
        ]),
        draw(d) {
          const { w, h } = d,
            p = w < 550 ? 10 : 24;
          const width = (w - p * 2) / 4;
          for (const [ii, t] of lines.entries()) {
            const active = ii === stage;
            const bounds = box(p + width * ii, 10, width - 4, 31);
            d.box(bounds, active ? mint + '25' : edge + '70', active ? mint + '80' : undefined);
            d.text(
              ii + 1 + '  ' + t,
              bounds.x + bounds.w / 2,
              25,
              active ? mint : dim,
              w < 550 ? 11 : 14,
              width - 11,
              'center',
              'bold',
            );
            d.target(bounds, () => seek(ii));
          }
          const showLine = (n: number, l: string, word: string, val: string, color: string) => {
            const y = h * (0.23 + 0.194 * n);
            const wide = w > 670,
              tw = wide ? w * 0.46 : w * 0.71;
            d.text(l, p, y, dim, wide ? 14 : 12, w * (wide ? 0.15 : 0.19), 'left', 'bold');
            d.text(
              word,
              wide ? w * 0.418 : w * 0.6,
              y - (wide ? 0 : 10),
              color,
              wide ? 18 : 14,
              tw,
              'center',
              'mono',
            );
            d.text(
              val,
              w - p,
              y + (wide ? 0 : 12),
              white,
              wide ? 15 : 13,
              w * (wide ? 0.29 : 0.68),
              'right',
              'mono',
            );
          };
          showLine(0, 'A', input(first, i), short(first.x), blue);
          showLine(1, ops[s.op] + '  B', input(second, j), short(second.x), blue);
          d.line(p, h * 0.515, w - p, h * 0.515, edge);
          const top = stage < 2 ? k : tail.k;
          showLine(
            2,
            'Before',
            stage === 0 ? 'on stored inputs' : binary(before, top, f.m + 3),
            short(before),
            gold,
          );
          showLine(3, 'Result', binary(result.x, result.k, f.m), short(result.x), mint);
          const bottom = special
            ? 'Check the stored inputs'
            : stage === 0
              ? 'Round A and B to ' + f.name
              : stage === 1
                ? shift + '    ·    scale ' + p2(k)
                : stage === 2
                  ? 'Scale ' + p2(k) + ' → ' + p2(tail.k) + '     G R S  ' + tail.grs
                  : 'Final rounding error    ' + err(before, result.x);
          d.text(bottom, w / 2, h * 0.943, stage === 3 ? rose : white, 14, w - 22, 'center', 'mono');
        },
      };
    },
  };
});
