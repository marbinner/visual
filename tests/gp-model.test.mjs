import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { config } from '../families/gaussian-process/web/config.ts';
import { predictor } from '../families/gaussian-process/web/model.ts';
import {
  decode,
  encode,
  gap,
  moved,
  validSites,
} from '../families/gaussian-process/web/observations.ts';
import { faces, raster, surfaceCell } from '../rendering/surface.ts';
import { floats } from '../runtime/model.ts';
import { checkConfig, checkScene, stateFrom } from '../runtime/schema.ts';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url));
const scene = JSON.parse(read('scenes/gaussian-process/scene.json'));
const model = async (family) =>
  (await WebAssembly.instantiate(read('dist/families/' + family + '/model.wasm'))).instance.exports;

test('observations round trip through URLs and stay sorted, distinct and bounded', () => {
  checkConfig(config);
  checkScene(scene, scene.id, config);
  const original = stateFrom(config, scene);
  const parsed = (obs) => stateFrom(config, scene, new URLSearchParams({ obs }));
  for (const obs of ['none', '1:0', '1:-250,21:98,256:250', scene.defaults.obs]) {
    assert.ok(validSites(obs));
    assert.equal(encode(decode(obs)), obs);
    assert.equal(parsed(obs).obs, obs);
  }
  const tooMany = Array.from({ length: 33 }, (_, i) => i + 1 + ':0').join(',');
  for (const obs of [
    '0:0',
    '128:20,128:42',
    '23:0,2:0',
    '1:-251',
    '1:251',
    '1:5.5',
    '9:NaN',
    '257:0',
    tooMany,
  ]) {
    assert.ok(!validSites(obs));
    assert.equal(parsed(obs).obs, original.obs);
    assert.throws(
      () => checkScene({ ...scene, defaults: { obs } }, scene.id, config),
      /invalid default/,
    );
  }
  const points = decode('1:0,12:40,124:0');
  assert.equal(encode(moved(points, 1, { i: -50, y: 3.42 })), '1:0,2:250,124:0');
  assert.equal(encode(moved(points, 1, { i: 180, y: -0.459 })), '1:0,123:-46,124:0');
  assert.equal(gap([]), 128);
  assert.equal(gap(points), 190);
});

test('the Wasm process reproduces seeded Brownian bridge paths and the full covariance', async () => {
  const gp = await model('gaussian-process');
  const walks = await model('walks');
  const state = { ...stateFrom(config, scene), obs: '256:0', noise: 0, kernel: 'brownian' };
  const fit = predictor(gp)(state);
  const n = walks.steps() + 1;
  const data = floats(walks, walks.generate(state.count, state.seed, 2), state.count * n * 4);
  assert.equal(fit.stabilizer, 0);
  assert.equal(data.length, fit.paths.length);
  for (let i = 0; i < fit.paths.length; i += 4) assert.ok(Math.abs(fit.paths[i] - data[i]) < 1e-6);
  for (let i = 0; i < n; i++) {
    const s = i / (n - 1);
    for (let j = 0; j < n; j++) {
      const t = j / (n - 1);
      assert.equal(fit.covariance[i * n + j], Math.min(s, t) - s * t);
    }
  }
});

test('time, selection, view and band edits skip the solver and target edits reuse the factor', async () => {
  const wasm = await model('gaussian-process');
  let calls = 0;
  const predict = predictor({
    ...wasm,
    solve(...args) {
      calls++;
      return wasm.solve(...args);
    },
  });
  const state = stateFrom(config, scene);
  const first = predict(state);
  assert.equal(predict({ ...state, s: 123, t: 245, view: '3d', selected: 2, band: false }), first);
  assert.equal(calls, 1);
  const band = first.band.slice();
  const matrix = first.covariance.slice();
  const change = { ...state, obs: '42:13,122:-88,208:62' };
  const next = predict(change);
  assert.equal(calls, 2);
  assert.equal(next.revision, first.revision);
  assert.deepEqual(next.covariance, matrix);
  assert.notDeepEqual(next.band, band);
  const many = predict({ ...change, count: 32, seed: 1894 });
  assert.equal(many.revision, first.revision);
  assert.deepEqual(many.covariance, matrix);
  assert.equal(many.paths.buffer, wasm.memory.buffer);
  const other = predict({ ...change, noise: 0.25 });
  assert.equal(other.revision, first.revision + 1);
  assert.notDeepEqual(other.covariance, matrix);
});

test('surface picking interpolates the visible triangle even when a fold hides a nearer vertex', () => {
  const at = { x: 23, y: 17 };
  const grid = [
    [0, 0],
    [100, 0],
    [0, 100],
    [100, 100],
  ];
  const mesh = { grid, sites: [0, 100], indices: faces(1, 1, 1) };
  assert.deepEqual(surfaceCell(mesh, at), [23, 17]);
  assert.deepEqual(surfaceCell(mesh, { x: 98, y: 78 }), [98, 78]);
  assert.equal(surfaceCell(mesh, { x: -1, y: 10 }), undefined);
  grid[3] = [0, 0];
  assert.deepEqual(surfaceCell(mesh, at), [83, 77]);
  mesh.indices = faces(1, -1, -1);
  assert.deepEqual(surfaceCell(mesh, at), [23, 17]);
  assert.equal(surfaceCell(mesh, { x: 98, y: 78 }), undefined);
});

test('the field rasterizer fills adjacent triangles in either winding and clips outside the viewport', () => {
  const data = new Uint8ClampedArray(12 * 10 * 4);
  const table = new Uint32Array(3 * 5).fill(0xffbea015);
  const triangle = raster({ width: 12, height: 10, data }, table, 1);
  const a = [-1, -1],
    b = [15, -1],
    c = [-1, 11],
    d = [15, 11];
  triangle(a, b, c, 0, 1, 2);
  triangle(d, b, c, 4, 1, 2);
  triangle(b, b, b, 0, 1, 2);
  assert.ok(new Uint32Array(data.buffer).every((color) => color === 0xffbea015));
});
