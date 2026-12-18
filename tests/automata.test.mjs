import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { append, validMarks, limit, contract, simulation } from '../families/automata/web/model.ts';
import { bindModel } from '../runtime/model.ts';
import { openSite, nextFrame, canvasDigest } from './browser.mjs';

test('the stroke log is bounded, time ordered and branches at the visible step', () => {
  const first = append('x', 0, 2, 2, 2, true);
  const drag = append(first, 0, 2, 2, 500, false);
  const last = append(drag, 72, 3, 999, 999, true);
  const valid = (value) => validMarks(value, 1000, 72, 3);
  assert.ok(valid(last));
  for (const invalid of [
    append(last, 63, 1, 0, 2, false),
    last + 'x',
    last + '.',
    append(last, 72, 4, 1, 3, true),
    append(last, 73, 1, 0, 0, true),
    append(last, 72, 0, 0, 1000, true),
    'x'.repeat(limit + 1),
  ])
    assert.equal(valid(invalid), false);
  assert.equal(append(last, 17, 1, 0, 1, true), append(drag, 17, 1, 0, 1, true));
});

test('all 256 elementary rules map all eight neighborhoods to their own bits', async () => {
  const wasm = await WebAssembly.instantiate(readFileSync('dist/families/automata/model.wasm'));
  const run = simulation(bindModel(contract, wasm.instance.exports), 1, 32, 16, ['rule']);
  let marks = 'x';
  for (let x = 0; x < 8; x++)
    for (let j = 0; j < 3; j++)
      if ((x >> (2 - j)) & 1) marks = append(marks, 0, 1, 4 * x + j, 4 * x + j, true);
  for (let rule = 0; rule < 256; rule++) {
    const { cells } = run({ initial: 3, seed: 42, rule, marks, step: 1 });
    for (let x = 0; x < 8; x++) assert.equal(cells[32 + 4 * x + 1], (rule >> x) & 1);
  }
});

async function settle(page) {
  await nextFrame(page);
  await page.waitForFunction(() =>
    document
      .querySelector('#summary')
      .innerText.startsWith('Time ' + document.querySelector('#scrub').value + '.'),
  );
  return page.locator('#summary').innerText();
}

test('a painted Life pattern, its rule, and its timeline survive sharing and undo in Firefox', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'ca-life?initial=5&step=0');
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText(href) {
          window.saved = href;
        },
      },
    }),
  );
  const plot = page.locator('#viewport');
  assert.match(await settle(page), /Living 0 /);
  await plot.click();
  assert.match(await settle(page), /Living 5 /);
  await plot.press('4');
  await plot.press('.');
  assert.match(await settle(page), /Time 4.*Living 5 /);
  await page.getByRole('button', { name: 'Birth 6', exact: true }).click();
  assert.match(await settle(page), /B36\/S23/);
  await page.getByLabel('Tool', { exact: true }).selectOption({ label: 'Blinker' });
  const box = await plot.boundingBox();
  await plot.click({ position: { x: box.width * 0.6, y: box.height * 0.35 } });
  const both = await settle(page);
  assert.match(both, /Living 8 /);
  const digest = await canvasDigest(page);
  await plot.press('u');
  assert.match(await settle(page), /Living 5 /);
  await plot.click({ position: { x: box.width * 0.6, y: box.height * 0.35 } });
  await settle(page);
  await page.locator('#share').click();
  const link = await page.evaluate(() => window.saved);
  assert.match(link, /marks=x\./);
  await page.goto(link);
  await page.reload();
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await settle(page), both);
  assert.deepEqual(await canvasDigest(page), digest);
  await plot.press('g');
  assert.match(await settle(page), /Time 0.*Living 5 /);
  await plot.press('4');
  await plot.press('.');
  assert.equal(await settle(page), both);
  await page.getByRole('button', { name: 'Clear edits' }).click();
  assert.match(await settle(page), /Living 0 /);
});

test('the cellular course can be stepped, compared, inspected and restored on a narrow touch screen', async (t) => {
  const rows = JSON.parse(readFileSync('dist/catalog/course-cellular-automata.json')).rows;
  const { page } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 360, height: 800 }, hasTouch: true },
    rows[0].id,
  );
  const plot = page.locator('#viewport');
  for (const [i, row] of rows.entries()) {
    await page.waitForFunction(
      (title) =>
        document.querySelector('#scene-title').innerText === title &&
        !document.getElementById('explorer').inert,
      row.title,
    );
    const before = await settle(page);
    assert.doesNotMatch(before, /NaN|undefined/);
    assert.ok((await page.locator('.identities button:not([hidden])').count()) >= 2);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), row.id);
    await plot.press('e');
    assert.notEqual(await settle(page), before, row.id);
    await plot.press('e');
    assert.equal(await settle(page), before, row.id);
    await plot.press('i');
    await plot.tap();
    assert.notEqual(await settle(page), before);
    await plot.press('b');
    await plot.press('.');
    assert.notEqual(await settle(page), before);
    await plot.press(',');
    assert.equal(await settle(page), before);
    if (i + 1 < rows.length) await plot.press('}');
  }
  await page.locator('.lesson-index').tap();
  await page.waitForSelector('#curriculum section img');
  assert.equal(await page.locator('#curriculum section img').count(), rows.length);
  assert.equal(
    await page.locator('#curriculum section a').first().getAttribute('href'),
    '#/' + rows[0].id,
  );
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
});
