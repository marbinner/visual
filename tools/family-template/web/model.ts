import type { Contract, ModelOf } from '../../../runtime/api.ts';
import { floats } from '../../../runtime/model.ts';

export const contract = {
  version: 1,
  functions: { steps: [], generate: ['turns'] },
} as const satisfies Contract;
export type CurveModel = ModelOf<typeof contract>;

export function curve(model: CurveModel, steps: number) {
  if (model.steps() !== steps) throw new Error('Unexpected curve length');
  let previous: number;
  let vertices: Float32Array<ArrayBuffer>;
  return (turns: number) => {
    if (previous !== turns || vertices.buffer !== model.memory.buffer) {
      vertices = floats(model, model.generate(turns), 4 * (steps + 1));
      previous = turns;
    }
    return vertices;
  };
}
