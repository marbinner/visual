import assert from 'node:assert/strict';

import { chromium } from 'playwright';

import { preview } from '../tools/serve.mjs';

export async function openSite(t, renderer = 'Canvas', engine = chromium, options = {}, initial = '') {
  let url = process.env.VISUAL_URL;
  if (!url) {
    const site = await preview();
    url = site.url;
    t.after(() => site.server.close());
  }
  const gpu = renderer !== 'Canvas';
  const browser = await engine.launch(
    engine === chromium
      ? {
          chromiumSandbox: !process.env.GITHUB_ACTIONS,
          args: gpu
            ? [
                '--enable-unsafe-webgpu',
                '--use-angle=swiftshader',
                '--enable-unsafe-swiftshader',
                '--enable-features=Vulkan',
                '--use-vulkan=swiftshader',
              ]
            : [],
        }
      : {},
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1320, height: 860 }, ...options });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  t.after(() => assert.deepEqual(errors, []));
  if (renderer === 'WebGPU') {
    const forced = new URL(url);
    forced.searchParams.set('renderer', 'webgpu');
    url = forced.href;
  } else {
    // Exercise automatic fallback with no WebGPU adapter. Permit the test
    // browser's software GL driver only for the WebGL2 test.
    await page.addInitScript((gl) => {
      Object.defineProperty(navigator, 'gpu', { value: { requestAdapter: async () => null } });
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, options) {
        if (type === 'webgl2') {
          if (!gl) return null;
          options = { ...options, failIfMajorPerformanceCaveat: false };
        }
        return context.call(this, type, options);
      };
    }, renderer === 'WebGL2');
  }
  const model = page.waitForResponse((r) => new URL(r.url()).pathname.endsWith('/model.wasm'));
  const response = await page.goto(initial ? url + '#/' + initial : url);
  assert.equal(response.status(), 200);
  assert.match((await model).headers()['content-type'], /^application\/wasm/);
  await page.waitForFunction(
    () => !document.getElementById('explorer').inert || !document.getElementById('problem').hidden,
  );
  assert.equal(await page.locator('#reason').textContent(), '', 'Failed to load the experiment');
  await page.locator('#loading').waitFor({ state: 'hidden' });
  assert.match((await page.locator('#renderer').innerText()).trim(), new RegExp('^' + renderer));
  return { page, url };
}

export const nextFrame = (page) =>
  page.evaluate(async () => {
    // A web font can change a formula's height and trigger a canvas resize.
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });

export async function canvasDigest(page, selector = '#plot') {
  await nextFrame(page);
  return page.locator(selector).evaluate(async (canvas) => {
    const pixels = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', pixels))].join(',');
  });
}

export async function scene(page, url, id, title) {
  await page.goto(url + '#/' + id);
  await page.waitForFunction(
    (expected) =>
      document.querySelector('#scene-title').textContent === expected &&
      !document.getElementById('explorer').inert,
    title,
  );
  await nextFrame(page);
}
