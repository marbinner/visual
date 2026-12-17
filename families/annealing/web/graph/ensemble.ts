import { blue, chart, dim, gold, limit, mint, white, type Chart } from '../../../../rendering/chart.ts';
import { heading } from '../../../../rendering/panels.ts';
import { box, key, label, rect } from '../draw.ts';
import { number, percent, signed } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last, type Trace } from './model.ts';
import { groupName } from './world.ts';

const columns = last + 1;
// Preserve the full count while keeping a readable number of sample paths
// in the raster. Rows keep their identity through time and across sample sizes.
export function observe(paths: Uint8Array, mask: number, ever: boolean) {
  const n = paths.length / columns;
  const rows = Math.min(64, n);
  const raster = new Uint8Array(columns * rows);
  const counts = new Uint16Array(columns);
  const seen = new Uint8Array(n);
  for (let t = 0; t < columns; t++) {
    let total = 0;
    for (let i = 0; i < n; i++) {
      const inside = (mask >> paths[t * n + i]) & 1;
      const on = ever ? (seen[i] |= inside) : inside;
      total += on;
      if (i < rows) raster[i * columns + t] = on;
    }
    counts[t] = total;
  }
  return { n, rows, raster, counts };
}
function picture(canvas: HTMLCanvasElement, paths: Uint8Array, mask: number, ever: boolean) {
  const sample = observe(paths, mask, ever);
  if (canvas.width !== columns) canvas.width = columns;
  if (canvas.height !== sample.rows) canvas.height = sample.rows;
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(columns, sample.rows);
  for (let i = 0; i < sample.raster.length; i++) {
    const on = sample.raster[i];
    image.data[4 * i] = on ? 105 : 29;
    image.data[4 * i + 1] = on ? 224 : 52;
    image.data[4 * i + 2] = on ? 209 : 83;
    image.data[4 * i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return { ...sample, canvas };
}
export const ensemble: Setup = () => {
  const surface = document.createElement('canvas');
  let previous: Trace | undefined,
    mode = false,
    sample: ReturnType<typeof picture>;
  return ({ state: s, trace, step: k, set }) => {
    const ever = s.score === 'hit',
      metric = ever ? 'hit' : 'mass';
    if (previous !== trace || mode !== ever) {
      if (!trace.paths) throw new Error('Missing sample paths');
      sample = picture(surface, trace.paths, s.region, ever);
      previous = trace;
      mode = ever;
    }
    const { counts, n, rows, canvas } = sample;
    const group = groupName(s.region);
    const exact = (t: number) => (s.region === 255 ? 1 : trace.at(t, metric));
    const estimate = (t: number) => counts[t] / n;
    const spread = (t: number) => {
      const p = limit(exact(t), 0, 1);
      return Math.sqrt((p * (1 - p)) / n);
    };
    const stat = ever ? 'Ever visited' : 'Inside now';
    const current = exact(k.t),
      measured = estimate(k.t);
    const diff = (measured - current) * 100;
    const total = counts[k.t] + ' / ' + n;
    let d: Chart, top: number;
    const move = (x: number) => set('step', limit(Math.round(d.xAt(x)), 0, last));
    return {
      title: stat + ' · ' + group,
      map: 'region',
      metrics: [
        ['Exact', percent(current, 2)],
        ['Observed', total + ' · ' + percent(measured, 1)],
        ['Error', signed(diff, 2) + ' pp'],
        ['One std. error', number(spread(k.t) * 100, 2) + ' pp'],
      ],
      formula: 'Exact ' + percent(current, 2) + '   ·   Sample ' + percent(measured, 2),
      evidence:
        'For ' +
        group +
        ' at step ' +
        k.t +
        ', ' +
        counts[k.t] +
        ' out of ' +
        n +
        ' walks meet this condition. The sample differs from the exact probability by ' +
        signed(diff, 2) +
        ' percentage points. The blue band shows one standard error on either side of the exact probability at each step. Only the first ' +
        rows +
        ' paths are drawn above.',
      hint: 'Choose a set · Drag time · Resample',
      hit: (at) =>
        d &&
        at.x >= d.box.x - 3 &&
        at.x <= d.box.x + d.box.w + 3 &&
        at.y >= top &&
        at.y <= d.box.y + d.box.h + 3
          ? { cursor: 'ew-resize', tap: () => move(at.x), drag: (q) => move(q.x) }
          : undefined,
      draw(frame, b) {
        const { ctx } = frame,
          { small, width, x } = box(b);
        const h = Math.floor(b.h * 0.34);
        const foot = small ? 22 : 32;
        top = b.y + (small ? 28 : 42);
        const chartTop = b.y + h;
        heading(
          ctx,
          { ...b, h },
          (rows < n ? 'First ' + rows + ' walks' : n === 1 ? 'One walk' : n + ' walks') + ' · ' + group,
          total,
          gold,
        );
        d = chart(
          frame,
          { ...b, y: chartTop, h: b.h - h - foot },
          {
            title: stat,
            info: 'T = ' + number(k.temperature),
            color: gold,
            x: [0, last],
            y: [-0.03, 1.03],
            fixed: true,
            xTicks: [0, 128, 256, 384, 512],
            yTicks: [0, 0.5, 1],
            yLabel: (v) => percent(v, 0),
          },
        );
        d.run(
          columns * 2,
          (i) => {
            const up = i < columns,
              t = up ? i : 2 * columns - i - 1;
            return [t, limit(exact(t) + (up ? 1 : -1) * spread(t), 0, 1)];
          },
          blue,
          0,
          false,
          blue + '45',
        );
        d.run(columns, (t) => [t, estimate(t)], gold, 1.35);
        d.run(columns, (t) => [t, exact(t)], mint, 2.3);
        d.line(k.t, -0.03, k.t, 1.03, white, 1.3, true);
        d.marker(k.t, current, mint, 4.8);
        d.marker(k.t, measured, gold, 3.5);
        d.end();
        const ht = chartTop - top - 3;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(canvas, d.box.x, top, d.box.w, ht);
        ctx.restore();
        rect(ctx, d.px(k.t) - 0.85, top, 1.7, ht, white, 0);
        label(ctx, '1', d.box.x - 8, top + 5, dim, 10, 'right');
        if (rows > 1) label(ctx, String(rows), d.box.x - 8, top + ht - 5, dim, 10, 'right');
        for (const [i, [name, col]] of [
          ['Exact', mint],
          ['Sample', gold],
          ['±1 SE', blue],
        ].entries()) {
          key(ctx, x + (i * width) / 3, b.y + b.h - foot * 0.55, name, col, width / 3, small ? 10 : 12);
        }
      },
    };
  };
};
