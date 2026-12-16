import type { Contract, Model, ModelOf } from './api.ts';

// Keep the one dynamic Wasm boundary small. A stale binary or wrong export
// must fail before a view tries to read memory or pass numeric arguments.
export function bindModel<C extends Contract>(contract: C, exports: WebAssembly.Exports): ModelOf<C> {
  if (!(exports.memory instanceof WebAssembly.Memory)) throw new Error('Missing Wasm memory');
  if (typeof exports.abi_version !== 'function' || exports.abi_version() !== contract.version) {
    throw new Error('Incompatible Wasm version');
  }
  for (const [name, args] of Object.entries(contract.functions)) {
    const fn = exports[name];
    if (typeof fn !== 'function' || fn.length !== args.length) {
      throw new Error('Expected Wasm function ' + name + '(' + args.join(', ') + ')');
    }
  }
  return exports as unknown as ModelOf<C>;
}

export function floats(model: Model, address: number, length: number): Float32Array<ArrayBuffer> {
  if (
    !Number.isSafeInteger(address) ||
    address <= 0 ||
    address % 4 !== 0 ||
    !Number.isSafeInteger(length) ||
    length < 0 ||
    address + 4 * length > model.memory.buffer.byteLength
  ) {
    throw new RangeError('Invalid Wasm array');
  }
  return new Float32Array(model.memory.buffer, address, length);
}

export function coordinateDraws(model: Model & { coordinates(seed: number, count: number): number }) {
  let previous = '',
    data: Float32Array;
  return ({ seed, count }: { seed: number; count: number }) => {
    const key = seed + '/' + count;
    if (previous !== key) {
      // Copy this small source once. A subsequent model call reuses Wasm output.
      data = floats(model, model.coordinates(seed, count), count * 3).slice();
      previous = key;
    }
    return data;
  };
}
