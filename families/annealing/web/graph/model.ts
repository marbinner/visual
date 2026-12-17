import type { Config, ModelOf, StateOf } from '../../../../runtime/api.ts';
import { choice, slider } from '../../../../runtime/lab.ts';
import { doubles, memo } from '../../../../runtime/model.ts';
import {
  acceptanceFunction,
  clockField,
  halfField,
  ruleField,
  ruleIndex,
  scheduleIndex,
} from '../rules.ts';
import { base, labels, names, nodes, types, validWorld, world, type World } from './world.ts';

export const last = 512;
export const scores = {
  mass: 'Inside now',
  hit: 'Ever visited',
  optimum: 'At a minimum',
  mean: 'Mean energy',
} as const;
export const proposals = ['symmetric', 'hastings', 'raw'] as const;
export const config = {
  layout: 'split',
  views: { '2d': 'State graph', '3d': 'Energy heights' },
  parameters: {
    temperature: slider('Initial temperature', 'T₀', 2, 0, 12, 0.05),
    schedule: clockField,
    half: halfField,
    rule: ruleField,
    proposal: choice('Propose', proposals, 'symmetric', [
      'Equal edge',
      'Neighbors + MH',
      'Neighbors only',
    ]),
    network: choice('Graph', types, 'bridge', labels),
    start: choice('Start', nodes, 2, [...names]),
  },
  storage: {
    score: { value: 'mass', options: Object.keys(scores) },
    custom: { value: base, accept: validWorld },
    region: { min: 0, max: 255, value: 240, step: 1 },
    gap: { min: -16, max: 15, step: 0.05, value: -16 },
    probe: { min: -1, max: 63, value: -1, step: 1 },
  },
  seeded: true,
  timeline: { start: 0, last, rate: 4, label: 'Markov step', format: (t: number) => 't = ' + t },
} as const satisfies Config;
export const timePlots = {
  ...config,
  display: {
    span: choice('Time window', [last, 128, 64, 32, 16], last, [
      'Full run',
      '128 steps',
      '64 steps',
      '32 steps',
      '16 steps',
    ]),
  },
} as const satisfies Config;
export type State = StateOf<typeof config> & { walkers?: number; reverse?: number; span?: number };
export const contract = {
  version: 1,
  functions: {
    graph_last: [],
    graph_walks: ['count', 'seed'],
    graph_curve: [
      'links',
      'energies',
      'proposal',
      'schedule',
      'initial',
      'half',
      'rule',
      'start',
      'region',
    ],
    graph_trace: [
      'links',
      'energies',
      'proposal',
      'schedule',
      'initial',
      'half',
      'rule',
      'start',
      'region',
      'seed',
    ],
    acceptance: acceptanceFunction,
  },
} as const;
export type Model = ModelOf<typeof contract>;
const stride = 160,
  prefix = 64;
// A contiguous row for each t. No recomputation during playback or scrubbing.
export const channel = {
  temperature: 0,
  current: 1,
  proposed: 2,
  uniform: 3,
  moved: 4,
  best: 5,
  mass: 6,
  hit: 7,
  reference: 8,
  inflow: 9,
  outflow: 10,
  tv: 11,
  mean: 12,
  optimum: 13,
  move: 14,
  next: 15,
} as const;
export type Channel = keyof typeof channel;
export function trajectory(data: Float64Array, g: World, paths?: Uint8Array) {
  const at = (t: number, key: Channel) => data[prefix + t * stride + channel[key]];
  const q = (i: number, j: number) => data[i * 8 + j];
  function frame(t: number) {
    const index = prefix + t * stride;
    const alpha = (i: number, j: number) => data[index + 96 + i * 8 + j];
    const p = (i: number, j: number) => data[index + 32 + i * 8 + j];
    const mass = (i: number) => data[index + 16 + i];
    const reference = (i: number) => data[index + 24 + i];
    const current = at(t, 'current'),
      candidate = at(t, 'proposed');
    const delta = g.energy[candidate] - g.energy[current];
    const moved = !!at(t, 'moved');
    const decision = current === candidate ? 'Hold' : moved ? 'Accept' : 'Reject';
    return {
      t,
      temperature: at(t, 'temperature'),
      mass,
      reference,
      q,
      alpha,
      p,
      current,
      candidate,
      delta,
      moved,
      decision,
      chance: alpha(current, candidate),
      u: at(t, 'uniform'),
      next: at(t, 'next'),
      best: at(t, 'best'),
    };
  }
  // A distribution advances as a row vector. A forecast propagates in
  // the other direction as a column, using exactly the same stored matrix.
  function apply(t: number, from: Float64Array, to: Float64Array, direction: 'forward' | 'backward') {
    const offset = prefix + t * stride + 32;
    to.fill(0);
    for (let i = 0; i < 8; i++) {
      const start = offset + i * 8;
      if (direction === 'forward') {
        for (let j = 0; j < 8; j++) to[j] += from[i] * data[start + j];
      } else {
        for (let j = 0; j < 8; j++) to[i] += data[start + j] * from[j];
      }
    }
  }
  return { g, at, frame, paths, apply };
}
export type Trace = ReturnType<typeof trajectory>;
export type Step = ReturnType<Trace['frame']>;
export function simulator(model: Model) {
  if (model.graph_last() !== last) throw new Error('Unexpected chain length');
  const make = memo((network: State['network'], custom: string) => world(network, custom));
  const compute = memo(
    (
      network: State['network'],
      custom: string,
      proposal: number,
      schedule: number,
      initial: number,
      half: number,
      rule: number,
      start: number,
      region: number,
      seed: number,
      walkers: number,
    ) => {
      const g = make(network, custom);
      const address = model.graph_trace(
        g.links,
        g.packed,
        proposal,
        schedule,
        initial,
        half,
        rule,
        start,
        region,
        seed,
      );
      // Read the sample paths from this exact chain before another
      // computation can overwrite the Wasm instance's transition history.
      let paths: Uint8Array | undefined;
      if (walkers) {
        const pointer = model.graph_walks(walkers, seed);
        if (!pointer) throw new RangeError('Invalid number of paths');
        paths = new Uint8Array(model.memory.buffer, pointer, (last + 1) * walkers).slice();
      }
      // Keep a snapshot when a Wasm buffer is reused or its memory grows.
      return trajectory(doubles(model, address, prefix + (last + 1) * stride).slice(), g, paths);
    },
  );
  return (s: Readonly<State>) =>
    compute(
      s.network,
      s.custom,
      proposals.indexOf(s.proposal),
      scheduleIndex(s.schedule),
      s.temperature,
      s.half,
      ruleIndex(s.rule),
      s.start,
      s.region,
      s.seed,
      s.walkers ?? 0,
    );
}

const projected = { temperature: 0, mass: 1, hit: 2, optimum: 3, mean: 4 };
export function projection(model: Model, schedule: number) {
  const compute = memo(
    (
      links: number,
      energies: number,
      proposal: number,
      initial: number,
      half: number,
      rule: number,
      start: number,
      region: number,
    ) => {
      const address = model.graph_curve(
        links,
        energies,
        proposal,
        schedule,
        initial,
        half,
        rule,
        start,
        region,
      );
      const data = doubles(model, address, (last + 1) * 5).slice();
      return { at: (t: number, key: keyof typeof projected) => data[t * 5 + projected[key]] };
    },
  );
  return (s: Readonly<State>, g: World) =>
    compute(
      g.links,
      g.packed,
      proposals.indexOf(s.proposal),
      s.temperature,
      s.half,
      ruleIndex(s.rule),
      s.start,
      s.region,
    );
}
