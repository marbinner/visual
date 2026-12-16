import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, firefox } from 'playwright';
import { preview } from '../tools/serve.mjs';

async function openSite(t, renderer = 'Canvas', engine = chromium, options = {}) {
  let url = process.env.VISUAL_URL;
  if (!url) {
    const site = await preview();
    url = site.url;
    t.after(() => site.server.close());
  }
  const gpu = renderer !== 'Canvas';
  const browser = await engine.launch(engine === chromium ? {
    chromiumSandbox: !process.env.GITHUB_ACTIONS,
    args: gpu ? ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
      '--enable-features=Vulkan', '--use-vulkan=swiftshader'] : [],
  } : {});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1320, height: 860}, ...options});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  t.after(() => assert.deepEqual(errors, []));
  if (renderer === 'WebGPU') {
    const forced = new URL(url);
    forced.searchParams.set('renderer','webgpu');
    url = forced.href;
  } else {
    // Exercise automatic fallback with no WebGPU adapter. Permit the test
    // browser's software GL driver only for the WebGL2 test.
    await page.addInitScript(gl => {
      Object.defineProperty(navigator, 'gpu', {value: {requestAdapter: async () => null}});
      const context = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, options) {
        if (type === 'webgl2') {
          if (!gl) return null;
          options = {...options, failIfMajorPerformanceCaveat:false};
        }
        return context.call(this, type, options);
      };
    }, renderer === 'WebGL2');
  }
  const model = page.waitForResponse(r => new URL(r.url()).pathname.endsWith('/families/probability/model.wasm'));
  const response = await page.goto(url);
  assert.equal(response.status(), 200);
  assert.match((await model).headers()['content-type'], /^application\/wasm/);
  await page.locator('#loading').waitFor({state:'hidden'});
  assert.match(await page.locator('#renderer').innerText(), new RegExp('^'+renderer));
  return {page, url};
}

const nextFrame = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));

async function canvasDigest(page) {
  await nextFrame(page);
  return page.locator('#plot').evaluate(async canvas => {
    const pixels = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256',pixels))].join(',');
  });
}

test('Pages subpath, keyboard, Canvas fallback and reproducible sharing', async t => {
  const {page,url} = await openSite(t);
  const plot = page.locator('#viewport');
  assert.ok(await page.evaluate(() => {
    const ctx = document.querySelector('#plot').getContext('2d');
    const {width:w,height:h} = ctx.canvas;
    return ctx.getImageData(w/2-40,h/2-40,80,80).data.some((x,i) => i%4 === 1 && x > 180);
  }));
  const width = (await plot.boundingBox()).width;
  await plot.press('p');
  assert.equal(await page.locator('#panel').getAttribute('aria-expanded'),'false');
  assert.ok((await plot.boundingBox()).width > width);
  await plot.press('p');
  assert.equal((await plot.boundingBox()).width,width);
  await plot.press('v');
  assert.equal(await page.locator('[data-view="3d"]').getAttribute('aria-pressed'),'true');
  assert.ok(await page.locator('#height-note').isVisible());
  await plot.press('h');
  await plot.press('=');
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
  const camera = new URLSearchParams(link.split('?')[1]);
  assert.equal(camera.get('zoom'), '1.2');
  assert.equal(camera.get('angle'), '-0.288');
  const before = await canvasDigest(page);
  await page.goto(link);
  await page.reload();
  await page.locator('#loading').waitFor({state:'hidden'});
  assert.equal(await page.locator('#out-rho').innerText(),'0.66');
  assert.equal(await page.locator('[data-view="3d"]').getAttribute('aria-pressed'),'true');
  assert.equal(await canvasDigest(page), before, 'the link should reproduce the entire plot');
  await page.locator('#reset').click();
  assert.equal(await page.locator('#out-rho').innerText(),'0.65');
});

for (const gpu of ['WebGL2','WebGPU']) test(`${gpu} paints samples and the density surface`, async t => {
  const {page} = await openSite(t,gpu);
  const box = await page.locator('#plot').boundingBox();
  const clip = {x:box.x + box.width/2 - 40, y:box.y + box.height/2 - 40, width:80, height:80};
  const image = await page.screenshot({clip});
  const painted = await page.evaluate(async data => {
    const bitmap = await createImageBitmap(new Blob([data], {type:'image/png'}));
    const ctx = new OffscreenCanvas(80,80).getContext('2d');
    ctx.drawImage(bitmap,0,0);
    const rgba = ctx.getImageData(0,0,80,80).data;
    let count = 0;
    for (let i=0;i<rgba.length;i+=4) {
      if (rgba[i]<130 && rgba[i+1]>155 && rgba[i+2]>185) count++;
    }
    return count;
  }, new Uint8Array(image));
  assert.ok(painted > 25, 'the GPU layer must contain visible sample points');
  await page.locator('#count').selectOption('100000');
  await page.locator('#sample').click();
  await page.locator('[data-view="3d"]').click();
  await page.locator('#viewport').press('h');
  await page.screenshot();
  await page.locator('[data-view="2d"]').click();
  await page.screenshot();
  assert.match(await page.locator('#renderer').innerText(), new RegExp('^'+gpu));
  if (gpu === 'WebGL2') {
    const seed = await page.locator('#seed').innerText();
    await page.locator('#plot').evaluate(c => c.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await page.locator('#renderer').filter({hasText:'Canvas'}).waitFor();
    await nextFrame(page);
    assert.equal(await page.locator('#seed').innerText(), seed);
    assert.equal(await page.locator('#count').inputValue(), '100000');
    const recovered = await canvasDigest(page);
    await page.locator('#viewport').press('j');
    assert.notEqual(await canvasDigest(page), recovered);
  }
});

test('Firefox coalesces slider input, restores sharpness and goes idle', async t => {
  const {page} = await openSite(t, 'Canvas', firefox, {deviceScaleFactor:2});
  await page.locator('#count').selectOption('100000');
  await nextFrame(page);
  const full = await page.evaluate(() => {
    const canvas = document.getElementById('plot');
    const ctx = canvas.getContext('2d');
    const paint = ctx.putImageData.bind(ctx);
    window.sizes = [];
    ctx.putImageData = (image,x,y) => {
      window.sizes.push(image.width*image.height);
      paint(image,x,y);
    };
    const slider = document.getElementById('rho');
    const full = canvas.width*canvas.height;
    for (let i = -75; i<=75; i++) {
      slider.value = i/100;
      slider.dispatchEvent(new Event('input'));
    }
    return full;
  });
  await page.waitForFunction(() => window.sizes.length >= 2);
  await nextFrame(page);
  await nextFrame(page);
  const sizes = await page.evaluate(() => window.sizes);
  assert.equal(sizes.length, 2, 'one motion frame and one settled frame');
  assert.ok(sizes[0] < full && sizes[0] <= 1_002_000);
  assert.equal(sizes[1], full);
  assert.equal(await page.locator('#out-rho').innerText(),'0.75');
  assert.deepEqual(await page.locator('.matrix span').allTextContents(),['1.82','0.96','0.96','0.90']);
  // Simulate expensive draws without imposing a timing threshold on CI.
  const reduced = await page.evaluate(async () => {
    let clock = 0;
    performance.now = () => clock += 20;
    try {
      for (let i=0; i<6; i++) {
        document.getElementById('viewport').dispatchEvent(new KeyboardEvent('keydown',{key:'h'}));
        await new Promise(requestAnimationFrame);
      }
      return window.sizes.at(-1);
    } finally {
      delete performance.now;
    }
  });
  assert.ok(reduced < sizes[0] && reduced <= 412_000);
  await page.waitForFunction(pixels => window.sizes.at(-1) === pixels,full);
  assert.equal(await page.locator('#count').inputValue(),'100000');
  await page.locator('[data-view="3d"]').click();
  await page.locator('#viewport').press('k');
  await page.locator('#points').uncheck();
  await page.locator('#contours').uncheck();
  assert.ok(await page.locator('#legend').isHidden());
  await page.locator('#reset').click();
  assert.ok(await page.locator('#legend').isVisible());
  const meter = page.locator('#renderer');
  await meter.click();
  assert.equal(await meter.getAttribute('aria-pressed'), 'true');
  await page.waitForFunction(() => {
    if (/\d+ fps/.test(document.getElementById('backend').textContent)) return true;
    document.getElementById('viewport').dispatchEvent(new WheelEvent('wheel',{deltaY:1}));
    return false;
  });
  await meter.click();
  assert.match(await meter.innerText(),/Canvas · Rust\/Wasm/);
});

test('Firefox handles wheel input in pixels, lines and pages', async t => {
  const {page} = await openSite(t,'Canvas',firefox);
  for (const [mode,ticks] of [[0,72],[1,3],[2,1]]) {
    for (const [delta,expected] of [[-ticks,'120%'],[ticks,'100%']]) {
      await page.locator('#viewport').dispatchEvent('wheel',{deltaMode:mode,deltaY:delta});
      await nextFrame(page);
      assert.equal(await page.locator('#zoom').innerText(),expected);
    }
  }
});

test('plot and controls fit laptop, tablet and phone layouts', async t => {
  const {page} = await openSite(t,'Canvas',firefox);
  const sizes = [[320,568],[360,760],[375,812],[390,844],[600,900],[640,360],
    [768,1024],[800,800],[924,744],[1024,768],[1280,640],[1366,768],[1440,900]];
  for (const [width,height] of sizes) {
    await page.setViewportSize({width,height});
    await nextFrame(page);
    const layout = await page.evaluate(() => {
      const rect = sel => document.querySelector(sel).getBoundingClientRect();
      const settings = document.getElementById('settings');
      return {
        overflow: document.documentElement.scrollWidth - innerWidth,
        scroll: document.documentElement.scrollHeight - innerHeight,
        panelOverflow: settings.scrollWidth - settings.clientWidth,
        overlaps: rect('h1').right > rect('#views').left || rect('#legend').right > rect('#camera').left,
        plotHeight: rect('#viewport').height,
        plotWidth: rect('#viewport').width,
        controlsBottom: rect('#sample').bottom,
        below: rect('aside').top >= rect('.plot-bar').bottom-1,
      };
    });
    const info = width+'×'+height+' '+JSON.stringify(layout);
    assert.ok(layout.overflow <= 0 && layout.panelOverflow <= 0 && !layout.overlaps,info);
    assert.ok(layout.plotWidth >= 300 && layout.plotHeight >= 230,info);
    assert.equal(layout.below, width<=600 || (width<=1024 && height>=width), info);
    if (height >= 800 || width >= 1024) {
      assert.ok(layout.scroll <= 0 && layout.controlsBottom <= height,info);
    }
  }
});
