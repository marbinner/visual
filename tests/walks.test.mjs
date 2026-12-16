import assert from 'node:assert/strict';
import test from 'node:test';

import { firefox } from 'playwright';

import { canvasDigest, openSite, nextFrame, scene } from './browser.mjs';

test('walks play, step, switch views and share the same seeded trajectory', async (t) => {
  const { page, url } = await openSite(t);
  await scene(page, url, 'random-walk', 'Random walks');
  const plot = page.locator('#viewport');
  const step = page.locator('#scrub');
  assert.equal(await step.inputValue(), '184');
  assert.equal(await page.locator('#kind').inputValue(), 'gaussian');
  const sample = await canvasDigest(page);
  await plot.press('g');
  await nextFrame(page);
  assert.deepEqual(await page.locator('.metrics dd').allTextContents(), ['0.000', '0.000']);
  await plot.press('Space');
  await page.waitForFunction(() => document.getElementById('scrub').valueAsNumber > 1);
  await plot.press('Space');
  const stopped = Number(await step.inputValue());
  await plot.press('.');
  await nextFrame(page);
  assert.equal(+(await step.inputValue()), stopped + 1);
  await plot.press(',');
  await nextFrame(page);
  assert.equal(+(await step.inputValue()), stopped);
  await plot.press('G');
  await plot.press('r');
  await page.locator('#play[aria-label=Pause]').waitFor();
  assert.ok(+(await step.inputValue()) < 256);
  await page.locator('#reset').click();
  assert.equal(await canvasDigest(page), sample);

  await page.locator('#kind').selectOption('symmetric');
  assert.notEqual(await canvasDigest(page), sample);
  await page.locator('#count').selectOption('64');
  await page.locator('#sigma').press('ArrowRight');
  await page.locator('#drift').press('ArrowLeft');
  await page.locator('#radius').uncheck();
  await step.press('ArrowRight');
  await plot.press('v');
  await plot.press('h');
  await plot.press('=');
  await page.locator('#sample').click();
  const before = await canvasDigest(page);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#share').click();
  await page.locator('#notice').waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  const link = new URL(copied);
  const params = new URLSearchParams(link.hash.split('?')[1]);
  assert.ok(link.hash.startsWith('#/random-walk?'));
  for (const [name, value] of Object.entries({
    v: 1,
    kind: 'symmetric',
    step: 185,
    view: '3d',
    angle: -0.288,
    zoom: 1.2,
    count: 64,
    radius: false,
    sigma: 1.01,
    drift: -0.01,
  }))
    assert.equal(params.get(name), String(value), name);
  await page.goto(copied);
  await page.reload();
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await canvasDigest(page), before);
  await plot.press('/');
  await page.locator('#entries h3').first().waitFor();
  assert.equal(await page.locator('#return').getAttribute('href'), link.hash);
  await page.goBack();
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await canvasDigest(page), before);
});

test('bridge preset reuses the walk family and meets a movable target in 2D and 3D', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox);
  let models = 0;
  page.on('request', (request) => {
    if (request.url().includes('walks/model.wasm')) models++;
  });
  await scene(page, url, 'random-walk', 'Random walks');
  const canvas = await page.locator('#plot').elementHandle();
  await scene(page, url, 'brownian-bridge', 'Brownian bridge');
  assert.ok(await canvas.evaluate((c) => c === document.getElementById('plot')));
  assert.equal(models, 1);
  assert.equal(await page.locator('#kind').inputValue(), 'bridge');
  assert.equal(await page.locator('#scrub').inputValue(), '169');
  assert.equal(await page.locator('#drift').getAttribute('aria-label'), 'Target along x');
  const plot = page.locator('#viewport');
  await plot.press('G');
  await nextFrame(page);
  assert.deepEqual(await page.locator('.metrics dd').allTextContents(), ['1.150', '1.150']);
  await page.locator('#drift').press('Home');
  await plot.press('v');
  await page.locator('#count').selectOption('256');
  await nextFrame(page);
  assert.deepEqual(await page.locator('.metrics dd').allTextContents(), ['2.000', '2.000']);
  await page.locator('#play').click();
  await page.locator('#play[aria-label=Pause]').waitFor();
  assert.ok(+(await page.locator('#scrub').inputValue()) < 256);
  await page.locator('#scrub').press('End');
  await page.locator('#play[aria-label=Play]').waitFor();
  assert.equal(await page.locator('#scrub').inputValue(), '256');
  await page.locator('#reset').click();
  assert.equal(await page.locator('#drift').inputValue(), '1.15');
  assert.equal(await page.locator('#scrub').inputValue(), '169');
});

for (const gpu of ['WebGL2', 'WebGPU'])
  test(gpu + ' draws walk segments and reuses the path buffer on camera and time changes', async (t) => {
    const { page, url } = await openSite(t, gpu);
    await page.evaluate((isGL) => {
      window.uploads = 0;
      const prototype = isGL ? WebGL2RenderingContext.prototype : GPUQueue.prototype;
      const method = isGL ? 'bufferData' : 'writeBuffer';
      const original = prototype[method];
      prototype[method] = function (...args) {
        const data = isGL ? args[1] : args[2];
        if (data?.byteLength > 1024) window.uploads++;
        return original.apply(this, args);
      };
    }, gpu === 'WebGL2');
    await scene(page, url, 'random-walk', 'Random walks');
    assert.match(await page.locator('#renderer').innerText(), new RegExp('^' + gpu));
    // Exclude axes, tip markers and the highlighted path on the annotation layer.
    await page.addStyleTag({
      content: '#ink, #height-note { visibility:hidden } #viewport { outline:none }',
    });
    async function pixels() {
      const png = await page.locator('#plot').screenshot();
      return page.evaluate(async (data) => {
        const image = await createImageBitmap(new Blob([data], { type: 'image/png' }));
        const { width: w, height: h } = image;
        const ctx = new OffscreenCanvas(w, h).getContext('2d');
        ctx.drawImage(image, 0, 0);
        const rgba = ctx.getImageData(0, 0, w, h).data;
        let count = 0;
        for (let i = 2; i < rgba.length; i += 4) if (rgba[i] > 115) count++;
        return count;
      }, new Uint8Array(png));
    }
    assert.ok((await pixels()) > 2000);
    const view = page.locator('#viewport');
    await view.press('g');
    await nextFrame(page);
    assert.equal(await pixels(), 0);
    await view.press('G');
    await view.press('v');
    await view.press('k');
    await page.locator('#sigma').press('ArrowRight');
    await page.locator('#drift').press('ArrowLeft');
    await nextFrame(page);
    assert.ok((await pixels()) > 2000);
    assert.equal(await page.evaluate(() => window.uploads), 1);
    await page.locator('#sample').click();
    await nextFrame(page);
    assert.equal(await page.evaluate(() => window.uploads), 2);
    await page.locator('#count').selectOption('1');
    await nextFrame(page);
    assert.equal(await pixels(), 0);
    await page.locator('#count').selectOption('256');
    await nextFrame(page);
    assert.ok((await pixels()) > 2000);
    assert.match(await page.locator('#renderer').innerText(), new RegExp('^' + gpu));

    await scene(page, url, 'two-times', 'Two-time walks');
    const count = await page.evaluate(() => window.uploads);
    const staticPaths = await pixels();
    assert.ok(staticPaths > 2000);
    const previous = await canvasDigest(page, '#ink');
    await view.press('v');
    await view.press(']');
    await view.press('l');
    await page.locator('#s').press('End');
    await view.press('g');
    await nextFrame(page);
    assert.equal(await page.evaluate(() => window.uploads), count);
    assert.equal(await pixels(), staticPaths, 'marker changes leave the base layer intact');
    assert.notEqual(await canvasDigest(page, '#ink'), previous);
    assert.match(await page.locator('#renderer').innerText(), new RegExp('^' + gpu));
  });
