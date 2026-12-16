import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { slug } from '../runtime/schema.ts';

export function preset(dir, source, id, title) {
  if (!slug(source) || !slug(id) || id === 'catalog' || !title?.trim()) {
    throw new Error('Usage: npm run new-scene -- gaussian independent "Independent Gaussians"');
  }
  const scene = JSON.parse(readFileSync(join(dir, source, 'scene.json'), 'utf8'));
  scene.id = id;
  scene.title = title.trim();
  delete scene.order;
  if (existsSync(join(dir, source, 'math.json'))) scene.mathFrom = source;
  return scene;
}

export function createScene(dir, source, id, title) {
  const scene = preset(dir, source, id, title);
  const folder = join(dir, id);
  mkdirSync(folder); // An existing scene must never be overwritten.
  writeFileSync(join(folder, 'scene.json'), JSON.stringify(scene, null, 2) + '\n', { flag: 'wx' });
  return scene;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [source, id, ...title] = process.argv.slice(2);
  const scenes = fileURLToPath(new URL('../scenes/', import.meta.url));
  try {
    createScene(scenes, source, id, title.join(' '));
    console.log(
      'Edit the defaults, description and tags in scenes/' + id + '/scene.json, then run npm run build.',
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
