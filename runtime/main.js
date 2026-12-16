import {slug,checkScene} from './schema.js';

const $ = id => document.getElementById(id);
const home = document.body.dataset.defaultScene;
let active, navigation, catalog;
let returnTo = '#/'+home;

function route(hash) {
  if (!hash) return {id:home, params:new URLSearchParams()};
  const [path,query=''] = hash.split('?');
  const id=path.slice(2);
  if (!path.startsWith('#/') || !slug(id)) throw new Error('This link has an invalid experiment ID.');
  return {id,params:new URLSearchParams(query)};
}

function closeScene() {
  active?.dispose();
  active = null;
}

function show(page) {
  $('explorer').hidden = page !== 'scene';
  $('catalog').hidden = page !== 'catalog';
  $('problem').hidden = page !== 'error';
  $('return').hidden = page === 'scene';
  $('tools').hidden = true;
  $('views').hidden = true;
  $('return').href = returnTo;
  $('browse').href = page === 'catalog' ? returnTo : '#/catalog';
  $('browse').title = page === 'catalog' ? 'Back to plot' : 'Browse experiments (/)';
  if (page !== 'catalog') catalog = null;
  if (page !== 'scene') {
    closeScene();
    $('scene-title').textContent = 'Library';
    document.title = 'Experiments · Visual';
  }
  $('shortcuts').close();
  $('notice').hidden = true;
}

function fail(error) {
  show('error');
  $('reason').textContent = error.message;
}

async function open() {
  navigation?.abort();
  navigation = new AbortController();
  const {signal} = navigation;
  try {
    const {id,params} = route(location.hash);
    if (id === 'catalog') {
      if (active?.scene) returnTo = active.snapshot();
      show('catalog');
      const {browse} = await import('./catalog.js');
      if (!signal.aborted) await browse(params,signal,catalog ??= {});
      return;
    }

    const fromCatalog = !!catalog;
    active?.suspend();
    show('scene');
    $('explorer').inert = true;
    $('loading').hidden = false;
    let scene = active?.scene;
    if (scene?.id !== id) {
      const response = await fetch('./scenes/'+id+'/scene.json',{signal,cache:'no-cache'});
      if (!response.ok) throw new Error('This experiment is unavailable. Check the link or choose another.');
      scene = await response.json();
      if (scene.id !== id || !slug(scene.family) || !/^[a-f0-9]{12}$/.test(scene.revision)) {
        throw new Error('Invalid experiment description.');
      }
    }
    if (signal.aborted) return;
    const key = scene.family+'@'+scene.revision;
    if (active?.key !== key) {
      closeScene();
      const base = new URL('../families/'+scene.family+'/',import.meta.url);
      const file = path => new URL(path+'?v='+scene.revision,base);
      const [family,wasm,host] = await Promise.all([
        import(file('web/index.js')),
        WebAssembly.instantiateStreaming(fetch(file('model.wasm'),{signal})),
        import('./host.js'),
      ]);
      if (signal.aborted) return;
      checkScene(scene,id,family.config);
      active = host.createHost(key,family,wasm.instance.exports,fail);
    }
    $('tools').hidden = false;
    active.restore(scene,params,fromCatalog);
    $('scene-title').textContent = scene.title;
    document.title = scene.title+' · Visual';
  } catch (error) {
    if (!signal.aborted) fail(error);
  }
}

// Preserve the exact experiment when returning via browser history.
$('browse').addEventListener('click',event => {
  if (active?.scene && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    returnTo = active.snapshot();
    history.replaceState(null,'',returnTo);
  }
});
window.addEventListener('hashchange',open);
window.addEventListener('pagehide',() => active?.pause());
open();
