import assert from 'node:assert/strict';
import test from 'node:test';

import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

test('He and Xavier gains, standardized signs and a dominant input', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'initialization?step=4');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Multiplier 1.*Neutral g² 2.*Mean field 1/);
  await page.locator('#gain').fill('1');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Multiplier 0.5.*Mean field 0.063/);
  await page.locator('#activation').selectOption('linear');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Neutral g² 1.*Mean field 1/);
  await scene(page, url, 'preactivations?width=8', 'When neurons look Gaussian');
  assert.match(await summary.textContent(), /Largest share 12.5%.*Excess kurtosis -0.25/);
  await page.locator('#dominance').fill('1');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Largest share 100%.*Excess kurtosis -2/);
  await page.locator('#law').selectOption('normal');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Excess kurtosis 0/);
});

test('the neural GP, correlation maps and local gain use matched normalizations', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'neural-gp?width=2048');
  const summary = page.locator('#summary');
  const before = await canvasDigest(page);
  assert.match(await summary.textContent(), /Orthogonal limit 0.318/);
  const prediction = await page.locator('.calculation').textContent();
  await page.locator('#output').selectOption('limit');
  assert.notEqual(await canvasDigest(page), before);
  assert.equal(await page.locator('.calculation').textContent(), prediction);
  await scene(page, url, 'correlation-flow?initial=0&step=1', 'Correlation through a network');
  assert.match(await summary.textContent(), /Limit correlation 0.31831/);
  await page.locator('#activation').selectOption('square');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Limit correlation 0.33333/);
  await scene(page, url, 'edge-of-chaos?activation=sin&beta=1&bias=0', 'The edge of chaos');
  assert.match(await summary.textContent(), /Expanding small gaps.*Local gain χ 1.313/);
  await page.locator('#bias').fill('0.5');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Contracting small gaps.*Local gain χ 0.6565/);
});
