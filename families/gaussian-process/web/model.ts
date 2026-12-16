import type { Contract, ModelOf } from '../../../runtime/api.ts';
import { floats } from '../../../runtime/model.ts';
import type { GPState } from './config.ts';
import { decode, steps } from './observations.ts';

export const contract = {
  version: 1,
  functions: {
    steps: [],
    inputs: [],
    solve: ['kernel', 'length', 'noise', 'seed', 'count', 'observations'],
    band: [],
    covariance: [],
    revision: [],
    stabilizer: [],
  },
} as const satisfies Contract;
export type ProcessModel = ModelOf<typeof contract>;
const ids = { rbf: 0, brownian: 1 } as const;
export type Prediction = {
  paths: Float32Array<ArrayBuffer>;
  band: Float32Array<ArrayBuffer>;
  covariance: Float32Array<ArrayBuffer>;
  points: ReturnType<typeof decode>;
  revision: number;
  stabilizer: number;
};
export function predictor(model: ProcessModel) {
  if (model.steps() !== steps) throw new Error('Unexpected prediction grid');
  let key: string, result: Prediction;
  return ({ kernel, length, noise, seed, count, obs }: GPState): Prediction => {
    const next = [kernel, kernel === 'rbf' ? length : 0, noise, seed, count, obs].join('/');
    if (key === next && result.paths.buffer === model.memory.buffer) return result;
    const points = decode(obs);
    const input = floats(model, model.inputs(), 2 * points.length);
    points.forEach(({ i, y }, j) => {
      input[2 * j] = i;
      input[2 * j + 1] = y;
    });
    const address = model.solve(ids[kernel], length, noise, seed, count, points.length);
    if (!address) throw new Error('Unable to fit this Gaussian process.');
    const n = steps + 1;
    // Reacquire views after solve, which may have grown Wasm memory.
    result = {
      paths: floats(model, address, 4 * n * count),
      band: floats(model, model.band(), 2 * n),
      covariance: floats(model, model.covariance(), n * n),
      points,
      revision: model.revision(),
      stabilizer: model.stabilizer(),
    };
    key = next;
    return result;
  };
}
