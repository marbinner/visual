import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

import { config, create } from '../families/walks/web/index.ts';
import { stateFrom } from '../runtime/schema.ts';

test('changing the menu order cannot change the Rust process behind a shared link', async (t) => {
  const load = (path) => readFile(new URL('../' + path, import.meta.url));
  const {
    instance: { exports: model },
  } = await WebAssembly.instantiate(await load('dist/families/walks/model.wasm'));
  const scene = JSON.parse(await load('scenes/brownian-bridge/scene.json'));
  const menu = config.parameters.kind;
  const original = menu.options;
  t.after(() => (menu.options = original));
  menu.options = ['bridge', 'gaussian', 'symmetric'];
  const cells = [{}, {}];
  let lastId;
  const wrapped = {
    ...model,
    generate(count, seed, id) {
      lastId = id;
      return model.generate(count, seed, id);
    },
  };
  const experiment = create({
    model: wrapped,
    readout: { querySelectorAll: () => cells },
    rename: () => {},
  });
  for (const kind of original) {
    const state = stateFrom(config, scene, new URLSearchParams({ kind, step: 256 }));
    experiment.describe(state);
    assert.equal(lastId, { gaussian: 0, symmetric: 1, bridge: 2 }[kind]);
    const [observed, theoretical] = cells.map((cell) => cell.textContent);
    if (kind === 'bridge') {
      assert.deepEqual([observed, theoretical], ['1.150', '1.150']);
    } else {
      assert.notEqual(observed, '1.150');
    }
  }
});
