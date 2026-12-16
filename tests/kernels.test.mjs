import assert from 'node:assert/strict';
import test from 'node:test';

import { canvasDigest, nextFrame, openSite } from './browser.mjs';

test('finite rank, periodicity, full reconstruction and formula switching on the grid', async (t) => {
  const { page } = await openSite(t, 'Canvas', undefined, {}, 'kernels?kernel=linear&step=2');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Retained 100%.*Numerical rank 2.*gold path 0/);
  const before = await canvasDigest(page);
  assert.ok(await page.locator('#length').isDisabled());
  await page.locator('#kernel').selectOption('periodic');
  await nextFrame(page);
  assert.ok(await page.locator('#period').isEnabled());
  assert.match(await page.locator('.identities').innerText(), /Periodic/);
  assert.match(await summary.textContent(), /Numerical rank 24/);
  assert.notEqual(await canvasDigest(page), before);
  await page.locator('#scrub').press('End');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Retained 100%.*gold path 0/);
  for (const kernel of ['matern', 'brownian', 'exponential', 'rbf']) {
    await page.locator('#kernel').selectOption(kernel);
    await nextFrame(page);
    assert.match(await summary.textContent(), /Retained 100%.*gold path 0/);
  }
  await page.locator('#output').selectOption('basis');
  await nextFrame(page);
  assert.ok(await page.locator('#count').isDisabled());
});
