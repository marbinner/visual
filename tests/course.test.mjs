import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { courses } from '../tools/courses.mjs';
import { openSite, canvasDigest, nextFrame, scene } from './browser.mjs';

const read = (file) => JSON.parse(readFileSync(new URL('../' + file, import.meta.url)));
const bell = read('scenes/normal/lesson.json');

test('lesson content and links are validated at build time', () => {
  const entry = { id: 'a', scene: { title: 'First' }, lesson: bell };
  const next = { id: 'b', scene: { title: 'Second' }, lesson: { ...bell, number: 2 } };
  const { outlines, links } = courses([next, entry]);
  assert.deepEqual(
    outlines[0].rows.map((r) => r.id),
    ['a', 'b'],
  );
  assert.equal(links.get('a').next, 'b');
  assert.equal(links.get('b').previous, 'a');
  assert.throws(() => courses([entry, { ...next, lesson: bell }]), /Duplicate lesson/);
  for (const bad of [
    { answer: -1 },
    { answer: 4 },
    { choices: ['a', 'a'] },
    { steps: ['one'] },
    { course: '../bad' },
    { formula: '' },
  ]) {
    assert.throws(() => courses([{ ...entry, lesson: { ...bell, ...bad } }]), /invalid lesson/);
  }
});

test('lesson changes reuse Wasm, keep navigation lazy and save solved predictions locally', async (t) => {
  const { page } = await openSite(t, 'Canvas', undefined, {}, 'normal');
  const extra = [];
  page.on('request', (r) => extra.push(new URL(r.url()).pathname));
  const view = page.locator('#viewport');
  assert.match(await page.locator('#summary').textContent(), /68.27%/);
  const shot = await canvasDigest(page);
  const { x, y, width, height } = await view.boundingBox();
  await page.mouse.move(x + width * 0.5 + 15, y + height * 0.14);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.64, y + height * 0.14, { steps: 5 });
  await page.mouse.up();
  assert.ok(+(await page.locator('#mu').inputValue()) > 1);
  assert.notEqual(await canvasDigest(page), shot);
  await view.press('m');
  const guide = page.locator('.lesson-body');
  assert.match(await guide.innerText(), /inflection/);
  await view.press('m');
  const original = await page.locator('#seed').textContent();
  await guide.getByText('Run again').click();
  assert.notEqual(await page.locator('#seed').textContent(), original);
  await view.press('m');
  await guide.getByText('Next step').click();
  assert.match(await guide.innerText(), /2 \/ 3/);
  await view.press('m');
  await guide.getByText('It doubles', { exact: true }).click();
  assert.match(await guide.innerText(), /Try again/);
  assert.equal(await page.evaluate(() => localStorage.getItem('visual.solved.normal')), null);
  await guide.getByText('It halves', { exact: true }).click();
  assert.match(await guide.innerText(), /Correct/);
  await view.press('}');
  await page.locator('#left').waitFor();
  assert.ok(!extra.some((path) => path.endsWith('.wasm') || path.includes('/catalog/')));
  await page.goBack();
  await page.locator('#mu').waitFor();
  await page.locator('.lesson-index.passed').waitFor();
  assert.match(page.url(), /mode=challenge/);
  assert.ok(+(await page.locator('#mu').inputValue()) > 1);
  await page.locator('.lesson-index').click();
  await page.locator('#curriculum section').first().waitFor();
  assert.match(await page.locator('.course-intro').innerText(), /^1 of/);
  assert.equal(await page.locator('.course-intro a').getAttribute('href'), '#/interval');
  assert.ok(extra.some((path) => path.includes('course-gaussian.json')));
  await page.keyboard.press('j');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#/normal');
  await page.keyboard.press('j');
  await page.keyboard.press('Enter');
  await page.locator('#right').waitFor();
  assert.match(await page.locator('#summary').textContent(), /68.27%/);
});

test('Firefox handles small screens, quantiles, crossing endpoints and the 9σ tail', async (t) => {
  const { page, url } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 320, height: 568 } },
    'quantile?mode=theory&prob=97.5',
  );
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Cutoff x 1.96/);
  await page.locator('.lesson-bar select').selectOption({ label: 'Derive' });
  await page.getByText('Next step').click();
  await scene(page, url, 'interval?left=1&right=-1', 'Density and probability');
  assert.match(await summary.textContent(), /68.27%/);
  await scene(page, url, 'tails?cutoff=9&mode=simulate', 'Rare events and tails');
  assert.match(await summary.textContent(), /1.13e-19/);
  await nextFrame(page);
  const ok = await page.evaluate(() => {
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    return (
      document.documentElement.scrollWidth === innerWidth &&
      rect('#seed').left > rect('#readout').right - 1 &&
      rect('#viewport').height >= 240
    );
  });
  assert.ok(ok);
});
