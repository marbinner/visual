// Discover families and scenes from folders. Never ship a registry of all
// simulations to a visitor opening a direct link.
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
import {mkdirSync, readdirSync, readFileSync, writeFileSync, rmSync, statSync} from 'node:fs';
import {join, resolve, relative} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {checkConfig,checkScene,slug,pageSize} from '../runtime/schema.js';

const root = fileURLToPath(new URL('../',import.meta.url));

function directories(path) {
  return readdirSync(path,{withFileTypes:true}).filter(e=>e.isDirectory()).map(e=>{
    if (!slug(e.name)) throw new Error('Invalid directory '+e.name);
    return e.name;
  }).sort();
}

function assets(folder,prefix='') {
  const data = new Map();
  for (const entry of readdirSync(folder,{recursive:true,withFileTypes:true})) {
    if (!entry.isFile() || entry.name.endsWith('.js')) continue;
    const file = join(entry.parentPath,entry.name);
    const path = relative(folder,file).replaceAll('\\','/');
    if (!/^[a-z0-9_/-]+\.(html|css|svg)$/.test(path)) throw new Error('Unexpected asset '+path);
    data.set(prefix+path,readFileSync(file));
  }
  return data;
}

// Keep lazy modules separate (catalog, viewer and optional GPU drivers).
// Split chunks have their own hashes. The entry URL also covers its Wasm.
async function modules(files,entry,prefix) {
  const {outputFiles} = await build({
    absWorkingDir:root,entryPoints:[entry],outdir:root,write:false,
    target:'es2022',format:'esm',bundle:true,splitting:true,minify:true,
    chunkNames:'[name]-[hash]',
  });
  for (const file of outputFiles) files.set(prefix+relative(root,file.path),Buffer.from(file.contents));
}

function bundle(out,files) {
  const hash = createHash('sha256');
  for (const key of [...files.keys()].sort()) hash.update(key).update(files.get(key));
  const rev = hash.digest('hex').slice(0,12);
  for (const [name,bytes] of files) {
    const dest = join(out,name);
    mkdirSync(join(dest,'..'),{recursive:true});
    const tags = /(['"])(\.\/[\w/-]+\.(?:js|css|svg))\1/g;
    writeFileSync(dest,name.endsWith('.html')
      ? bytes.toString().replace(tags,'$1$2?v='+rev+'$1') : bytes);
  }
  return rev;
}

function json(path,data) {
  mkdirSync(join(path,'..'),{recursive:true});
  writeFileSync(path, JSON.stringify(data)+'\n');
}

export function writeScenes(out,scenes,families,home) {
  const ids = new Set();
  const entries = [];
  for (const {id,scene} of scenes) {
    if (ids.has(id)) throw new Error('Duplicate scene '+id);
    ids.add(id);
    const family = families.get(scene?.family);
    if (!family) throw new Error(id+': unknown family '+scene?.family);
    checkScene(scene,id,family.config);
    const art = scene.preview ?? 'preview';
    if (!family.assets.has('web/'+art+'.svg')) throw new Error(id+': missing preview '+art);
    const {title,description,tags} = scene;
    const preview = './families/'+scene.family+'/web/'+art+'.svg?v='+family.rev;
    json(join(out,'scenes',id,'scene.json'),{...scene, revision:family.rev});
    entries.push({id,title,description,tags,preview,order:id===home ? -Infinity : scene.order ?? Infinity});
  }
  if (!ids.has(home)) throw new Error('Missing default scene '+home);
  entries.sort((a,b)=>a.order-b.order || a.title.localeCompare(b.title,'en') || a.id.localeCompare(b.id,'en'));
  for (const entry of entries) delete entry.order;
  const total=entries.length;
  for (let i=0;i<total;i+=pageSize) {
    json(join(out,'catalog',String(1+i/pageSize)+'.json'),{
      total,pageSize,entries:entries.slice(i,i+pageSize),
    });
  }
  // This compact index is only requested on the first search.
  json(join(out,'catalog','search.json'),entries.map(({id,title,tags})=>[id,title,tags]));
  return total;
}

export async function packageSite(out, scenesDir=join(root,'scenes')) {
  const shell = assets(join(root,'web'));
  const html = shell.get('index.html').toString();
  const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g),m=>m[1]);
  const home = html.match(/data-default-scene="([^"]+)"/)?.[1];
  await modules(shell,'runtime/main.js','runtime/');
  bundle(out,shell);
  const families = new Map();
  for (const id of directories(join(root,'families'))) {
    const path = join(root,'families',id,'web');
    const {config} = await import(pathToFileURL(join(path,'config.js')));
    checkConfig(config,ids);
    const files = assets(path,'web/');
    await modules(files,join(path,'index.js'),'web/');
    const target = process.env.CARGO_TARGET_DIR || join(root,'target');
    const wasm = join(target,'wasm32-unknown-unknown','release',id.replaceAll('-','_')+'.wasm');
    files.set('model.wasm',readFileSync(wasm));
    const rev = bundle(join(out,'families',id),files);
    families.set(id,{config,rev,assets:new Set(files.keys())});
  }
  const scenes = directories(scenesDir).map(id=>({
    id,scene:JSON.parse(readFileSync(join(scenesDir,id,'scene.json'),'utf8')),
  }));
  const total = writeScenes(out,scenes,families,home);
  return {total,home,families};
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const out = join(root,'dist');
  rmSync(out,{recursive:true,force:true});
  const {total,families} = await packageSite(out);
  const bytes = readdirSync(out,{recursive:true,withFileTypes:true})
    .filter(file=>file.isFile())
    .reduce((sum,file)=>sum+statSync(join(file.parentPath,file.name)).size,0);
  console.log('Packaged '+total+' scenes in '+families.size+' families, '+bytes+' bytes total');
}
