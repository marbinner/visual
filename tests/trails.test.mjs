import assert from 'node:assert/strict';
import test from 'node:test';

import { canvasDigest, openSite, nextFrame, scene } from './browser.mjs';

for (const gpu of ['WebGL2', 'WebGPU'])
  test(gpu + ' reuses path buffers across time, camera and selection changes', async (t) => {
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
    const mask = await page.addStyleTag({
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

    await scene(page, url, 'gaussian-process', 'Gaussian processes');
    const start = await page.evaluate(() => window.uploads);
    assert.ok(start > count);
    assert.ok((await pixels()) > 500);
    await view.press('v');
    await view.press('s');
    await view.press(']');
    await view.press('k');
    await nextFrame(page);
    assert.equal(await page.evaluate(() => window.uploads), start);
    await view.press('ArrowUp');
    await nextFrame(page);
    assert.equal(await page.evaluate(() => window.uploads), start + 1);
    assert.match(await page.locator('#renderer').innerText(), new RegExp('^' + gpu));

    if (gpu === 'WebGL2') {
      await mask.evaluate((element) => element.remove());
      const point = await page.locator('.point-value').innerText();
      await page
        .locator('#plot')
        .evaluate((c) => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
      await page.locator('#renderer').filter({ hasText: 'Canvas' }).waitFor();
      await nextFrame(page);
      assert.equal(await page.locator('.point-value').innerText(), point);
      assert.ok(await page.locator('#plot').isHidden());
      const layer = page.locator('#ink');
      assert.ok(await layer.isVisible());
      assert.equal(await layer.evaluate((c) => c.getContext('2d').getContextAttributes().alpha), false);
      const recovered = await canvasDigest(page, '#ink');
      await view.press('ArrowDown');
      assert.notEqual(await canvasDigest(page, '#ink'), recovered);
      await scene(page, url, 'random-walk', 'Random walks');
      assert.ok(await page.locator('#plot').isVisible());
      assert.match(await page.locator('#renderer').innerText(), /^WebGL2/);
    }
  });
