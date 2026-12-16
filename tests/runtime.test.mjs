import assert from 'node:assert/strict';
import test from 'node:test';

import { chromium, firefox } from 'playwright';

import { canvasDigest, openSite, nextFrame, scene } from './browser.mjs';

test('twenty family switches leave one active plot and no idle animation', async (t) => {
  const { page, url } = await openSite(t);
  await page.addInitScript(() => {
    window.tracker = { observers: 0, callbacks: 0 };
    const observe = ResizeObserver;
    window.ResizeObserver = class extends observe {
      observe(...args) {
        window.tracker.observers++;
        return super.observe(...args);
      }
      disconnect() {
        window.tracker.observers--;
        return super.disconnect();
      }
    };
    const request = requestAnimationFrame;
    window.requestAnimationFrame = (fn) =>
      request((time) => {
        window.tracker.callbacks++;
        fn(time);
      });
  });
  await page.reload();
  await page.locator('#explorer:not([inert])').waitFor();
  for (let i = 0; i < 20; i++) {
    const walk = i % 2 === 0;
    const previous = await page.locator('#plot').elementHandle();
    await scene(
      page,
      url,
      walk ? 'random-walk' : 'gaussian',
      walk ? 'Random walks' : 'Bivariate Gaussian',
    );
    assert.deepEqual(await previous.evaluate((c) => [c.isConnected, c.width, c.height]), [false, 1, 1]);
    await previous.dispose();
    assert.equal(await page.evaluate(() => window.tracker.observers), 1);
    if (walk) await page.locator('#play').click();
  }
  await page.locator('#plus').click();
  await nextFrame(page);
  assert.equal(await page.locator('#zoom').textContent(), '120%');
  await page.locator('#browse').click();
  await page.locator('#entries h3').first().waitFor();
  const before = await page.evaluate(() => window.tracker);
  assert.equal(before.observers, 0);
  await page.waitForTimeout(250);
  assert.deepEqual(await page.evaluate(() => window.tracker), before);
  // This lifecycle check also runs against catalogs larger than one page.
  await page.locator('#search').fill('Brownian bridge');
  await page.locator('#entries a[href="#/brownian-bridge"]').click();
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await page.locator('#scrub').inputValue(), '169');
  assert.equal(await page.locator('#play').getAttribute('aria-label'), 'Play');
});

test('a slow manifest cannot take over a newer navigation', async (t) => {
  const { page, url } = await openSite(t);
  const delay = Promise.withResolvers();
  const intercepted = Promise.withResolvers();
  await page.route('**/scenes/random-walk/scene.json', async (route) => {
    intercepted.resolve();
    await delay.promise;
    await route.continue();
  });
  await page.goto(url + '#/random-walk');
  await intercepted.promise;
  await scene(page, url, 'brownian-bridge', 'Brownian bridge');
  delay.resolve();
  await nextFrame(page);
  assert.equal(await page.locator('#scene-title').textContent(), 'Brownian bridge');
  assert.equal(await page.locator('#kind').inputValue(), 'bridge');
  assert.equal(await page.locator('#play').getAttribute('aria-label'), 'Play');
});

test('keyboard catalog search hands focus to the selected experiment', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox);
  await page.locator('#viewport').press('/');
  await page.locator('#entries h3').first().waitFor();
  const focus = () => page.evaluate(() => document.activeElement.id || document.activeElement.hash);
  assert.equal(await focus(), 'search');
  await page.keyboard.press('ArrowDown');
  assert.equal(await focus(), '#/gaussian');
  await page.keyboard.press('j');
  assert.equal(await focus(), '#/random-walk');
  await page.keyboard.press('k');
  assert.equal(await focus(), '#/gaussian');
  await page.keyboard.press('/');
  await page.locator('#search').fill('Brownian bridge');
  await page.keyboard.press('Enter');
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await focus(), 'viewport');
  assert.equal(await page.locator('#scene-title').textContent(), 'Brownian bridge');
  await page.keyboard.press('g');
  await nextFrame(page);
  assert.equal(await page.locator('#scrub').inputValue(), '0');
});

test('touch controls and the walk timeline fit compact screens', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', chromium, {
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  await scene(page, url, 'brownian-bridge', 'Brownian bridge');
  for (const [width, height] of [
    [320, 568],
    [360, 760],
    [375, 812],
    [430, 932],
    [600, 900],
    [640, 360],
    [768, 1024],
    [924, 744],
    [1024, 768],
    [1280, 640],
    [1366, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await nextFrame(page);
    const issues = await page.evaluate(() => {
      const rect = (id) => document.getElementById(id).getBoundingClientRect();
      const problems = [];
      if (document.documentElement.scrollWidth > innerWidth) problems.push('overflow');
      if (rect('transport').right > rect('camera').left) problems.push('camera overlap');
      if (rect('scrub').width < 40) problems.push('scrubber too small');
      if (rect('browse').right > rect('views').left) problems.push('title overlap');
      if (rect('viewport').height < 230) problems.push('plot too small');
      if ((innerHeight >= 800 || innerWidth >= 1024) && rect('sample').bottom > innerHeight)
        problems.push('scroll');
      return problems;
    });
    assert.deepEqual(issues, [], width + '×' + height + ' ' + issues);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  await nextFrame(page);
  const cdp = await page.context().newCDPSession(page);
  const finger = (type, ...touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const before = await canvasDigest(page);
  const plot = await page.locator('#viewport').boundingBox();
  const y = Math.round(plot.y + plot.height / 2);
  await finger('touchStart', { x: 180, y, id: 1 });
  await finger('touchMove', { x: 215, y: y + 35, id: 1 });
  await finger('touchEnd');
  assert.notEqual(await canvasDigest(page), before);
  await finger('touchStart', { x: 140, y, id: 1 }, { x: 230, y, id: 2 });
  await finger('touchMove', { x: 130, y, id: 1 }, { x: 255, y: y + 15, id: 2 });
  await finger('touchEnd');
  await nextFrame(page);
  assert.notEqual(await page.locator('#zoom').textContent(), '100%');
  await page.locator('#reset').tap();
  assert.equal(await canvasDigest(page), before);
  await page.locator('#play').tap();
  await page.locator('#play[aria-label=Pause]').waitFor();
  await page.locator('#scrub').tap({ position: { x: 6, y: 8 } });
  await page.locator('#play[aria-label=Play]').waitFor();
  assert.ok(+(await page.locator('#scrub').inputValue()) < 25);
});
