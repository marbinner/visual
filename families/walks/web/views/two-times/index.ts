import { contains, nearest, heading, divider } from '../../../../../rendering/panels.ts';
import type { Bounds, Point } from '../../../../../rendering/projection.ts';
import { gold, linkedPaths, type LinkedPanels } from '../../../../../rendering/series.ts';
import { trailRenderers, type Trails } from '../../../../../rendering/trails/index.ts';
import type { Family } from '../../../../../runtime/api.ts';
import { ensemble, type WalkModel } from '../../model.ts';
import { config, time, type PairState } from './config.ts';
import { pairs, type Pairs } from './pairs.ts';
import { distribution, drawScatter, scatterBox } from './scatter.ts';
import { drawPath, extent, pathHit } from './timeline.ts';

export { config };
export { contract } from '../../model.ts';
export { trailRenderers as renderers };

const fixed = (n: number | null) => (n === null ? '—' : n.toFixed(3));
export const create: Family<PairState, WalkModel, Trails>['create'] = ({ model, readout, set }) => {
  const { stride, sample } = ensemble(model, config.timeline.last);
  const trails = linkedPaths();
  readout.innerHTML =
    '<h2>Correlation</h2><dl class="metrics"><dt>Observed</dt><dd></dd><dt>Theory</dt><dd></dd><dt>Covariance</dt><dd></dd></dl>';
  const [observed, theory, cov] = readout.querySelectorAll('dd');
  cov.title = 'Theoretical covariance of the two values';
  let state: Readonly<PairState>,
    data: Float32Array<ArrayBuffer>,
    stats: Pairs,
    limit = 1;
  let panels: LinkedPanels, scatter: Bounds | undefined;
  let pixels: Point[] = [];
  let lastS: number, lastT: number;
  function cycle(n: number) {
    set('path', 1 + ((((state.path - 1 + n) % state.count) + state.count) % state.count));
  }
  return {
    shortcuts: [
      {
        label: '[ ]',
        description: 'Previous or next path',
        repeat: true,
        bindings: { '[': (n) => cycle(-n), ']': cycle },
      },
    ],
    cameraSize: () => scatter,
    hit(at) {
      if (!panels || !scatter) return;
      if (at.x < scatter.x || at.y < scatter.y) {
        const target = pathHit(at, panels.paths, data, stride, state, set);
        if (target) return target;
      }
      if (!contains(scatter, at)) return;
      const index = nearest(pixels, at, at.type === 'touch' ? 17 : 10);
      if (index < 0) return;
      return { cursor: 'pointer', tap: () => set('path', index + 1) };
    },
    describe(next) {
      state = next;
      const samples = sample(state);
      if (data !== samples || state.s !== lastS || state.step !== lastT) {
        stats = pairs(samples, stride, state);
        lastS = state.s;
        lastT = state.step;
      }
      if (data !== samples) {
        data = samples;
        limit = extent(data);
      }
      observed.textContent = fixed(stats.observed.rho);
      theory.textContent = fixed(stats.theory.rho);
      cov.textContent = fixed(stats.theory.cov);
      const selected = stats.points[state.path - 1];
      const info = distribution(stats, state);
      return {
        formula: 'Cov(s,t) = ' + cov.textContent + '   ·   ρ = ' + theory.textContent,
        evidence:
          'Sample covariance ' +
          fixed(stats.observed.cov) +
          ' · Sample correlation ' +
          observed.textContent,
        disabled: stats.continuous ? [] : ['contours'],
        hint: 'Drag s or t · Select a path or point',
        summary: [
          `Path ${state.path} of ${state.count}.`,
          `At s = ${time(state.s)}, X(s) = ${fixed(selected.x)}.`,
          `At t = ${time(state.step)}, X(t) = ${fixed(selected.y)}.`,
          info ? info + '.' : '',
          'Theoretical correlation ' +
            (stats.theory.rho === null ? 'undefined' : theory.textContent) +
            '.',
          'Observed covariance ' + fixed(stats.observed.cov) + '.',
          stats.continuous && state.contours ? 'Contours enclose 50% and 90% probability.' : '',
        ]
          .filter(Boolean)
          .join(' '),
      };
    },
    drawBase(frame) {
      panels = trails(frame, data, stride, limit);
    },
    draw({ ctx, dpr, camera }) {
      const { first, second, across } = panels;
      divider(ctx, second, across);
      heading(ctx, first, 'Sample paths', 'Path ' + state.path, gold);
      drawPath(ctx, panels.paths, data, stride, state);
      scatter = scatterBox(second);
      const p = stats.points[state.path - 1];
      const values = '(' + p.x.toFixed(2) + ', ' + p.y.toFixed(2) + ')';
      const info = distribution(stats, state);
      heading(ctx, second, 'Paired values', info || values, info ? '#b3c9e3' : gold);
      pixels = drawScatter(ctx, scatter, dpr, camera, stats, state, limit);
    },
  };
};
