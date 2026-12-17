import { choice, slider } from '../../../../../runtime/lab.ts';
import {
  centered,
  num,
  blue,
  mint,
  edge,
  gold,
  white,
  purple,
  dim,
  tint,
  small,
  type Board,
} from '../../draw.ts';
import { branches, scalar, type Pass } from '../../scalar.ts';
import { lesson, stepper, choiceBar } from '../../ui.ts';
export { contract } from '../../model.ts';

export const config = {
  layout: 'split',
  views: { '2d': 'Computation graph' },
  parameters: {
    x: slider('Input', 'x', 2, -2.5, 2.5, 0.05),
    target: slider('Target', 't', 5, -3, 6, 0.25),
    branch: choice('Branch', branches, 'square', ['Square', 'Tanh', 'ReLU']),
  },
  timeline: { last: 9, rate: 0.84, start: 4, label: 'Pass step' },
} as const;

function diagram(d: Board, p: Pass, seek: (step: number) => void) {
  const { w, h } = d;
  const { step } = p;
  const phone = w < 540,
    smallScreen = w < 760;
  const reverse = step >= 5;
  const ink = reverse ? purple : blue;
  const name = ['x', 'q', 'y', 'r', 'L'];
  const labels = ['input', p.op, 'q + x', 'y − t', '½r²'];
  d.title(reverse ? 'Backward pass' : 'Forward pass', reverse ? 'Gradients  ←' : 'Values  →', ink);
  const split = h - (h < 310 ? 80 : Math.min(121, h * 0.29));
  const region = split - 32;
  const base = 32 + region * 0.5;
  const pitch = (w - (phone ? 4 : 40)) / 5;
  const x = (i: number) => w / 2 + pitch * (i - 2);
  const size = Math.min(135, pitch * (phone ? 0.82 : 0.72));
  const bh = Math.min(90, region * 0.39);
  const y = base - bh * 0.53;
  const pad = 4;
  const at = reverse ? 9 - step : step;
  const hot = step === 5 ? 4 : at;
  const direct = step === 8 || step === 2;
  const bridge = y - Math.min(region * 0.16, 39);
  const from = x(0),
    to = x(2);
  const bcolor = direct ? gold : step > 7 ? purple : step > 1 ? blue : dim;
  d.line(from, y - pad, from, bridge, bcolor, 1.5);
  d.line(from, bridge, to, bridge, bcolor, 1.5);
  d.line(to, bridge, to, y - pad, bcolor, 1.5);
  const end = reverse ? from : to;
  d.arrow([end, bridge], [end, y - pad], bcolor, 1.7);
  d.text(
    step >= 8 ? 'direct   ' + num(p.direct) : 'skip connection',
    x(1),
    bridge - 10,
    bcolor,
    phone ? 10 : 12,
    pitch * 1.8,
  );
  for (let i = 0; i < 5; i++) {
    const active = i === hot || (step === 8 && i === 0);
    const current = step >= i;
    const main = active ? ink : current ? white : dim;
    const box = centered(x(i), y + bh / 2, size, bh);
    d.box(
      box,
      active ? tint(ink, 0.18) : '#152740',
      active ? ink : current ? '#445f83' : edge,
      active ? 2 : 1,
      8,
    );
    d.text(name[i], x(i), y + bh * 0.26, main, phone ? 13 : 16, size - 5, 'center', 'bold');
    d.text(
      current ? small(p.values[i], 3) : '·',
      x(i),
      y + bh * 0.67,
      current ? white : dim,
      phone ? 13 : 18,
      size - 6,
      'center',
      'mono',
    );
    d.text(labels[i], x(i), y + bh + 13, dim, phone ? 10 : 12, pitch - 5, 'center', 'mono');
    d.target(box, () => seek(reverse ? (i === 4 ? 5 : 9 - i) : i));
    const v = p.received[i],
      gy = y + bh + Math.min(50, region * 0.185);
    const tag = step === 8 && i === 0 ? 'partial' : '∂L/∂' + name[i];
    if (reverse) {
      const col = v === undefined ? dim : step === 8 && i === 0 ? gold : purple;
      d.text(tag, x(i), gy - 5, col, smallScreen ? 10 : 12, pitch - 6);
      d.text(
        v === undefined ? '…' : small(v, 3),
        x(i),
        gy + 12,
        col,
        phone ? 12 : 16,
        pitch - 6,
        'center',
        'mono',
      );
    } else {
      d.text(current ? '✓' : '', x(i), gy + 4, blue, 14, pitch - 4);
    }
    if (i > 0) {
      const lo = x(i - 1) + size / 2 + pad * 0.6,
        hi = x(i) - size / 2 - pad * 0.6;
      const live = reverse ? step === 10 - i : i === step;
      d.arrow(
        [reverse ? hi : lo, base],
        [reverse ? lo : hi, base],
        live ? gold : current ? ink : dim,
        live ? 2.3 : 1.2,
      );
    }
  }
  d.line(0, split, w, split);
  const tail = h - split;
  d.text(p.title, w / 2, split + tail * 0.21, white, phone ? 12 : 15, w - 14, 'center', 'bold');
  d.text(p.math, w / 2, split + tail * 0.51, gold, phone ? 13 : 17, w - 18, 'center', 'mono');
  if (step === 9) {
    const full =
      'Direct   ' +
      num(p.direct) +
      '     +     via q   ' +
      num(p.indirect) +
      '     =     ' +
      num(p.gradient);
    d.box(
      centered(w / 2, split + tail * 0.82, Math.min(w - 12, 420), Math.min(27, tail * 0.29)),
      tint(mint, 0.12),
    );
    d.text(full, w / 2, split + tail * 0.82, mint, phone ? 11 : 13, w - 22, 'center', 'mono');
  } else {
    for (let i = 0; i <= 9; i++) {
      const x = w / 2 + (i - 4.5) * Math.min(w / 13, 23);
      d.dot(
        x,
        split + tail * 0.82,
        i === step ? 5 : 3,
        i === step ? gold : i < step ? (i < 5 ? blue : purple) : edge,
      );
      d.target(centered(x, split + tail * 0.82, Math.min(w / 13, 23), 24), () => seek(i));
    }
  }
}
export const create = lesson<typeof config>(({ set, model }, bar) => {
  let p: Pass, run: ReturnType<typeof scalar>;
  const seek = (i: number) => set('step', Math.max(0, Math.min(9, i)));
  const step = stepper('Stage', (n) => seek(p.step + n));
  const phases = choiceBar(
    'Jump to',
    [
      ['input', 'Start'],
      ['forward', 'Loss'],
      ['reverse', 'Seed'],
      ['sum', 'Both paths'],
    ] as const,
    (key) => seek({ input: 0, forward: 4, reverse: 5, sum: 9 }[key]),
  );
  bar.append(phases.box, step.group);
  return {
    inspect(s) {
      if (p?.kind !== s.branch) run = scalar(model, s.branch);
      p = run(s.x, s.target, s.step);
      step.show(s.step + ' / 9');
      step.prev.disabled = s.step === 0;
      step.next.disabled = s.step === 9;
      phases.show(s.step === 9 ? 'sum' : s.step >= 5 ? 'reverse' : s.step > 0 ? 'forward' : 'input');
      return {
        title: p.title,
        rows: [
          ['Prediction y', s.step >= 2 ? num(p.values[2]) : '—'],
          ['Loss L', s.step >= 4 ? num(p.values[4]) : '—'],
          ['Direct path', s.step >= 8 ? num(p.direct) : '—'],
          ['Via q', s.step === 9 ? num(p.indirect) : '—'],
          ['Total ∂L/∂x', s.step === 9 ? num(p.gradient) : '—'],
        ],
        formula: p.math,
        evidence: p.why,
        summary: p.values
          .map((v, i) =>
            s.step >= i
              ? 'xqyrL'[i] +
                ' = ' +
                num(v) +
                (p.received[i] !== undefined ? ', accumulated gradient ' + num(p.received[i]!) : '')
              : '',
          )
          .filter(Boolean)
          .join('. '),
        hint: 'Space play · , . step · Click a node to seek',
      };
    },
    draw: (d) => diagram(d, p, seek),
  };
});
