import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { contract } from '../families/autodiff/web/model.ts';
import { bindModel } from '../runtime/model.ts';

export async function model() {
  const { instance } = await WebAssembly.instantiate(readFileSync('dist/families/autodiff/model.wasm'));
  return bindModel(contract, instance.exports);
}
export const close = (x, y, tol = 1e-9) =>
  assert.ok(Math.abs(x - y) <= tol * (1 + Math.abs(y)), x + ' versus ' + y);
