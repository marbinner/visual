import { fieldPlot, type FieldPlot } from '../../../rendering/field.ts';
import { divider, heading } from '../../../rendering/panels.ts';
import type { Bounds } from '../../../rendering/projection.ts';
import { gold, linkedPaths, type LinkedPanels } from '../../../rendering/series.ts';
import { trailRenderers, type Trails } from '../../../rendering/trails/index.ts';
import type { Family } from '../../../runtime/api.ts';
import { type GPState } from './config.ts';
import { editor } from './editor.ts';
import { predictor, type Prediction, type ProcessModel } from './model.ts';
import { steps } from './observations.ts';
import { meanColor, bandColor, functions, range, fieldBox, inspect } from './plot.ts';

export { config } from './config.ts';
export { contract } from './model.ts';
export { trailRenderers as renderers };

export const create: Family<GPState, ProcessModel, Trails>['create'] = (context) => {
  const { model, legend, set } = context;
  const solve = predictor(model);
  const edit = editor(context);
  const trails = linkedPaths();
  const field = fieldPlot();
  const size = steps + 1;
  legend.hidden = false;
  legend.setAttribute('aria-label', 'Function plot');
  for (const [name, color] of [
    ['Mean', meanColor],
    ['95% band', bandColor],
  ]) {
    const label = document.createElement('span');
    const line = document.createElement('i');
    line.style.setProperty('--color', color);
    label.append(line, name);
    legend.append(label);
  }
  let fit: Prediction,
    selected: number,
    limit = 1,
    max = 1;
  let panels: LinkedPanels, right: Bounds | undefined, plot: FieldPlot | undefined;
  function covariance(state: GPState) {
    const k = fit.covariance[state.t * size + state.s];
    return max < 0.01 && k !== 0 ? k.toExponential(2) : k.toFixed(3);
  }
  return {
    shortcuts: edit.shortcuts,
    cameraSize: () => right,
    refine: (state) => state.view === '3d',
    hit(at) {
      if (!panels || !right || !plot) return;
      if (at.x < right.x || at.y < right.y) return edit.hit(at, panels.paths);
      const cell = plot.cell(at);
      if (cell)
        return {
          cursor: 'crosshair',
          tap() {
            set('s', cell[0]);
            set('t', cell[1]);
          },
        };
      return;
    },
    describe(state) {
      const next = solve(state);
      if (fit !== next) {
        limit = range(next.band);
        max = 0;
        for (let i = 0; i < size; i++) max = Math.max(max, next.covariance[i * size + i]);
        fit = next;
      }
      selected = edit.update(state, fit, limit);
      legend.querySelectorAll('span')[1].hidden = !state.band;
      const k = covariance(state);
      const at = fit.points[selected];
      const label = at
        ? 'Selected observation at ' +
          (at.i / steps).toFixed(3) +
          ' with value ' +
          at.y.toFixed(2) +
          '. '
        : '';
      return {
        formula: 'k*(' + (state.s / steps).toFixed(2) + ', ' + (state.t / steps).toFixed(2) + ') = ' + k,
        evidence:
          state.count +
          ' function draws · ' +
          fit.points.length +
          ' observations · First f(t) = ' +
          fit.paths[state.t * 4].toFixed(3),
        disabled: state.kernel === 'brownian' ? ['length'] : [],
        hint: 'Click to add · Drag to move',
        summary:
          (state.count === 1 ? '1 function draw' : state.count + ' function draws') +
          ', ' +
          (fit.points.length === 1 ? '1 observation' : fit.points.length + ' observations') +
          '. ' +
          label +
          'Covariance at ' +
          (state.s / steps).toFixed(3) +
          ' and ' +
          (state.t / steps).toFixed(3) +
          ' is ' +
          k +
          '. ' +
          (state.band ? 'The band shows the pointwise 95% interval for the latent function.' : ''),
      };
    },
    drawBase(frame) {
      panels = trails(frame, fit.paths, size, limit);
    },
    draw({ ctx, state, camera, motion }) {
      const { first, second, across } = panels;
      divider(ctx, second, across);
      heading(
        ctx,
        first,
        fit.points.length ? 'Conditional draws' : 'Prior draws',
        state.count === 1 ? '1 function' : state.count + ' functions',
        gold,
      );
      functions(ctx, panels.paths, fit, selected, state);
      heading(ctx, second, 'Covariance', 'K(s,t) = ' + covariance(state), '#79e6d6');
      right = fieldBox(second);
      plot = field(
        ctx,
        right,
        { values: fit.covariance, size, revision: fit.revision, max },
        state.view,
        camera,
        motion,
      );
      inspect(ctx, right, plot, state, second, max);
    },
  };
};
