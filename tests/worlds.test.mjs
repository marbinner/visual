import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { events } from '../families/worlds/web/model.ts';
import { catalog } from '../families/worlds/web/music/catalog.ts';
import { parseMidi } from '../families/worlds/web/music/score.ts';
import { crystal } from '../families/worlds/web/views/crystal/graph.ts';
import { disk } from '../families/worlds/web/views/disk/graph.ts';
import { relays } from '../families/worlds/web/views/relay/graph.ts';
import { ribbon } from '../families/worlds/web/views/ribbon/graph.ts';
import { sphere } from '../families/worlds/web/views/sphere/graph.ts';
import { openSite, nextFrame, canvasDigest, scene } from './browser.mjs';

const piece = (id) => readFileSync('dist/families/worlds/web/scores/' + id + '.mid');
const header = (...tracks) =>
  Buffer.from([
    ...Buffer.from('MThd'),
    0,
    0,
    0,
    6,
    0,
    Number(tracks.length > 1),
    0,
    tracks.length,
    0,
    96,
    ...tracks.flatMap((t) => [...Buffer.from('MTrk'), 0, 0, 0, t.length + 4, ...t, 0, 255, 47, 0]),
  ]);
test('a global tempo change, running status, pedal and silent note-on use one time axis', () => {
  const bytes = header(
    [96, 255, 81, 3, 15, 66, 64],
    [0, 144, 60, 100, 96, 64, 88, 0, 176, 64, 127, 0, 128, 60, 64, 48, 144, 64, 0, 48, 176, 64, 0],
  );
  const song = parseMidi(bytes, 'duet');
  assert.deepEqual(
    song.notes.map((n) => [n.pitch, n.force, n.time, n.end]),
    [
      [60, 100, 0, 1.5],
      [64, 88, 0.5, 1.5],
    ],
  );
  const g = sphere(1);
  const settings = { drive: 1, marks: 'x' };
  const hits = events(g, settings, song, 100, false);
  assert.deepEqual([...hits], [0, 0, 60, 100, 10, 4, 64, 88]);
  assert.ok(events(g, { ...settings, drive: 2 }, song, 100, false).length > hits.length);
  for (const bad of [
    bytes.subarray(0, 20),
    header([0, 60, 127]),
    header([0, 144, 60]),
    header([0, 255, 1, 255, 255, 255, 255]),
    header([]),
  ])
    assert.throws(() => parseMidi(bad, 'bad'));
});
test('each catalog edition is a valid, locally packaged MIDI score', () => {
  assert.ok(catalog.length >= 20);
  for (const [id, title] of catalog) {
    const score = parseMidi(piece(id), title);
    assert.ok(score.notes.length > 100 && score.length > 100, title);
    let last = 0;
    for (const n of score.notes) {
      assert.ok(n.time >= last && n.end > n.time && n.end <= score.length / 20, title);
      last = n.time;
    }
  }
});
test('the sphere, disk, cube and island graphs have the intended neighborhoods', () => {
  const globe = sphere(0),
    linked = sphere(1);
  assert.equal(globe.points.length, 2562);
  assert.equal(globe.links.filter((r) => r.length === 5).length, 12);
  assert.ok(linked.links.every((r) => r.length === 6));
  for (let i = 0; i < 12; i++) {
    const opposite = linked.links[i][5];
    for (let k = 0; k < 3; k++) assert.equal(globe.points[i][k] + globe.points[opposite][k], 0);
  }
  const tiles = disk(6);
  assert.deepEqual(
    Array.from({ length: 7 }, (_, j) => tiles.points.filter((p) => p[2] === j).length),
    [1, 7, 21, 56, 147, 385, 1008],
  );
  for (const g of [tiles, globe, linked, relays(), crystal(1)])
    g.links.forEach((row, i) => {
      assert.equal(row.length, new Set(row).size);
      for (const j of row) assert.ok(g.links[j].includes(i));
    });
  assert.ok(crystal(1).links.every((r) => r.length === 6));
  assert.equal(crystal(0).links[0].length, 3);
  const band = ribbon(1, 0);
  let i = band.center;
  for (let lap = 0; lap < 2; lap++) {
    for (let t = 0; t < 112; t++) i = band.links[i][0];
    assert.equal(i, lap === 0 ? 16 : 4);
  }
});
async function settle(page) {
  await nextFrame(page);
  await page.waitForFunction(
    () => document.querySelector('.activity')?.getAttribute('aria-busy') === 'false',
  );
  return page.locator('#summary').innerText();
}
test('a local file drives all six worlds and shared links leave its content and filename behind', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'world-orbits');
  const requests = [];
  page.on('request', (req) => requests.push([req.method(), req.url()]));
  await page.evaluate(() => {
    // Model an audio device which opens several frames after the gesture.
    const now = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime').get;
    window.blocked = true;
    Object.defineProperty(AudioContext.prototype, 'currentTime', {
      get() {
        return window.blocked ? 0 : now.call(this);
      },
    });
    const start = OscillatorNode.prototype.start;
    window.tones = [];
    OscillatorNode.prototype.start = function (...args) {
      window.tones.push([this.frequency.value, args[0]]);
      return start.apply(this, args);
    };
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText(href) {
          window.saved = href;
        },
      },
    });
  });
  const input = page.locator('.world-player input[type=file]');
  await input.setInputFiles({ name: 'bad.mid', mimeType: 'audio/midi', buffer: Buffer.from('invalid') });
  await page.locator('.world-message').waitFor({ state: 'visible' });
  await input.setInputFiles({ name: 'private-song.mid', mimeType: 'audio/midi', buffer: piece(108) });
  await page.waitForFunction(() =>
    document.querySelector('#summary').textContent.includes('private-song.mid'),
  );
  const plot = page.locator('#viewport');
  await plot.press('r');
  await page.locator('.world-wait').waitFor();
  assert.equal(await page.locator('#scrub').inputValue(), '0');
  await page.evaluate(() => (window.blocked = false));
  await page.waitForFunction(
    () => window.tones.length > 0 && Number(document.querySelector('#scrub').value) > 3,
  );
  await plot.press(' ');
  await settle(page);
  const step = await page.locator('#scrub').inputValue();
  for (const [slug, title] of [
    ['crystal', 'Crystal pulse'],
    ['ribbon', 'Möbius loom'],
    ['sphere', 'Twelve gates'],
    ['disk', 'Hyperbolic echoes'],
    ['relay', 'Switchboard'],
  ]) {
    await page.getByLabel('World', { exact: true }).selectOption(slug);
    await page.waitForFunction(
      (t) =>
        document.querySelector('#scene-title').innerText === t &&
        !document.querySelector('#explorer').inert,
      title,
    );
    assert.match(await settle(page), /private-song\.mid/);
    assert.equal(await page.locator('#scrub').inputValue(), step);
  }
  await page.locator('#share').click();
  const url = await page.evaluate(() => window.saved);
  assert.match(url, /score=local/);
  assert.doesNotMatch(url, /private-song/);
  assert.ok(url.length < 600);
  for (const [method, resource] of requests) {
    assert.equal(method, 'GET');
    assert.doesNotMatch(resource, /private-song|\.mid\b/);
  }
  await page.goto(url);
  await page.reload();
  await page.getByText(/reconnect your local file/).waitFor();
  await input.setInputFiles({ name: 'private-song.mid', mimeType: 'audio/midi', buffer: piece(108) });
  await page.locator('.world-strip').waitFor();
  assert.match(await settle(page), /private-song\.mid/);
  assert.equal(await page.locator('#scrub').inputValue(), step);
});
test('classic score replay, orbit, teaching examples and phone controls', async (t) => {
  const { page, url } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 360, height: 800 }, hasTouch: true },
    'world-crystal?score=61&step=52',
  );
  await page.locator('.world-strip').waitFor();
  const plot = page.locator('#viewport');
  const initial = await settle(page);
  assert.match(initial, /Bach/);
  const before = await canvasDigest(page);
  await plot.press('g');
  await settle(page);
  await plot.press('5');
  await plot.press('2');
  await plot.press('.');
  assert.equal(await settle(page), initial);
  assert.equal(await canvasDigest(page), before);
  // Interrupt a long seek with another target and return to the reference step.
  const seek = (step) =>
    page.locator('#scrub').evaluate((el, value) => {
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, step);
  await seek(1200);
  await nextFrame(page);
  await seek(52);
  assert.equal(await settle(page), initial);
  assert.equal(await canvasDigest(page), before);
  await seek(560);
  assert.match(await settle(page), /^Step 560\./);
  await seek(52);
  assert.equal(await settle(page), initial);
  await page.getByLabel('MIDI influence').selectOption('0');
  assert.notEqual(await settle(page), initial);
  const { rows } = JSON.parse(readFileSync('dist/catalog/course-musical-worlds.json'));
  for (const row of rows) {
    await scene(page, url, row.id, row.title);
    const start = await settle(page);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), row.id);
    await plot.press('e');
    if (row.id === 'world-orbits')
      await page.waitForFunction(() => document.querySelector('#summary').textContent.includes('Bach'));
    assert.notEqual(await settle(page), start);
    await plot.press('e');
    assert.equal(await settle(page), start);
    if (await page.locator('#views').isVisible()) {
      await plot.press('v');
      await settle(page);
      await plot.press('v');
      await settle(page);
    }
    await plot.press('i');
    assert.match(await settle(page), /Site|Well/);
  }
});
