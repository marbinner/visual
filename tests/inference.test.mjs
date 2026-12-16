import assert from 'node:assert/strict';
import test from 'node:test';

import { firefox } from 'playwright';

import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

test('fit and studentization distinguish bias, normal quantiles and finite-sample coverage', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'mle?n=48');
  const summary = page.locator('#summary');
  const [mle, unbiased] = (await page.locator('.metrics dd').allTextContents()).slice(2).map(Number);
  assert.ok(Math.abs((mle * 48) / 47 - unbiased) < 0.0011);
  const image = await canvasDigest(page);
  await page.locator('#diagnostic').selectOption('qq');
  assert.notEqual(await canvasDigest(page), image);
  const avg = await summary.textContent();
  await page.locator('#outlier').check();
  await nextFrame(page);
  assert.notEqual(await summary.textContent(), avg);
  await scene(page, url, 'sampling-laws?n=5&statistic=t', 'Sampling distributions');
  assert.match(await page.locator('.calculation').innerText(), /ν = 4/);
  await page.locator('#statistic').selectOption('variance');
  assert.match(await page.locator('.identities').innerText(), /Scaled variance/);
  await scene(page, url, 'coverage?n=5&confidence=95', 'Confidence interval coverage');
  assert.match(await summary.textContent(), /Nominal 95%.*Exact 95%/);
  assert.match(await page.locator('.calculation').innerText(), /Critical value 2.776/);
  await page.locator('#method').selectOption('plugin');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Exact 87.84%/);
  await page.locator('#method').selectOption('known');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Exact 95%/);
});

test('the Bayesian posterior starts at the prior and conditions only on information available at this step', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'bayes?step=0&noise=1&spread=1');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Prior weight 1.*Posterior mean -1.3.*Posterior SD 1/);
  await page.locator('#viewport').press('.');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Prior weight 0.5.*Posterior SD 0.707/);
  await scene(page, url, 'bayes-line?n=0&x=0&y=2&noise=1&prior=1&test=0', 'Bayesian linear regression');
  assert.match(
    await summary.textContent(),
    /Intercept 1.*Slope 0.*Latent SD 0.707.*New response SD 1.225/,
  );
  await page.locator('#y').fill('-1');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Intercept -0.5.*Latent SD 0.707/);
  await page.locator('#x').fill('1');
  await nextFrame(page);
  assert.match(await summary.textContent(), /Latent SD 0.816/);
});
