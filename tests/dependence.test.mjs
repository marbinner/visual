import assert from 'node:assert/strict';
import test from 'node:test';

import { firefox } from 'playwright';

import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

test('marginal variance is fixed, conditional variance shrinks and optimal residuals are independent', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'marginals?threshold=0');
  const summary = page.locator('#summary');
  const before = await canvasDigest(page);
  const original = await summary.textContent();
  assert.match(original, /Left of cutoff 50%/);
  await page.locator('#rho').fill('-0.8');
  await nextFrame(page);
  assert.equal(await summary.textContent(), original);
  assert.notEqual(await canvasDigest(page), before);
  await page.locator('#axis').selectOption('y');
  assert.match(await page.locator('.identities').innerText(), /Integrate out X/);
  await scene(page, url, 'conditioning?rho=0.8&sy=1&given=1', 'Conditioning on a coordinate');
  assert.match(await summary.textContent(), /Mean of Y 0.8.*Variance of Y 0.36/);
  await page.locator('#given').fill('-1');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Mean of Y -0.8.*Variance of Y 0.36/);
  await scene(page, url, 'regression?rho=0.8&sy=1&offset=0', 'Prediction and residuals');
  assert.match(await summary.textContent(), /Mean squared error 0.36.*Minimum error 0.36/);
  assert.match(await page.locator('.calculation').innerText(), / = 0 .*64/);
});

test('squared dependence and the missing XY edge are visible at zero correlation', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'independence?coupled=1');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Dependent pair.*Corr\(X², Y²\) 1, Observed 1/);
  await page.locator('#coupled').fill('0');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Independent pair.*Corr\(X², Y²\) 0/);
  await scene(page, url, 'precision', 'Precision and conditional independence');
  const matrix = page.locator('.calculation .matrix div span');
  assert.equal(await matrix.count(), 9);
  assert.equal(await matrix.nth(1).textContent(), '0');
  assert.match(await summary.textContent(), /X ⟂ Y given Z.*0.56/);
  await page.locator('#show').selectOption('residual');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Expected 0 for the standardized residuals/);
  await page.locator('#partial').fill('-0.5');
  await nextFrame(page);
  assert.ok(+(await matrix.nth(1).textContent()) > 0);
});
