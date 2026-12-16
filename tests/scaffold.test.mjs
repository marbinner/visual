import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { chromium } from 'playwright';

import { replay } from '../tools/replay.mjs';
import { preview } from '../tools/serve.mjs';
import { canvasDigest, scene } from './browser.mjs';

test('a generated Rust family, view and preset build and run without a registry', async (t) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const cwd = mkdtempSync(join(tmpdir(), 'visual-scaffold-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  const local = (file) => join(cwd, file);
  for (const path of [
    'Cargo.toml',
    'rust-toolchain.toml',
    'crates',
    'runtime',
    'rendering',
    'tools',
    'web',
    'tsconfig.json',
    'package.json',
    '.oxfmtrc.json',
  ]) {
    cpSync(join(root, path), local(path), { recursive: true });
  }
  symlinkSync(join(root, 'node_modules'), local('node_modules'), 'dir');
  mkdirSync(local('scenes'));
  mkdirSync(local('families'));
  const html = local('web/index.html');
  writeFileSync(
    html,
    readFileSync(html, 'utf8').replace(/data-default-scene="[^"]+"/, 'data-default-scene="test-curve"'),
  );
  const run = (cmd, ...args) =>
    execFileSync(cmd, args, {
      cwd,
      encoding: 'utf8',
      stdio: 'pipe',
      env: { ...process.env, CARGO_TARGET_DIR: local('target') },
    });
  const scaffold = (...args) => run(process.execPath, 'tools/scaffold.mjs', ...args);
  for (const id of ['../foo', 'catalog', '0', 'Bad', 'a/b']) {
    assert.throws(() => scaffold('family', id));
  }
  scaffold('family', 'test-curve', 'Helix');
  const lock = readFileSync(local('Cargo.lock'), 'utf8');
  assert.match(lock, /name = "test-curve"/);
  assert.throws(() => scaffold('family', 'test-curve'), /EEXIST/);
  assert.throws(() => scaffold('view', 'missing', '--from', '../foo'), /source scene/);
  assert.ok(!existsSync(local('scenes/missing')));
  scaffold('view', 'trace', 'Trace');
  assert.throws(() => scaffold('view', 'trace'), /EEXIST/);
  run(process.execPath, 'tools/new-scene.mjs', 'trace', 'wave', 'Wave');
  assert.equal(JSON.parse(readFileSync(local('scenes/wave/scene.json'))).presentation, 'trace');
  for (const id of ['trace', 'wave']) {
    const preset = JSON.parse(readFileSync(local('scenes/' + id + '/scene.json')));
    assert.equal(preset.mathFrom, 'test-curve');
    assert.ok(!existsSync(local('scenes/' + id + '/math.json')));
  }
  assert.equal(readFileSync(local('Cargo.lock'), 'utf8'), lock);
  run('cargo', 'fmt', '--all', '--check');
  run('cargo', 'test', '--locked', '--package', 'test-curve', '--offline');
  run(local('node_modules/.bin/tsc'), '--noEmit');
  run('bash', 'tools/build.sh');
  const { url, server } = await preview(0, local('dist'));
  t.after(() => server.close());
  const browser = await chromium.launch({ chromiumSandbox: !process.env.GITHUB_ACTIONS });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  const canvas = url + '?renderer=canvas';
  await scene(page, canvas, 'test-curve', 'Helix');
  assert.ok(!requests.some((path) => path.includes('/views/')));
  const equations = page.locator('.identities');
  const initial = await equations.innerText();
  assert.match(initial, /Wave/);
  assert.match(await page.locator('.scene-intro').innerText(), /Move Turns/);
  const before = await canvasDigest(page);
  await scene(page, canvas, 'wave', 'Wave');
  assert.equal(await canvasDigest(page), before);
  assert.equal(await equations.innerText(), initial);
  assert.equal(await page.locator('.lesson-bar').isVisible(), false);
  await page.locator('#viewport').press('f');
  assert.match(await page.locator('.math-sheet').innerText(), /circle/);
  await page.keyboard.press('Escape');
  assert.ok(!requests.some((path) => path.includes('/scenes/trace/')));
  assert.equal(requests.filter((path) => path.endsWith('.wasm')).length, 1);
  assert.equal(requests.filter((path) => path.endsWith('/views/trace/index.js')).length, 1);
  await page.locator('[data-view="3d"]').click();
  assert.notEqual(await canvasDigest(page), before);
  const scenario = { motion: '2D turns', field: 'turns', min: 1, max: 8, view: '2d' };
  const result = await page.evaluate(replay, { scenario, frames: 6, warmup: 3 });
  for (const field of ['draws', 'latencies', 'intervals']) {
    assert.equal(result[field].length, 6);
    assert.ok(result[field].every(Number.isFinite));
  }
});
