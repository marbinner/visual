import type { Config } from './api.ts';
import { clamp } from './camera.ts';
import { $ } from './dom.ts';
type Run = () => void;
interface Actions {
  move(dx: number, dy: number): void;
  zoom(factor: number): void;
  seek(value: number, relative?: boolean): void;
  snapshot(): string;
  fit: Run;
  changeView: Run;
  reset: Run;
  resample: Run;
  meter: Run;
  pause: Run;
  toggle: Run;
}

function gestures(view: HTMLElement, move: Actions['move'], zoom: Actions['zoom'], signal: AbortSignal) {
  view.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      // Read the unit first. Three lines or one page equals one button step.
      const mode = e.deltaMode;
      if (!e.deltaY) return;
      const unit =
        mode === WheelEvent.DOM_DELTA_LINE
          ? Math.log(1.2) / 3
          : mode === WheelEvent.DOM_DELTA_PAGE
            ? Math.log(1.2)
            : 0.0025;
      zoom(Math.exp(clamp(-e.deltaY * unit, -0.25, 0.25)));
    },
    { passive: false, signal },
  );
  const pointers = new Map<number, PointerEvent>();
  const distance = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  view.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return;
      view.focus({ preventScroll: true });
      view.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
    },
    { signal },
  );
  view.addEventListener(
    'pointermove',
    (e) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const before = pointers.size === 2 ? distance() : 0;
      pointers.set(e.pointerId, e);
      if (before) zoom(distance() / before);
      else if (pointers.size === 1) move(e.clientX - last.clientX, e.clientY - last.clientY);
    },
    { signal },
  );
  view.addEventListener('lostpointercapture', (e) => pointers.delete(e.pointerId), { signal });
}

// Derive the help dialog and the available shortcuts from the same actions.
// Scope shortcuts to the plot so forms and native controls keep their keys.
export function bind(config: Config, actions: Actions, signal: AbortSignal) {
  const view = $('viewport');
  const { move, zoom, fit, changeView, reset, resample, meter, snapshot, pause, toggle, seek } = actions;
  gestures(view, move, zoom, signal);
  const click = (id: string, run: Run) => $(id).addEventListener('click', run, { signal });
  click('plus', () => zoom(1.2));
  click('minus', () => zoom(1 / 1.2));
  click('fit', fit);
  click('reset', reset);
  click('renderer', meter);
  click('panel', () => {
    const settings = $('settings');
    settings.hidden = !settings.hidden;
    $('panel').setAttribute('aria-expanded', String(!settings.hidden));
  });
  click('help', () => {
    pause();
    $('shortcuts').showModal();
  });
  let timer: number | undefined;
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  click('share', async () => {
    const link = new URL(location.href);
    link.searchParams.delete('renderer');
    link.searchParams.delete('quality');
    link.hash = snapshot();
    try {
      await navigator.clipboard.writeText(link.href);
      if (signal.aborted) return;
      $('notice').textContent = 'Experiment link copied';
      $('notice').hidden = false;
      clearTimeout(timer);
      timer = setTimeout(() => ($('notice').hidden = true), 2200);
    } catch {
      if (!signal.aborted) prompt('Copy this experiment link', link.href);
    }
  });

  const keys = new Map<string, Run>();
  const list = $('bindings');
  list.replaceChildren();
  function row(label: string, description: string, bindings: Record<string, Run>) {
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = description;
    list.append(term, value);
    for (const [key, run] of Object.entries(bindings)) keys.set(key, run);
  }
  row('h j k l', 'Pan or orbit', {
    h: () => move(24, 0),
    j: () => move(0, -24),
    k: () => move(0, 24),
    l: () => move(-24, 0),
  });
  row('+ −', 'Zoom in or out', { '+': () => zoom(1.2), '=': () => zoom(1.2), '-': () => zoom(1 / 1.2) });
  row('0', 'Fit view', { '0': fit });
  if (Object.keys(config.views).length > 1) row('v', 'Switch 2D / 3D', { v: changeView });
  const timeline = config.timeline;
  if (timeline) {
    click('play', toggle);
    $('scrub').addEventListener('input', () => seek($('scrub').valueAsNumber), { signal });
    row('Space', 'Play or pause', { ' ': toggle });
    row(', .', 'Step back or forward', { ',': () => seek(-1, true), '.': () => seek(1, true) });
    row('g G', 'First or last step', { g: () => seek(0), G: () => seek(timeline.last) });
    row('r', 'Replay the same sample', {
      r: () => {
        seek(0);
        toggle();
      },
    });
  }
  if (config.seeded) {
    click('sample', resample);
    row('Shift + r', 'Resample', { R: resample });
  }
  row('p', 'Toggle parameters', { p: () => $('panel').click() });
  row('/', 'Browse experiments', { '/': () => $('browse').click() });
  row('?', 'Keyboard shortcuts', { '?': () => $('help').click() });

  view.addEventListener(
    'keydown',
    (event) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !keys.has(event.key)) return;
      event.preventDefault();
      if (!event.repeat || 'hjkl+=-,.'.includes(event.key)) keys.get(event.key)?.();
    },
    { signal },
  );
}
