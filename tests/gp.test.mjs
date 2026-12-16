import assert from 'node:assert/strict';
import test from 'node:test';

import { chromium, firefox } from 'playwright';

import { ordinate } from '../families/gaussian-process/web/editor.ts';
import { fieldBox } from '../families/gaussian-process/web/plot.ts';
import { split } from '../rendering/panels.ts';
import { pathFrame } from '../rendering/series.ts';
import { canvasDigest, openSite, nextFrame, scene } from './browser.mjs';

test('fractional viewport offsets keep observations on the displayed grid', () => {
  const f = pathFrame(1320, 684.7, 1, { x: 0, y: 0, w: 540, h: 684.7 }, 2.75);
  for (const tick of [-1, 0, 1]) {
    for (const error of [-0.95, -0.51, 0, 0.72, 0.99]) {
      assert.equal(ordinate(f, f.cy - f.scale * tick + error) || 0, tick);
    }
  }
  assert.ok(Math.abs(ordinate(f, f.cy + 2.5) + 2.5 / f.scale) < 1e-10);
});

async function layout(page) {
  const box = await page.locator('#viewport').boundingBox();
  const { first, second } = split(box.width, box.height);
  const left = pathFrame(box.width, box.height, 1, first, 2.75);
  const right = fieldBox(second);
  return { box, left, right };
}
async function mapDigest(page) {
  await nextFrame(page);
  const { right } = await layout(page);
  return page.locator('#ink').evaluate(async (c, box) => {
    const ctx = c.getContext('2d');
    const scale = c.width / c.clientWidth;
    const data = ctx.getImageData(box.x * scale, box.y * scale, box.w * scale, box.h * scale).data;
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data))).join('.');
  }, right);
}

test('direct GP links isolate the model, selection and camera, and reproduce a conditioned sample', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', chromium, {}, 'gaussian-process');
  const requests = await page.evaluate(() =>
    performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname),
  );
  assert.ok(
    !requests.some(
      (path) =>
        path.includes('/catalog/') ||
        path.includes('/families/walks/') ||
        path.includes('/families/probability/'),
    ),
  );
  const view = page.locator('#viewport');
  const original = await canvasDigest(page);
  const initialMap = await mapDigest(page);
  await view.press('ArrowUp');
  await nextFrame(page);
  assert.match(await page.locator('.point-value').innerText(), /0.98/);
  assert.notEqual(await canvasDigest(page), original);
  assert.equal(await mapDigest(page), initialMap, 'a target edit leaves uncertainty unchanged');
  await view.press('ArrowRight');
  assert.notEqual(await mapDigest(page), initialMap, 'a site edit changes uncertainty');
  const modified = await canvasDigest(page);
  const { box, right } = await layout(page);
  await page.mouse.click(box.x + right.x + right.w / 2 + 6, box.y + right.y + right.h / 2);
  await nextFrame(page);
  assert.match(await page.locator('#summary').textContent(), /Covariance at 0.500 and 0.500/);
  await view.press('v');
  await view.press('h');
  await view.press('4');
  await view.press('t');
  await nextFrame(page);
  assert.equal(await canvasDigest(page), modified);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#share').click();
  await page.locator('#notice').waitFor();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const params = new URLSearchParams(new URL(link).hash.split('?')[1]);
  assert.equal(params.get('obs'), '43:98,122:-88,208:62');
  assert.equal(params.get('s'), '128');
  assert.equal(params.get('t'), '132');
  assert.equal(params.get('view'), '3d');
  await page.waitForTimeout(250);
  const surface = await mapDigest(page);
  assert.notEqual(surface, initialMap);
  await page.goto(link);
  await page.reload();
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await canvasDigest(page), modified);
  assert.equal(await mapDigest(page), surface);
  await view.press('?');
  await page.locator('#shortcuts').waitFor();
  assert.match(await page.locator('#bindings').textContent(), /Move the observation/);
  await page.keyboard.press('Escape');
  await page.locator('#reset').click();
  assert.equal(await canvasDigest(page), original);
  await scene(page, url, 'gaussian', 'Bivariate Gaussian');
  assert.equal(await page.locator('.point-tools').count(), 0);
  assert.equal(await page.locator('#legend span').count(), 3);
});

test('Firefox observation editing, kernel changes, prior samples and bridge uncertainty', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'gaussian-process');
  const view = page.locator('#viewport'),
    value = page.locator('.point-value');
  await page.getByRole('button', { name: 'Clear', exact: true }).click();
  await nextFrame(page);
  assert.match(await value.innerText(), /Prior/);
  assert.ok(await page.getByRole('button', { name: 'Remove selected observation' }).isDisabled());
  const { box, left } = await layout(page);
  const x = box.x + left.cx + left.clip.w / 2,
    y = box.y + left.cy;
  await page.mouse.click(x, y);
  await nextFrame(page);
  assert.match(await value.innerText(), /1\/1 \(0.500, 0.00\)/);
  const before = await mapDigest(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y - left.scale, { steps: 7 });
  await page.mouse.up();
  await nextFrame(page);
  assert.match(await value.innerText(), /0.500, 1.00/);
  assert.equal(await mapDigest(page), before);
  await view.press('a');
  await nextFrame(page);
  assert.match(await value.innerText(), /\/2 /);
  await view.press(']');
  await view.press('x');
  await nextFrame(page);
  assert.match(await value.innerText(), /1\/1 /);
  await page.locator('#kernel').selectOption('brownian');
  await nextFrame(page);
  assert.ok(await page.locator('#length').isDisabled());
  await scene(
    page,
    url,
    'gaussian-process?v=1&kernel=brownian&noise=0&obs=256%3A0&s=128&t=128',
    'Gaussian processes',
  );
  assert.match(await page.locator('#summary').textContent(), /Covariance at 0.500 and 0.500 is 0.250/);
  await page.locator('#band').uncheck();
  assert.ok(await page.locator('#legend span').last().isHidden());
  await page.locator('#sample').click();
  const prior = await canvasDigest(page);
  await view.press('v');
  await view.press('k');
  assert.equal(await canvasDigest(page), prior);
  await page.locator('#reset').click();
  assert.ok(await page.locator('#length').isEnabled());
  const clustered = Array.from({ length: 32 }, (_, i) => i + 1 + ':0').join(',');
  await scene(
    page,
    url,
    'gaussian-process?v=1&length=0.65&noise=0&obs=' + encodeURIComponent(clustered),
    'Gaussian processes',
  );
  await page.locator('.fit-note').waitFor();
  assert.match(await page.locator('.fit-note').innerText(), /variance/);
  assert.ok(await page.getByRole('button', { name: 'Add observation' }).isDisabled());

  // Look down from above, then pick a known point between mesh vertices.
  await scene(
    page,
    url,
    'gaussian-process?v=1&kernel=brownian&obs=none&view=3d&angle=0&tilt=1.45&zoom=2',
    'Gaussian processes',
  );
  await page.waitForFunction(() => document.querySelector('.point-value').textContent.includes('Prior'));
  const { right } = await layout(page);
  const scale = 2 * 0.68 * Math.min(right.w - 22, right.h - 14);
  const s = 65 / 256,
    t0 = 189 / 256;
  await page.mouse.click(
    Math.round(box.x + right.x + right.w / 2 + (s - 0.5) * scale),
    Math.round(
      box.y + right.y + right.h * 0.6 - ((t0 - 0.5) * Math.sin(1.45) + s * 0.5 * Math.cos(1.45)) * scale,
    ),
  );
  await nextFrame(page);
  assert.match(await page.locator('#summary').textContent(), /Covariance at 0.254 and 0.738 is 0.254/);
});

test('touch users can move observations and reach both plots in the compact layout', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    chromium,
    { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
    'gaussian-process?obs=128%3A0',
  );
  const { box, left, right } = await layout(page);
  assert.ok(right.y > left.cy && right.h > 120);
  const x = box.x + left.cx + left.clip.w / 2,
    y = box.y + left.cy;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  await touch('touchStart', { x, y, id: 1 });
  await touch('touchMove', { x, y: y - left.scale, id: 1 });
  await touch('touchEnd');
  await nextFrame(page);
  assert.match(await page.locator('.point-value').innerText(), /0.500, 1.00/);
  for (const [width, height] of [
    [320, 568],
    [375, 812],
    [768, 1024],
    [1024, 768],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await nextFrame(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.ok(
      await page.evaluate(
        () =>
          document.getElementById('legend').getBoundingClientRect().right <=
          document.getElementById('camera').getBoundingClientRect().left,
      ),
    );
  }
});
