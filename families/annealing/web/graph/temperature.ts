import { chart, dim, gold, limit, mint, night, white, type Chart } from '../../../../rendering/chart.ts';
import { background } from '../background.ts';
import { cells, fields, levels, type GridJob } from '../calculations.ts';
import { box, disk, label, rect } from '../draw.ts';
import { number, percent, ruleIndex, scheduleIndex } from '../rules.ts';
import type { Setup } from './lab.ts';
import { last, proposals, scores, type State } from './model.ts';
import { groupName, type World } from './world.ts';

export function gridJob(s: Readonly<State>, g: World): GridJob {
  const schedule = scheduleIndex(s.schedule);
  return {
    kind: 'grid',
    links: g.links,
    energy: g.packed,
    proposal: proposals.indexOf(s.proposal),
    schedule,
    half: schedule ? s.half : 48,
    rule: ruleIndex(s.rule),
    start: s.start,
    region: s.region,
  };
}
type Field = (typeof fields)[number];
const palette = [
  [16, 29, 54],
  [41, 85, 151],
  [38, 156, 173],
  [109, 219, 184],
  [249, 221, 144],
  [255, 245, 214],
];
function color(x: number) {
  const v = limit(x, 0, 1) * (palette.length - 1);
  const i = Math.min(palette.length - 2, Math.floor(v));
  const w = v - i;
  return palette[i].map((c, j) => Math.round((1 - w) * c + w * palette[i + 1][j]));
}

export function gridSlice(data: Float64Array, metric: Field) {
  const k = fields.indexOf(metric);
  const part = data.subarray(k * cells, (k + 1) * cells);
  const column = (t: number) => {
    let best = 0,
      worst = 0;
    for (let level = 1; level < levels; level++) {
      const x = part[level * (last + 1) + t];
      if (metric === 'mean' ? x < part[best * (last + 1) + t] : x > part[best * (last + 1) + t])
        best = level;
      if (metric === 'mean' ? x > part[worst * (last + 1) + t] : x < part[worst * (last + 1) + t])
        worst = level;
    }
    const value = part[best * (last + 1) + t];
    const gap = Math.abs(value - part[worst * (last + 1) + t]);
    return { temperature: best / 20, value, flat: gap <= 1e-12 * Math.abs(value) };
  };
  return { part, column };
}

function heatMap(data: Float64Array, metric: Field, g: World) {
  const { part, column } = gridSlice(data, metric);
  const reverse = metric === 'mean';
  const min = reverse ? g.min : 0,
    max = reverse ? Math.max(...g.energy) : 1;
  const colors = Array.from({ length: 256 }, (_, i) => color(i / 255));
  const raster = document.createElement('canvas');
  raster.width = last + 1;
  raster.height = levels;
  const ctx = raster.getContext('2d')!,
    image = ctx.createImageData(raster.width, raster.height);
  for (let j = 0; j < levels; j++)
    for (let t = 0; t <= last; t++) {
      const v = part[j * (last + 1) + t];
      const ratio = (reverse ? max - v : v - min) / (max - min || 1);
      const rgb = colors[limit(Math.round(ratio * 255), 0, 255)];
      const k = 4 * ((levels - j - 1) * (last + 1) + t);
      image.data[k] = rgb[0];
      image.data[k + 1] = rgb[1];
      image.data[k + 2] = rgb[2];
      image.data[k + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  const best = Array.from({ length: last + 1 }, (_, i) => column(i));
  return { raster, best, min, max };
}

export const temperature: Setup = (_, host) => {
  const calculate = background(host);
  let cache: ReturnType<typeof heatMap> | undefined,
    old: Float64Array | undefined,
    field: Field | undefined;
  return ({ state: s, graph: g, trace, step: k, set }) => {
    const data = calculate(gridJob(s, g));
    if (data && !(data instanceof Float64Array)) throw new Error('Expected temperature grid');
    const metric = s.score as Field;
    if (data !== old || metric !== field) {
      old = data;
      field = metric;
      cache = data ? heatMap(data, metric, g) : undefined;
    }
    const grid = cache;
    const low = metric === 'mean';
    const format = (v: number) => (low ? number(v, 3) : percent(v, 2));
    const score = trace.at(k.t, metric);
    const best = grid?.best[k.t];
    const region = metric === 'mass' || metric === 'hit';
    const name = scores[metric] + (region ? ' · ' + groupName(s.region) : '');
    const target = best ? (best.flat ? 'All tied' : number(best.temperature)) : 'Computing…';
    let d: Chart;
    const move = (x: number, y: number) => {
      set('temperature', limit(Math.round(20 * d.yAt(y)) / 20, 0, 12));
      set('step', limit(Math.round(d.xAt(x)), 0, last));
    };
    const highlight = best && !best.flat;
    return {
      title: 'At step ' + k.t,
      map: region ? 'region' : 'mass',
      metrics: [
        ['Selected T₀', number(s.temperature)],
        [scores[metric], format(score)],
        ['Best T₀ on grid', target],
        ['Best value', best ? format(best.value) : '—'],
      ],
      formula: 'T₀ = ' + number(s.temperature) + '   ·   t = ' + k.t + '   ·   ' + format(score),
      evidence:
        'With initial temperature ' +
        number(s.temperature) +
        ', ' +
        name +
        ' is ' +
        format(score) +
        ' at step ' +
        k.t +
        '. ' +
        (highlight
          ? 'One best initial temperature on this grid is ' +
            target +
            ' with ' +
            format(best.value) +
            '. The gold ring marks it.'
          : best
            ? 'All tested initial temperatures give the same value at this step.'
            : 'Computing all 241 rows.'),
      hint: 'Drag time and initial temperature',
      hit: (at) =>
        d?.inside(at, 3)
          ? { cursor: 'crosshair', tap: () => move(at.x, at.y), drag: (p) => move(p.x, p.y) }
          : undefined,
      draw(frame, b) {
        const { ctx } = frame,
          { x, small, width, bottom } = box(b);
        const footer = small ? 44 : 65;
        d = chart(
          frame,
          { ...b, h: b.h - footer },
          {
            title: name,
            info: format(score),
            color: mint,
            x: [-0.5, last + 0.5],
            y: [-0.025, 12.025],
            xTicks: [0, 128, 256, 384, 512],
            yTicks: [0, 3, 6, 9, 12],
            fixed: true,
            yLabel: (v) => (v === 12 ? 'T₀ 12' : String(v)),
          },
        );
        const area = d.box;
        if (grid) {
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(grid.raster, area.x, area.y, area.w, area.h);
          // Mark the maximizer of each column independently. A threshold
          // policy can genuinely jump between distant temperatures.
          for (const [color, h] of [
            [night, 3.6],
            [gold, 1.8],
          ] as const) {
            ctx.fillStyle = color;
            grid.best.forEach((peak, x) => {
              if (!peak.flat)
                ctx.fillRect(
                  d.px(x) - 0.7,
                  d.py(peak.temperature) - h / 2,
                  Math.max(1.5, d.scaleX + 0.4),
                  h,
                );
            });
          }
        } else {
          rect(ctx, area.x, area.y, area.w, area.h, '#152944');
          d.label(256, 7.5, 'Computing 241 temperatures…', dim, 'center', 0);
        }
        const t = k.t,
          T = s.temperature;
        for (const [color, size] of [
          [night, 2.5],
          [white, 1],
        ] as const) {
          d.line(t, 0, t, 12, color, size, true);
          d.line(0, T, last, T, color, size, true);
        }
        d.end();
        disk(ctx, d.point(t, T), 4.6, white, night, 1.8);
        if (highlight) {
          disk(ctx, d.point(t, best.temperature), 7.6, '', night, 4.2);
          disk(ctx, d.point(t, best.temperature), 7.6, '', gold, 2.4);
        }
        const pad = small ? 17 : 24,
          w = width - 2 * pad,
          y = b.y + b.h - footer + 6;
        const gradient = ctx.createLinearGradient(x + pad, y, x + pad + w, y);
        palette.forEach((rgb, i) =>
          gradient.addColorStop(i / (palette.length - 1), 'rgb(' + rgb.join(',') + ')'),
        );
        ctx.fillStyle = gradient;
        ctx.fillRect(x + pad, y, w, small ? 6 : 9);
        for (let i = 0; i <= 4; i++) {
          const q = i / 4;
          const value =
            low && grid ? number(grid.max - q * (grid.max - grid.min)) : low ? '' : percent(q, 0);
          label(
            ctx,
            value,
            x + pad + q * w,
            y + (small ? 15 : 21),
            dim,
            small ? 10 : 11,
            'center',
            w / 4,
          );
        }
        const foot = highlight
          ? 'Gold · best T₀ = ' + target + '   ·   ' + format(best.value) + ' at t = ' + t
          : 'Columns = step   ·   Rows = initial temperature';
        label(
          ctx,
          foot,
          x + width / 2,
          bottom + (small ? 4 : 1),
          highlight ? gold : dim,
          small ? 10 : 12,
          'center',
          width,
        );
      },
    };
  };
};
