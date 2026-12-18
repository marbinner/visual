import { project, position, type Point, type Projection } from '../../../rendering/projection.ts';
import type { Config, CreateContext, Experiment, Frame, Pointer } from '../../../runtime/api.ts';
import { type Id, type Settings } from './config.ts';
import type { Vec } from './graph.ts';
import { type Engine, type Rule, type Result, simulation } from './model.ts';
import { player } from './music/player.ts';
import { hue } from './music/score.ts';

export type Paint = {
  g: CanvasRenderingContext2D;
  s: Settings;
  f: Result;
  w: number;
  h: number;
  map: (units: number) => Projection;
  pin: (i: number, p: Point, r: number) => void;
};
type Metrics = [string, string | number][];
type World = Rule & {
  note: string;
  mapping: string;
  paint: (p: Paint) => void;
  info?: (f: Result, s: Settings) => Metrics;
};
export const dot = (g: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string) => {
  g.fillStyle = fill;
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
  g.fill();
};
export function path(g: CanvasRenderingContext2D, m: Projection, vertices: Vec[]) {
  g.beginPath();
  for (const v of vertices) g.lineTo(...position(m, ...v));
  g.closePath();
}
export function ring(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  width = 1,
) {
  g.strokeStyle = color;
  g.lineWidth = width;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
}
export const palette = Array.from({ length: 12 }, (_, i) => hue(i));
const colors = palette.map((_, i) =>
  Array.from(
    { length: 33 },
    (_, a) =>
      'hsl(' +
      ((i * 30 + 164 + Math.min(115, (a - 1) * 9)) % 360) +
      ' ' +
      (a === 1 ? 96 : 76) +
      '% ' +
      (a === 1 ? 83 : Math.max(30, 66 - 3.6 * a)) +
      '%)',
  ),
);
export function shade(f: Result, i: number, empty = '#172c46') {
  const a = f.data[4 * i];
  return a ? colors[f.data[4 * i + 1]][a] : empty;
}
export const depth = (p: Projection, [x, y, z]: Vec) =>
  (-(x * -p.yx + y * p.xx) * Math.sqrt(Math.max(0, 1 - p.tilt * p.tilt))) / p.scale + z * p.tilt;
export function define(id: Id, config: Config, world: World) {
  function create(ctx: CreateContext<Engine, Settings>): Experiment<Settings> {
    const control = player(ctx, id),
      run = simulation(ctx.model, world);
    ctx.legend.hidden = true;
    const title = document.createElement('h2'),
      table = document.createElement('dl'),
      note = document.createElement('p'),
      hint = document.createElement('p');
    table.className = 'metrics';
    note.className = 'world-note';
    hint.className = 'world-note world-map';
    note.textContent = world.note;
    ctx.readout.append(title, table, note, hint);
    let s: Settings,
      f: Result,
      pins: number[] = [],
      probe = -1,
      observe = false;
    function pin(i: number, p: Point, r: number) {
      pins.push(i, p[0], p[1], r);
    }
    function nearest({ x, y }: Pointer) {
      let best = Infinity,
        index = -1;
      for (let k = pins.length - 4; k >= 0; k -= 4) {
        const distance = (x - pins[k + 1]) ** 2 + (y - pins[k + 2]) ** 2;
        if (distance < best && distance <= Math.max(8, pins[k + 3]) ** 2) {
          best = distance;
          index = pins[k];
        }
      }
      return index;
    }
    function mark(i: number) {
      if (i < 0) return;
      if (observe) {
        probe = i;
        ctx.refresh();
        return;
      }
      ctx.pause();
      const t = f.t;
      const old = s.marks
        .split('.')
        .filter((v) => v === 'x' || parseInt(v) <= t)
        .join('.');
      const next = old + '.' + t + '-' + i;
      if (next.length > 2600) {
        control.report('Too many taps. Undo or clear edits.');
        return;
      }
      if (s.step !== t) ctx.set('step', t);
      ctx.set('marks', next);
      ctx.focusPlot();
    }
    function inspect() {
      if (probe < 0) return '';
      const i = probe,
        a = f.data[i * 4],
        v = f.data[i * 4 + 2];
      return id === 'orbits'
        ? 'Well ' + i + ' · power ' + a
        : 'Site ' +
            i +
            ' · ' +
            (a === 0 ? 'ready' : a === 1 ? 'firing' : 'age ' + a) +
            ' · ' +
            v +
            (v === 255 ? '+' : '') +
            ' activations';
    }
    const toggle = button();
    function button() {
      const el = document.createElement('button');
      el.className = 'world-tool';
      el.onclick = () => {
        observe = !observe;
        probe = observe ? f.graph.center : -1;
        ctx.refresh();
        ctx.focusPlot();
      };
      ctx.readout.append(el);
      return el;
    }
    return {
      lastStep: control.last,
      playback: control.playback,
      dispose: control.dispose,
      shortcuts: [
        {
          label: 'i',
          description: 'Switch between injecting and probing',
          bindings: { i: () => toggle.click() },
        },
        { label: 'u', description: 'Undo last tap', bindings: { u: control.undo } },
        {
          label: 'b',
          description: 'Excite the selected site',
          bindings: {
            b: () => {
              observe = false;
              mark(probe < 0 ? f.graph.center : probe);
              probe = -1;
            },
          },
        },
      ],
      hit(at) {
        const i = nearest(at);
        if (i < 0) return;
        return { tap: () => mark(i), cursor: 'crosshair' };
      },
      describe(state) {
        if (s && state !== s) {
          probe = -1;
          observe = false;
        }
        s = state;
        const score = control.update(s);
        const graph = f?.graph;
        f = run(s, score, control.last(s));
        if (graph && graph !== f.graph) probe = -1;
        ctx.activity.setAttribute('aria-busy', String(f.t !== s.step));
        const music = !!score && s.drive > 0;
        toggle.textContent = observe
          ? 'Tap to probe · switch to inject'
          : 'Tap to inject · switch to probe';
        toggle.setAttribute('aria-pressed', String(observe));
        const drive = [
          'Detached plays the score while the world follows its free rhythm.',
          'Only note attacks give a push.',
          'Held notes give a smaller push every 0.6 s.',
          'Attacks and held notes give 50% more input than Sustain.',
        ][s.drive];
        const text = !score
          ? 'Choose music or open a MIDI file to drive this world.'
          : music
            ? world.mapping + ' ' + drive
            : drive;
        if (hint.textContent !== text) hint.textContent = text;
        let active = 0,
          reached = 0,
          cooling = 0;
        for (let i = 0; i < f.data.length; i += 4) {
          if (f.data[i] === 1) active++;
          if (f.data[i] > 1) cooling++;
          if (f.data[i + 2]) reached++;
        }
        const rows: Metrics =
          world.kind === 5
            ? []
            : [
                ['Firing', active],
                ['Recovering', cooling],
                ['Reached', reached + '/' + f.graph.points.length],
              ];
        if (world.info) rows.push(...world.info(f, s));
        const ev = rows.map(([k, v]) => k + ' ' + v).join(' · ') + (probe >= 0 ? ' · ' + inspect() : '');
        if (table.children.length !== 2 * rows.length)
          table.replaceChildren(
            ...rows.flatMap(() => [document.createElement('dt'), document.createElement('dd')]),
          );
        rows.forEach(([k, v], i) => {
          const a = table.children[i * 2],
            b = table.children[i * 2 + 1];
          if (a.textContent !== k) a.textContent = k;
          if (b.textContent !== String(v)) b.textContent = String(v);
        });
        const t = score ? 'Score · ' + score.notes.length + ' notes' : 'Free evolution';
        if (title.textContent !== t) title.textContent = t;
        return {
          summary: 'Step ' + f.t + '. ' + (score?.title ?? 'Free') + '. ' + ev,
          evidence: ev,
          formula: 't = ' + f.t,
          disabled: music && config.parameters?.repeat ? ['repeat'] : [],
          hint: 'Space play · , . step · i probe · u undo',
        };
      },
      draw({ ctx: g, w, h: height, camera, dpr }: Frame<Settings, object>) {
        const h = height - 26;
        pins = [];
        g.fillStyle = '#071325';
        g.fillRect(0, 0, w, height);
        g.save();
        g.beginPath();
        g.rect(0, 0, w, h);
        g.clip();
        world.paint({ g, w, h, s, f, map: (units) => project(w, h, dpr, s.view, camera, units), pin });
        if (probe >= 0) {
          const around = new Set(f.graph.links[probe]);
          if (id === 'relay' && probe % 37 === 0)
            around.add(((probe / 37 + 1 + f.data[probe * 4 + 3]) % 7) * 37);
          for (let k = 0; k < pins.length; k += 4) {
            const i = pins[k];
            if (i !== probe && !around.has(i)) continue;
            const r = Math.max(4, pins[k + 3] * 0.8);
            ring(g, pins[k + 1], pins[k + 2], r, '#051022', 4);
            ring(g, pins[k + 1], pins[k + 2], r, i === probe ? '#ffdd88' : '#ecffff', 1.8);
          }
        }
        g.restore();
        g.fillStyle = '#0b172b';
        g.fillRect(0, h, w, 26);
        g.font = '12px system-ui';
        g.textBaseline = 'middle';
        g.fillStyle = '#bfd2e9';
        g.fillText(
          inspect() ||
            (s.view === '3d' ? 'Drag to orbit' : 'Drag to pan') +
              '  ·  Tap to ' +
              (observe ? 'probe' : 'excite'),
          12,
          h + 13,
          w - 108,
        );
        g.textAlign = 'right';
        g.fillStyle = f.t === s.step ? '#65e5d5' : '#ffd280';
        g.fillText((f.t === s.step ? 't = ' : 'Seeking ') + f.t, w - 12, h + 13);
        g.textAlign = 'left';
        if (f.t !== s.step) ctx.refresh();
      },
    };
  }
  return { config, create };
}
