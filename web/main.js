import {frame, drawGrid, drawInk, contours} from './plot.js';
import {gpuPoints, cpuPoints} from './points.js';

const $ = id => document.getElementById(id);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const defaults = {view: '2d', points: true, contours: true};
const view = $('viewport');
const grid = $('grid').getContext('2d');
const ink = $('ink').getContext('2d');
const initialCameras = () => ({
  '2d': {angle: 0, tilt: 0, dx: 0, dy: 0, zoom: 1},
  '3d': {angle: -0.48, tilt: 0.47, dx: 0, dy: 0, zoom: 1},
});
let cameras = initialCameras();
let model, state, pending, sampleKey, points;
const camera = () => cameras[state.view];
const sliders = ['rho','sx','sy'];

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

function refresh() {
  for (const id of sliders) {
    const input = $(id);
    input.value = state[id];
    $('out-'+id).value = state[id].toFixed(2);
    input.style.setProperty('--fill', (state[id] - input.min) / (input.max - input.min) * 100 + '%');
  }
  const {sx, sy, rho, seed, count, view} = state;
  const cov = sx * sy * rho;
  const cells = [sx*sx, cov, cov, sy*sy];
  document.querySelectorAll('.matrix span').forEach((el,i) => el.textContent = cells[i].toFixed(2));
  for (const id of ['points','contours']) $(id).checked = state[id];
  $('legend').hidden = !state.contours;
  $('count').value = count;
  $('seed').textContent = 'Seed ' + seed;
  $('summary').textContent = `Centered bivariate Gaussian with correlation ${rho} and standard deviations ${sx} and ${sy}. ${state.points ? count : 0} samples shown.`;
  $('height-note').hidden = view !== '3d';
  const peak = 1 / (2 * Math.PI * sx * sy * Math.sqrt(1-rho*rho));
  $('height-note').textContent = `Height relative to peak density (${peak.toFixed(3)})`;
  for (const el of document.querySelectorAll('[data-view]')) {
    el.setAttribute('aria-pressed', el.dataset.view === view);
  }
  const touch = matchMedia('(pointer: coarse)').matches;
  $('hint').textContent = 'Drag to ' + (view === '3d' ? 'orbit' : 'pan') + (touch ? ' · Pinch to zoom' : ' · Scroll to zoom');
  requestDraw();
}

function requestDraw() {
  if (!pending && points) pending = requestAnimationFrame(draw);
}

function draw() {
  pending = null;
  const {width: w, height: h} = view.getBoundingClientRect();
  if (!w || !h) return;
  const dpr = Math.min(devicePixelRatio, 2, 4096/w, 4096/h);
  for (const canvas of view.querySelectorAll('canvas')) {
    if (canvas.width !== Math.round(w*dpr)) canvas.width = Math.round(w*dpr);
    if (canvas.height !== Math.round(h*dpr)) canvas.height = Math.round(h*dpr);
  }
  const f = frame(w,h,dpr,state,camera());
  grid.setTransform(dpr,0,0,dpr,0,0);
  ink.setTransform(dpr,0,0,dpr,0,0);
  drawGrid(grid,f,state);
  $('plot').hidden = !state.points;
  if (state.points) {
    const key = state.seed + '-' + state.count;
    if (key !== sampleKey) {
      const at = model.sample(state.count, state.seed);
      if (!at) throw new Error('Sample size exceeds the model limit');
      points.upload(new Float32Array(model.memory.buffer, at, state.count*2));
      sampleKey = key;
    }
    const density = Math.sqrt(10000/state.count);
    const radius = clamp((w < 550 ? 1.3 : 1.8)*Math.sqrt(density), 0.85, 2.7);
    points.draw(f, state, radius, (f.surface ? 0.23 : 0.67) * Math.min(1, density));
  }
  drawInk(ink,f,state,model);
  $('loading').hidden = true;
}

function fallback() {
  const canvas = $('plot').cloneNode();
  $('plot').replaceWith(canvas);
  points = cpuPoints(canvas,model);
  sampleKey = null;
  $('renderer').textContent = 'Canvas · Rust/Wasm';
  requestDraw();
}

function move(dx,dy) {
  const cam = camera();
  if (state.view === '3d') {
    cam.angle = (cam.angle + dx*0.008) % (Math.PI*2);
    cam.tilt = clamp(cam.tilt + dy*0.007, 0.12, 1.45);
  } else {
    cam.dx = clamp(cam.dx + dx/view.clientWidth,-1,1);
    cam.dy = clamp(cam.dy + dy/view.clientHeight,-1,1);
  }
  requestDraw();
}
function zoom(factor) {
  const cam = camera();
  cam.zoom = clamp(cam.zoom * factor,0.25,7);
  requestDraw();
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
    refresh();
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
  document.querySelectorAll('[data-view]').forEach(el => {
    el.onclick = () => { state.view = el.dataset.view; refresh(); };
  });
  view.onkeydown = event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const actions = {
      h: () => move(24,0), j: () => move(0,-24), k: () => move(0,24), l: () => move(-24,0),
      '+': $('plus').onclick, '=': $('plus').onclick, '-': $('minus').onclick,
      '0': fit, '?': $('help').onclick, R: resample,
      v: () => { state.view = state.view === '2d' ? '3d' : '2d'; refresh(); },
    };
    if (!Object.hasOwn(actions, event.key)) return;
    event.preventDefault();
    if (!event.repeat || 'hjkl+=-'.includes(event.key)) actions[event.key]();
  };
  view.addEventListener('wheel', e => {
    e.preventDefault();
    zoom(Math.exp(-Math.sign(e.deltaY)*Math.min(0.25,Math.abs(e.deltaY)*0.0025)));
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
  new ResizeObserver(requestDraw).observe(view);
}

async function start() {
  const manifest = await fetch('./scenes/gaussian/scene.json').then(r => r.json());
  Object.assign(defaults,manifest.defaults);
  const {instance} = await WebAssembly.instantiateStreaming(fetch('./families/probability/model.wasm'));
  model = instance.exports;
  document.querySelectorAll('#legend i').forEach((el,i) => el.style.setProperty('--color',contours[i].color));
  restore();
  wireInputs();
  try {
    points = await gpuPoints($('plot'),fallback);
  } catch (error) {
    console.warn('WebGPU initialization failed', error);
  }
  if (!points) fallback();
  else {
    $('renderer').textContent = 'WebGPU · Rust/Wasm';
    requestDraw();
  }
}

start().catch(error => {
  console.error(error);
  $('loading').textContent = 'The interactive model could not load. Reload the page to try again.';
});
