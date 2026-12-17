import { dim, gold, mint, purple, rose, white } from '../../../../rendering/chart.ts';
import { heading } from '../../../../rendering/panels.ts';
import { box, label, line, rect } from '../draw.ts';
import { number, percent, signed } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last } from './model.ts';
import { names } from './world.ts';

export const moves: Setup =
  () =>
  ({ state: s, step: k, graph: g, trace }) => {
    const i = k.current,
      y = k.candidate,
      hold = i === y;
    const stay = k.p(i, i),
      color = hold ? purple : k.moved ? mint : rose;
    const outcome = hold ? 'Stay' : k.decision;
    const title = 'From ' + names[i];
    const verdict = hold
      ? 'A spare proposal slot keeps the chain here.'
      : 'u = ' + number(k.u, 4) + (k.moved ? ' < ' : ' ≥ ') + number(k.chance, 4) + '   ·   ' + outcome;
    const formula = hold
      ? 'q(' + names[i] + ',' + names[i] + ') = ' + percent(k.q(i, i)) + '   ·   Stay in ' + names[i]
      : names[i] +
        ' → ' +
        names[y] +
        '   ·   ΔE = ' +
        signed(k.delta) +
        '   ·   P = ' +
        percent(k.p(i, y), 2);
    const lastStep = s.step === last;
    const metrics: [string, string][] = [
      ['Temperature', number(k.temperature, 3)],
      ['Current energy', names[i] + ' · ' + g.energy[i]],
      ['Best seen', names[k.best] + ' · ' + g.energy[k.best]],
      ['Stay here', percent(stay)],
    ];
    return {
      title,
      metrics,
      formula,
      evidence:
        'At step ' +
        s.step +
        ' the chance of staying at ' +
        names[i] +
        ' is ' +
        percent(stay) +
        '. ' +
        (hold ? verdict : names[i] + ' → ' + names[y] + ' tests ' + verdict + '.') +
        ' Mean energy over all paths ' +
        number(trace.at(k.t, 'mean')) +
        '.',
      hint: 'Click a state to start there',
      draw({ ctx }, b) {
        const { x, width, end, small } = box(b);
        const choices = g.adjacent[i];
        const header = small ? 34 : 53;
        const bottom = b.y + b.h - (small ? 10 : 18);
        const row = Math.max(
          13,
          Math.min(50, (b.h - header - (small ? 73 : 99)) / (choices.length + 2)),
        );
        const font = Math.max(10, Math.min(small ? 12 : 14, row * 0.59));
        heading(ctx, b, 'One step from ' + names[i], 'T = ' + number(k.temperature, 3), gold);
        const top = b.y + header;
        const cols = [0, 0.24, 0.49, 0.74, 1];
        ['To', 'ΔE', 'Propose', 'Accept', 'Move'].forEach((key, j) =>
          label(
            ctx,
            key,
            x + cols[j] * width,
            top + row * 0.42,
            dim,
            font - 1,
            j === 0 ? 'left' : 'right',
            width * 0.226,
          ),
        );
        const body = top + row;
        choices.forEach((j, r) => {
          const active = j === k.candidate;
          const cy = body + (r + 0.5) * row;
          if (active) rect(ctx, x - 6, cy - row * 0.45, width + 12, row * 0.9, '#392f29', 5);
          const move = k.p(i, j);
          if (row > 22) {
            const start = end - width * 0.19,
              y = cy + row * 0.32;
            line(ctx, [start, y], [end, y], active ? '#634d38' : '#29465a', 2);
            if (move > 0)
              line(ctx, [start, y], [start + width * 0.19 * move, y], active ? gold : mint, 2);
          }
          const text = [
            names[j],
            signed(g.energy[j] - g.energy[i]),
            percent(k.q(i, j)),
            percent(k.alpha(i, j)),
            percent(move),
          ];
          text.forEach((v, l) =>
            label(
              ctx,
              v,
              x + cols[l] * width,
              cy,
              active ? gold : l === 4 ? mint : l === 1 ? dim : white,
              font,
              l === 0 ? 'left' : 'right',
              width * 0.22,
              l === 0 || l === 4,
              true,
            ),
          );
        });
        const offset = body + choices.length * row;
        line(ctx, [x, offset], [end, offset]);
        label(
          ctx,
          'Stay at ' + names[i],
          x,
          offset + row * 0.53,
          hold ? gold : purple,
          font,
          'left',
          width * 0.31,
          true,
        );
        label(
          ctx,
          'self + rejections',
          x + width * 0.53,
          offset + row * 0.53,
          dim,
          font - 1,
          'center',
          width * 0.42,
        );
        label(
          ctx,
          percent(stay),
          end,
          offset + row * 0.53,
          hold ? gold : purple,
          font,
          'right',
          width * 0.22,
          true,
          true,
        );
        const decisionY = bottom - Math.min((bottom - offset - row) * 0.78, small ? 43 : 60);
        const name = (lastStep ? 'At this T' : 'Next draw') + '    ' + names[i] + ' → ' + names[y];
        label(ctx, name, x, decisionY, gold, font, 'left', width * 0.57, true);
        label(
          ctx,
          hold ? 'Self proposal' : (k.moved ? 'Move to ' : 'Stay at ') + names[k.next],
          end,
          decisionY,
          color,
          font,
          'right',
          width * 0.4,
          true,
        );
        if (!hold) {
          const cy = decisionY + (bottom - decisionY) * 0.44;
          rect(ctx, x, cy - 3, width, 6, '#3d3042', 3);
          rect(ctx, x, cy - 3, width * k.chance, 6, '#389d94', 3);
          const px = x + width * k.u;
          line(ctx, [px, cy - 6], [px, cy + 6], white, 2.4);
          label(ctx, '0', x, bottom - 3, dim, 10, 'left');
          label(ctx, '1', end, bottom - 3, dim, 10, 'right');
          label(
            ctx,
            verdict,
            x + width / 2,
            bottom - 3,
            white,
            font - 1,
            'center',
            width - 24,
            false,
            true,
          );
        } else {
          label(ctx, verdict, x, bottom - 9, dim, font - 1, 'left', width);
        }
      },
    };
  };
