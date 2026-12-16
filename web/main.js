import {frame, drawGrid, drawInk, contours} from './plot.js';
import {software} from './software.js';

const $ = id => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const defaults = {view: '2d', points: true, contours: true};
const view = $('viewport');
let plot = $('plot');
const ink = $('ink');
let width = 0, height = 0;
let moving = false, settle, statsDirty = false, meter;
let slowFrames = 0;
const initialCameras = () => ({
  '2d': {angle: 0, tilt: 0, dx: 0, dy: 0, zoom: 1},
  '3d': {angle: -0.48, tilt: 0.47, dx: 0, dy: 0, zoom: 1},
});
let cameras = initialCameras();
let model, state, pending, sampleKey, renderer;
const camera = () => cameras[state.view];
const sliders = ['rho','sx','sy'];
const cells = document.querySelectorAll('.matrix span');
const viewButtons = document.querySelectorAll('[data-view]');
const coarsePointer = matchMedia('(pointer: coarse)');

function fromLink() {
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const next = {...defaults};
  if (!params.has('v') || params.get('v') === '1') {
    for (const id of sliders) {
      if (!params.has(id)) continue;
      const input = $(id);
      input.value = params.get(id);
      next[id] = input.valueAsNumber;
    }
    if (params.get('view') === '3d') next.view = '3d';
    const count = params.get('count');
    if ([...$('count').options].some(o => o.value === count)) next.count = Number(count);
    if (/^\d{1,10}$/.test(params.get('seed')) && Number(params.get('seed')) <= 0xffffffff) {
      next.seed = Number(params.get('seed'));
    }
    for (const id of ['points','contours']) next[id] = params.get(id) !== 'false';
    const cam = cameras[next.view];
    const read = (key, min, max, fallback) => {
      const value = Number(params.get(key));
      return params.get(key) && Number.isFinite(value) ? clamp(value,min,max) : fallback;
    };
    cam.zoom = read('zoom',0.25,7,1);
    if (next.view === '3d') {
      cam.angle = read('angle',-2*Math.PI,2*Math.PI,cam.angle);
      cam.tilt = read('tilt',0.12,1.45,cam.tilt);
    } else {
      cam.dx = read('dx',-1,1,0);
      cam.dy = read('dy',-1,1,0);
    }
  }
  return next;
}

function shareLink() {
  const link = new URL(location.href);
  link.searchParams.delete('renderer');
  const params = new URLSearchParams({v: 1, ...state});
  const cam = camera();
  const initial = initialCameras()[state.view];
  for (const key of Object.keys(initial)) {
    if (cam[key] !== initial[key]) params.set(key, String(Number(cam[key].toFixed(6))));
  }
  link.hash = '/gaussian?' + params;
  return link.href;
}

function restore() {
  cameras = initialCameras();
  state = fromLink();
  refresh();
}

function showSlider(id) {
  const input = $(id);
  $('out-'+id).value = state[id].toFixed(2);
  input.style.setProperty('--fill', (state[id] - input.min) / (input.max - input.min) * 100 + '%');
}

function showStats() {
  const {sx, sy, rho, count, view} = state;
  const cov = sx * sy * rho;
  const values = [sx*sx, cov, cov, sy*sy];
  cells.forEach((el,i) => {
    const text = values[i].toFixed(2);
    if (el.textContent !== text) el.textContent = text;
  });
  $('summary').textContent = `Centered bivariate Gaussian with correlation ${rho} and standard deviations ${sx} and ${sy}. ${state.points ? count : 0} samples shown.`;
  if (view === '3d') {
    const peak = 1 / (2 * Math.PI * sx * sy * Math.sqrt(1-rho*rho));
    $('height-note').textContent = `Height relative to peak density (${peak.toFixed(3)})`;
  }
  statsDirty = false;
}

function refresh() {
  for (const id of sliders) {
    $(id).value = state[id];
    showSlider(id);
  }
  const {seed, count, view} = state;
  for (const id of ['points','contours']) $(id).checked = state[id];
  $('legend').hidden = !state.contours;
  $('count').value = count;
  $('seed').textContent = 'Seed ' + seed;
  $('height-note').hidden = view !== '3d';
  for (const el of viewButtons) {
    el.setAttribute('aria-pressed', el.dataset.view === view);
  }
  $('hint').textContent = 'Drag to ' + (view === '3d' ? 'orbit' : 'pan') + (coarsePointer.matches ? ' · Pinch to zoom' : ' · Scroll to zoom');
  showStats();
  requestDraw();
}

function requestMotion() {
  moving = true;
  requestDraw();
}

function requestDraw() {
  if (!pending && renderer) pending = requestAnimationFrame(draw);
}

// Measure only actual updates. Enabling this indicator never starts a render loop.
function measureRate(time) {
  if (!meter.last || time-meter.last > 150) {
    meter.start = time;
    meter.frames = 0;
  } else {
    meter.frames++;
    const elapsed = time-meter.start;
    if (elapsed >= 300) {
      const rate = Math.round(meter.frames*1000/elapsed);
      $('backend').textContent = renderer.name + ' · ' + rate + ' fps';
      meter.frames = 0;
      meter.start = time;
    }
  }
  meter.last = time;
}

function draw(time) {
  pending = null;
  const w=width, h=height;
  if (!w || !h) return;
  if (meter && moving) measureRate(time);
  if (statsDirty) showStats();
  const density = Math.sqrt(10000/state.count);
  const radius = clamp((w < 550 ? 1.3 : 1.8)*Math.sqrt(density), 0.85, 2.7);
  // Bound pixel work during motion on large/high-DPI displays. Keep every
  // sample and render one sharp frame after the last input, then go idle.
  const full = Math.min(devicePixelRatio, 2, 4096/w, 4096/h);
  const reduced = slowFrames >= 4;
  const motion = moving;
  moving = false;
  let dpr = full;
  if (motion) {
    const pixels = renderer.gpu ? 2_000_000 : reduced ? 410_000 : 1_000_000;
    dpr = Math.min(dpr, Math.sqrt(pixels/(w*h)));
    // Dense clouds on slower devices can use the single-pixel dot path.
    if (reduced && state.points && state.count >= 50_000) dpr = Math.min(dpr,0.84/radius);
  }
  clearTimeout(settle);
  if (dpr < full) settle = setTimeout(requestDraw, 135);
  const bw = Math.max(1,Math.round(w*dpr)), bh = Math.max(1,Math.round(h*dpr));
  if (plot.width !== bw) plot.width = bw;
  if (plot.height !== bh) plot.height = bh;
  if (!ink.hidden) {
    if (ink.width !== bw) ink.width = bw;
    if (ink.height !== bh) ink.height = bh;
  }
  const f = frame(w,h,dpr,state,camera());
  const percent = Math.round(camera().zoom*100) + '%';
  if ($('zoom').textContent !== percent) $('zoom').textContent = percent;
  const key = state.seed + '-' + state.count;
  if (state.points && key !== sampleKey) {
    const at = model.sample(state.count, state.seed);
    if (!at) throw new Error('Sample size exceeds the model limit');
    renderer.upload?.(new Float32Array(model.memory.buffer, at, state.count*3));
    sampleKey = key;
  }
  const alpha = state.points ? (f.surface ? 0.23 : 0.67) * Math.min(1, density) : 0;
  const start = renderer.gpu ? 0 : performance.now();
  renderer.draw(f,radius,alpha);
  const ctx = renderer.overlay;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  if (!ink.hidden) ctx.clearRect(0,0,w,h);
  drawGrid(ctx,f);
  drawInk(ctx,f,state,model);
  // Allow a few milliseconds for input and compositing at 60 Hz. Ignore
  // isolated slow frames and keep the reduced scale stable across a drag.
  if (!renderer.gpu) {
    const duration = performance.now()-start;
    if (motion && !reduced) slowFrames = duration > 13 ? slowFrames+1 : Math.max(0,slowFrames-1);
    if (!motion && duration < 9) slowFrames = 0;
  }
  if (!$('loading').hidden) $('loading').hidden = true;
}

function activate(next) {
  renderer = next;
  slowFrames = 0;
  ink.hidden = !next.gpu;
  sampleKey = null;
  $('renderer').disabled = false;
  $('backend').textContent = next.name + (meter ? ' · Drag for fps' : ' · Rust/Wasm');
  requestDraw();
}

function move(dx,dy) {
  if (!width || !height) return;
  const cam = camera();
  if (state.view === '3d') {
    cam.angle = (cam.angle + dx*0.008) % (Math.PI*2);
    cam.tilt = clamp(cam.tilt + dy*0.007, 0.12, 1.45);
  } else {
    cam.dx = clamp(cam.dx + dx/width,-1,1);
    cam.dy = clamp(cam.dy + dy/height,-1,1);
  }
  requestMotion();
}
function zoom(factor) {
  const cam = camera();
  cam.zoom = clamp(cam.zoom * factor,0.25,7);
  requestMotion();
}
function fit() {
  const cam = initialCameras()[state.view];
  cam.zoom = Math.min(1.35 / state.sx, 0.95 / state.sy);
  if (state.view === '3d') cam.zoom = Math.min(1, cam.zoom);
  cameras[state.view] = cam;
  requestDraw();
}
function resample() {
  state.seed = crypto.getRandomValues(new Uint32Array(1))[0];
  state.points = true;
  refresh();
}

function wireInputs() {
  for (const id of sliders) $(id).oninput = () => {
    state[id] = $(id).valueAsNumber;
    showSlider(id);
    statsDirty = true;
    requestMotion();
  };
  for (const id of ['points','contours']) $(id).onchange = () => {
    state[id] = $(id).checked;
    refresh();
  };
  $('count').onchange = () => {
    state.count = Number($('count').value);
    state.points = true;
    refresh();
  };
  $('reset').onclick = () => { cameras = initialCameras(); state = {...defaults}; refresh(); };
  $('sample').onclick = resample;
  $('renderer').onclick = () => {
    meter = meter ? null : {};
    $('renderer').setAttribute('aria-pressed',!!meter);
    $('renderer').title = meter ? 'Recent plot updates per second while dragging. Click to hide.' : 'Show the frame rate while dragging';
    $('backend').textContent = renderer.name + (meter ? ' · Drag for fps' : ' · Rust/Wasm');
  };
  $('panel').onclick = () => {
    const settings = $('settings');
    settings.hidden = !settings.hidden;
    $('panel').setAttribute('aria-expanded', !settings.hidden);
  };
  $('help').onclick = () => $('shortcuts').showModal();
  let timer;
  $('share').onclick = async () => {
    const link = shareLink();
    try {
      await navigator.clipboard.writeText(link);
      $('notice').textContent = 'Experiment link copied';
      $('notice').hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => $('notice').hidden = true, 2200);
    } catch {
      prompt('Copy this experiment link', link);
    }
  };
  $('plus').onclick = () => zoom(1.2);
  $('minus').onclick = () => zoom(1/1.2);
  $('fit').onclick = fit;
  viewButtons.forEach(el => {
    el.onclick = () => { state.view = el.dataset.view; refresh(); };
  });
  const actions = {
    h: () => move(24,0), j: () => move(0,-24), k: () => move(0,24), l: () => move(-24,0),
    '+': $('plus').onclick, '=': $('plus').onclick, '-': $('minus').onclick,
    '0': fit, p: $('panel').onclick, '?': $('help').onclick, R: resample,
    v: () => { state.view = state.view === '2d' ? '3d' : '2d'; refresh(); },
  };
  view.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if (!Object.hasOwn(actions, event.key)) return;
    event.preventDefault();
    if (!event.repeat || 'hjkl+=-'.includes(event.key)) actions[event.key]();
  };
  view.addEventListener('wheel', e => {
    e.preventDefault();
    // Read the unit first. Three lines or one page equals one zoom button
    // step. Pixel-based trackpads retain their continuous sensitivity.
    const mode = e.deltaMode;
    if (!e.deltaY) return;
    const unit = mode === WheelEvent.DOM_DELTA_LINE ? Math.log(1.2)/3
      : mode === WheelEvent.DOM_DELTA_PAGE ? Math.log(1.2) : 0.0025;
    zoom(Math.exp(clamp(-e.deltaY*unit,-0.25,0.25)));
  }, {passive:false});
  const pointers = new Map();
  const distance = () => {
    const [a,b] = pointers.values();
    return Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  };
  view.onpointerdown = e => {
    if (e.button !== 0) return;
    view.focus({preventScroll:true});
    view.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId,e);
  };
  view.onpointermove = e => {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    const before = pointers.size === 2 ? distance() : 0;
    pointers.set(e.pointerId,e);
    if (before) zoom(distance()/before);
    else if (pointers.size === 1) move(e.clientX-last.clientX, e.clientY-last.clientY);
  };
  view.onlostpointercapture = e => pointers.delete(e.pointerId);
  window.onhashchange = restore;
  new ResizeObserver(([entry]) => {
    width = entry.contentRect.width;
    height = entry.contentRect.height;
    requestDraw();
  }).observe(view);
}

async function selectRenderer() {
  // Try the native browser GPU API first. A missing adapter, failed shader,
  // software-only GL implementation or lost device must leave a usable plot.
  const preference = new URLSearchParams(location.search).get('renderer');
  const choices = ['webgpu','webgl2','canvas'];
  const first = Math.max(0, choices.indexOf(preference));
  async function attempt(index) {
    const name = choices[index];
    const canvas = plot.cloneNode();
    let next, failed = false;
    function lost() {
      if (failed) return;
      failed = true;
      if (plot === canvas) attempt(index + 1);
    }
    try {
      if (name === 'webgpu' && navigator.gpu) {
        const {webgpu} = await import('./webgpu.js');
        next = await webgpu(canvas, lost, preference === name);
      } else if (name === 'webgl2') {
        const {webgl} = await import('./webgl.js');
        next = webgl(canvas, lost, preference === name);
      } else if (name === 'canvas') {
        next = software(canvas,model);
      }
    } catch (err) {
      if (name === 'canvas') throw err;
      console.warn(name + ' initialization failed',err);
    }
    if (!next || failed) return attempt(index+1);
    if (next.gpu) next.overlay = ink.getContext('2d');
    plot.replaceWith(canvas);
    plot = canvas;
    activate(next);
  }
  await attempt(first);
}

async function start() {
  const [manifest,{instance}] = await Promise.all([
    fetch('./scenes/gaussian/scene.json').then(r => r.json()),
    WebAssembly.instantiateStreaming(fetch('./families/probability/model.wasm')),
  ]);
  Object.assign(defaults,manifest.defaults);
  model = instance.exports;
  document.querySelectorAll('#legend i').forEach((el,i) => el.style.setProperty('--color',contours[i].color));
  restore();
  wireInputs();
  await selectRenderer();
}

start().catch(error => {
  console.error(error);
  $('loading').textContent = 'The interactive model could not load. Reload the page to try again.';
});
