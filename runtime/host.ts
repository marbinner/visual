import { bind } from './actions.ts';
import type { Family, Manifest, Model, Renderer, State, Value } from './api.ts';
import { clamp, cameras, move, fit, snapshot } from './camera.ts';
import { controls, fill, rename, showSettings } from './controls.ts';
import { display } from './display.ts';
import { $ } from './dom.ts';
import { connect } from './graphics.ts';
import { stateFrom, checkScene, fields, valid, boundFields, slug } from './schema.ts';
import { study } from './study.ts';

// A host owns the controls, graphics and input for one presentation.
// Direct preset changes reuse it without replacing its graphics device.
export function createHost(
  key: string,
  family: Family,
  model: Model,
  fail: (error: unknown) => void,
  spawn: () => Worker | undefined,
) {
  const { config, renderers } = family;
  const { timeline } = config;
  const lifetime = new AbortController();
  const { signal } = lifetime;
  const legend = $('legend'),
    readout = $('readout');
  const specs = fields(config);
  const inputs = controls(config, change, signal);
  const activity = document.createElement('div');
  activity.className = 'activity';
  let speed = 1;
  const experiment = family.create({
    model,
    readout,
    activity,
    pause,
    worker() {
      if (signal.aborted) return;
      const worker = spawn();
      if (worker) signal.addEventListener('abort', () => worker.terminate(), { once: true });
      return worker;
    },
    setSpeed(factor) {
      if (!Number.isFinite(factor) || factor <= 0) throw new RangeError('Invalid playback speed');
      if (playing) playing = { step: Number(state.step), start: performance.now() };
      speed = factor;
    },
    openWithSettings(id, keys) {
      if (!slug(id) || id === scene.id) return;
      pause();
      history.replaceState(null, '', link());
      if (keys) {
        const params = new URLSearchParams();
        for (const key of keys) if (Object.hasOwn(state, key)) params.set(key, String(state[key]));
        location.hash = '#/' + id + '?' + params;
      } else location.hash = snapshot({ ...scene, id }, state, camera());
    },
    showSettings,
    legend,
    signal,
    rename,
    set,
    refresh() {
      dirty = true;
      request();
    },
    focusPlot() {
      $('viewport').focus({ preventScroll: true });
    },
  });
  if (activity.hasChildNodes()) $('viewport').after(activity);
  // Practice keeps the two main choices in the header, leaving the full
  // width available for the diagram and answer. Reuse the native controls.
  if (config.layout === 'practice') {
    const params = $('parameters'),
      previous = params.parentElement!;
    const open = !$('settings').hidden;
    $('views').after(params);
    showSettings(false);
    signal.addEventListener(
      'abort',
      () => {
        previous.append(params);
        showSettings(open);
      },
      { once: true },
    );
  }
  const screen = display(experiment);
  const guide = study(signal, pause, applyExample);
  $('explorer').dataset.layout = config.layout ?? 'single';
  const view = $('viewport');
  const scrub = $('scrub');
  $('transport').hidden = !timeline;
  if (timeline) {
    scrub.max = String(timeline.last);
    scrub.setAttribute('aria-label', timeline.label ?? 'Simulation step');
    scrub.removeAttribute('aria-valuetext');
  }
  readout.hidden = !readout.hasChildNodes();
  let renderer: Renderer | null = null;
  let scene: Manifest, state: State, views: ReturnType<typeof cameras>;
  let playing: { step: number; start: number } | null = null;
  let suspended = false,
    focusPlot = false;
  let w = 0,
    h = 0,
    pending = 0,
    settle: number | undefined,
    moving = false,
    dirty = false;
  const camera = () => views[state.view];
  const link = () => snapshot(scene, state, camera()) + guide.snapshot();

  function request(motion = false) {
    moving ||= motion;
    if (!suspended && renderer && state && !pending && !signal.aborted)
      pending = requestAnimationFrame(draw);
  }
  const lastStep = () => Math.min(timeline?.last ?? 0, experiment.lastStep?.(state) ?? Infinity);
  function describe() {
    if (timeline && experiment.lastStep) {
      const end = lastStep();
      if (scrub.max !== String(end)) scrub.max = String(end);
      if (Number(state.step) > end) state.step = end;
    }
    const {
      summary = '',
      note = '',
      hint,
      disabled,
      formula,
      mathSelection,
      evidence,
    } = experiment.describe?.(state) ?? {};
    guide.update(mathSelection ? Object.assign({}, state, mathSelection) : state, formula, evidence);
    inputs.disable(disabled);
    if (hint && $('hint').textContent !== hint) $('hint').textContent = hint;
    $('summary').textContent = summary;
    $('height-note').hidden = !note;
    $('height-note').textContent = note;
    if (timeline) {
      scrub.value = String(state.step);
      fill(scrub);
      const text = timeline.format?.(Number(state.step)) ?? state.step + ' / ' + lastStep();
      $('step-out').textContent = text;
      if (timeline.format) scrub.setAttribute('aria-valuetext', text);
    }
    dirty = false;
  }
  // Let custom interactions update the same state as the native controls.
  function set(name: string, value: Value) {
    const spec = specs[name];
    if (
      !spec ||
      !valid(spec, value) ||
      ('limitBy' in spec && spec.limitBy && Number(value) > Number(state[spec.limitBy]))
    )
      throw new RangeError('Invalid value for ' + name);
    if (name === 'step') return seek(Number(value));
    if (state[name] === value) return;
    const motion = ('min' in spec && name !== 'seed') || 'accept' in spec;
    if (motion) inputs.field(name, value);
    change(name, value, motion);
  }
  function change(name: string, value: Value, motion = false) {
    state[name] = value;
    experiment.change?.(state, name);
    if (!motion) boundFields(specs, state);
    if (motion) dirty = true;
    else {
      inputs.show(state);
      describe();
    }
    request(motion);
  }
  // Like restoring a scene, apply the named values together. Keep the
  // camera, seed and any unrelated slider choices intact.
  function applyExample(patch: Record<string, Value>) {
    pause();
    for (const [name, value] of Object.entries(patch))
      if (!Object.hasOwn(specs, name) || !valid(specs[name], value))
        throw new RangeError('Invalid example value for ' + name);
    Object.assign(state, patch);
    boundFields(specs, state);
    inputs.show(state);
    describe();
    request();
  }
  function playback(next: typeof playing) {
    playing = next;
    experiment.playback?.(!!next, state);
    $('play-icon').toggleAttribute('hidden', !!next);
    $('pause-icon').toggleAttribute('hidden', !next);
    const action = next ? 'Pause' : 'Play';
    $('play').setAttribute('aria-label', action);
    $('play').title = action + ' (Space)';
  }
  function pause() {
    if (playing) {
      playback(null);
      request();
    }
  }
  function toggle() {
    if (!timeline) return;
    if (playing) return pause();
    if (Number(state.step) >= lastStep()) state.step = 0;
    playback({ step: Number(state.step), start: performance.now() });
    dirty = true;
    request();
  }
  function seek(value: number, relative = false) {
    if (!timeline) return;
    pause();
    change('step', clamp((relative ? Number(state.step) : 0) + Math.round(value), 0, lastStep()), true);
  }
  function draw(time: number) {
    pending = 0;
    if (!renderer || !w || !h) return;
    try {
      if (playing && timeline) {
        // Rebase on the audio clock while active, so muting can resume from
        // the current step even if sound took time to start.
        const external = experiment.playhead?.();
        if (external !== undefined) {
          playing.start = time;
          playing.step = external;
        }
        // Elapsed time, never frame count, determines the discrete step.
        const elapsed = Math.max(0, time - playing.start);
        const step = Math.min(
          lastStep(),
          playing.step + Math.floor((elapsed * timeline.rate * speed) / 1000),
        );
        dirty ||= state.step !== step;
        state.step = step;
        if (step === lastStep()) playback(null);
        else {
          request();
          if (!dirty && !moving) return;
        }
      }
      const scaled = screen.paint(
        renderer,
        state,
        camera(),
        w,
        h,
        moving || !!playing,
        time,
        dirty ? describe : undefined,
      );
      moving = false;
      clearTimeout(settle);
      if (scaled && !playing) settle = setTimeout(() => request(), 135);
      if (!$('loading').hidden) {
        $('loading').hidden = true;
        $('explorer').inert = false;
        if (focusPlot) view.focus({ preventScroll: true });
        focusPlot = false;
      }
    } catch (error) {
      fail(error);
    }
  }
  function suspend() {
    suspended = true;
    pause();
    clearTimeout(settle);
    cancelAnimationFrame(pending);
    pending = 0;
  }
  function restore(next: Manifest, params = new URLSearchParams(), focus = false) {
    suspended = false;
    focusPlot = focus;
    checkScene(next, next.id, config);
    scene = next;
    if (params.has('v') && params.get('v') !== String(scene.version)) params = new URLSearchParams();
    state = stateFrom(config, scene, params);
    views = cameras(state.view, params);
    if (timeline) playback(null);
    moving = false;
    inputs.show(state);
    guide.attach(next, params, stateFrom(config, scene));
    describe();
    request();
  }
  bind(
    config,
    {
      hit: experiment.hit,
      shortcuts: experiment.shortcuts,
      study: guide.commands,
      move(dx, dy) {
        const size = experiment.cameraSize?.();
        move(state.view, camera(), size?.w ?? w, size?.h ?? h, dx, dy);
        request(true);
      },
      zoom(factor) {
        camera().zoom = clamp(camera().zoom * factor, 0.25, 7);
        request(true);
      },
      fit() {
        views[state.view] = fit(state.view, experiment.fit?.(state) ?? 1);
        request();
      },
      changeView: () => change('view', state.view === '2d' ? '3d' : '2d'),
      reset: () => restore(scene),
      resample: () => change('seed', crypto.getRandomValues(new Uint32Array(1))[0]),
      snapshot: link,
      meter: screen.meter,
      pause,
      toggle,
      seek,
    },
    signal,
  );
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) pause();
    },
    { signal },
  );
  const resize = new ResizeObserver(([entry]) => {
    w = entry.contentRect.width;
    h = entry.contentRect.height;
    request();
  });
  resize.observe(view);
  connect({
    renderers,
    layered: !!experiment.drawBase,
    model,
    signal,
    fail,
    activate(next) {
      renderer = next;
      screen.activate(next);
      request();
    },
  });

  function dispose() {
    suspend();
    lifetime.abort();
    resize.disconnect();
    experiment.dispose?.();
    activity.remove();
    for (const id of ['parameters', 'display-controls', 'readout', 'legend']) $(id).replaceChildren();
    legend.hidden = true;
    legend.removeAttribute('aria-label');
    legend.removeAttribute('title');
    $('renderer').disabled = true;
  }
  return {
    key,
    get scene() {
      return scene;
    },
    restore,
    snapshot: link,
    pause,
    suspend,
    dispose,
  };
}
