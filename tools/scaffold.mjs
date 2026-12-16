import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { slug } from '../runtime/schema.ts';
import { preset } from './new-scene.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const scenes = join(root, 'scenes'),
  families = join(root, 'families');
const read = (file) => readFileSync(file, 'utf8');
const write = (file, src) => writeFileSync(file, src, { flag: 'wx' });

function family(id, title, create) {
  const folder = join(families, id);
  const template = join(root, 'tools', 'family-template');
  create(folder);
  for (const dir of ['web', 'src']) {
    cpSync(join(template, dir), join(folder, dir), {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
  }
  write(join(folder, 'Cargo.toml'), read(join(template, 'Cargo.toml.in')).replace('FAMILY_ID', id));
  write(join(scenes, id, 'math.json'), read(join(template, 'math.json')));
  // Resolve only local dependencies and refresh the lock for the --locked build.
  execFileSync('cargo', ['check', '--offline', '--package', id], { cwd: root, stdio: 'inherit' });
  return {
    id,
    version: 1,
    title,
    family: id,
    description:
      'How does a wave become a helix? Move Turns and switch to 3D. Follow one full wave through a turn around the axis.',
    tags: ['curve'],
    defaults: {},
  };
}

function view(id, title, source, create) {
  source ??= read(join(root, 'web', 'index.html')).match(/data-default-scene="([^"]+)"/)?.[1];
  if (!slug(source)) throw new Error('Invalid source scene');
  const scene = preset(scenes, source, id, title);
  if (!slug(scene.family) || (scene.presentation !== undefined && !slug(scene.presentation))) {
    throw new Error('Invalid source presentation');
  }
  const web = join(families, scene.family, 'web');
  const views = join(web, 'views');
  const from = scene.presentation ? '../' + scene.presentation : '../..';
  const folder = join(views, id);
  if (!existsSync(join(folder, from, 'index.ts'))) throw new Error('Missing source view');
  mkdirSync(views, { recursive: true });
  create(folder);
  // Keep the source model and controls. Authors can replace the overlay
  // independently or change the imports to implement a different plot.
  write(
    join(folder, 'index.ts'),
    `import { create as base } from '${from}/index.ts';

export * from '${from}/index.ts';

export const create: typeof base = (context) => {
  const experiment = base(context);
  return {
    ...experiment,
    draw(frame) {
      experiment.draw(frame);
      // Add an overlay here, or draw a new plot using context.model.
    },
  };
};
`,
  );
  write(join(folder, 'benchmark.ts'), `export { benchmark } from '${from}/benchmark.ts';\n`);
  const css = join(folder, from, 'style.css');
  if (existsSync(css)) write(join(folder, 'style.css'), read(css));
  return { ...scene, presentation: id };
}

function scaffold() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: { from: { type: 'string' } },
  });
  const [kind, id, ...words] = positionals;
  if (
    !['family', 'view'].includes(kind) ||
    !slug(id) ||
    id === 'catalog' ||
    (kind === 'family' && values.from !== undefined)
  ) {
    throw new Error(
      'Use npm run new-family -- <id> [title] or npm run new-view -- <id> [title] [--from <scene>]',
    );
  }
  const title = words.join(' ').trim() || id[0].toUpperCase() + id.slice(1).replaceAll('-', ' ');
  const created = [];
  function create(folder) {
    mkdirSync(folder);
    created.push(folder);
  }
  const out = join(scenes, id);
  try {
    create(out);
    const scene = kind === 'family' ? family(id, title, create) : view(id, title, values.from, create);
    write(join(out, 'scene.json'), JSON.stringify(scene, null, 2) + '\n');
    console.log(
      'Created ' +
        id +
        ' in ' +
        scene.family +
        '. Edit scenes/' +
        id +
        '/scene.json and families/' +
        scene.family +
        '/web/' +
        (scene.presentation ? 'views/' + id + '/' : '') +
        'index.ts. Run npm run build and open #/' +
        id +
        '.',
    );
  } catch (error) {
    for (const folder of created) rmSync(folder, { recursive: true, force: true });
    throw error;
  }
}

try {
  scaffold();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
