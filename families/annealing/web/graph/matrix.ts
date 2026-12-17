import { blue, dim, gold, mint, night, purple, white } from '../../../../rendering/chart.ts';
import { heading } from '../../../../rendering/panels.ts';
import { box, label, rect } from '../draw.ts';
import { number, percent } from '../rules.ts';
import type { Setup } from './lab.ts';
import { names, nodes } from './world.ts';

export const matrix: Setup =
  () =>
  ({ state: s, step: k, set }) => {
    const i = s.probe === -1 ? k.current : s.probe >> 3;
    const j = s.probe === -1 ? k.candidate : s.probe % 8;
    const stay = i === j;
    const cell = names[i] + ' → ' + names[j];
    const v = k.p(i, j),
      q = k.q(i, j),
      a = k.alpha(i, j);
    const next = nodes.reduce((p, r) => p + k.mass(r) * k.p(r, j), 0);
    const formula =
      cell +
      '    ' +
      (stay
        ? 'P = ' + number(q, 4) + ' + ' + number(Math.max(0, v - q), 4) + ' = ' + number(v, 4)
        : 'P = ' + number(q, 4) + ' × ' + number(a, 4) + ' = ' + number(v, 4));
    let hit: (x: number, y: number) => number;
    const inspect = (v: number) => set('probe', s.probe === v ? -1 : v);
    return {
      title: 'Matrix entry ' + cell,
      active: i,
      edge: j,
      metrics: [
        ['Propose', percent(q, 2)],
        [stay ? 'Rejections' : 'Accept', stay ? percent(v - q, 2) : q ? percent(a, 2) : 'No edge'],
        ['Transition', percent(v, 2)],
        ['Mass on edge', percent(k.mass(i) * v, 2)],
      ],
      formula,
      evidence:
        'Row ' +
        names[i] +
        ' sums to one. ' +
        (stay
          ? 'The diagonal collects self proposals and all rejections. '
          : 'This edge carries ' + percent(k.mass(i) * v) + ' of the total mass. ') +
        'Adding the contributions to ' +
        names[j] +
        ' gives ' +
        percent(next) +
        ' at the next step.',
      hint: 'Click a matrix cell to inspect it',
      tap: (i) => inspect(9 * i),
      hit: ({ x, y }) => {
        const v = hit?.(x, y);
        if (v >= 0) return { cursor: 'pointer', tap: () => inspect(v) };
        return;
      },
      draw({ ctx }, b) {
        const { small, width, x } = box(b);
        heading(ctx, b, 'Transition matrix', s.probe < 0 ? 'Following draw' : 'Pinned · ' + cell, gold);
        const startY = b.y + (small ? 29 : 46);
        const avail = b.y + b.h - startY - (small ? 30 : 47);
        const h = Math.min(52, avail / 9.2),
          w = Math.min(width / 9, Math.max(32, h * 1.54));
        const left = x + (width - 7 * w) * 0.5,
          top = startY + h;
        const font = Math.max(9, Math.min(13, h * 0.58));
        hit = (x, y) => {
          const col = Math.floor((x - left) / w),
            row = Math.floor((y - top) / h);
          return row >= 0 && row < 8 && col >= 0 && col < 8 ? 8 * row + col : -1;
        };
        nodes.forEach((r) => {
          const cy = top + h * (r + 0.5);
          label(ctx, names[r], left - w * 0.5, cy, r === i ? gold : dim, font, 'center', w, true);
          label(
            ctx,
            names[r],
            left + (r + 0.5) * w,
            top - h * 0.53,
            r === j ? gold : dim,
            font,
            'center',
            w,
            true,
          );
          nodes.forEach((col) => {
            const v = k.p(r, col),
              active = i === r && j === col;
            const x = left + col * w,
              y = top + r * h;
            const accent = r === col ? purple : mint;
            rect(
              ctx,
              x + 1,
              y + 1,
              w - 2,
              h - 2,
              active ? gold : r === i || col === j ? '#2a3951' : '#15263d',
              Math.min(4, h * 0.15),
            );
            if (v > 0 && !active) {
              ctx.globalAlpha = 0.22 + 0.66 * Math.sqrt(v);
              rect(ctx, x + 1, y + 1, w - 2, h - 2, accent, Math.min(4, h * 0.15));
              ctx.globalAlpha = 1;
            }
            if (v > 0 || active) {
              const text =
                v === 0
                  ? '0'
                  : v === 1
                    ? '1'
                    : v < 0.005
                      ? '<.01'
                      : v >= 0.995
                        ? '>.99'
                        : v.toFixed(2).replace(/^0/, '');
              label(
                ctx,
                text,
                x + w * 0.5,
                y + h * 0.5,
                active || v > 0.25 ? night : white,
                font - 1,
                'center',
                w - 4,
                true,
                true,
              );
            }
          });
        });
        const bottom = top + 8 * h + Math.min(23, small ? 15 : 21);
        label(
          ctx,
          'From rows to columns   ·   μ′(' + names[j] + ') = ' + percent(next, 2),
          x + width / 2,
          bottom,
          blue,
          small ? 11 : 13,
          'center',
          width,
        );
      },
    };
  };
