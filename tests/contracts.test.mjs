import assert from 'node:assert/strict';
import test from 'node:test';

import { position, project } from '../rendering/projection.ts';
import { bindModel, floats } from '../runtime/model.ts';
import { checkDependency } from '../tools/package.mjs';
import { planReplays, replayCases } from '../tools/replay.mjs';

test('model adapters reject the wrong ABI, missing exports and invalid memory ranges', () => {
  const contract = { version: 1, functions: { sample: ['count', 'seed'] } };
  const memory = new WebAssembly.Memory({ initial: 1 });
  const exports = { memory, abi_version: () => 1, sample: (count, seed) => count + seed };
  assert.throws(() => bindModel(contract, {}), /memory/);
  assert.throws(() => bindModel(contract, { ...exports, abi_version: () => 2 }), /version/);
  assert.throws(() => bindModel(contract, { ...exports, sample: undefined }), /sample/);
  assert.throws(() => bindModel(contract, { ...exports, sample: (x) => x }), /sample/);
  const model = bindModel(contract, exports);
  assert.equal(model.sample(2, 10), 12);
  for (const [address, length] of [
    [0, 1],
    [17, 2],
    [-4, 20],
    [16, -1],
    [65532, 2],
  ]) {
    assert.throws(() => floats(model, address, length), RangeError);
  }
  assert.equal(floats(model, 65532, 1).length, 1);
});

test('the runtime, rendering primitives and families respect dependency boundaries', () => {
  const family = 'families/walks/web/index.ts';
  const primitives = 'rendering/projection.ts';
  const host = 'runtime/host.ts';
  for (const [source, target] of [
    [family, primitives],
    [host, primitives],
    [family, 'runtime/model.ts'],
  ]) {
    checkDependency(source, target);
  }
  for (const [source, target] of [
    [primitives, family],
    [host, family],
    [family, host],
    [family, 'families/probability/web/config.ts'],
    [primitives, host],
  ]) {
    assert.throws(() => checkDependency(source, target), /dependency/);
  }
});

test('camera transforms preserve world units across CSS and device pixel sizes', () => {
  const camera = { dx: 0.1, dy: -0.25, angle: 0, tilt: 0.5, zoom: 2 };
  for (const dpr of [0.5, 1, 2]) {
    const plane = project(500, 400, dpr, '2d', camera, 25);
    assert.deepEqual(position(plane, 1, 2), [350, 0]);
    const spatial = project(500, 400, dpr, '3d', { ...camera, angle: 0.9 }, 25);
    const { xx, xy, yx, yy, zy } = spatial;
    assert.ok(Math.abs(Math.hypot(xx, yx) - 50) < 1e-8);
    assert.ok(Math.abs(Math.hypot(xy, yy, zy) - 50) < 1e-8);
    assert.ok(Math.abs(xx * xy + yx * yy) < 1e-8);
  }
});

test('each presentation supplies benchmark cases using its actual controls', async () => {
  const config = {
    views: { '2d': 'Plane' },
    parameters: { scale: { label: 'Scale', min: 0, max: 2, step: 0.2, value: 0 } },
  };
  assert.throws(() => planReplays(config, { workload: { field: 'scale', values: [0.5] } }), /workload/);
  assert.throws(
    () => planReplays(config, { sliders: [{ field: 'missing', min: 0, max: 2 }] }),
    /slider/,
  );
  assert.throws(() => planReplays(config, { sliders: [{ field: 'scale', min: 2, max: 0 }] }), /slider/);
  assert.deepEqual(
    planReplays(config, {}).map((c) => c.motion),
    ['pan'],
  );
  assert.ok((await replayCases('gaussian')).some((c) => c.field === 'rho' && c.size === 100_000));
  assert.throws(
    () => planReplays(config, { motions: [{ name: 'edit', keys: ['x'] }] }),
    /benchmark keys/,
  );
  const edit = (hold) => planReplays(config, { motions: [{ name: 'step', keys: ['u', 'd'], hold }] })[0];
  for (const bad of [0, 1.5, -2]) assert.throws(() => edit(bad), /benchmark keys/);
  assert.equal(edit().hold, 12);
  assert.equal(edit(2).hold, 2);
  const gp = await replayCases('gaussian-process');
  assert.ok(gp.some((c) => c.motion === '3D target' && c.keys[0] === 'ArrowUp' && c.size === 32));
  const walk = await replayCases('random-walk');
  assert.ok(walk.some((c) => c.motion === 'scrub'));
  assert.deepEqual(walk, await replayCases('brownian-bridge'));
});
