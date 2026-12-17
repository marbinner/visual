import { doubles } from '../../../runtime/model.ts';
import { last, type Model } from './graph/model.ts';
import { repeat, type argumentsFor, type Model as Search } from './search/model.ts';

export type GridJob = {
  kind: 'grid';
  links: number;
  energy: number;
  proposal: number;
  schedule: number;
  half: number;
  rule: number;
  start: number;
  region: number;
};
export type Job = GridJob | { kind: 'batch'; args: ReturnType<typeof argumentsFor> };
export type Engine = Model | Search;
export const levels = 241;
export const cells = levels * (last + 1);
export const fields = ['mass', 'hit', 'optimum', 'mean'] as const;

// One row per attainable initial temperature. The axes are time and T0.
// Keep all four scores so changing the question is immediate.
export function* calculate(model: Engine, job: Job) {
  if (job.kind === 'batch') {
    if (!('search_trace' in model)) throw new Error('Missing solver');
    return yield* repeat(model, job.args);
  }
  if (!('graph_curve' in model)) throw new Error('Missing graph model');
  const data = new Float64Array(cells * fields.length);
  for (let row = 0; row < levels; row++) {
    const address = model.graph_curve(
      job.links,
      job.energy,
      job.proposal,
      job.schedule,
      row / 20,
      job.half,
      job.rule,
      job.start,
      job.region,
    );
    const trace = doubles(model, address, (last + 1) * 5);
    const base = row * (last + 1);
    for (let t = 0; t <= last; t++) {
      for (let field = 0; field < fields.length; field++)
        data[field * cells + base + t] = trace[5 * t + field + 1];
    }
    yield;
  }
  return data;
}
export type Result = Float64Array<ArrayBuffer> | Uint16Array<ArrayBuffer>;
