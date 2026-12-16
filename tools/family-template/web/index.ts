import { drawGrid } from '../../../rendering/grid.ts';
import { project } from '../../../rendering/projection.ts';
import { drawTrails, trailRenderers, type Trails } from '../../../rendering/trails/index.ts';
import type { Family } from '../../../runtime/api.ts';
import { config, type CurveState } from './config.ts';
import { curve, type CurveModel } from './model.ts';

export { config, trailRenderers as renderers };
export { contract } from './model.ts';

export const create: Family<CurveState, CurveModel, Trails>['create'] = ({ model }) => {
  const { last } = config.timeline;
  const points = curve(model, last);
  const draw = drawTrails();
  return {
    describe({ turns, step }) {
      const time = step / last;
      return {
        formula:
          'n = ' +
          turns +
          '   ·   t = ' +
          time.toFixed(3) +
          '   ·   Turns traced = ' +
          (time * turns).toFixed(2),
        summary: 'A helix with ' + turns + ' turns, shown to step ' + step + '.',
      };
    },
    draw({ ctx, renderer, w, h, dpr, state, camera }) {
      const f = project(w, h, dpr, state.view, camera, Math.min(w / 5, h / 4));
      const x = [f.xx, f.yx, 0, 0],
        y = [f.xy, f.yy, f.zy, 0];
      draw(renderer.driver, points(state.turns), { ...f, x, y }, last + 1, state.step / last, 1);
      drawGrid(ctx, f);
    },
  };
};
