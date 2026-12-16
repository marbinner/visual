import { drawGrid } from '../../../rendering/grid.ts';
import type { Family, Renderer, Renderers } from '../../../runtime/api.ts';
import { floats } from '../../../runtime/model.ts';
import type { GaussianState } from './config.ts';
import type { GaussianModel } from './model.ts';
export { contract } from './model.ts';
import { type GaussianDriver, frame, drawInk, contours } from './plot.ts';
import { software } from './software.ts';
export { config } from './config.ts';

export const renderers: Renderers<GaussianModel, GaussianDriver> = {
  canvas: software,
  webgl2: async (options) => (await import('./webgl.ts')).webgl(options),
  webgpu: async (options) => (await import('./webgpu.ts')).webgpu(options),
};

function radius(count: number, w: number) {
  const size = (w < 550 ? 1.3 : 1.8) * Math.pow(10000 / count, 0.25);
  return Math.max(0.85, Math.min(2.7, size));
}

export const create: Family<GaussianState, GaussianModel, GaussianDriver>['create'] = ({
  model,
  readout,
  legend,
}) => {
  readout.innerHTML =
    '<h2>Covariance</h2><div class="matrix" aria-label="Covariance matrix">' +
    '<em>Σ =</em><div><span></span><span></span><span></span><span></span></div></div>';
  const cells = readout.querySelectorAll('.matrix span');
  legend.setAttribute('aria-label', 'Enclosed probability');
  legend.title = 'Probability enclosed by each contour';
  for (const { mass, color } of contours) {
    const label = document.createElement('span');
    const line = document.createElement('i');
    line.style.setProperty('--color', color);
    label.append(line, Math.round(mass * 100) + '%');
    legend.append(label);
  }
  let sampleKey: string, samples: Float32Array<ArrayBuffer>;
  let uploaded: Renderer<GaussianDriver> | undefined;
  let within = 0;
  function prepare(count: number, seed: number) {
    const key = seed + '-' + count;
    if (key === sampleKey) return;
    samples = floats(model, model.sample(count, seed), count * 3);
    sampleKey = key;
    uploaded = undefined;
    within = 0;
    for (let i = 2; i < samples.length; i += 3) if (samples[i] >= 0.1) within++;
  }
  return {
    change(state, name) {
      if (name === 'count' || name === 'seed') state.points = true;
    },
    fit({ sx, sy, view }) {
      const zoom = Math.min(1.35 / sx, 0.95 / sy);
      return view === '3d' ? Math.min(1, zoom) : zoom;
    },
    describe({ sx, sy, rho, count, seed, view, points, contours }) {
      prepare(count, seed);
      legend.hidden = !contours;
      const cov = sx * sy * rho;
      const values = [sx * sx, cov, cov, sy * sy];
      cells.forEach((cell, i) => {
        const text = values[i].toFixed(2);
        if (cell.textContent !== text) cell.textContent = text;
      });
      const peak = 1 / (2 * Math.PI * sx * sy * Math.sqrt(1 - rho * rho));
      return {
        formula:
          'det Σ = ' +
          (sx * sx * sy * sy * (1 - rho * rho)).toFixed(5) +
          '   ·   Peak density = ' +
          peak.toFixed(4),
        evidence:
          within +
          ' of ' +
          count +
          ' samples inside the 90% contour (' +
          ((100 * within) / count).toFixed(2) +
          '%)',
        note: view === '3d' ? 'Height relative to peak density (' + peak.toFixed(3) + ')' : '',
        summary:
          'Centered bivariate Gaussian with correlation ' +
          rho +
          ' and standard deviations ' +
          sx +
          ' and ' +
          sy +
          '. ' +
          (points ? count : 0) +
          ' samples shown.',
      };
    },
    motionLimit({ points, count }, w) {
      // Dense clouds on slower devices can use the single-pixel dot path.
      return points && count >= 50_000 ? 0.84 / radius(count, w) : Infinity;
    },
    draw({ renderer, ctx, state, camera, w, h, dpr }) {
      const { count, points } = state;
      const f = frame(w, h, dpr, state, camera);
      if (points && uploaded !== renderer) {
        renderer.driver.upload?.(samples);
        uploaded = renderer;
      }
      const alpha = points ? (f.surface ? 0.23 : 0.67) * Math.min(1, Math.sqrt(10000 / count)) : 0;
      renderer.driver.draw(f, radius(count, w), alpha);
      drawGrid(ctx, f);
      drawInk(ctx, f, state, model);
    },
  };
};
