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

/** Double precision keeps rare-event probabilities and nearly equal flows
 * distinguishable after crossing the Wasm boundary. */
export function doubles(model: Model, address: number, length: number): Float64Array<ArrayBuffer> {
  if (
    !Number.isSafeInteger(address) ||
    address <= 0 ||
    address % 8 !== 0 ||
    !Number.isSafeInteger(length) ||
    length < 0 ||
    address + 8 * length > model.memory.buffer.byteLength
  )
    throw new RangeError('Invalid Wasm array');
  return new Float64Array(model.memory.buffer, address, length);
}

/** One entry per mounted computation. Keep drag-only controls out of the
 * arguments so they reuse the same draws and precomputed summaries. */
export function memo<A extends (number | string | boolean)[], T>(compute: (...args: A) => T) {
  let previous: A | undefined, result: T;
  return (...args: A) => {
    if (!previous || previous.length !== args.length || args.some((v, i) => v !== previous![i])) {
      result = compute(...args);
      previous = args;
    }
    return result;
  };
}

export function coordinateDraws(model: Model & { coordinates(seed: number, count: number): number }) {
  // Copy once. A subsequent model call reuses the Wasm output buffer.
  const points = memo((seed: number, count: number) =>
    floats(model, model.coordinates(seed, count), count * 3).slice(),
  );
  return ({ seed, count }: { seed: number; count: number }) => points(seed, count);
}
