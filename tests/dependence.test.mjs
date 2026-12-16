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

test('dense scatter panels match native Canvas coverage at fractional pixel density', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 1190, height: 760 }, deviceScaleFactor: 1.5 },
    'regression?count=8192&offset=0.2&zoom=1.4&dx=-0.1',
  );
  await nextFrame(page);
  const png = await page.locator('#plot').evaluate((canvas) => canvas.toDataURL());

  // Report a skewed matrix to select the native path without actually
  // transforming the canvas. Compare the same seed, camera and both panels.
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const transform = proto.getTransform;
    window.transforms = 0;
    proto.getTransform = function () {
      const matrix = transform.call(this);
      window.transforms++;
      matrix.b = 1;
      return matrix;
    };
  });
  await page.reload();
  await page.locator('#offset').waitFor();
  await nextFrame(page);
  const result = await page.locator('#plot').evaluate(async (canvas, png) => {
    const im = new Image();
    im.src = png;
    await im.decode();
    const { width, height } = canvas;
    const ctx = canvas.getContext('2d');
    const a = ctx.getImageData(0, 0, width, height).data;
    ctx.resetTransform();
    ctx.drawImage(im, 0, 0);
    const b = ctx.getImageData(0, 0, width, height).data;
    let changed = 0,
      error = 0;
    for (let i = 0; i < a.length; i++) {
      const diff = Math.abs(a[i] - b[i]);
      error += diff;
      if (diff) changed++;
    }
    return { transforms: window.transforms, changed, error: error / a.length };
  }, png);
  assert.ok(result.transforms >= 2);
  assert.ok(result.changed > 1000 && result.error < 0.3, JSON.stringify(result));
});
