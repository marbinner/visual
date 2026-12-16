import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { ensemble } from '../families/walks/web/model.ts';
import { config } from '../families/walks/web/views/two-times/config.ts';
import { moments, pairs } from '../families/walks/web/views/two-times/pairs.ts';
import { extent, pathHit } from '../families/walks/web/views/two-times/timeline.ts';
import { split } from '../rendering/panels.ts';
import { markers, pathFrame } from '../rendering/series.ts';
import { checkConfig, checkScene, stateFrom } from '../runtime/schema.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url));
const scene = JSON.parse(read('scenes/two-times/scene.json'));
const state = (params = {}) => stateFrom(config, scene, new URLSearchParams(params));

test('two-time moments cover reversed times, singular pairs and conditioned endpoints', () => {
  assert.deepEqual(moments('gaussian', 0.25, 1), {
    a: 0.25,
    b: 1,
    cov: 0.25,
    rho: 0.5,
    singular: false,
  });
  assert.deepEqual(moments('gaussian', 1, 0.25), {
    a: 1,
    b: 0.25,
    cov: 0.25,
    rho: 0.5,
    singular: false,
  });
  assert.equal(moments('bridge', 0.25, 0.75).cov, 0.0625);
  assert.equal(moments('bridge', 0.25, 1).rho, null);
  for (const kind of ['gaussian', 'symmetric', 'bridge']) {
    assert.equal(moments(kind, 0.5, 0.5).rho, 1);
    assert.equal(moments(kind, 0.5, 0.5).singular, true);
    assert.equal(moments(kind, 0, 0.5).rho, null);
  }
});

test('selection is bounded by the visible count and invalid preset combinations fail at build time', () => {
  checkConfig(config);
  assert.equal(state({ count: 8, path: 200 }).path, 8);
  assert.equal(state({ count: 8, path: 999 }).path, 1);
  assert.throws(
    () => checkScene({ ...scene, defaults: { count: 8, path: 9 } }, scene.id, config),
    /invalid default/,
  );
  const invalid = { ...config.parameters.path, limitBy: 'kind' };
  assert.throws(
    () => checkConfig({ ...config, parameters: { ...config.parameters, path: invalid } }),
    /bound/,
  );
});

test('pair coordinates match Rust vertices, all heights are finite, and moving markers preserves the ensemble', async () => {
  const { instance } = await WebAssembly.instantiate(read('dist/families/walks/model.wasm'));
  const real = instance.exports;
  let calls = 0;
  const { stride, sample } = ensemble(
    {
      ...real,
      generate(...args) {
        calls++;
        return real.generate(...args);
      },
    },
    256,
  );
  for (const kind of ['gaussian', 'symmetric', 'bridge']) {
    const params = state({ count: 256, kind });
    const data = sample(params);
    const before = calls;
    for (const [s, step] of [
      [64, 256],
      [1, 2],
      [208, 64],
      [0, 0],
      [128, 128],
      [255, 254],
      [0, 128],
      [256, 128],
    ]) {
      const next = { ...params, s, step };
      assert.equal(sample(next), data);
      const result = pairs(data, stride, next);
      assert.equal(result.points.length, 256);
      for (const [i, p] of result.points.entries()) {
        assert.equal(p.x, data[4 * (i * stride + s)]);
        assert.equal(p.y, data[4 * (i * stride + step)]);
        assert.ok(p.height >= 0 && p.height <= 1);
        if (result.theory.singular) assert.equal(p.height, 0);
      }
      assert.equal(result.continuous, kind !== 'symmetric' && !result.theory.singular);
      if (s === step && s !== 0) assert.equal(result.observed.rho, 1);
      if (result.theory.rho === null) assert.equal(result.observed.rho, null);
    }
    assert.equal(calls, before);
    const stats = pairs(data, stride, params);
    assert.ok(Math.abs(stats.observed.cov - stats.theory.cov) < 0.09);
    // Coincident handles stay separately grabbable, even at either edge.
    for (const [w, h] of [
      [1100, 740],
      [330, 385],
    ]) {
      const f = pathFrame(w, h, 2, split(w, h).first, extent(data));
      for (const step of [0, 128, 256]) {
        const next = { ...params, s: step, step };
        const handles = markers(f, stride, next);
        assert.ok(handles[1].labelX - handles[0].labelX >= handles[0].width);
        for (const { labelX: x, labelY: y, field } of handles) {
          let result;
          const hit = pathHit(
            { x, y, type: 'touch' },
            f,
            data,
            stride,
            next,
            (key, value) => (result = { key, value }),
          );
          const sign = step === 256 ? -1 : 1;
          hit.drag({ x: x + (sign * f.clip.w) / 4, y });
          assert.deepEqual(result, { key: field, value: step + sign * 64 });
        }
      }
    }
  }
});
