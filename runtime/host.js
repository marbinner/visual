import {stateFrom,checkScene} from './schema.js';
import {clamp,cameras,move,fit,snapshot} from './camera.js';
import {controls,fill,rename} from './controls.js';
import {bind} from './actions.js';
import {connect} from './graphics.js';
import {drawGrid} from './grid.js';
import {display} from './display.js';

const $ = id => document.getElementById(id);

// A host belongs to one family. Presets can reuse its controls, graphics
// and Wasm instance. Leaving the family releases everything it owns.
export function createHost(key,family,model,fail) {
  const {config,renderers} = family;
  const {timeline} = config;
  const lifetime = new AbortController();
  const {signal} = lifetime;
  const legend = $('legend'), readout = $('readout');
  const experiment = family.create({model,readout,legend,signal,drawGrid,rename});
  const screen = display(experiment);
  const showControls = controls(config,change,signal);
  const view = $('viewport');
  const scrub = $('scrub');
  $('transport').hidden = !timeline;
  if (timeline) scrub.max = timeline.last;
  readout.hidden = !readout.hasChildNodes();
  let renderer, scene, state, views, playing, suspended, focusPlot;
  let w=0, h=0, pending, settle, moving=false, dirty=false;
  const camera = () => views[state.view];
  const link = () => snapshot(scene,state,camera());

  function request(motion=false) {
    moving ||= motion;
    if (!suspended && renderer && state && !pending && !signal.aborted) pending = requestAnimationFrame(draw);
  }
  function describe() {
    const {summary='',note=''} = experiment.describe?.(state) ?? {};
    $('summary').textContent = summary;
    $('height-note').hidden = !note;
    $('height-note').textContent = note;
    if (timeline) {
      scrub.value = state.step;
      fill(scrub);
      $('step-out').textContent = state.step+' / '+timeline.last;
    }
    dirty = false;
  }
  function change(name,value,motion=false) {
    state[name] = value;
    experiment.change?.(state,name);
    if (motion) dirty = true;
    else {
      showControls(state);
      describe();
    }
    request(motion);
  }
  function playback(next) {
    playing = next;
    $('play-icon').toggleAttribute('hidden',!!next);
    $('pause-icon').toggleAttribute('hidden',!next);
    const action = next ? 'Pause' : 'Play';
    $('play').setAttribute('aria-label',action);
    $('play').title = action+' (Space)';
  }
  function pause() {
    if (playing) {
      playback(null);
      request();
    }
  }
  function toggle() {
    if (playing) return pause();
    if (state.step===timeline.last) state.step = 0;
    playback({step:state.step,start:performance.now()});
    dirty = true;
    request();
  }
  function seek(value,relative=false) {
    pause();
    change('step',clamp((relative ? state.step : 0)+value,0,timeline.last),true);
  }
  function draw(time) {
    pending = null;
    if (!renderer || !w || !h) return;
    try {
      if (playing) {
        // Elapsed time, never frame count, determines the discrete step.
        const elapsed = Math.max(0,time-playing.start);
        const step = Math.min(timeline.last,playing.step+Math.floor(elapsed*timeline.rate/1000));
        dirty ||= state.step!==step;
        state.step = step;
        if (step===timeline.last) playback(null);
        else {
          request();
          if (!dirty && !moving) return;
        }
      }
      if (dirty) describe();
      const scaled = screen.paint(renderer,state,camera(),w,h,moving || !!playing,time);
      moving = false;
      clearTimeout(settle);
      if (scaled && !playing) settle = setTimeout(()=>request(),135);
      if (!$('loading').hidden) {
        $('loading').hidden = true;
        $('explorer').inert = false;
        if (focusPlot) view.focus({preventScroll:true});
        focusPlot = false;
      }
    } catch (error) { fail(error); }
  }
  function suspend() {
    suspended = true;
    pause();
    clearTimeout(settle);
    cancelAnimationFrame(pending);
    pending = null;
  }
  function restore(next,params=new URLSearchParams(),focus=false) {
    suspended = false;
    focusPlot = focus;
    checkScene(next,next.id,config);
    scene = next;
    if (params.has('v') && params.get('v')!==String(scene.version)) params = new URLSearchParams();
    state = stateFrom(config,scene,params);
    views = cameras(state.view,params);
    if (timeline) playback(null);
    moving = false;
    showControls(state);
    describe();
    request();
  }
  bind(config,{
    move(dx,dy) { move(state.view,camera(),w,h,dx,dy); request(true); },
    zoom(factor) { camera().zoom = clamp(camera().zoom*factor,0.25,7); request(true); },
    fit() { views[state.view] = fit(state.view,experiment.fit?.(state) ?? 1); request(); },
    changeView:()=>change('view',state.view==='2d' ? '3d' : '2d'),
    reset:()=>restore(scene),
    resample:()=>change('seed',crypto.getRandomValues(new Uint32Array(1))[0]),
    snapshot:link,meter:screen.meter,pause,toggle,seek,
  },signal);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) pause(); },{signal});
  const resize = new ResizeObserver(([entry])=>{
    w = entry.contentRect.width;
    h = entry.contentRect.height;
    request();
  });
  resize.observe(view);
  connect({renderers,model,signal,fail,activate(next) {
    renderer = next;
    screen.activate(next);
    request();
  }});

  function dispose() {
    suspend();
    lifetime.abort();
    resize.disconnect();
    experiment.dispose?.();
    for (const id of ['parameters','display-controls','readout','legend']) $(id).replaceChildren();
    legend.hidden = true;
    legend.removeAttribute('aria-label');
    legend.removeAttribute('title');
    $('renderer').disabled = true;
  }
  return {key,get scene() { return scene; },restore,snapshot:link,pause,suspend,dispose};
}
