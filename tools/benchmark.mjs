// Opt-in measurements, separate from timing-insensitive correctness tests.
import { parseArgs } from 'node:util';

import { chromium, firefox } from 'playwright';

import { replay, replayCases, summarize } from './replay.mjs';
import { preview } from './serve.mjs';

const { values } = parseArgs({
  options: {
    scene: { type: 'string', default: 'gaussian' },
    browser: { type: 'string', default: 'firefox' },
    renderer: { type: 'string' },
    dpr: { type: 'string', default: '1' },
    frames: { type: 'string', default: '120' },
    warmup: { type: 'string', default: '20' },
    full: { type: 'boolean' },
    headed: { type: 'boolean' },
    json: { type: 'boolean' },
  },
});
const engine = new Map([
  ['firefox', firefox],
  ['chromium', chromium],
]).get(values.browser);
const frames = Number(values.frames),
  warmup = Number(values.warmup),
  dpr = Number(values.dpr);
if (
  !engine ||
  !Number.isSafeInteger(frames) ||
  frames < 2 ||
  !Number.isSafeInteger(warmup) ||
  warmup < 1 ||
  !Number.isFinite(dpr) ||
  dpr <= 0
) {
  throw new Error(
    'Use --browser firefox or chromium, --frames >= 2, --warmup >= 1 and a positive --dpr',
  );
}
if (values.renderer && !['canvas', 'webgl2', 'webgpu'].includes(values.renderer)) {
  throw new Error('Use --renderer canvas, webgl2 or webgpu');
}
const cases = await replayCases(values.scene);
const viewport = { width: 1440, height: 900 };
const site = process.env.VISUAL_URL ? null : await preview();
let browser;
try {
  browser = await engine.launch({
    headless: !values.headed,
    ...(engine === chromium ? { chromiumSandbox: !process.env.GITHUB_ACTIONS } : {}),
  });
  const page = await browser.newPage({ viewport, deviceScaleFactor: dpr });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const url = new URL(process.env.VISUAL_URL || site.url);
  if (values.renderer) url.searchParams.set('renderer', values.renderer);
  if (values.full) url.searchParams.set('quality', 'full');
  url.hash = '/' + values.scene;
  await page.goto(url.href);
  await page.locator('#explorer:not([inert]), #problem:not([hidden])').waitFor();
  if (await page.locator('#problem').isVisible())
    throw new Error(await page.locator('#reason').textContent());
  const measurements = [];
  for (const scenario of cases) {
    const result = await page.evaluate(replay, { scenario, frames, warmup });
    if (errors.length) throw new Error(errors.join('\n'));
    measurements.push(result);
  }
  const setup = {
    scene: values.scene,
    browser: values.browser,
    version: browser.version(),
    headed: !!values.headed,
    viewport,
    dpr,
    frames,
    warmup,
    quality: url.searchParams.get('quality') === 'full' ? 'full' : 'adaptive',
  };
  if (values.json) console.log(JSON.stringify({ setup, measurements }));
  else {
    console.log(setup);
    console.table(measurements.map(summarize));
  }
} finally {
  await browser?.close();
  site?.server.close();
}
