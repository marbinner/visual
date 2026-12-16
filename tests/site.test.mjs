import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium } from 'playwright';
import { preview } from '../tools/serve.mjs';

async function openSite(t, gpu) {
  let url = process.env.VISUAL_URL;
  if (!url) {
    const site = await preview();
    url = site.url;
    t.after(() => site.server.close());
  }
  const browser = await chromium.launch({
    chromiumSandbox: !process.env.GITHUB_ACTIONS,
    args: gpu ? ['--enable-unsafe-webgpu', '--use-angle=swiftshader',
      '--enable-features=Vulkan', '--use-vulkan=swiftshader'] : [],
  });
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1320, height: 860}});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  t.after(() => assert.deepEqual(errors, []));
  if (!gpu) {
    // Browsers may expose WebGPU but have no usable adapter.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'gpu', {value: {requestAdapter: async () => null}});
    });
  }
  const model = page.waitForResponse(r => r.url().endsWith('/families/probability/model.wasm'));
  const response = await page.goto(url);
  assert.equal(response.status(), 200);
  assert.match((await model).headers()['content-type'], /^application\/wasm/);
  await page.locator('#loading').waitFor({state:'hidden'});
  assert.match(await page.locator('#renderer').innerText(), gpu ? /WebGPU/ : /Canvas/);
  return {page, url};
}

test('Pages subpath, keyboard, fallback, sharing and phone layout', async t => {
  const {page,url} = await openSite(t,false);
  const plot = page.locator('#viewport');
  assert.ok(await page.evaluate(() => {
    const ctx = document.querySelector('#plot').getContext('2d');
    const {width:w,height:h} = ctx.canvas;
    return ctx.getImageData(w/2-40,h/2-40,80,80).data.some(x => x > 0);
  }));
  await plot.press('v');
  assert.equal(await page.locator('[data-view="3d"]').getAttribute('aria-pressed'),'true');
  await plot.press('?');
  assert.ok(await page.locator('#shortcuts').isVisible());
  await page.keyboard.press('Escape');
  await page.locator('#rho').press('ArrowRight');
  assert.equal(await page.locator('#out-rho').innerText(),'0.66');
  await page.context().grantPermissions(['clipboard-read','clipboard-write']);
  await page.locator('#share').click();
  await page.locator('#notice').waitFor();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(link.startsWith(new URL('#/gaussian?',url).href));
  await page.goto(link);
  await page.reload();
  await page.locator('#loading').waitFor({state:'hidden'});
  assert.equal(await page.locator('#out-rho').innerText(),'0.66');
  assert.equal(await page.locator('[data-view="3d"]').getAttribute('aria-pressed'),'true');
  await page.locator('#reset').click();
  assert.equal(await page.locator('#out-rho').innerText(),'0.65');
  for (const width of [320,390,768,800,1280]) {
    await page.setViewportSize({width, height: 800});
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), `overflow at ${width}px`);
  }
});

test('software WebGPU accepts the shader and draws both views', async t => {
  const {page} = await openSite(t,true);
  await page.locator('#count').selectOption('100000');
  await page.locator('#sample').click();
  await page.locator('[data-view="3d"]').click();
  await page.locator('#viewport').press('h');
  await page.screenshot();
  await page.locator('[data-view="2d"]').click();
  await page.screenshot();
  assert.match(await page.locator('#renderer').innerText(), /WebGPU/);
});
