import { contains, nearest } from '../../../rendering/panels.ts';
import type { Point } from '../../../rendering/projection.ts';
import { markerHit, markers, tickSpacing, type PathFrame } from '../../../rendering/series.ts';
import type { CreateContext, Hit, Pointer, Shortcut } from '../../../runtime/api.ts';
import type { GPState } from './config.ts';
import type { Prediction, ProcessModel } from './model.ts';
import {
  clamp,
  decode,
  encode,
  gap,
  maxSites,
  moved,
  steps,
  target,
  type Observation,
} from './observations.ts';

// Browser input may be quantized to whole CSS pixels even when the
// viewport starts at a fractional offset. Land on the drawn grid line
// within one pixel. Retain hundredth-unit precision everywhere else.
export function ordinate(f: PathFrame, y: number) {
  const value = (f.cy - y) / f.scale;
  const spacing = tickSpacing(f);
  const nearest = spacing * Math.round(value / spacing);
  return Math.abs(value - nearest) * f.scale <= 1 ? nearest : value;
}

export const pixels = (points: readonly Observation[], f: PathFrame): Point[] =>
  points.map((p) => [f.cx + (f.clip.w * p.i) / steps, f.cy - p.y * f.scale]);
export function editor({ readout, set, signal }: CreateContext<ProcessModel, GPState>) {
  readout.innerHTML =
    '<h2>Observations</h2><p class="point-value"></p>' +
    '<div class="point-tools"><button aria-label="Add observation" title="Add observation (a)">+</button>' +
    '<button aria-label="Remove selected observation" title="Remove selected observation (x)">−</button>' +
    '<button title="Remove all observations">Clear</button></div><p class="fit-note" hidden></p>';
  const [add, remove, clear] = readout.querySelectorAll('button');
  const [value, note] = readout.querySelectorAll('p');
  let state: Readonly<GPState>, fit: Prediction;
  const active = (points: Observation[]) => Math.min(points.length - 1, state.selected);
  function commit(points: Observation[], index: number) {
    set('obs', encode(points));
    set('selected', Math.max(0, index));
  }
  function insert(i?: number, y?: number) {
    const points = decode(state.obs);
    if (points.length >= maxSites) return;
    const site = i ?? gap(points);
    const index = points.filter((p) => p.i < site).length;
    if (points[index]?.i === site) {
      set('selected', index);
      return;
    }
    points.splice(index, 0, { i: site, y: target(y ?? fit.band[site * 2]) });
    commit(points, index);
  }
  function erase() {
    const points = decode(state.obs);
    const index = active(points);
    if (index < 0) return;
    points.splice(index, 1);
    commit(points, Math.min(index, points.length - 1));
  }
  function shift(dx: number, dy: number) {
    const points = decode(state.obs);
    const index = active(points);
    if (index < 0) return;
    const { i, y } = points[index];
    commit(moved(points, index, { i: i + dx, y: y + dy }), index);
  }
  function cycle(by: number) {
    const points = decode(state.obs);
    const n = points.length;
    if (n) set('selected', (((active(points) + by) % n) + n) % n);
  }
  function mark(name: 's' | 't', by: number) {
    set(name, clamp(state[name] + by, 0, steps));
  }
  add.addEventListener('click', () => insert(), { signal });
  remove.addEventListener('click', erase, { signal });
  clear.addEventListener('click', () => commit([], 0), { signal });
  const shortcuts: Shortcut[] = [
    {
      label: '[ ]',
      description: 'Select an observation',
      repeat: true,
      bindings: { '[': (n) => cycle(-n), ']': cycle },
    },
    {
      label: '← ↓ ↑ →',
      description: 'Move the observation',
      repeat: true,
      bindings: {
        ArrowLeft: (n) => shift(-n, 0),
        ArrowRight: (n) => shift(n, 0),
        ArrowDown: (n) => shift(0, -n * 0.05),
        ArrowUp: (n) => shift(0, n * 0.05),
      },
    },
    {
      label: 'a x',
      description: 'Add or remove an observation',
      bindings: { a: () => insert(), x: erase },
    },
    {
      label: 's S · t T',
      description: 'Advance or rewind each time',
      repeat: true,
      bindings: {
        s: (n) => mark('s', n),
        S: (n) => mark('s', -n),
        t: (n) => mark('t', n),
        T: (n) => mark('t', -n),
      },
    },
  ];
  return {
    shortcuts,
    update(next: Readonly<GPState>, prediction: Prediction, limit: number) {
      state = next;
      fit = prediction;
      const { points, stabilizer } = fit;
      const index = active(points);
      const point = points[index];
      const text = point
        ? index +
          1 +
          '/' +
          points.length +
          '  (' +
          (point.i / steps).toFixed(3) +
          ', ' +
          point.y.toFixed(2) +
          ')'
        : 'Prior · no data';
      if (value.textContent !== text) value.textContent = text;
      add.disabled = points.length >= maxSites;
      clear.disabled = remove.disabled = !points.length;
      const message = [];
      if (stabilizer)
        message.push(
          'Close observations. Added ' +
            stabilizer.toExponential(0) +
            ' diagonal variance for stability.',
        );
      if (limit > 10)
        message.push('Large extrapolation. Try increasing the noise or shortening the length scale.');
      note.hidden = !message.length;
      if (message.length) note.textContent = message.join(' ');
      return index;
    },
    hit(at: Pointer, f: PathFrame): Hit | undefined {
      const points = fit.points;
      const screen = pixels(points, f);
      const index = nearest(screen, at, at.type === 'touch' ? 18 : 10);
      if (index >= 0) {
        const offsetX = at.x - screen[index][0],
          offsetY = at.y - screen[index][1];
        return {
          cursor: 'move',
          tap: () => set('selected', index),
          drag: ({ x, y }) =>
            commit(
              moved(points, index, {
                i: ((x - offsetX - f.cx) * steps) / f.clip.w,
                y: ordinate(f, y - offsetY),
              }),
              index,
            ),
        };
      }
      const guides = markers(f, steps + 1, { s: state.s, step: state.t });
      const { handle } = markerHit(at, f, guides, steps + 1, (name, v) =>
        set(name === 's' ? 's' : 't', v),
      );
      if (handle) return handle;
      if (!contains(f.clip, at) || points.length === maxSites) return;
      return {
        cursor: 'crosshair',
        tap: () =>
          insert(clamp(Math.round(((at.x - f.cx) * steps) / f.clip.w), 1, steps), ordinate(f, at.y)),
      };
    },
  };
}
