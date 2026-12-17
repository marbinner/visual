import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { config } from '../families/walks/web/config.ts';
import { cameras, snapshot } from '../runtime/camera.ts';
import { checkConfig, checkScene, stateFrom } from '../runtime/schema.ts';
import { createScene } from '../tools/new-scene.mjs';
import { packageSite, writeScenes } from '../tools/package.mjs';

const read = (file) => JSON.parse(readFileSync(file, 'utf8'));
const walk = read(new URL('../scenes/random-walk/scene.json', import.meta.url));

test('schema checks conflicting controls, types, defaults, bounds and step alignment', () => {
  checkConfig(config);
  checkScene(walk, walk.id, config);
  assert.throws(() => checkConfig(config, ['sigma']), /control sigma/);
  assert.throws(
    () => checkConfig({ ...config, display: { step: { label: 'Time', value: true } } }),
    /control step/,
  );
  assert.throws(
    () => checkConfig({ ...config, display: { sigma: { label: 'Conflict', value: true } } }),
    /control sigma/,
  );
  assert.throws(
    () => checkConfig({ ...config, timeline: { last: 10, start: -1, rate: 20 } }),
    /timeline/,
  );
  assert.throws(() => checkConfig({ ...config, views: { '4d': 'Other' } }), /view/);
  const bad = [
    { kind: 'unknown' },
    { seed: -1 },
    { seed: 2 ** 32 },
    { sigma: 1.005 },
    { drift: 5 },
    { count: '24' },
    { tips: 'true' },
    { radius: 1 },
    { step: 257 },
    { step: 4.7 },
    { view: 'other' },
    { sigam: 2 },
  ];
  for (const defaults of bad) {
    assert.throws(() => checkScene({ ...walk, defaults }, walk.id, config), /invalid default/);
  }
  assert.throws(() => checkScene(walk, 'catalog', config));
  assert.throws(() => checkScene({ ...walk, version: 2 }, walk.id, config));
  assert.throws(() => checkScene({ ...walk, preview: '../oops' }, walk.id, config));
});

test('URL state is typed, bounded and reproducible, invalid overrides keep the preset', () => {
  const parse = (query) => stateFrom(config, walk, new URLSearchParams(query));
  const original = parse('');
  assert.deepEqual(parse('seed=-1&step=NaN&count=9&radius=yes&kind=oops&view=4d'), original);
  assert.deepEqual(parse('v=99&seed=4&sigma=1.8'), original);
  const state = parse('seed=0&kind=bridge&sigma=1.8&radius=false&step=0&view=3d');
  assert.deepEqual(state, {
    ...original,
    seed: 0,
    kind: 'bridge',
    sigma: 1.8,
    radius: false,
    step: 0,
    view: '3d',
  });
  const cam = cameras('3d', new URLSearchParams('tilt=999&angle=NaN&zoom=100'))['3d'];
  assert.equal(cam.tilt, 1.45);
  assert.equal(cam.zoom, 7);
  const query = snapshot(walk, state, cam).split('?')[1];
  assert.deepEqual(parse(query), state);
  assert.deepEqual(cameras('3d', new URLSearchParams(query))['3d'], cam);
});

test('adding a preset requires just one scene file and leaves the shell and family unchanged', async (t) => {
  const tmp = mkdtempSync(join(tmpdir(), 'visual-author-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const scenes = join(tmp, 'scenes'),
    out = join(tmp, 'site');
  const copy = (scene) => {
    const dir = join(scenes, scene.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'scene.json'), JSON.stringify(scene));
  };
  copy(read(new URL('../scenes/gaussian/scene.json', import.meta.url)));
  copy(walk);
  const first = await packageSite(out, scenes);
  const shell = readFileSync(join(out, 'index.html'), 'utf8');
  const id = 'conditioned-walk';
  const preset = createScene(scenes, walk.id, id, 'Conditioned walk');
  assert.equal(preset.order, undefined);
  assert.throws(() => createScene(scenes, walk.id, id, 'Existing'), /EEXIST/);
  assert.throws(() => createScene(scenes, walk.id, '../oops', 'Bad'));
  preset.defaults = { kind: 'bridge', sigma: 1.25, seed: 34 };
  copy(preset);
  const { total, families } = await packageSite(out, scenes);
  assert.equal(total, 3);
  assert.deepEqual(families, first.families);
  assert.equal(readFileSync(join(out, 'index.html'), 'utf8'), shell);
  const items = read(join(out, 'catalog', '1.json')).entries;
  assert.equal(items.find((e) => e.id === id).title, preset.title);
  const file = read(join(out, 'scenes', id, 'scene.json'));
  assert.deepEqual(file.defaults, preset.defaults);
  assert.equal(file.revision, first.families.get('walks').rev);
  const write = (scene) => writeScenes(out, [{ id, scene }], families, id);
  const lesson = read(new URL('../scenes/random-walk/lesson.json', import.meta.url));
  // This isolated course only contains the preset whose controls we test.
  delete lesson.review;
  const exercise = (set) =>
    writeScenes(
      out,
      [{ id, scene: preset, lesson: { ...lesson, explore: { ...lesson.explore, set } } }],
      families,
      id,
    );
  assert.throws(() => exercise({ missing: 2 }), /invalid default for missing/);
  assert.throws(() => exercise({ sigma: -2 }), /invalid default for sigma/);
  assert.throws(() => exercise({ sigma: 1.25 }), /must change at least one/);
  assert.throws(() => write({ ...preset, mathFrom: 'missing' }), /missing math.json in missing/);
  assert.throws(() => write({ ...preset, mathFrom: id }), /Invalid scene/);
  assert.throws(() => write({ ...preset, mathFrom: '../other' }), /Invalid scene/);
  assert.throws(() => write({ ...preset, family: 'unknown' }), /unknown family/);
  assert.throws(() => write({ ...preset, preview: 'missing' }), /missing preview/);
  assert.throws(
    () =>
      writeScenes(
        out,
        [
          { id, scene: preset },
          { id, scene: preset },
        ],
        families,
        id,
      ),
    /Duplicate/,
  );
});

test('family formulas expand in place before preset reuse and still validate selectors', (t) => {
  const out = mkdtempSync(join(tmpdir(), 'visual-equations-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const id = 'walk-copy';
  const groups = { common: [['Conditional', 'y', ['kind', 'gaussian'], 'Use when Gaussian.']] };
  const family = {
    rev: '123456789abc',
    configs: new Map([['', config]]),
    assets: new Set(['web/preview.svg']),
    groups,
  };
  const families = new Map([[walk.family, family]]);
  const write = (name = 'common') =>
    writeScenes(
      out,
      [
        { id, scene: { ...walk, id, mathFrom: walk.id } },
        { id: walk.id, scene: walk, math: [['Start', 'x'], { include: name }, ['End', 'z']] },
      ],
      families,
      walk.id,
    );
  write();
  const math = read(join(out, 'scenes', id, 'scene.json')).math;
  assert.deepEqual(math, read(join(out, 'scenes', walk.id, 'scene.json')).math);
  assert.deepEqual(
    math.map(([label]) => label),
    ['Start', 'Conditional', 'End'],
  );
  assert.deepEqual(math[1].slice(2), groups.common[0].slice(2));
  assert.throws(() => write('absent'), /unknown formula group/);
  for (const common of [[], [{ include: 'common' }]]) {
    groups.common = common;
    assert.throws(() => write(), /invalid formula group/);
  }
  groups.common = [['Conditional', 'y', ['kind', 'missing']]];
  assert.throws(() => write(), /invalid equation selector/);
});
