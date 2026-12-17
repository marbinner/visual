import type { Family, Manifest } from './api.ts';
import type { Session } from './catalog.ts';
import { $, required } from './dom.ts';
import type { createHost } from './host.ts';
import { bindModel } from './model.ts';
import { slug, checkScene } from './schema.ts';

const home = required(document.body.dataset.defaultScene, 'Missing home scene');
let active: ReturnType<typeof createHost> | null,
  navigation: AbortController | undefined,
  catalog: Session | null;
let model: WebAssembly.WebAssemblyInstantiatedSource | undefined;
let style: HTMLLinkElement | undefined;
let returnTo = '#/' + home;

function route(hash: string) {
  if (!hash) return { id: home, params: new URLSearchParams() };
  const [path, query = ''] = hash.split('?');
  const id = path.slice(2);
  if (!path.startsWith('#/') || !slug(id)) throw new Error('This link has an invalid experiment ID.');
  return { id, params: new URLSearchParams(query) };
}

// Load a view's optional stylesheet alongside its JS and Wasm. Starting
// the first draw before layout is ready would move the controls on screen.
function loadStyle(url: URL, signal: AbortSignal) {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = url.href;
  style = link;
  return new Promise<void>((resolve, reject) => {
    const abort = () => {
      link.remove();
      reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
    link.onload = () => {
      signal.removeEventListener('abort', abort);
      resolve();
    };
    link.onerror = () => reject(new Error('Could not load the experiment stylesheet.'));
    document.head.append(link);
  });
}

function closeScene() {
  style?.remove();
  style = undefined;
  active?.dispose();
  active = null;
  model = undefined;
}

function show(page: 'scene' | 'catalog' | 'error') {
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

function fail(error: unknown) {
  show('error');
  $('reason').textContent =
    error instanceof Error ? error.message : 'Unexpected error loading experiment';
}

async function open() {
  navigation?.abort();
  navigation = new AbortController();
  const { signal } = navigation;
  try {
    const { id, params } = route(location.hash);
    // A scrolled outline or lesson must not conceal the next opening question.
    if (id !== active?.scene?.id) window.scrollTo(0, 0);
    if (id === 'catalog') {
      if (active?.scene) returnTo = active.snapshot();
      show('catalog');
      const { browse } = await import('./catalog.ts');
      if (!signal.aborted) await browse(params, signal, (catalog ??= {}));
      return;
    }

    const focus =
      !!catalog ||
      document.activeElement === $('viewport') ||
      $('study').contains(document.activeElement);
    active?.suspend();
    show('scene');
    $('explorer').inert = true;
    $('loading').hidden = false;
    let scene: Manifest | undefined = active?.scene;
    if (scene?.id !== id) {
      const response = await fetch('./scenes/' + id + '/scene.json', { signal, cache: 'no-cache' });
      if (!response.ok)
        throw new Error('This experiment is unavailable. Check the link or choose another.');
      scene = (await response.json()) as Manifest;
      if (
        scene.id !== id ||
        !slug(scene.family) ||
        (scene.presentation !== undefined && !slug(scene.presentation)) ||
        !/^[a-f0-9]{12}$/.test(scene.revision)
      ) {
        throw new Error('Invalid experiment description.');
      }
    }
    if (signal.aborted) return;
    const key = scene.family + '@' + scene.revision;
    if (active?.key !== key || scene.presentation !== active.scene.presentation) {
      const cached = active?.key === key ? model : undefined;
      closeScene();
      const base = new URL('../families/' + scene.family + '/', import.meta.url);
      const entry = scene.presentation
        ? 'web/views/' + scene.presentation + '/index.js'
        : 'web/index.js';
      const file = (path: string) => new URL(path + '?v=' + scene.revision, base);
      const [family, wasm, host] = await Promise.all([
        import(file(entry).href) as Promise<Family>,
        cached ?? WebAssembly.instantiateStreaming(fetch(file('model.wasm'), { signal })),
        import('./host.ts'),
        scene.stylesheet
          ? loadStyle(
              file(
                scene.stylesheet === 'family' ? 'web/style.css' : entry.replace('index.js', 'style.css'),
              ),
              signal,
            )
          : undefined,
      ]);
      if (signal.aborted) return;
      checkScene(scene, id, family.config);
      model = wasm;
      active = host.createHost(
        key,
        family,
        bindModel(family.contract, wasm.instance.exports),
        fail,
        () => {
          if (typeof Worker === 'undefined') return;
          let background: Worker | undefined;
          try {
            background = new Worker(file('web/worker.js'), { type: 'module' });
            // Share compiled code. Every worker owns a separate instance and memory.
            background.postMessage(wasm.module);
            return background;
          } catch {
            background?.terminate();
            return;
          }
        },
      );
    }
    $('tools').hidden = false;
    active.restore(scene, params, focus);
    $('scene-title').textContent = scene.title;
    document.title = scene.title + ' · Visual';
  } catch (error) {
    if (!signal.aborted) fail(error);
  }
}

// Preserve the exact experiment when returning via browser history.
document.addEventListener('click', (event) => {
  if (!(event.target instanceof Element && event.target.closest('#browse, #study a'))) return;
  if (active?.scene && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    returnTo = active.snapshot();
    history.replaceState(null, '', returnTo);
  }
});
window.addEventListener('hashchange', open);
window.addEventListener('pagehide', () => active?.pause());
open();
