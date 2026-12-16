import { fmt, gold, mint, pct, purple } from '../../../../../rendering/chart.ts';
import {
  cloudRenderers,
  type CloudDriver,
  type CloudFrame,
} from '../../../../../rendering/cloud/index.ts';
import { position, project, type Point } from '../../../../../rendering/projection.ts';
import type { Config, Family, StateOf } from '../../../../../runtime/api.ts';
import { choice, slider } from '../../../../../runtime/lab.ts';
import { floats } from '../../../../../runtime/model.ts';
import { contract, type Geometry } from '../../model.ts';
export { contract };
export const renderers = cloudRenderers;
export const config = {
  views: { '3d': 'Spatial cloud', '2d': 'XY projection' },
  parameters: {
    sx: slider('Spread X', 'σₓ', 1.35, 0.4, 2, 0.05),
    sy: slider('Spread Y', 'σᵧ', 0.85, 0.4, 2, 0.05),
    sz: slider('Spread Z', 'σz', 1, 0.4, 2, 0.05),
    rho: slider('XZ correlation', 'ρ', 0.5, -0.95, 0.95, 0.01),
    layer: slider('Slice height', 'z / σz', 0.5, -3, 3, 0.05),
    level: slider('Ellipsoid radius', 'R', 2, 0.5, 3.5, 0.05),
  },
  display: {
    count: choice('Samples', [2048, 10000, 50000, 100000], 10000),
    shell: { label: 'Ellipsoid', value: true },
  },
  seeded: true,
} as const satisfies Config;
type State = StateOf<typeof config>;
const half = 0.14;
export const create: Family<State, Geometry, CloudDriver>['create'] = ({ model, readout }) => {
  readout.innerHTML =
    '<h2>Volume and slice</h2><dl class="metrics"><dt>Inside</dt><dd></dd><dt>Observed</dt><dd></dd><dt>Slice mass</dt><dd></dd><dt>Points</dt><dd></dd></dl>';
  const cells = readout.querySelectorAll('dd');
  let key = '',
    source: Float32Array<ArrayBuffer>,
    uploaded: CloudDriver | undefined;
  return {
    describe({ seed, count, level, layer, rho, sx, sz, view }) {
      const id = seed + '/' + count;
      if (key !== id) {
        source = floats(model, model.coordinates(seed, count), 3 * count);
        key = id;
        uploaded = undefined;
      }
      const volume = model.interval(-level, level) - 2 * level * model.density(level);
      const area = model.interval(layer - half, layer + half);
      let hits = 0,
        inSlice = 0;
      for (let i = 0; i < source.length; i += 3) {
        const u = source[i],
          v = source[i + 1],
          w = source[i + 2];
        if (u * u + v * v + w * w <= level * level) hits++;
        if (Math.abs(w - layer) <= half) inSlice++;
      }
      [pct(volume), pct(hits / count), pct(area), String(inSlice)].forEach((value, i) => {
        if (cells[i].textContent !== value) cells[i].textContent = value;
      });
      return {
        summary:
          count +
          ' trivariate Gaussian draws, ' +
          hits +
          ' inside the ellipsoid and ' +
          inSlice +
          ' inside the gold slab.',
        formula:
          'P(D ≤ ' +
          fmt(level) +
          ') = ' +
          pct(volume) +
          '   ·   E[X | Z = ' +
          fmt(sz * layer) +
          '] = ' +
          fmt(sx * rho * layer),
        evidence:
          inSlice +
          ' points in the slab · Expected ' +
          fmt(count * area, 1) +
          ' · ' +
          hits +
          ' inside the ellipsoid',
        note:
          (view === '3d' ? '3D cloud' : 'XY projection') +
          ' · Gold slab at z = ' +
          fmt(layer * sz) +
          ' ± ' +
          fmt(half * sz),
        hint: view === '3d' ? 'Drag to orbit · v for projection' : 'Drag to pan · v for 3D',
      };
    },
    draw({ renderer, ctx, camera, state, w, h, dpr }) {
      const { sx, sy, sz, rho, layer, level, shell, view, count } = state;
      const f = project(w, h, dpr, view, camera, Math.min(w, h) / 8.7, 0.52);
      const residual = Math.sqrt(1 - rho * rho);
      const x: CloudFrame['x'] = [f.xx * sx * residual, f.yx * sy, f.xx * sx * rho, f.cx];
      const y: CloudFrame['y'] = [f.xy * sx * residual, f.yy * sy, f.xy * sx * rho + f.zy * sz, f.cy];
      const driver = renderer.driver;
      if (uploaded !== driver) {
        driver.upload(source);
        uploaded = driver;
      }
      const size = Math.max(0.98, Math.min(2.45, 1.85 * (10000 / count) ** 0.25)) * (w < 540 ? 0.77 : 1);
      driver.draw({
        width: w,
        height: h,
        dpr,
        x,
        y,
        center: layer,
        half,
        radius: size,
        opacity: Math.min(0.48, 0.33 * Math.sqrt(10000 / count)),
      });
      const point = (u: number, v: number, z: number): Point => [
        x[3] + x[0] * u + x[1] * v + x[2] * z,
        y[3] + y[0] * u + y[1] * v + y[2] * z,
      ];
      const trace = (fn: (t: number) => Point, ink: string, width = 1, fill = '') => {
        ctx.beginPath();
        for (let i = 0; i <= 96; i++) ctx.lineTo(...fn((i * Math.PI) / 48));
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill();
        }
        ctx.lineWidth = width;
        ctx.strokeStyle = ink;
        ctx.stroke();
      };
      ctx.save();
      const ring = (z: number, ink: string, width = 1) => {
        const r = Math.sqrt(Math.max(0, level * level - z * z));
        trace((t) => point(r * Math.cos(t), r * Math.sin(t), z), ink, width);
      };
      if (shell) {
        if (view === '3d') {
          for (let j = -3; j <= 3; j++) ring((j * level) / 4, mint + '77');
          for (let j = 0; j < 8; j++) {
            const a = (j * Math.PI) / 8;
            trace(
              (t) =>
                point(
                  level * Math.cos(t) * Math.cos(a),
                  level * Math.cos(t) * Math.sin(a),
                  level * Math.sin(t),
                ),
              purple + '77',
            );
          }
        } else trace((t) => position(f, sx * level * Math.cos(t), sy * level * Math.sin(t)), mint, 1.8);
      }
      if (view === '3d') {
        trace(
          (t) => position(f, Math.cos(t) * 3.25, Math.sin(t) * 3.25, layer * sz),
          gold + '83',
          1.2,
          gold + '0d',
        );
      }
      if (shell && Math.abs(layer) < level) ring(layer, gold, 2.4);
      const [px, py] = point(0, 0, layer);
      ctx.beginPath();
      ctx.arc(px, py, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = gold;
      ctx.fill();
      ctx.restore();
    },
  };
};
