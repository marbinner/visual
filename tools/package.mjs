import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// Discover families and scenes from folders. Never ship a registry of all
// simulations to a visitor opening a direct link.
import { build } from 'esbuild';

import { bindModel } from '../runtime/model.ts';
import { checkConfig, checkScene, slug, pageSize, stateFrom } from '../runtime/schema.ts';
import { courses } from './courses.mjs';
import { addMathAssets, expandMath, typeset } from './math.mjs';
import { planReplays } from './replay.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));

function directories(path) {
  return readdirSync(path, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => {
      if (!slug(e.name)) throw new Error('Invalid directory ' + e.name);
      return e.name;
    })
    .sort();
}

function assets(folder, prefix = '') {
  const data = new Map();
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith('.ts')) continue;
    const file = join(entry.parentPath, entry.name);
    const path = relative(folder, file).replaceAll('\\', '/');
    if (!/^[a-z0-9_/-]+\.(html|css|svg|mid)$/.test(path)) throw new Error('Unexpected asset ' + path);
    data.set(prefix + path, readFileSync(file));
  }
  return data;
}

// Keep lazy modules separate (catalog, viewer and optional GPU drivers).
// Split chunks have their own hashes. The entry URL also covers its Wasm.
// A shared module must never pull a particular simulation into the shell,
// and a family may only reuse another family's code via a shared library.
export function checkDependency(source, target) {
  const [layer, id] = source.split('/');
  const shared = target.startsWith('rendering/');
  const allowed =
    layer === 'families'
      ? shared ||
        target.startsWith('families/' + id + '/web/') ||
        target === 'runtime/model.ts' ||
        target === 'runtime/lab.ts' ||
        target === 'runtime/api.ts'
      : layer === 'runtime'
        ? shared || target.startsWith('runtime/')
        : layer === 'rendering' && shared;
  if (!allowed) throw new Error('Invalid browser dependency ' + source + ' -> ' + target);
}

async function modules(files, entries, base, prefix) {
  const { outputFiles, metafile } = await build({
    absWorkingDir: root,
    entryPoints: entries,
    outbase: base,
    outdir: root,
    write: false,
    metafile: true,
    target: 'es2022',
    format: 'esm',
    bundle: true,
    splitting: true,
    minify: true,
    chunkNames: '[name]-[hash]',
  });
  for (const [source, input] of Object.entries(metafile.inputs)) {
    for (const dep of input.imports) checkDependency(source, dep.path);
  }
  for (const file of outputFiles)
    files.set(prefix + relative(root, file.path).replaceAll('\\', '/'), Buffer.from(file.contents));
}

function bundle(out, files) {
  const hash = createHash('sha256');
  for (const key of [...files.keys()].sort()) hash.update(key).update(files.get(key));
  const rev = hash.digest('hex').slice(0, 12);
  for (const [name, bytes] of files) {
    const dest = join(out, name);
    mkdirSync(join(dest, '..'), { recursive: true });
    const tags = /(['"])(\.\/[\w/-]+\.(?:js|css|svg))\1/g;
    writeFileSync(
      dest,
      name.endsWith('.html') ? bytes.toString().replace(tags, '$1$2?v=' + rev + '$1') : bytes,
    );
  }
  return rev;
}

function json(path, data) {
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, JSON.stringify(data) + '\n');
}

export function writeScenes(out, scenes, families, home) {
  const ids = new Set();
  const entries = [];
  const records = Array.from(scenes);
  const { outlines, links } = courses(records);
  // Resolve shared equations at build time. Only a local math.json can
  // supply another scene, so this stays one lookup even for long preset chains.
  const formulas = new Map(
    records.map(({ id, scene, math }) => [
      id,
      expandMath(id, math, families.get(scene?.family)?.groups),
    ]),
  );
  const fragments = new Map();
  const galleries = new Map();
  const previews = new Map();
  for (const { id, scene, lesson } of records) {
    if (ids.has(id)) throw new Error('Duplicate scene ' + id);
    ids.add(id);
    const family = families.get(scene?.family);
    if (!family) throw new Error(id + ': unknown family ' + scene?.family);
    const config = family.configs.get(scene.presentation ?? '');
    if (!config) throw new Error(id + ': unknown presentation ' + scene.presentation);
    checkScene(scene, id, config);
    const local = formulas.get(id);
    const expressions = local === undefined ? formulas.get(scene.mathFrom) : local;
    if (scene.mathFrom && expressions === undefined)
      throw new Error(id + ': missing math.json in ' + scene.mathFrom);
    if (lesson?.explore) {
      const defaults = stateFrom(config, scene);
      const set = lesson.explore.set;
      checkScene({ ...scene, defaults: { ...defaults, ...set } }, id, config);
      if (Object.keys(set).every((k) => set[k] === defaults[k]))
        throw new Error(id + ': example must change at least one setting');
    }
    const art = scene.preview ?? 'preview';
    if (!family.assets.has('web/' + art + '.svg')) throw new Error(id + ': missing preview ' + art);
    const { title, description, tags } = scene;
    const preview = './families/' + scene.family + '/web/' + art + '.svg?v=' + family.rev;
    if (lesson?.gallery !== undefined) {
      if (typeof lesson.gallery !== 'string' || !lesson.gallery.trim() || galleries.has(lesson.course))
        throw new Error(id + ': provide one gallery introduction per course');
      galleries.set(lesson.course, lesson.gallery);
    }
    if (lesson) previews.set(id, preview);
    json(join(out, 'scenes', id, 'scene.json'), {
      ...scene,
      revision: family.rev,
      stylesheet:
        family.assets.has(
          scene.presentation ? 'web/views/' + scene.presentation + '/style.css' : 'web/style.css',
        ) || (scene.presentation && family.assets.has('web/style.css') ? 'family' : undefined),
      lesson: lesson ? { ...lesson, ...links.get(id) } : undefined,
      math: typeset(id, expressions, config, fragments),
    });
    entries.push({
      id,
      title,
      description,
      tags,
      preview,
      order: id === home ? -Infinity : (scene.order ?? Infinity),
    });
  }
  for (const course of outlines) {
    if (galleries.has(course.id)) {
      course.gallery = galleries.get(course.id);
      for (const row of course.rows) row.preview = previews.get(row.id);
    }
    json(join(out, 'catalog', 'course-' + course.id + '.json'), course);
  }
  if (!ids.has(home)) throw new Error('Missing default scene ' + home);
  entries.sort(
    (a, b) =>
      a.order - b.order || a.title.localeCompare(b.title, 'en') || a.id.localeCompare(b.id, 'en'),
  );
  for (const entry of entries) delete entry.order;
  const total = entries.length;
  for (let i = 0; i < total; i += pageSize) {
    json(join(out, 'catalog', String(1 + i / pageSize) + '.json'), {
      total,
      courses: outlines.map(({ id, title, rows }) => ({ id, title, size: rows.length })),
      pageSize,
      entries: entries.slice(i, i + pageSize),
    });
  }
  // Search by an opening question without adding the course to the shell.
  const goals = new Map(outlines.flatMap((course) => course.rows.map((row) => [row.id, row.goal])));
  json(
    join(out, 'catalog', 'search.json'),
    entries.map(({ id, title, tags }) =>
      goals.has(id) ? [id, title, tags, goals.get(id)] : [id, title, tags],
    ),
  );
  return total;
}

export async function packageSite(out, scenesDir = join(root, 'scenes')) {
  const shell = assets(join(root, 'web'));
  addMathAssets(shell);
  const html = shell.get('index.html').toString();
  const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g), (m) => m[1]);
  const home = html.match(/data-default-scene="([^"]+)"/)?.[1];
  await modules(shell, ['runtime/main.ts'], 'runtime', 'runtime/');
  bundle(out, shell);
  const families = new Map();
  for (const id of directories(join(root, 'families'))) {
    const path = join(root, 'families', id, 'web');
    const viewRoot = join(path, 'views');
    const views = existsSync(viewRoot) ? directories(viewRoot) : [];
    const entries = ['', ...views].map((name) => join(name ? join(viewRoot, name) : path, 'index.ts'));
    const worker = join(path, 'worker.ts');
    if (existsSync(worker)) entries.push(worker);
    const files = assets(path, 'web/');
    await modules(files, entries, path, 'web/');
    const target = process.env.CARGO_TARGET_DIR || join(root, 'target');
    const wasm = join(target, 'wasm32-unknown-unknown', 'release', id.replaceAll('-', '_') + '.wasm');
    const bytes = readFileSync(wasm);
    const { instance } = await WebAssembly.instantiate(bytes);
    const configs = new Map();
    for (const [i, name] of ['', ...views].entries()) {
      const { config, contract, create } = await import(pathToFileURL(entries[i]));
      if (typeof create !== 'function') throw new Error(entries[i] + ': missing create()');
      checkConfig(config, ids);
      const { benchmark } = await import(pathToFileURL(join(dirname(entries[i]), 'benchmark.ts')));
      planReplays(config, benchmark);
      bindModel(contract, instance.exports);
      configs.set(name, config);
    }
    files.set('model.wasm', bytes);
    const rev = bundle(join(out, 'families', id), files);
    const pathToGroups = join(root, 'families', id, 'math-groups.json');
    const groups = existsSync(pathToGroups) ? JSON.parse(readFileSync(pathToGroups, 'utf8')) : undefined;
    families.set(id, { configs, rev, assets: new Set(files.keys()), groups });
  }
  const scenes = directories(scenesDir).map((id) => ({
    id,
    scene: JSON.parse(readFileSync(join(scenesDir, id, 'scene.json'), 'utf8')),
    math: existsSync(join(scenesDir, id, 'math.json'))
      ? JSON.parse(readFileSync(join(scenesDir, id, 'math.json'), 'utf8'))
      : undefined,
    lesson: existsSync(join(scenesDir, id, 'lesson.json'))
      ? JSON.parse(readFileSync(join(scenesDir, id, 'lesson.json'), 'utf8'))
      : undefined,
  }));
  const total = writeScenes(out, scenes, families, home);
  return { total, home, families };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = join(root, 'dist');
  rmSync(out, { recursive: true, force: true });
  const { total, families } = await packageSite(out);
  const bytes = readdirSync(out, { recursive: true, withFileTypes: true })
    .filter((file) => file.isFile())
    .reduce((sum, file) => sum + statSync(join(file.parentPath, file.name)).size, 0);
  console.log(
    'Packaged ' + total + ' scenes in ' + families.size + ' families, ' + bytes + ' bytes total',
  );
}
