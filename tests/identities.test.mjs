import assert from 'node:assert/strict';
import test from 'node:test';

import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

test('Wick counts and the integration by parts boundary are numerically visible', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'wick?rho=0.5');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Pairings 3.*Exact moment 1.5/);
  const { x, y, width, height } = await page.locator('#viewport').boundingBox();
  await page.mouse.click(x + 0.23 * width, y + 0.5 * height);
  await nextFrame(page);
  assert.match(await summary.textContent(), /Selected term 0.25/);
  await page.locator('#b').selectOption('3');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Odd moment.*Pairings 0.*Exact moment 0/);
  await scene(page, url, 'wick?a=5&b=5&rho=-1', 'Wick’s pairing formula');
  await page.waitForFunction(() => document.getElementById('a').value === '5');
  assert.match(await summary.textContent(), /Pairings 945.*Exact moment -945/);
  await scene(page, url, 'stein', 'Gaussian integration by parts');
  for (const fn of ['tanh', 'sine', 'softplus']) {
    await page.locator('#function').selectOption(fn);
    await nextFrame(page);
    const [a, b, bound] = (await page.locator('.metrics dd').allTextContents()).map(Number);
    assert.ok(Math.abs(b - a - bound) < 0.00016, fn);
  }
});

test('heat preserves mass, KL and W₂ vanish at equality, and noise shrinks the clean estimate', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'heat?frequency=0');
  const summary = page.locator('#summary');
  await page.locator('#viewport').press('G');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Attenuation 1.*Real transform 1/);
  await scene(page, url, 'information?mu=0&other=0&sigma=1&spread=1', 'Information and transport');
  assert.match(await summary.textContent(), /KL\(P ∥ Q\) 0.*KL\(Q ∥ P\) 0.*W₂ 0/);
  await page.locator('#spread').fill('2');
  await page.locator('#comparison').selectOption('transport');
  await nextFrame(page);
  assert.match(await summary.textContent(), /W₂ 1/);
  await scene(
    page,
    url,
    'score?separation=0&sigma=1&noise=1&probe=2',
    'Scores, denoising and Langevin dynamics',
  );
  assert.match(await summary.textContent(), /Score at y -1.*Clean estimate 1.*Target variance 2/);
  const initial = await summary.textContent();
  const first = await canvasDigest(page);
  await page.locator('#viewport').press('.');
  assert.notEqual(await canvasDigest(page), first);
  await page.locator('#viewport').press(',');
  await nextFrame(page);
  assert.equal(await summary.textContent(), initial);
  // During a gesture the curve uses fewer vertices. Compare settled frames.
  await page.waitForTimeout(220);
  assert.equal(await canvasDigest(page), first);
});
