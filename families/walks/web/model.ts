import type { Contract, ModelOf } from '../../../runtime/api.ts';
import { floats } from '../../../runtime/model.ts';

export const contract = {
  version: 1,
  functions: {
    steps: [],
    generate: ['count', 'seed', 'process'],
  },
} as const satisfies Contract;
export type WalkModel = ModelOf<typeof contract>;

// Stable Wasm IDs. Menu order can change independently of the model.
export const processIds = { gaussian: 0, symmetric: 1, bridge: 2 } as const;
export type Process = keyof typeof processIds;
export const processField = {
  label: 'Process',
  options: ['gaussian', 'symmetric', 'bridge'],
  labels: ['Gaussian walk', 'Symmetric walk', 'Brownian bridge'],
  value: 'gaussian',
} as const satisfies {
  options: readonly Process[];
  labels: readonly string[];
  value: Process;
  label: string;
};

// Cache by inputs to the stochastic model only. Changing the time, the
// projection or a visual setting must preserve the same trajectories.
export function ensemble(model: WalkModel, steps: number) {
  const stride = model.steps() + 1;
  if (stride !== steps + 1) throw new Error('Timeline does not match the model');
  let key: string;
  let data: Float32Array<ArrayBuffer>;
  return {
    stride,
    sample({ count, seed, kind }: { count: number; seed: number; kind: Process }) {
      const next = count + '-' + seed + '-' + kind;
      if (key !== next || data.buffer !== model.memory.buffer) {
        const address = model.generate(count, seed, processIds[kind]);
        data = floats(model, address, count * stride * 4);
        key = next;
      }
      return data;
    },
  };
}
