import { entries, type Input, type Snapshot } from './coupling.ts';
import {
  blue,
  purple,
  dim,
  gold,
  mint,
  rose,
  white,
  edge,
  tint,
  num,
  small,
  grid,
  rect,
  limit,
  type Board,
} from './draw.ts';

export type Selection = Input & { out: number; score: number };
type Actions = {
  entry: (i: number, x: number) => void;
  target: (i: number) => void;
  select: (i: number, j: number) => void;
};

export function compare(d: Board, soft: boolean, s: Selection, p: Snapshot, actions: Actions) {
  const { w, h } = d,
    phone = w < 592;
  const input = soft ? 'z' : 'x',
    output = soft ? 'p' : 'y';
  const start = phone ? 26 : 36,
    bottom = h - (phone ? 43 : 56);
  const right = phone ? w : w * 0.565;
  const split = phone ? start + (bottom - start) * 0.44 : bottom;
  const width = (right - 24) / 3;
  const rowHeight = Math.min(phone ? 46 : 72, (split - start - 24) / 3);
  const top = start + (split - start - 3 * rowHeight + 20) / 2;
  const unit = phone ? 11 : 13;
  const target = s.target;
  d.title((soft ? 'Target class ' : 'Selected feature ') + target, 'L = ' + small(p.value, 5));
  const labels = soft
    ? ['Logits  z', 'Probability  p', 'Gradient  ∂L/∂z']
    : ['Features  x', 'Normalized  y', 'Gradient  ∂L/∂x'];
  const maxGrad = Math.max(...p.grad.map(Math.abs), soft ? 1 : 1e-10);
  for (let k = 0; k < 3; k++) {
    const x = 18 + width * (k + 0.5),
      span = Math.min(width - 14, 156),
      left = x - span / 2;
    const c = [blue, mint, purple][k];
    d.text(labels[k], x, top - 12, c, unit, width - 4, 'center', 'bold');
    for (let i = 0; i < 3; i++) {
      const y = top + (i + 0.5) * rowHeight;
      const val = [p.input, p.output, p.grad][k][i];
      const v = k === 0 ? s[entries[i]] / 4 : k === 1 ? val / (soft ? 1 : 1.45) : val / maxGrad;
      const zero = k === 1 && soft ? left : x;
      const end = zero + v * span * (k === 1 && soft ? 1 : 0.5);
      const paint = k === 0 ? blue : v < 0 ? rose : c;
      const b = rect(left - 3, y - rowHeight * 0.44, span + 6, rowHeight * 0.88);
      if (k === 0) d.text(String(i), 10, y, i === s.score ? gold : dim, unit);
      const highlight = k === 0 ? i === s.score : k === 1 ? i === target : i === s.score;
      d.box(
        b,
        highlight ? tint(k === 1 ? mint : gold, 0.09) : '#14243b',
        highlight ? (k === 1 ? mint : gold) : undefined,
      );
      d.text(
        k === 0 ? num(val, 1) : small(val, 3),
        x,
        y - rowHeight * 0.12,
        white,
        unit + 1,
        span,
        'center',
        'mono',
      );
      const bar = y + rowHeight * 0.18;
      d.line(left, bar, left + span, bar, edge, 4);
      if (zero === x) d.line(zero, bar - 4, zero, bar + 4, dim, 1);
      d.line(zero, bar, end, bar, paint, 4);
      if (k === 0) {
        d.dot(end, bar, 4, paint);
        d.target(b, {
          cursor: 'ew-resize',
          drag: (a) =>
            actions.entry(i, Math.round(limit((8 * (d.world(a)[0] - x)) / span, -4, 4) * 10) / 10),
        });
      } else if (k === 1) d.target(b, () => actions.target(i));
      else d.target(b, () => actions.select(s.out, i));
    }
  }
  const block = phone
    ? rect(0, split + 4, w, bottom - split - 6)
    : rect(right, start, w - right, bottom - start - 4);
  if (phone) d.line(0, split + 2, w, split + 2, edge);
  else d.line(right, start, right, bottom, edge);
  grid(d, block, {
    title: 'Jacobian   ∂' + output + '[i] / ∂' + input + '[j]',
    rows: 3,
    cols: 3,
    row: 'i',
    col: 'j',
    color: mint,
    max: 82,
    tile: (k) => {
      const i = Math.floor(k / 3),
        j = k % 3;
      return {
        label: small(p.jac[k], phone ? 2 : 3),
        color: p.jac[k] < 0 ? rose : mint,
        active: i === s.out && j === s.score,
        group: s.score === j,
        tap: () => actions.select(i, j),
      };
    },
  });
  d.line(0, bottom, w, bottom, edge);
  const { out: i, score: j } = s;
  const delta = small(p.jac[i * 3 + j], 4);
  d.text(
    '∂' + output + '[' + i + '] / ∂' + input + '[' + j + '] ≈ ' + delta,
    w / 2,
    bottom + (h - bottom) * 0.31,
    white,
    unit + 1,
    w - 12,
    'center',
    'mono',
  );
  const explain = soft
    ? '∂L/∂z[' + j + '] = p[' + j + '] − ' + Number(j === target)
    : '∂L/∂x[' + j + '] = J[' + target + ',' + j + ']';
  d.text(
    explain + ' ≈ ' + small(p.grad[j], 4),
    w / 2,
    bottom + (h - bottom) * 0.72,
    gold,
    unit + 1,
    w - 12,
    'center',
    'mono',
  );
}
