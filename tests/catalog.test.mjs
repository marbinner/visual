import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { chromium } from 'playwright';

import { packageSite, writeScenes } from '../tools/package.mjs';
import { preview } from '../tools/serve.mjs';

const gaussian = JSON.parse(readFileSync(new URL('../scenes/gaussian/scene.json', import.meta.url)));
const math = JSON.parse(readFileSync(new URL('../scenes/gaussian/math.json', import.meta.url)));
function* catalog(count) {
  yield { id: 'gaussian', scene: gaussian, math };
  for (let n = 2; n <= count; n++) {
    const id = 'example-' + n;
    const family = n % 2 === 0 ? 'walks' : 'probability';
    yield {
      id,
      scene: {
        id,
        version: 1,
        family,
        mathFrom: family === 'probability' ? 'gaussian' : undefined,
        title: 'Experiment ' + n,
        description: 'Catalog example ' + n,
        tags: ['example', family],
        defaults: { seed: n },
      },
    };
  }
}

async function visit(browser, url, hash, expected) {
  const page = await browser.newPage();
  page.setDefaultTimeout(10000);
  const requests = [];
  page.on('response', (response) => {
    const { pathname, search } = new URL(response.url());
    requests.push([pathname + search, Number(response.headers()['content-length'])]);
  });
  await page.goto(url + '?renderer=canvas#/' + hash);
  await page.waitForSelector(expected);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => resolve()));
  });
  return { page, requests };
}

test('production direct links have identical requests and bytes at 1, 1000 and 10000 scenes', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'visual-catalog-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const out = join(root, 'dist');
  const source = join(root, 'scenes');
  mkdirSync(join(source, 'gaussian'), { recursive: true });
  writeFileSync(join(source, 'gaussian', 'scene.json'), JSON.stringify(gaussian));
  writeFileSync(join(source, 'gaussian', 'math.json'), JSON.stringify(math));
  const { families, home } = await packageSite(out, source);
  const { url, server } = await preview(0, out);
  t.after(() => server.close());
  const browser = await chromium.launch({ chromiumSandbox: !process.env.GITHUB_ACTIONS });
  t.after(() => browser.close());

  const isReady = '#explorer:not([inert])';
  let baseline;
  for (const count of [1, 1000, 10000]) {
    if (count > 1) writeScenes(out, catalog(count), families, home);
    const direct = await visit(browser, url, 'gaussian?v=1&rho=0.32', isReady);
    assert.equal(await direct.page.locator('#rho').inputValue(), '0.32');
    assert.equal(await direct.page.locator('.identities .katex').count(), math.length);
    assert.ok(direct.requests.every(([, size]) => size > 0));
    const names = direct.requests.map(([name]) => name);
    assert.equal(names.filter((n) => n.endsWith('scene.json')).length, 1);
    assert.equal(names.filter((n) => n.includes('.wasm')).length, 1);
    assert.ok(names.every((n) => !/(catalog|walks|webgl|webgpu)/.test(n)));
    assert.ok(names.some((n) => n.includes('/families/probability/model.wasm?v=')));
    baseline ??= direct.requests.sort();
    assert.deepEqual(direct.requests.sort(), baseline);
    await direct.page.close();

    const gallery = await visit(browser, url, 'catalog', '#entries h3');
    const n = await gallery.page.locator('#entries a').count();
    assert.equal(n, Math.min(24, count));
    const files = gallery.requests.map(([name]) => name);
    assert.deepEqual(
      files.filter((n) => n.endsWith('.json')),
      ['/visual/catalog/1.json'],
    );
    assert.ok(
      files.every((n) => !n.includes('.wasm') && (!n.includes('/families/') || n.includes('.svg'))),
    );
    t.diagnostic(
      count +
        ' scenes, ' +
        baseline.length +
        ' direct requests, ' +
        baseline.reduce((sum, [, size]) => sum + size, 0) +
        ' uncompressed bytes, ' +
        n +
        ' cards',
    );
    if (count === 10000) {
      const { page } = gallery;
      await page.locator('#next-page').click();
      await page.getByText('2 / 417', { exact: true }).waitFor();
      assert.equal(await page.locator('#entries a').count(), 24);
      await page.locator('#search').fill('example walks');
      await page.getByText('5,000 experiments', { exact: true }).waitFor();
      assert.equal(await page.locator('#entries a').count(), 24);
      await page.locator('#next-page').click();
      await page.getByText('2 / 209', { exact: true }).waitFor();
      await page.locator('#search').fill('walks 10000');
      const last = page.locator('#entries a[href="#/example-10000"]');
      await page.getByText('1 experiment', { exact: true }).waitFor();
      await last.waitFor();
      assert.equal(await page.locator('#entries a').count(), 1);
      assert.equal(gallery.requests.filter(([name]) => name.endsWith('search.json')).length, 1);
      await last.click();
      await page.waitForSelector(isReady);
      assert.equal(await page.locator('#seed').textContent(), 'Seed 10000');
      assert.ok(!gallery.requests.some(([name]) => name.includes('/probability/model.wasm')));
    }
    await gallery.page.close();
  }
  const inherited = await visit(browser, url, 'example-9999', isReady);
  assert.equal(await inherited.page.locator('.identities .katex').count(), math.length);
  assert.equal(inherited.requests.filter(([name]) => name.endsWith('scene.json')).length, 1);
  await inherited.page.close();
  const final = await visit(browser, url, 'example-10000', isReady);
  assert.equal(await final.page.locator('.scene-intro').innerText(), 'Catalog example 10000');
  assert.equal(await final.page.locator('#scene-title').textContent(), 'Experiment 10000');
  assert.ok(final.requests.every(([name]) => !/(catalog|probability)/.test(name)));
  await final.page.close();
  for (const [id, expected] of [
    ['unknown', 1],
    ['../bad', 0],
    ['%2e%2e', 0],
    ['', 0],
  ]) {
    const result = await visit(browser, url, id, '#problem');
    assert.equal(result.requests.filter(([n]) => n.includes('/scenes/')).length, expected);
    assert.ok(result.requests.every(([n]) => !n.includes('/families/')));
    await result.page.close();
  }
});
