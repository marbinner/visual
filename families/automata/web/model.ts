import type { ModelOf, State } from '../../../runtime/api.ts';
import { floats } from '../../../runtime/model.ts';

export const contract = {
  version: 1,
  functions: {
    init: ['kind', 'columns', 'rows', 'seed', 'initial', 'a', 'b', 'c'],
    paint: ['tick', 'tool', 'from', 'to'],
    advance: ['target', 'budget'],
    data: ['channel'],
    counter: ['channel'],
    variants: ['word', 'lifetime', 'flip'],
  },
} as const;
export type Engine = ModelOf<typeof contract>;
export type Board = State & {
  step: number;
  seed?: number;
  initial: number;
  marks: string;
  pace: number;
};
export type Fields = {
  cells: Float32Array;
  aux: Float32Array;
  agents: Float32Array;
  t: number;
  lost: number;
  added: number;
};

// One segment = time, brush, first cell, last cell. A period starts a stroke.
// Keep links small, validate every location before passing it to Wasm.
const code = (n: number) => n.toString(36).padStart(3, '0');
const read = (s: string, i: number) => parseInt(s.slice(i, i + 3), 36);
export const limit = 3600;
export function append(
  marks: string,
  t: number,
  tool: number,
  from: number,
  to: number,
  start: boolean,
) {
  if (start)
    while (marks.length > 1 && read(marks, marks.length - 10) > t) {
      marks = marks.slice(0, -10);
      if (marks.endsWith('.')) marks = marks.slice(0, -1);
    }
  return marks + (start ? '.' : '') + code(t) + tool + code(from) + code(to);
}
export function validMarks(s: string, n: number, last: number, maxTool: number) {
  if (s.length > limit || !/^x(?:\.(?:[0-9a-z]{3}[0-4][0-9a-z]{6})+)*$/.test(s)) return false;
  let t = 0;
  for (let i = 1; i < s.length; i += 10) {
    if (s[i] === '.') i++;
    const next = read(s, i);
    if (
      next < t ||
      next > last ||
      Number(s[i + 3]) > maxTool ||
      read(s, i + 4) >= n ||
      read(s, i + 7) >= n
    )
      return false;
    t = next;
  }
  return true;
}

export function simulation(model: Engine, id: number, w: number, h: number, args: string[]) {
  let key = '',
    saved = 'x';
  return (s: Board): Fields => {
    const [a = 0, b = 0, c = 0] = args.map((k) => Number(s[k]));
    const sig = [s.seed, s.initial, a, b, c].join(',');
    if (key !== sig || !s.marks.startsWith(saved)) {
      model.init(id, w, h, s.seed ?? 42, s.initial, a, b, c);
      key = sig;
      saved = 'x';
    }
    for (let i = saved.length; i < s.marks.length; i += 10) {
      if (s.marks[i] === '.') i++;
      model.paint(read(s.marks, i), Number(s.marks[i + 3]), read(s.marks, i + 4), read(s.marks, i + 7));
    }
    saved = s.marks;
    // Leave time for painting at 60 Hz. At fast playback a single frame
    // can require 6–7 diffusion steps, even with no seek in progress.
    const end = performance.now() + (s.pace > 1 ? 10 : 5);
    let t;
    do {
      t = model.advance(s.step, id === 4 ? 1024 : 2);
    } while (t < s.step && performance.now() < end);
    const count = model.counter(2);
    return {
      cells: floats(model, model.data(0), w * h),
      aux: floats(model, model.data(1), w * h),
      agents: count ? floats(model, model.data(2), 4 * count) : new Float32Array(),
      t,
      lost: model.counter(0),
      added: model.counter(1),
    };
  };
}
