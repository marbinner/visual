import assert from 'node:assert/strict';
import test from 'node:test';

import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

test('high dimensions preserve the radius law and normalize the cosine', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'shell?d=10000');
  const summary = page.locator('#summary');
  assert.match(
    await summary.textContent(),
    /Reference radius 100.*Relative half-width 1%.*Inside shell 84.27%/,
  );
  await page.locator('#width').fill('2');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Inside shell 99.53%/);
  await scene(page, url, 'density-mass?d=10000', 'Density versus probability mass');
  const formula = page.locator('.calculation');
  assert.match(await formula.textContent(), /-2171.47.*50.19%/);
  await scene(page, url, 'angles?d=10000', 'Almost perpendicular');
  assert.match(await formula.textContent(), /1\/d = 0.0001/);
  const before = await canvasDigest(page);
  await page.locator('#viewport').press('.');
  assert.notEqual(await canvasDigest(page), before);
  await scene(page, url, 'concentration?quantity=coordinate', 'Concentration around a median');
  assert.match(await summary.textContent(), /Exact tail 31.73%.*Upper bound 31.73%/);
  await page.locator('#quantity').selectOption('distance');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Lipschitz L 1.414/);
});
test('sample covariance separates the zero atom from the positive spectrum', async (t) => {
  const { page } = await openSite(t, 'Canvas', undefined, {}, 'wishart?d=128&n=32');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Rank 32 \/ 128.*96 exact zeros/);
  assert.match(await page.locator('.calculation').textContent(), /\[1, 9\].*75%/);
  await page.locator('#n').fill('128');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Rank 128 \/ 128.*0 exact zeros/);
  assert.match(await page.locator('.calculation').textContent(), /\[0, 4\].*0%/);
  const first = await canvasDigest(page);
  await page.locator('#sample').click();
  assert.notEqual(await canvasDigest(page), first);
});
