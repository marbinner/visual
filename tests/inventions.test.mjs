import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { contract, simulation } from '../families/automata/web/model.ts';
import { art as choir } from '../families/automata/web/views/choir/index.ts';
import { bindModel, floats } from '../runtime/model.ts';
import { canvasDigest, openSite, nextFrame, scene } from './browser.mjs';

async function settle(page) {
  await nextFrame(page);
  await page.waitForFunction(
    () => document.querySelector('.activity')?.getAttribute('aria-busy') === 'false',
  );
  return page.locator('#summary').innerText();
}

test('all eight thumbnails use the same isolated growth rule and leave the main world intact', async () => {
  const { instance } = await WebAssembly.instantiate(readFileSync('dist/families/automata/model.wasm'));
  const m = bindModel(contract, instance.exports);
  const side = 43,
    n = side * side;
  const run = simulation(m, 10, side, side, ['word', 'lifetime', 'flip']);
  const initial = { initial: 1, word: 96, lifetime: 18, flip: 6, marks: 'x', step: 19 };
  const before = run(initial).cells.slice();
  const atlas = floats(m, m.variants(96, 18, 6), 8 * n).slice();
  assert.deepEqual(run(initial).cells, before);
  for (let bit = 0; bit < 8; bit++) {
    const result = run({ ...initial, word: 96 ^ (1 << bit) });
    assert.deepEqual(atlas.subarray(bit * n, (bit + 1) * n), result.cells);
  }
});

test('the choir probe and loop mask agree on a wrapped row and a two-clock loop', () => {
  const n = 144 * 72,
    buf = new Uint32Array(n);
  const field = { cells: new Float32Array(n) };
  const state = { reach: 4, loops: true };
  function members() {
    const { rows } = choir.pixels(state, field, buf);
    return Object.fromEntries(rows)['Sites on loops'];
  }
  assert.equal(members(), n);
  assert.match(choir.inspect(state, field, 140), /0 hops to loop of 36/);
  field.cells[4] = 0.5;
  assert.match(choir.inspect(state, field, 140), /1 hops to loop of 2/);
  assert.equal(members(), n - 34);
  assert.equal(buf[0], buf[4]);
  assert.notEqual(buf[0], buf[140]);
});

test('choosing a one-bit variant, restoring the original, and rewinding through a defect in Firefox', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'ca-script');
  assert.match(await settle(page), /Tips 128 /);
  const before = await canvasDigest(page);
  const tiles = page.locator('.ca-variants button');
  assert.equal(await tiles.count(), 8);
  assert.ok(
    await tiles.evaluateAll((buttons) =>
      buttons.every((b) => {
        const inner = b.querySelector('canvas').getBoundingClientRect(),
          outer = b.getBoundingClientRect();
        return inner.width > 20 && inner.y >= outer.y && inner.bottom <= outer.bottom;
      }),
    ),
  );
  await tiles.first().click();
  assert.match(await settle(page), /Read 10000110/);
  await tiles.first().click();
  await settle(page);
  assert.equal(await canvasDigest(page), before);
  await scene(page, url, 'ca-rewind', 'Broken rewind');
  assert.match(await settle(page), /Time 128.*Unequal bits 7323 /);
  await page.locator('.ca-presets button', { hasText: 'Turn' }).click();
  assert.match(await settle(page), /Time 64.*Turn · 1 flip\..*Unequal bits 1 .*Area affected 0\.01%/);
  await page.locator('#viewport').press(',');
  assert.match(await settle(page), /Time 63.*Unequal bits 0 /);
  await page.locator('.ca-presets button', { hasText: 'Clean' }).click();
  assert.match(await settle(page), /Time 128.*Unequal bits 0 /);
});

test('the six lessons fit narrow touch screens and can be probed, compared and restored', async (t) => {
  const { rows } = JSON.parse(readFileSync('dist/catalog/course-invented-rules.json'));
  assert.equal(rows.length, 6);
  const { page, url } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 360, height: 800 }, hasTouch: true },
    rows[0].id,
  );
  const plot = page.locator('#viewport');
  for (const { id, title } of rows) {
    await scene(page, url, id, title);
    const original = await settle(page);
    assert.doesNotMatch(original, /undefined|NaN/);
    assert.ok(
      await page.evaluate(() => {
        const rect = (s) => document.querySelector(s).getBoundingClientRect();
        return (
          document.documentElement.scrollWidth <= innerWidth + 1 &&
          rect('#readout').bottom <= rect('.layers').top + 1 &&
          rect('.layers').bottom <= rect('footer').top + 1
        );
      }),
      id,
    );
    assert.ok((await page.locator('.identities button:not([hidden])').count()) >= 2);
    await plot.press('e');
    assert.notEqual(await settle(page), original, id);
    await plot.press('e');
    assert.equal(await settle(page), original, id);
    await plot.press('i');
    await plot.tap();
    assert.notEqual(await settle(page), original, id);
    await plot.press('b');
    assert.equal(await settle(page), original, id);
  }
});
