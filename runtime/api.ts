// Type-only API shared by the browser, the packager and family entry points.
import type { Camera, View } from '../rendering/projection.ts';
export type { Camera, View };

export type Formula =
  | string
  | {
      symbol: string;
      rows: readonly (readonly string[])[];
      suffix?: string;
    };

export type Value = string | number | boolean;
export type Range = {
  value: number;
  min: number;
  max: number;
  step: number;
  format?: (value: number) => string;
  limitBy?: string;
  options?: never;
};
export type Choice = {
  value: string | number;
  options: readonly (string | number)[];
  labels?: readonly string[];
};
export type Stored = { value: string; accept: (value: string) => boolean; options?: never };
export type Toggle = { value: boolean; options?: never };
export type Field = (Range | Choice | Toggle) & { label: string; symbol?: string };
export interface Config {
  layout?: 'single' | 'split' | 'practice';
  views: Partial<Record<View, string>>;
  parameters?: Record<string, Field>;
  display?: Record<string, Field>;
  storage?: Record<string, Stored | Range | Choice>;
  seeded?: boolean;
  timeline?: {
    last: number;
    rate: number;
    start: number;
    label?: string;
    format?: (step: number) => string;
  };
}
export interface Scene {
  id: string;
  version: 1;
  title: string;
  description: string;
  tags: string[];
  defaults: Record<string, Value>;
  family: string;
  presentation?: string;
  preview?: string;
  mathFrom?: string;
  order?: number;
}
export interface Manifest extends Scene {
  revision: string;
  stylesheet?: boolean | 'family';
  lesson?: import('./course.ts').Lesson;
  math?: [label: string, html: string, condition?: [string, ...Value[]] | null, reading?: string][];
}
export type State = Record<string, Value> & { view: View };
type Fields<T> = {
  -readonly [K in keyof T]: T[K] extends Choice
    ? T[K]['options'][number]
    : T[K] extends Stored
      ? string
      : T[K] extends Toggle
        ? boolean
        : number;
};
export type StateOf<C extends Config> = Fields<C['parameters']> &
  Fields<C['display']> &
  Fields<C['storage']> & { view: keyof C['views'] & View } & (C extends { seeded: true }
    ? { seed: number }
    : unknown) &
  (C extends { timeline: object } ? { step: number } : unknown);

type NumericField<S> = { [K in keyof S]: S[K] extends number ? K : never }[keyof S];
export type Benchmark<S> = {
  workload?: { [K in keyof S]: { field: K; values: readonly S[K][] } }[keyof S];
  sliders?: readonly { field: NumericField<S>; min: number; max: number }[];
  motions?: readonly { name: string; keys: readonly [string, string]; hold?: number }[];
};

// Argument names double as documentation and determine the callable signatures.
export interface Contract {
  version: number;
  functions: Record<string, readonly string[]>;
}
export interface Model {
  memory: WebAssembly.Memory;
  abi_version(): number;
}
type Arguments<T extends readonly string[]> = { [K in keyof T]: number };
export type ModelOf<C extends Contract> = Model & {
  [K in keyof C['functions']]: (...args: Arguments<C['functions'][K]>) => number;
};
import type { Canvas, GL, GPU, Context2D } from '../rendering/types.ts';
export type { Canvas, GL, GPU, Context2D } from '../rendering/types.ts';

type Factory<T, D> = (options: T) => D | Promise<D>;
export interface Renderers<M, D> {
  canvas: Factory<Canvas<M>, D>;
  webgl2?: Factory<GL<M>, D>;
  webgpu?: Factory<GPU<M>, D>;
}
export interface Renderer<D = object> {
  driver: D;
  background?: Context2D;
  canvas: HTMLCanvasElement;
  ctx: Context2D;
  gpu: boolean;
  name: 'Canvas' | 'WebGL2' | 'WebGPU';
}

import type { Pointer, Hit } from '../rendering/types.ts';
export type { Pointer, Hit };
export interface Shortcut {
  label: string;
  description: string;
  bindings: Record<string, (count: number) => void>;
  repeat?: boolean;
}

export type CreateContext<M, S = State> = {
  model: M;
  readout: HTMLElement;
  /** Optional interactive content below the plot. Attach children during create. */
  activity: HTMLElement;
  /** Repaint after a local change that doesn't belong in a shared URL. */
  refresh(): void;
  /** Start this family's optional web/worker.ts in a dedicated worker.
   * Its first message is the compiled Wasm module. The host terminates it
   * when the scene closes. Support an in-page fallback if unavailable. */
  worker(): Worker | undefined;
  /** Pause for a diagram edit or change playback speed without a time jump. */
  pause(): void;
  setSpeed(factor: number): void;
  /** Inspect all or selected settings in a related scene. Back restores the full state. */
  openWithSettings(id: string, keys?: readonly string[]): void;
  focusPlot(): void;
  showSettings(open: boolean): void;
  legend: HTMLElement;
  signal: AbortSignal;
  rename: (name: string, label: string, symbol: string) => void;
  set<K extends keyof S & string>(name: K, value: S[K]): void;
};
export type Frame<S, D> = {
  renderer: Renderer<D>;
  ctx: Context2D;
  state: Readonly<S>;
  camera: Readonly<Camera>;
  w: number;
  h: number;
  dpr: number;
  motion: boolean;
  time: number;
};
export interface Experiment<S = State, D = object> {
  /** A loaded score or other external input may shorten the configured timeline. */
  lastStep?(state: Readonly<S>): number;
  /** Called synchronously on play so audio can start in the initiating gesture. */
  playback?(playing: boolean, state: Readonly<S>): void;
  /** Use an external clock while it is active. Return undefined to resume wall time. */
  playhead?(): number | undefined;
  change?(state: S, name: keyof S): void;
  describe?(state: Readonly<S>): {
    summary?: string;
    formula?: Formula;
    /** Substitute selector values when a practice question would reveal its answer. */
    mathSelection?: Partial<S>;
    evidence?: string;
    note?: string;
    hint?: string;
    disabled?: readonly (keyof S & string)[];
  };
  hit?(at: Pointer): Hit | undefined;
  cameraSize?(): { w: number; h: number } | undefined;
  shortcuts?: Shortcut[];
  fit?(state: Readonly<S>): number;
  refine?(state: Readonly<S>): boolean;
  motionLimit?(state: Readonly<S>, width: number): number;
  /** Optional retained plot. The runtime presents it before drawing the overlay. */
  drawBase?(frame: Omit<Frame<S, D>, 'ctx'>): void;
  draw(frame: Frame<S, D>): void;
  dispose?(): void;
}
export interface Family<S = State, M = Model, D = object> {
  config: Config;
  contract: Contract;
  renderers?: Renderers<M, D>;
  create(context: CreateContext<M, S>): Experiment<S, D>;
}
