import { position, project } from '../../../rendering/projection.ts';
import type { Config } from '../../../runtime/api.ts';
import { choice, slider } from '../../../runtime/lab.ts';
import {
  cycle,
  rect,
  dim,
  mint,
  blue,
  purple,
  gold,
  white,
  night,
  edge,
  grid,
  tint,
  type Board,
} from './draw.ts';
import { Program, address } from './model.ts';
import { lesson, choiceBar, stepper, practice, type StateLab } from './ui.ts';
export { contract } from './model.ts';

export const config = {
  layout: 'split',
  views: { '2d': 'Three examples', '3d': 'Stacked slices' },
  parameters: {
    batch: slider('Example', 'b', 1, 0, 2, 1),
    token: slider('Token', 't', 1, 0, 2, 1),
    feature: slider('Feature', 'd', 2, 0, 3, 1),
  },
  storage: { slice: choice('Slice', ['cell', 'vector', 'channel', 'sequence', 'batch'], 'vector') },
} as const satisfies Config;
const axes = ['b', 't', 'd'];
const dims = [3, 3, 4];
const inks = [blue, purple, mint];
const words = [
  ['we', 'read', 'books'],
  ['we', 'write', 'code'],
  ['you', 'read', 'code'],
];
const labels = {
  cell: ['One number', 'All three coordinates are fixed. A scalar needs no further indices.'],
  vector: [
    'Token vector',
    'Let d run over all four features. This length-four vector describes one token in context.',
  ],
  channel: [
    'One feature over time',
    'Keep the example and feature fixed. Let t run through the three positions.',
  ],
  sequence: ['One sequence', 'Keep b fixed. Each row is a token and each column is a feature.'],
  batch: ['Across the batch', 'Keep t and d fixed. Read the same coordinate in each example.'],
};
const dimsFree = { cell: [], vector: [2], channel: [1], sequence: [1, 2], batch: [0] };
type Frame = Parameters<StateLab<typeof config>['draw']>[1];
function stack(
  d: Board,
  f: Frame,
  w: number,
  h: number,
  active: number,
  group: Set<number>,
  select: (i: number) => void,
) {
  const c = f.ctx;

  const scale = Math.min(
    (h - 24) / (Math.sin(f.camera.tilt) * 4.95 + Math.cos(f.camera.tilt) * 4.5),
    (w - 36) / 5,
  );
  const proj = project(w, h, f.dpr, '3d', f.camera, scale);
  const items = Array.from({ length: 36 }, (_, i) => {
    const [b, t, k] = address(dims, i);
    const u = k - 1.5,
      v = 1 - t,
      z = (1 - b) * 2.18;
    const p = position(proj, u, v, z);
    const depth =
      z * Math.sin(f.camera.tilt) -
      (u * Math.sin(f.camera.angle) + v * Math.cos(f.camera.angle)) * Math.cos(f.camera.tilt);
    return { u, v, z, b, p, i, depth };
  });
  items.sort((a, b) => a.depth - b.depth);
  for (const {
    p: [x, y],
    i,
    u,
    v,
    z,
    b,
  } of items) {
    const focus = i === active;
    const ink = focus ? gold : inks[b];
    const size = scale * f.camera.zoom;
    c.beginPath();
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      c.lineTo(...position(proj, u + dx * 0.46, v + dy * 0.46, z));
    c.closePath();
    c.fillStyle = focus ? gold : group.has(i) ? ink : tint(ink, 0.19);
    c.fill();
    c.lineWidth = focus ? 2.5 : 1;
    c.strokeStyle = tint(ink, focus || group.has(i) ? 1 : 0.72);
    c.stroke();
    if (size >= 15 || focus)
      d.text(
        String(i),
        x,
        y,
        focus || group.has(i) ? night : white,
        Math.max(10, Math.min(16, size * 0.31)),
        size * 0.75,
        'center',
        'mono',
      );
    // Invert the projection on this layer. The last visible face gets
    // the click even when the layers overlap in a steep view.
    d.target(
      rect(0, 32, w, h - 4),
      () => select(i),
      (tx, ty) => {
        const dx = (tx - x) / size,
          dy = (ty - 30 - y) / (size * proj.tilt);
        const co = Math.cos(f.camera.angle),
          si = Math.sin(f.camera.angle);
        return Math.abs(dx * co - dy * si) <= 0.5 && Math.abs(-dx * si - dy * co) <= 0.5;
      },
    );
  }
}

export const create = lesson<typeof config>(({ model, set }, bar) => {
  const g = new Program();
  const x = g.input(
    'X',
    'btd',
    dims,
    Array.from({ length: 36 }, (_, i) => i),
  );
  const run = g.compile(model);
  let active = 0,
    selected: number[] = [],
    desc = '',
    sliceTitle = '';
  const select = (i: number) => {
    const [b, t, d] = address(dims, i);
    set('batch', b);
    set('token', t);
    set('feature', d);
  };
  const shift = (n: number) => select(cycle(active + n, 36));
  const chooser = choiceBar(
    'Keep free',
    [
      ['cell', 'Cell'],
      ['vector', 'Token'],
      ['channel', 'Feature'],
      ['sequence', 'Sequence'],
      ['batch', 'Batch'],
    ] as const,
    (k) => set('slice', k),
  );
  const step = stepper('Cell', shift);
  bar.append(chooser.box, step.group, practice('permute'));
  return {
    shortcuts: [
      {
        label: '[ ]',
        description: 'Previous or next tensor entry',
        bindings: { '[': (n) => shift(-n), ']': shift },
        repeat: true,
      },
    ],
    inspect(s) {
      active = s.batch * 12 + s.token * 4 + s.feature;
      const free: number[] = dimsFree[s.slice];
      const key = address(dims, active);
      selected = x.cells
        .filter((c) => address(dims, c.index).every((z, j) => free.includes(j) || key[j] === z))
        .map((c) => c.index);
      const ext = free.map((i) => dims[i]);
      desc = 'X[' + key.map((k, i) => (free.includes(i) ? ':' : k)).join(', ') + ']';
      sliceTitle = labels[s.slice][0];
      step.show('X[' + key.join(',') + ']');
      chooser.show(s.slice);
      const evidence = labels[s.slice][1];
      return {
        title: sliceTitle,
        rows: [
          ['Tensor shape', '3 × 3 × 4'],
          ['Tensor order', '3'],
          ['Free axes', free.map((i) => axes[i]).join(', ') || 'none'],
          ['Slice shape', ext.join(' × ') || 'scalar'],
          ['Entries', String(selected.length)],
        ],
        formula: desc + '   →   ' + (ext.join(' × ') || 'scalar'),
        evidence,
        summary:
          'The values are row-major offsets. ' +
          desc +
          ' contains ' +
          selected.join(', ') +
          '. Selected token ' +
          words[s.batch][s.token] +
          ', offset ' +
          active +
          '.',
        hint: 'Click a number · [ ] change cell · v switch view',
      };
    },
    draw(d, f) {
      const { batch: b, token: t, feature: k, slice } = f.state;
      const { w, h } = d;
      const phone = w < 560;
      const narrow = w < 440;
      const split = h * (phone ? 0.52 : 0.63);
      const space = new Set(selected);
      const title = phone ? 'X   ·   3 × 3 × 4' : 'X   ·   3 examples × 3 tokens × 4 features';
      d.title(title, 'X[' + b + ',' + t + ',' + k + '] = ' + active, gold);
      const free: number[] = dimsFree[slice];
      const cols = free.length ? dims[free.at(-1)!] : 1;
      const detail = {
        title: free.length ? 'Shape  ' + free.map((i) => dims[i]).join(' × ') : 'Scalar',
        max: phone ? 44 : 56,
        rows: selected.length / cols,
        cols,
        color: mint,
        indices: false,
        tile: (i: number) => ({
          label: String(selected[i]),
          active: selected[i] === active,
          color: selected[i] === active ? gold : mint,
          group: true,
          tap: () => select(selected[i]),
        }),
      };
      if (f.state.view === '3d') {
        const side = phone ? w : w * 0.54,
          bottom = phone ? split : h;
        f.ctx.save();
        f.ctx.beginPath();
        f.ctx.rect(0, 32, side, bottom - 36);
        f.ctx.clip();
        f.ctx.translate(0, 30);
        stack(d, f, side, bottom - 32, active, space, select);
        f.ctx.restore();
        if (!phone) {
          const cx = (side + w) / 2;
          d.line(side, 46, side, h - 14);
          d.text(sliceTitle, cx, 61, white, 15, w - side - 10, 'center', 'bold');
          d.text(desc, cx, 86, mint, 17, w - side - 10, 'center', 'mono');
          grid(d, rect(side + 8, 94, w - side - 16, h - 133), detail);
          d.text(
            '“' + words[b][t] + '”   ·   offset ' + active,
            cx,
            h - 23,
            gold,
            13,
            w - side - 10,
            'center',
            'bold',
          );
          if (side > 370)
            for (let i = 0; i < 3; i++)
              d.text(
                'b = ' + i,
                16,
                h * 0.5 + 16 + (i - 1) * (h - 52) * 0.31,
                inks[i],
                12,
                48,
                'left',
                'mono',
              );
          return;
        }
      } else {
        const margin = narrow ? 3 : 12;
        const stepW = (w - 2 * margin) / 3;
        for (let j = 0; j < 3; j++) {
          const segment = rect(margin + j * stepW, phone ? 30 : 37, stepW, split - (phone ? 36 : 45));
          const y = segment.y + segment.h / 2;
          if (j > 0) d.line(segment.x, y - segment.h * 0.4, segment.x, y + segment.h * 0.4, edge);
          grid(d, segment, {
            title: 'b = ' + j,
            rows: 3,
            cols: 4,
            row: 't',
            col: 'd',
            color: inks[j],
            indices: !narrow,
            subtitle: narrow ? '' : words[j].join(' '),
            tile: (i) => {
              const id = j * 12 + i;
              return {
                label: String(run.value(x.cells[id])),
                color: active === id ? gold : inks[j],
                active: active === id,
                group: space.has(id),
                tap: () => select(id),
              };
            },
          });
        }
      }
      d.line(0, split, w, split);
      const center = (split + h) * 0.5;
      const labelW = phone ? w * 0.44 : w * 0.5;
      const leftX = phone ? 13 : Math.min(93, w * 0.074);
      const ww = labelW - leftX - 7;
      d.text(sliceTitle, leftX, center - (phone ? 38 : 32), white, phone ? 12 : 15, ww, 'left', 'bold');
      d.text(desc, leftX, center - (phone ? 11 : 5), mint, phone ? 13 : 18, ww, 'left', 'mono');
      d.text(
        '“' + words[b][t] + '”  ·  d = ' + k,
        leftX,
        center + (phone ? 15 : 21),
        gold,
        phone ? 12 : 14,
        ww,
        'left',
        'bold',
      );
      if (h - split >= 122)
        d.text(
          'Offset   ' + b + '×12 + ' + t + '×4 + ' + k + ' = ' + active,
          leftX,
          center + 44,
          dim,
          phone ? 10 : 12,
          ww,
          'left',
          'mono',
        );
      const area = rect(labelW, split + 4, w - labelW - (phone ? 8 : 30), h - split - 9);
      grid(d, area, detail);
    },
  };
});
