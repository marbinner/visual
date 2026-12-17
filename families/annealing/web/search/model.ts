import type { Config, ModelOf, StateOf } from '../../../../runtime/api.ts';
import { choice, slider } from '../../../../runtime/lab.ts';
import { doubles, memo } from '../../../../runtime/model.ts';
import { clockField, ruleField, ruleIndex, scheduleIndex } from '../rules.ts';

export const last = 4096;
const max = 32,
  stride = 20;
export const kinds = ['tsp', 'queens', 'maxcut', 'partition', 'coloring'] as const;
export type Kind = (typeof kinds)[number];
export const boards = {
  current: 'Current',
  proposed: 'Proposal',
  record: 'Best so far',
  greedy: 'Greedy',
};
export type Board = keyof typeof boards;
export const contract = {
  version: 1,
  functions: {
    search_last: [],
    search_stride: [],
    search_trace: [
      'kind',
      'n',
      'instance',
      'alternate',
      'schedule',
      'temperature',
      'half',
      'rule',
      'seed',
    ],
    search_data: [],
    search_reference: [],
    search_exact: [],
  },
} as const;
export type Model = ModelOf<typeof contract>;

export type Problem = {
  kind: Kind;
  title: string;
  size: string;
  sizes: number[];
  count: number;
  neighborhoods: [string, string];
  temp: number;
  limit: number;
};

export function configuration(p: Problem) {
  return {
    layout: 'split',
    views: { '2d': p.title },
    parameters: {
      count: choice(p.size, p.sizes, p.count),
      instance: choice('Instance', [1, 2, 3, 4, 5, 6, 7, 8], 1),
      edit: choice('Move', ['local', 'mixed'], 'local', p.neighborhoods),
      temperature: slider('Initial temperature', 'T₀', p.temp, 0, p.limit, p.limit > 20 ? 0.5 : 0.05),
      schedule: { ...clockField, value: 'geometric' },
      half: slider('Steps to halve', 'h', 320, 8, 2048, 8),
      rule: ruleField,
    },
    display: {
      span: choice('Time window', [last, 512, 128, 32], last, [
        'Full run',
        '512 moves',
        '128 moves',
        '32 moves',
      ]),
    },
    storage: { board: { value: 'current', accept: (value: string) => Object.hasOwn(boards, value) } },
    timeline: { last, start: 0, rate: 96, label: 'Attempted moves', format: (t: number) => 't = ' + t },
    seeded: true,
  } as const satisfies Config;
}
export type State = StateOf<ReturnType<typeof configuration>>;

// Rows contain 12 double precision values then 2 x 32 bytes for the two
// configurations. No solver work is done while playing, seeking or zooming.
const channel = {
  temperature: 0,
  cost: 1,
  greedy: 2,
  record: 3,
  i: 4,
  j: 5,
  shift: 6,
  delta: 7,
  chance: 8,
  u: 9,
  accepted: 10,
  greedyDelta: 11,
} as const;
export type Series = keyof typeof channel;
function trajectory(model: Model, address: number, n: number, kind: Kind, alternate: boolean) {
  const data = doubles(model, address, (last + 1) * stride).slice();
  const packed = new Uint8Array(data.buffer);
  const input = new Uint8Array(
    doubles(model, model.search_data(), (max * 2 + max * max) / 8).slice().buffer,
  );
  const reference = model.search_reference();
  const exact = !!model.search_exact();
  const at = (t: number, field: Series) => data[t * stride + channel[field]];
  const point = (i: number): [number, number] => [input[2 * i], input[2 * i + 1]];
  const weight = (i: number, j: number) => input[max * 2 + max * i + j];
  const state = (t: number, greedy = false) => {
    const offset = t * stride * 8 + 12 * 8 + (greedy ? max : 0);
    return packed.subarray(offset, offset + n);
  };
  const indices = Array.from({ length: n }, (_, i) => i);
  const edges = indices.flatMap((i) =>
    indices
      .slice(i + 1)
      .filter((j) => weight(i, j))
      .map((j) => [i, j, weight(i, j)] as const),
  );
  const total = edges.reduce((sum, [, , w]) => sum + w, 0);
  const climb: number[] = [];
  let high = 0;
  for (let t = 0; t <= last; t++) {
    high = Math.max(high, at(t, 'cost'));
    if (t < last && at(t, 'delta') > 0 && at(t, 'accepted')) climb.push(t);
  }
  function frame(t: number, board: Board = 'current') {
    if (t === last && board === 'proposed') board = 'current';
    const current = state(t);
    const i = at(t, 'i'),
      j = at(t, 'j'),
      shift = at(t, 'shift');
    const proposed = current.slice();
    if (kind === 'tsp' && !alternate) proposed.subarray(i, j + 1).reverse();
    else if (kind === 'tsp' || kind === 'queens') [proposed[i], proposed[j]] = [current[j], current[i]];
    else {
      const mod = kind === 'coloring' ? 3 : 2;
      proposed[i] = (current[i] + shift) % mod;
      proposed[j] = (current[j] + shift) % mod;
    }
    const record = at(t, 'record');
    const cost = at(t, 'cost'),
      greedy = at(t, 'greedy'),
      best = at(record, 'cost');
    const delta = at(t, 'delta');
    const show = { current, proposed, record: state(record), greedy: state(t, true) }[board];
    const value = { current: cost, proposed: cost + delta, record: best, greedy }[board];
    const accepted = !!at(t, 'accepted');
    return {
      t,
      i,
      j,
      shift,
      current,
      proposed,
      show,
      board,
      value,
      record,
      best,
      cost,
      greedy,
      delta,
      chance: at(t, 'chance'),
      u: at(t, 'u'),
      temperature: at(t, 'temperature'),
      accepted,
      next: accepted ? cost + delta : cost,
      preview: t < last && (board === 'current' || board === 'proposed'),
    };
  }
  return {
    n,
    kind,
    alternate,
    indices,
    at,
    frame,
    climb,
    reference,
    high,
    exact,
    point,
    weight,
    edges,
    total,
    state,
  };
}
export type Run = ReturnType<typeof trajectory>;
export type Step = ReturnType<Run['frame']>;
export function solver(model: Model, kind: Kind) {
  if (model.search_stride() !== 8 * stride || model.search_last() !== last)
    throw new Error('Invalid solver layout');
  const run = memo(
    (
      n: number,
      instance: number,
      alternate: boolean,
      schedule: number,
      temp: number,
      half: number,
      rule: number,
      seed: number,
    ) => {
      const addr = model.search_trace(
        kinds.indexOf(kind),
        n,
        instance,
        +alternate,
        schedule,
        temp,
        half,
        rule,
        seed,
      );
      return trajectory(model, addr, n, kind, alternate);
    },
  );
  return (s: Readonly<State>) =>
    run(
      s.count,
      s.instance,
      s.edit === 'mixed',
      scheduleIndex(s.schedule),
      s.temperature,
      s.half,
      ruleIndex(s.rule),
      s.seed,
    );
}
