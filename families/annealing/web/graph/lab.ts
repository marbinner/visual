import type { Surface } from '../../../../rendering/chart.ts';
import type { Bounds } from '../../../../rendering/projection.ts';
import type { CreateContext, Hit, Pointer } from '../../../../runtime/api.ts';
import type { Model, State, Step, Trace } from './model.ts';
export const subjects = {
  annealing: 'Next move',
  'annealing-matrix': 'Matrix',
  'annealing-region': 'Region mass',
  'annealing-flow': 'Boundary flow',
  'annealing-memory': 'Region memory',
  'annealing-equilibrium': 'Equilibrium',
  'annealing-acceptance': 'Acceptance',
  'annealing-barriers': 'Barriers',
  'annealing-schedules': 'Schedules',
  'annealing-temperature': 'Time × heat',
  'annealing-order': 'Order matters',
  'annealing-forecast': 'Forecast',
  'annealing-ensemble': 'Many walks',
  'annealing-cut-space': 'Cut cube',
} as const;
export type Subject = keyof typeof subjects;
export type Context = {
  state: Readonly<State>;
  graph: Trace['g'];
  trace: Trace;
  step: Step;
  model: Model;
  set: <K extends keyof State>(key: K, value: State[K]) => void;
};
export type Detail = {
  title: string;
  metrics: [string, string][];
  formula: string;
  evidence: string;
  hint: string;
  active?: number;
  rings?: {
    title: string;
    legend: string;
    inner: (i: number) => number;
    outer?: (i: number) => number;
    caption?: (i: number) => string;
  };
  maxGap?: number;
  edge?: number;
  path?: number[];
  map?: 'region' | 'flow' | 'mass' | 'energy';
  tap?: (i: number) => void;
  hit?: (at: Pointer) => Hit | undefined;
  alternate?: (frame: Surface, area: Bounds) => void;
  draw: (frame: Surface, area: Bounds) => void;
};
export type Analysis = (c: Context) => Detail;
export type Setup = (model: Model, host: CreateContext<Model, State>) => Analysis;
