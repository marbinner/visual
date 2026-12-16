import { drawGrid } from '../../../rendering/grid.ts';
import { drawTrails, type Trails, trailRenderers } from '../../../rendering/trails/index.ts';
import type { Family } from '../../../runtime/api.ts';
import { config, type WalkState } from './config.ts';
import { ensemble, type WalkModel } from './model.ts';
import { frame, statistics, overlay } from './paths.ts';
export { config, trailRenderers as renderers };
export { contract } from './model.ts';

export const create: Family<WalkState, WalkModel, Trails>['create'] = ({ model, readout, rename }) => {
  const { stride, sample } = ensemble(model, config.timeline.last);
  const draw = drawTrails(1); // Draw the highlighted trajectory last, in the overlay.
  readout.innerHTML =
    '<h2>RMS displacement</h2><dl class="metrics">' +
    '<dt>Observed</dt><dd></dd><dt>Theoretical</dt><dd></dd></dl>';
  const [observed, theoretical] = readout.querySelectorAll('dd');
  let data: Float32Array<ArrayBuffer>, stats: ReturnType<typeof statistics>, process: string;

  return {
    // On slower, high-DPI devices allow single-pixel trails while moving.
    motionLimit() {
      return 1.15;
    },
    fit({ sigma, drift, kind }) {
      return 2.5 / (Math.abs(drift) + (kind === 'bridge' ? 1.5 : 2.5) * sigma);
    },
    describe(state) {
      const { count, kind } = state;
      data = sample(state);
      if (process !== kind) {
        process = kind;
        if (kind === 'bridge') rename('drift', 'Target along x', 'x₁');
        else rename('drift', 'Drift along x', 'μ');
      }
      stats = statistics(data, stride, state);
      observed.textContent = stats.observed.toFixed(3);
      theoretical.textContent = stats.theoretical.toFixed(3);
      return {
        formula:
          't = ' +
          stats.t.toFixed(3) +
          '   ·   RMS radius = ' +
          theoretical.textContent +
          '   ·   d = ' +
          (state.view === '3d' ? 3 : 2),
        evidence:
          count + ' paths · RMS radius ' + observed.textContent + ' · Theory ' + theoretical.textContent,
        note:
          't = ' +
          stats.t.toFixed(3) +
          (kind === 'bridge' ? '  ·  Target at x = ' + state.drift.toFixed(2) : ''),
        summary:
          count +
          ' paths at step ' +
          state.step +
          '. The gold line follows one path. ' +
          'Root mean square distance from the origin is ' +
          observed.textContent +
          ', compared to ' +
          theoretical.textContent +
          ' in theory.',
      };
    },
    draw({ renderer, ctx, state, camera, w, h, dpr }) {
      const f = frame(w, h, dpr, state, camera);
      const opacity = Math.min(0.8, 0.62 * Math.sqrt(24 / state.count));
      draw(renderer.driver, data, f, stride, stats.t, opacity);
      drawGrid(ctx, f);
      overlay(ctx, f, data, stride, state, stats.theoretical);
    },
  };
};
