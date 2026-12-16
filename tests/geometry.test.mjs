import assert from 'node:assert/strict';
import test from 'node:test';

import { typeset } from '../tools/math.mjs';
import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

test('formula build rejects malformed TeX and invalid switching rules', () => {
  assert.throws(() => typeset('bad', [['x', '\\frac{1}']]), /invalid TeX/);
  assert.throws(
    () => typeset('bad', [['x', 'y', ['x', 1]]], { parameters: {} }),
    /invalid equation selector/,
  );
  assert.throws(() => typeset('bad', [['Name', 'x', '  ']]), /invalid formula explanation/);
  assert.throws(() => typeset('bad', [['Name', 'x', 'a', 'b']]), /invalid formula explanation/);
  const fragments = new Map();
  const [[, , selector, reading]] = typeset(
    'moment',
    [['Name', 'x', ['kind', 'walk'], 'Read this point.']],
    { parameters: { kind: { options: ['walk'] } } },
    fragments,
  );
  assert.deepEqual(selector, ['kind', 'walk']);
  assert.equal(reading, 'Read this point.');
  const [[, reused, , note]] = typeset('another', [['Point', 'x', 'Move the slider.']], {}, fragments);
  assert.equal(fragments.size, 1);
  assert.equal(reused, fragments.get('x'));
  assert.equal(note, 'Move the slider.');
  assert.throws(
    () => typeset('bad', [['Point', 'x', ['kind', 'walk']]], {}, fragments),
    /invalid equation selector/,
  );
  const [[, html]] = typeset('constant', [['Half', '\\frac{1}{2}']]);
  assert.match(html, /katex-html/);
  assert.match(html, /<math/);
});
test('equations change with the process, enlarge on demand, copy TeX and pause playback', async (t) => {
  const { page } = await openSite(t, 'Canvas', undefined, {}, 'random-walk?step=0');
  const panel = page.getByRole('region', { name: 'Key formulas' });
  await panel.waitFor();
  assert.match(await panel.innerText(), /Coordinate with drift/);
  await page.locator('#kind').selectOption('bridge');
  assert.match(await panel.innerText(), /Pinned coordinate/);
  await page.locator('#play').click();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          window.tex = text;
        },
      },
    }),
  );
  await panel.getByRole('button').first().click();
  const dialog = page.getByRole('dialog', { name: 'Enlarged formulas' });
  await dialog.waitFor();
  assert.equal(await page.locator('#play').getAttribute('aria-label'), 'Play');
  assert.equal(await dialog.locator('.katex').count(), 2);
  assert.match(await dialog.locator('section p').first().innerText(), /random endpoint/);
  assert.doesNotMatch(await dialog.innerText(), /steady drift/);
  await dialog.getByText('Copy TeX').first().click();
  assert.match(await page.evaluate(() => window.tex), /W_t-tW_1/);
  await page.keyboard.press('Escape');
  assert.ok(await dialog.isHidden());
  await page.locator('#kind').selectOption('gaussian');
  await nextFrame(page);
  await page.locator('#viewport').press('f');
  assert.match(await dialog.locator('section p').first().innerText(), /steady drift/);
  assert.doesNotMatch(await dialog.innerText(), /random endpoint/);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'viewport');
});
test('singular and invalid covariance remain distinct in the chart', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'covariance?varx=1&vary=1&cross=2');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Invalid covariance.*Min eigenvalue -1/);
  await page.locator('#cross').fill('1');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Singular covariance.*Rank 1/);
  await scene(page, url, 'eigenvectors?sx=1&sy=1&rho=0', 'Eigenvectors and spread');
  assert.match(await summary.textContent(), /Major angle Any/);
  await scene(page, url, 'singular?rho=-1', 'Singular Gaussians');
  assert.match(await summary.textContent(), /Rank one.*Minor SD 0/);
  await scene(page, url, 'ellipsoid?level=2', 'A Gaussian in 3D');
  const before = await canvasDigest(page),
    value = await summary.textContent();
  await page.locator('#viewport').press('v');
  assert.notEqual(await canvasDigest(page), before);
  assert.equal(await summary.textContent(), value);
});
for (const gpu of ['WebGL2', 'WebGPU'])
  test(gpu + ' draws the trivariate sample with a persistent vertex buffer', async (t) => {
    const { page } = await openSite(t, gpu, undefined, {}, 'ellipsoid');
    await page.evaluate((gl) => {
      window.uploads = 0;
      const prototype = gl ? WebGL2RenderingContext.prototype : GPUQueue.prototype;
      const name = gl ? 'bufferData' : 'writeBuffer';
      const original = prototype[name];
      prototype[name] = function (...args) {
        if (args[gl ? 1 : 2]?.byteLength > 1024) window.uploads++;
        return original.apply(this, args);
      };
    }, gpu === 'WebGL2');
    await page.addStyleTag({ content: '#ink,#height-note { visibility:hidden }' });
    const pointColors = async () => {
      const image = await page.locator('#plot').screenshot();
      return page.evaluate(async (data) => {
        const bitmap = await createImageBitmap(new Blob([data], { type: 'image/png' }));
        const { width, height } = bitmap;
        const c = new OffscreenCanvas(width, height).getContext('2d');
        c.drawImage(bitmap, 0, 0);
        const pixels = c.getImageData(0, 0, width, height).data;
        let blue = 0,
          gold = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i + 2] > 105 && pixels[i] < 130) blue++;
          if (pixels[i] > 165 && pixels[i + 1] > 125) gold++;
        }
        return [blue, gold];
      }, new Uint8Array(image));
    };
    const [blue, gold] = await pointColors();
    assert.ok(blue > 1000 && gold > 120, JSON.stringify({ blue, gold }));
    await page.locator('#viewport').press('h');
    await page.locator('#layer').fill('1');
    await page.locator('#viewport').press('v');
    await nextFrame(page);
    assert.equal(await page.evaluate(() => window.uploads), 0);
    await page.locator('#sample').click();
    await nextFrame(page);
    assert.equal(await page.evaluate(() => window.uploads), 1);
    assert.match(await page.locator('#renderer').innerText(), new RegExp('^' + gpu));
  });

test('linear maps show a live matrix and whitening recovers identity in three bases', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'linear-map?a=1&b=1&c=1&d=1');
  const summary = page.locator('#summary');
  const cells = page.locator('.calculation .matrix div span');
  assert.deepEqual(await cells.allTextContents(), ['1', '1', '1', '1']);
  assert.match(await summary.textContent(), /√det Σ 0/);
  await page.locator('#viewport').press(',');
  await nextFrame(page);
  assert.equal(await cells.nth(1).textContent(), '0.99');
  await scene(page, url, 'whitening?rho=-0.8', 'Whitening a Gaussian');
  for (const method of ['pca', 'zca', 'triangular']) {
    await page.locator('#method').selectOption(method);
    await nextFrame(page);
    assert.match(await summary.textContent(), /Variance X 1.*Variance Y 1.*Covariance ≈?0.*√det Σ 1/);
  }
  await scene(page, url, 'mahalanobis?sx=1&sy=1&rho=0&x=1&y=0', 'Mahalanobis distance');
  assert.match(await summary.textContent(), /Mahalanobis 1.*Enclosed 39.35%/);
  await scene(page, url, 'projection?rotation=0', 'One-dimensional projections');
  assert.match(await page.locator('.calculation').textContent(), /uᵀΣu = 1.96/);
});
