import assert from 'node:assert/strict';
import test from 'node:test';

import { chromium, firefox } from 'playwright';

import { split } from '../rendering/panels.ts';
import { markers, pathFrame } from '../rendering/series.ts';
import { canvasDigest, openSite, nextFrame, scene } from './browser.mjs';

async function layout(page) {
  const box = await page.locator('#viewport').boundingBox();
  const { first, second } = split(box.width, box.height);
  const f = pathFrame(box.width, box.height, 1, first, 1);
  const s = Number(await page.locator('#s').inputValue());
  const step = Number(await page.locator('#scrub').inputValue());
  return { box, second, width: f.clip.w, guides: markers(f, 257, { s, step }) };
}

// Locate the actual gold point, including the 3D density lift, without
// assuming the projection in the test is the same as in the implementation.
async function selected(page) {
  const { second } = await layout(page);
  await nextFrame(page);
  return page.locator('#ink').evaluate((canvas, panel) => {
    const rect = canvas.getBoundingClientRect();
    const w = canvas.width,
      h = canvas.height;
    const rgba = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    let cx = 0,
      cy = 0,
      n = 0;
    for (let y = Math.ceil(((panel.y + 42) * h) / rect.height); y < h; y++) {
      for (let x = Math.ceil((panel.x * w) / rect.width); x < w; x++) {
        const i = (y * w + x) * 4;
        if (
          rgba[i] > 240 &&
          rgba[i + 1] > 180 &&
          rgba[i + 1] < 220 &&
          rgba[i + 2] < 140 &&
          rgba[i + 3] > 200
        ) {
          cx += x + 0.5;
          cy += y + 0.5;
          n++;
        }
      }
    }
    if (!n) throw new Error('Missing selected point');
    return { x: rect.x + ((cx / n) * rect.width) / w, y: rect.y + ((cy / n) * rect.height) / h };
  }, second);
}

test('an actual point selects its path in both dimensions, survives sharing and reuses the walks Wasm', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', chromium, {}, 'random-walk');
  const resources = () =>
    page.evaluate(() =>
      performance.getEntriesByType('resource').map((entry) => new URL(entry.name).pathname),
    );
  assert.ok(!(await resources()).some((path) => path.includes('/views/')));
  await scene(page, url, 'two-times', 'Two-time walks');
  assert.equal((await resources()).filter((path) => path.endsWith('.wasm')).length, 1);
  const view = page.locator('#viewport');
  const path = page.locator('#path');
  const base = await canvasDigest(page);
  const ink = () => canvasDigest(page, '#ink');
  const start = await ink();
  for (let i = 0; i < 2; i++) {
    if (i) await view.press('v');
    const first = await selected(page);
    await view.press('5');
    await view.press(']');
    assert.equal(await path.inputValue(), '6');
    const other = await selected(page);
    assert.ok(Math.hypot(first.x - other.x, first.y - other.y) > 4);
    await page.mouse.click(first.x, first.y);
    await nextFrame(page);
    assert.equal(await path.inputValue(), '1');
    assert.match(await page.locator('#summary').textContent(), /Path 1 of 64.+-0.701/);
  }
  await view.press('[');
  assert.equal(await path.inputValue(), '64');
  await page.locator('#count').selectOption('8');
  assert.equal(await path.getAttribute('max'), '8');
  assert.equal(await path.inputValue(), '8');
  await page.locator('#count').selectOption('64');
  await view.press('l');
  await view.press('1');
  await view.press('0');
  assert.equal(await page.locator('#key-count').textContent(), '10');
  await view.press(',');
  await nextFrame(page);
  assert.equal(await page.locator('#scrub').inputValue(), '198');
  await view.press('3');
  await view.press('Escape');
  await view.press('.');
  await nextFrame(page);
  assert.equal(await page.locator('#scrub').inputValue(), '199');
  await view.press('7');
  await page.locator('#s').focus();
  assert.ok(await page.locator('#key-count').isHidden());
  await page.locator('#s').press('ArrowRight');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#share').click();
  await page.locator('#notice').waitFor();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const params = new URLSearchParams(link.split('?')[1]);
  for (const [key, value] of Object.entries({
    path: 8,
    count: 64,
    s: 65,
    step: 199,
    view: '3d',
    seed: 42,
  })) {
    assert.equal(params.get(key), String(value));
  }
  const image = await ink();
  await page.goto(link);
  await page.reload();
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await ink(), image);
  assert.equal(await canvasDigest(page), base);
  await page.locator('#reset').click();
  assert.equal(await ink(), start);
  await view.press('?');
  assert.match(await page.locator('#bindings').textContent(), /Previous or next path/);
  await page.keyboard.press('Escape');
  await scene(page, url, 'brownian-bridge', 'Brownian bridge');
  assert.ok(await page.locator('#ink').isHidden());
  assert.equal(await page.locator('#scrub').getAttribute('aria-label'), 'Simulation step');
  assert.equal(await page.locator('#scrub').getAttribute('aria-valuetext'), null);
  assert.doesNotMatch(await page.locator('#bindings').textContent(), /Previous or next path/);
});

test('Firefox marker drags, pinned endpoints and discrete steps keep the correct chart and controls', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'two-times');
  const view = page.locator('#viewport');
  const base = await canvasDigest(page);
  const initial = await canvasDigest(page, '#ink');
  const { box, width, guides } = await layout(page);
  const [{ labelX: x, labelY: y }] = guides;
  await page.mouse.move(box.x + x, box.y + y);
  await page.mouse.down();
  await page.mouse.move(box.x + x + width * 0.25, box.y + y, { steps: 8 });
  await page.mouse.up();
  await nextFrame(page);
  assert.equal(await page.locator('#s').inputValue(), '128');
  assert.equal(await page.locator('#out-s').innerText(), '0.500');
  assert.notEqual(await canvasDigest(page, '#ink'), initial);
  assert.equal(await canvasDigest(page), base);
  await view.press('G');
  await nextFrame(page);
  assert.equal(await page.locator('#step-out').innerText(), 't = 1.000');
  const metrics = () => page.locator('.metrics dd').allTextContents();
  assert.deepEqual((await metrics()).slice(1), ['0.707', '0.500']);
  await page.locator('#kind').selectOption('bridge');
  await nextFrame(page);
  assert.deepEqual(await metrics(), ['—', '—', '0.000']);
  assert.match(await page.locator('#summary').textContent(), /X\(t\) is fixed at zero/);
  const contours = page.locator('#contours');
  assert.ok(await contours.isDisabled());
  await page.locator('#scrub').press('Home');
  await view.press('1');
  await view.press('2');
  await view.press('8');
  await view.press('.');
  await nextFrame(page);
  assert.deepEqual(await metrics(), ['1.000', '1.000', '0.250']);
  await view.press('.');
  await nextFrame(page);
  assert.ok(await contours.isEnabled());
  await page.locator('#kind').selectOption('symmetric');
  await view.press('v');
  await nextFrame(page);
  assert.ok(await contours.isDisabled());
  assert.match(await page.locator('#summary').textContent(), /Relative frequency/);
  assert.doesNotMatch(await page.locator('#summary').textContent(), /NaN|Infinity/);
});

test('a touch drag moves the second marker and a pinch keeps the same selection', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    chromium,
    { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
    'two-times',
  );
  const { box, guides, width, second } = await layout(page);
  assert.ok(second.y > 140);
  assert.ok(second.h > 180);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const x = box.x + guides[1].labelX,
    y = box.y + guides[1].labelY;
  await touch('touchStart', { x, y, id: 1 });
  await touch('touchMove', { x: x - width / 4, y, id: 1 });
  await touch('touchEnd');
  await nextFrame(page);
  assert.equal(await page.locator('#scrub').inputValue(), '144');
  const cy = box.y + second.y + second.h / 2;
  await touch('touchStart', { x: 135, y: cy, id: 2 }, { x: 240, y: cy, id: 3 });
  await touch('touchMove', { x: 100, y: cy, id: 2 }, { x: 275, y: cy, id: 3 });
  await touch('touchEnd');
  await nextFrame(page);
  assert.notEqual(await page.locator('#zoom').textContent(), '100%');
  assert.equal(await page.locator('#path').inputValue(), '1');
});

test('high-DPI motion and settling never redraw the retained Firefox background', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, { deviceScaleFactor: 2 }, 'two-times?count=256');
  const width = await page.locator('#plot').evaluate((canvas) => canvas.width);
  const during = await page.evaluate(async () => {
    window.strokes = 0;
    const prototype = CanvasRenderingContext2D.prototype;
    const stroke = prototype.stroke;
    prototype.stroke = function (...args) {
      if (this.canvas.id === 'plot') window.strokes++;
      return stroke.apply(this, args);
    };
    const input = document.getElementById('s');
    input.value = 100;
    input.dispatchEvent(new Event('input'));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    return ['plot', 'ink'].map((id) => document.getElementById(id).width);
  });
  assert.equal(during[0], width);
  assert.ok(during[1] < width);
  await page.waitForFunction((full) => document.getElementById('ink').width === full, width);
  assert.equal(await page.evaluate(() => window.strokes), 0);
  assert.equal(await page.locator('#ink').evaluate((c) => c.style.imageRendering), '');
  assert.ok(await page.locator('#plot').isHidden());
  assert.ok(await page.locator('#ink').isVisible());
  await page.locator('#sample').click();
  await nextFrame(page);
  assert.equal(await page.evaluate(() => window.strokes), 256);
});
