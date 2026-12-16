import type { Config, Hit, Pointer, Shortcut } from './api.ts';
import { clamp } from './camera.ts';
import { showSettings } from './controls.ts';
import { $ } from './dom.ts';
type Run = () => void;
interface Actions {
  study: { formulas(): void; compare(): void; cycle(): void; previous(): void; next(): void };
  hit?(at: Pointer): Hit | undefined;
  shortcuts?: Shortcut[];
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

function gestures(view: HTMLElement, { move, zoom, hit }: Actions, signal: AbortSignal) {
  const point = (e: PointerEvent): Pointer => {
    const rect = view.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top, type: e.pointerType };
  };
  let target: Hit | undefined;
  let start: PointerEvent | undefined;
  signal.addEventListener(
    'abort',
    () => {
      view.style.cursor = '';
    },
    { once: true },
  );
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
      start = pointers.size === 1 ? e : undefined;
      target = start && hit?.(point(start));
      if (target?.cursor) view.style.cursor = target.cursor;
    },
    { signal },
  );
  view.addEventListener(
    'pointermove',
    (e) => {
      const last = pointers.get(e.pointerId);
      if (!last) {
        if (!pointers.size && hit && e.pointerType !== 'touch') {
          const cursor = hit(point(e))?.cursor ?? '';
          if (view.style.cursor !== cursor) view.style.cursor = cursor;
        }
        return;
      }
      if (target?.tap && start) {
        if (Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) < 4) return;
        start = undefined;
      }
      const before = pointers.size === 2 ? distance() : 0;
      pointers.set(e.pointerId, e);
      if (before) zoom(distance() / before);
      else if (pointers.size === 1) {
        if (target?.drag) target.drag(point(e));
        else move(e.clientX - last.clientX, e.clientY - last.clientY);
      }
    },
    { signal },
  );
  function end(e: PointerEvent) {
    if (!pointers.delete(e.pointerId)) return;
    if (e.type === 'pointerup' && start?.pointerId === e.pointerId) target?.tap?.();
    target = undefined;
    start = undefined;
    view.style.cursor = '';
  }
  view.addEventListener('pointerup', end, { signal });
  view.addEventListener('pointercancel', end, { signal });
  view.addEventListener('lostpointercapture', end, { signal });
}

// Derive the help dialog and the available shortcuts from the same actions.
// Scope shortcuts to the plot so forms and native controls keep their keys.
export function bind(config: Config, actions: Actions, signal: AbortSignal) {
  const view = $('viewport');
  const { move, zoom, fit, changeView, reset, resample, meter, snapshot, pause, toggle, seek } = actions;
  gestures(view, actions, signal);
  const click = (id: string, run: Run) => $(id).addEventListener('click', run, { signal });
  click('plus', () => zoom(1.2));
  click('minus', () => zoom(1 / 1.2));
  click('fit', fit);
  click('reset', reset);
  click('renderer', meter);
  click('panel', () => {
    const panel = $('settings');
    showSettings(panel.hidden);
    if (!panel.hidden && panel.getBoundingClientRect().top > innerHeight - 80)
      panel.scrollIntoView({ block: 'start' });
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

  const keys = new Map<string, { run: (count: number) => void; repeat: boolean }>();
  const list = $('bindings');
  list.replaceChildren();
  function row(
    label: string,
    description: string,
    bindings: Shortcut['bindings'],
    repeat = false,
    scope = '',
  ) {
    const term = document.createElement('dt');
    const value = document.createElement('dd');
    term.textContent = label;
    value.textContent = description;
    if (scope) term.className = value.className = scope;
    list.append(term, value);
    for (const [key, run] of Object.entries(bindings)) {
      if (keys.has(key) || /^[1-9]$/.test(key) || key === 'Escape')
        throw new Error('Shortcut conflict ' + key);
      keys.set(key, { run, repeat });
    }
  }
  row(
    'h j k l',
    'Pan or orbit',
    {
      h: (n) => move(24 * n, 0),
      j: (n) => move(0, -24 * n),
      k: (n) => move(0, 24 * n),
      l: (n) => move(-24 * n, 0),
    },
    true,
  );
  row(
    '+ −',
    'Zoom in or out',
    { '+': (n) => zoom(1.2 ** n), '=': (n) => zoom(1.2 ** n), '-': (n) => zoom(1 / 1.2 ** n) },
    true,
  );
  row('0', 'Fit view', { '0': fit });
  if (Object.keys(config.views).length > 1) row('v', 'Switch 2D / 3D', { v: changeView });
  const timeline = config.timeline;
  if (timeline) {
    click('play', toggle);
    $('scrub').addEventListener('input', () => seek($('scrub').valueAsNumber), { signal });
    row('Space', 'Play or pause', { ' ': toggle });
    row(', .', 'Step back or forward', { ',': (n) => seek(-n, true), '.': (n) => seek(n, true) }, true);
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

  for (const { label, description, bindings, repeat } of actions.shortcuts ?? [])
    row(label, description, bindings, repeat);
  function courseShortcut(label: string, description: string, bindings: Shortcut['bindings']) {
    if (Object.keys(bindings).some((key) => keys.has(key))) return;
    row(label, description, bindings, false, 'study-key');
  }
  if (!keys.has('f'))
    row('f', 'Explain the formulas', { f: actions.study.formulas }, false, 'formula-key');
  courseShortcut('e', 'Try or restore the lesson example', { e: actions.study.compare });
  courseShortcut('m', 'Cycle lesson modes', { m: actions.study.cycle });
  courseShortcut('{ }', 'Previous or next lesson', {
    '{': actions.study.previous,
    '}': actions.study.next,
  });
  let prefix = '';
  function count(value = '') {
    if (prefix === value) return;
    prefix = value;
    $('key-count').textContent = prefix;
    $('key-count').hidden = !prefix;
  }
  view.addEventListener('blur', () => count(), { signal });
  signal.addEventListener('abort', () => count(), { once: true });
  view.addEventListener(
    'keydown',
    (event) => {
      const { key } = event;
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (/^[1-9]$/.test(key) || (key === '0' && prefix)) {
        event.preventDefault();
        if (!event.repeat && prefix.length < 3) count(prefix + key);
        return;
      }
      if (key === 'Shift') return;
      const n = Number(prefix) || 1;
      const action = keys.get(key);
      count();
      if (!action) return;
      event.preventDefault();
      if (!event.repeat || action.repeat) action.run(action.repeat ? n : 1);
    },
    { signal },
  );
}
