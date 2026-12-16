import assert from 'node:assert/strict';
import test from 'node:test';

import { firefox } from 'playwright';

import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

test('Hermite projection and a covariance surrogate expose higher orders', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'hermite?activation=square&step=1');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Energy kept 33.333%.*Mean square error 2/);
  const before = await canvasDigest(page);
  await page.locator('#viewport').press('.');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Degree 2.*1.41421.*Energy kept 100%.*Mean square error 0/);
  assert.notEqual(await canvasDigest(page), before);
  await page.locator('#activation').selectOption('sign');
  await nextFrame(page);
  assert.equal(await page.locator('#beta').isDisabled(), true);
  assert.match(await summary.textContent(), /Energy kept 63.662%/);
  await scene(
    page,
    url,
    'gaussian-equivalence?activation=square&correlation=-0.5',
    'Gaussian feature surrogates',
  );
  assert.match(await summary.textContent(), /Mean 1, Variance 2.*Covariance gap 0.5/);
  await page.locator('#correlation').fill('0');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Covariance gap 0\. Sample/);
});

test('rectangular weights, ridge risk and comparison of maxima agree with exact cases', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'singular-values?d=64&extra=192');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Input nullity 192/);
  assert.match(await page.locator('.calculation').textContent(), /s₋ ≈ 0.5.*s₊ ≈ 1.5/);
  await scene(page, url, 'noise-regularization?sigma=2&n=16&tau=0.5', 'Noise as regularization');
  assert.match(await summary.textContent(), /Squared bias 0.04, Variance 0.16, Best τ 0.5/);
  await page.locator('#sigma').fill('0');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Fitted weight 0.8.*Variance 0, Best τ 0/);
  await scene(page, url, 'gaussian-comparison?d=2&rho=0.75', 'Gaussian comparison');
  assert.match(await summary.textContent(), /Independent mean 0.5642, Expected max 0.2821/);
  await page.locator('#rho').fill('1');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Each variance 1.*Expected max 0,/);
});
