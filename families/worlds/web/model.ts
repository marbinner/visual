import type { CreateContext, ModelOf } from '../../../runtime/api.ts';
import { floats } from '../../../runtime/model.ts';
import type { Settings } from './config.ts';
import type { Graph } from './graph.ts';
import { hz, type Score } from './music/score.ts';
export const contract = {
  version: 1,
  functions: {
    reserve: ['channel', 'count'],
    init: ['kind', 'gate', 'life', 'seed', 'last'],
    advance: ['target', 'budget'],
    sites: [],
    particles: [],
  },
} as const;
export type Engine = ModelOf<typeof contract>;
export type Result = { t: number; data: Uint8Array; particles: Float32Array; graph: Graph };
export interface Rule {
  kind: number;
  shape(s: Settings): number[];
  graph(...args: number[]): Graph;
  params(s: Settings): [number, number];
}
export function events(g: Graph, s: Settings, song: Score | undefined, last: number, gravity: boolean) {
  const hits: number[][] = [];
  if (song && s.drive) {
    for (const n of song.notes) {
      const t = Math.round(n.time * hz),
        site = g.source(n.pitch, n.channel);
      // The first impulse comes from the attack, then held notes can
      // re-excite their own site. No interpolation of simulation states.
      hits.push([t, site, n.pitch, n.force * s.drive]);
      if (s.drive > 1)
        for (let j = t + 12; j < n.end * hz; j += 12)
          hits.push([j, site, n.pitch, Math.round(n.force * s.drive * 0.4)]);
    }
  } else {
    const period = gravity ? 11 : +s.repeat;
    for (let t = 0; t <= last; t += period || last + 1) {
      const j = t / (period || 1);
      hits.push([t, gravity ? (j * 7) % 12 : g.center, (j * 5) % 12, gravity ? 180 : 60]);
    }
  }
  for (const m of s.marks.split('.').slice(1)) {
    const [t, i] = m.split('-').map(Number);
    if (i < g.points.length) hits.push([t, i, i % 12, gravity ? 255 : 64]);
  }
  hits.sort((a, b) => a[0] - b[0]);
  const values = new Uint32Array(hits.length * 4);
  hits.forEach((event, i) => values.set(event, 4 * i));
  return values;
}
function upload(m: Engine, channel: number, n: number, data: Uint32Array) {
  const base = m.reserve(channel, n);
  new Uint32Array(m.memory.buffer, base, data.length).set(data);
}
// Yield after a few milliseconds even when the first seek spans thousands of ticks.
function advance(m: Engine, target: number) {
  const end = performance.now() + 5;
  let t;
  do {
    t = m.advance(target, 12);
  } while (t !== target && performance.now() < end);
  return t;
}

export function simulation({ model: m, refresh, signal }: CreateContext<Engine, Settings>, rule: Rule) {
  // Queue short tasks without tying simulation speed to the refresh rate.
  const { port1, port2 } = new MessageChannel();
  let job = 0;
  signal.addEventListener(
    'abort',
    () => {
      port1.close();
      port2.close();
    },
    { once: true },
  );
  let shape = '',
    signature = '',
    previous: Score | undefined,
    g: Graph;
  return (s: Settings, song: Score | undefined, last: number): Result => {
    const args = rule.shape(s),
      key = JSON.stringify(args);
    if (key !== shape) {
      shape = key;
      signature = '';
      g = rule.graph(...args);
      const edges = new Uint32Array(9 * g.points.length);
      g.links.forEach((row, i) => {
        if (row.length > 8) throw new Error('Too many edges');
        edges[i * 9] = row.length;
        edges.set(row, i * 9 + 1);
      });
      upload(m, 0, g.points.length, edges);
    }
    const [gate, life] = rule.params(s);
    const sig = [gate, life, s.seed, s.repeat, s.marks, s.drive, last].join('/');
    const gravity = rule.kind === 5;
    if (sig !== signature || song !== previous) {
      const hits = events(g, s, song, last, gravity);
      upload(m, 1, hits.length / 4, hits);
      m.init(rule.kind, gate, life, Number(s.seed ?? 42), last);
      previous = song;
      signature = sig;
    }
    const request = ++job;
    const target = s.step;
    const t = advance(m, target);
    const data = new Uint8Array(m.memory.buffer, m.sites(), 4 * g.points.length);
    const particles = gravity ? floats(m, m.particles(), 9 * 1440) : new Float32Array();
    if (t === target) return { graph: g, t, data, particles };

    // During a long jump, run more chunks between paints. The next control
    // change cancels this job. Show progress at most ten times per second.
    const repaint = performance.now() + 100;
    port1.onmessage = (event) => {
      if (event.data !== job || request !== job) return;
      if (advance(m, target) === target || performance.now() >= repaint) refresh();
      else port2.postMessage(request);
    };
    port2.postMessage(request);
    // A checkpoint may grow Wasm memory before a camera redraw.
    return { graph: g, t, data: data.slice(), particles: particles.slice() };
  };
}
