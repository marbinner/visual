import {
  chart,
  limit,
  mint,
  blue,
  dim,
  white,
  purple,
  rose,
  gold,
  type Surface,
} from '../../../../rendering/chart.ts';
import type { Bounds } from '../../../../rendering/projection.ts';
import { box, key, label, rect } from '../draw.ts';
import { number, percent, signed } from '../rules.ts';
import type { Puzzle } from './board.ts';
import { last, type Run, type Step, type State } from './model.ts';

// Collapse flat stretches into one horizontal segment. Cache the paths so
// animating a time marker never rescans a 4096-move search on every frame.
export function history() {
  let old: Run | undefined,
    transform = '',
    series: Path2D[] = [];
  return (frame: Surface, b: Bounds, s: Readonly<State>, run: Run, k: Step, p: Puzzle) => {
    const { ctx } = frame,
      { small, x, width, end, bottom } = box(b);
    const { t } = k;
    const from = limit(t - Math.floor(s.span / 2), 0, last - s.span);
    const to = from + s.span;
    const high = run.high,
      base = run.reference;
    let peak = high;
    if (s.span < last) {
      peak = base + 1;
      for (let i = from; i <= to; i++) peak = Math.max(peak, run.at(i, 'cost'), run.at(i, 'greedy'));
    }
    const range = Math.max(1, peak - base);
    const footer = small ? 90 : Math.min(133, Math.round(b.h * 0.32));
    const d = chart(
      frame,
      { ...b, h: b.h - footer },
      {
        title: 'Energy by step',
        info: 'T = ' + number(k.temperature, 3),
        color: gold,
        x: [from, to],
        xTicks: [0, 1, 2, 3, 4].map((i) => from + (i * s.span) / 4),
        y: [base - range * 0.06, base + range * 1.04],
        fixed: true,
      },
    );
    const id = [from, to, d.px(0), d.px(last), d.py(0), d.py(high)].join('/');
    const lines = [
      ['cost', blue],
      ['greedy', purple],
      ['best', mint],
    ] as const;
    const energy = (i: number, series: 'cost' | 'greedy' | 'best') =>
      series === 'best' ? run.at(run.at(i, 'record'), 'cost') : run.at(i, series);
    if (old !== run || transform !== id) {
      old = run;
      transform = id;
      series = lines.map(([field]) => {
        let prior = energy(from, field);
        const path = new Path2D();
        path.moveTo(d.px(from), d.py(prior));
        for (let i = from + 1; i <= to; i++) {
          const v = energy(i, field);
          if (v !== prior) {
            path.lineTo(d.px(i), d.py(prior));
            path.lineTo(d.px(i), d.py(v));
            prior = v;
          }
        }
        path.lineTo(d.px(to), d.py(prior));
        return path;
      });
    }
    d.line(from, base, to, base, gold, 1.1, true);
    for (const [i, [, color]] of lines.entries()) {
      ctx.strokeStyle = color;
      ctx.lineWidth = i === 0 ? 1.3 : 2.2;
      ctx.stroke(series[i]);
    }
    d.rect(t, base - range * 0.06, to, base + range * 1.04, '#0e1c3066');
    d.line(t, base - range * 0.06, t, base + range * 1.04, white, 1.3, true);
    for (const [field, color] of lines)
      d.marker(t, energy(t, field), color, field === 'cost' ? 5.1 : 3.5);
    d.end();

    const y = b.y + b.h - footer;
    for (const [i, [field, color]] of lines.entries()) {
      const text = ['Current ', 'Greedy ', 'Best '][i] + energy(t, field);
      key(ctx, x + (i * width) / 3, y + footer * 0.13, text, color, width / 3, small ? 10 : 12);
    }
    const baseline = y + footer * 0.4;
    const status = t === last ? 'Finished' : k.accepted ? 'Accept' : 'Reject';
    const color = t === last ? white : k.accepted ? mint : rose;
    rect(ctx, x, y + footer * 0.27, width, footer * 0.67, '#162a42', 6);
    label(
      ctx,
      t === last ? 'End of run' : p.move(run, k),
      x + 10,
      baseline,
      white,
      small ? 11 : 13,
      'left',
      width * 0.66 - 12,
      true,
    );
    label(
      ctx,
      t === last ? 'Best ' + k.best : 'ΔE ' + signed(k.delta),
      end - 10,
      baseline,
      gold,
      small ? 11 : 13,
      'right',
      width * 0.32,
      true,
      true,
    );
    if (t === last) {
      const exact = run.exact ? 'Optimum ' : 'Bound ';
      label(
        ctx,
        exact + base + '   ·   Best at step ' + k.record + '   ·   Greedy ' + k.greedy,
        x + 10,
        y + footer * 0.72,
        dim,
        small ? 10 : 12,
        'left',
        width - 20,
      );
      return d;
    }
    const barX = x + 10,
      bw = width - 20;
    const h = small ? 6 : 8;
    const mid = y + footer * 0.59;
    rect(ctx, barX, mid - h / 2, bw, h, '#344966', 2);
    rect(ctx, barX, mid - h / 2, bw * k.chance, h, mint, 0);
    rect(ctx, barX + bw * k.u - 1, mid - h / 2 - 4, 2, h + 8, white, 0);
    const words = 'a = ' + percent(k.chance) + '    u = ' + number(k.u, 3);
    label(
      ctx,
      words,
      x + 10,
      Math.min(bottom, y + footer * 0.8),
      dim,
      small ? 10 : 12,
      'left',
      width * 0.71,
      false,
      true,
    );
    label(
      ctx,
      status,
      end - 10,
      Math.min(bottom, y + footer * 0.8),
      color,
      small ? 11 : 13,
      'right',
      width * 0.25,
      true,
    );
    return d;
  };
}
