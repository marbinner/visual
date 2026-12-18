import type { Config, State, Value } from './api.ts';
import { $, required } from './dom.ts';

export type Change = (name: string, value: Value, motion?: boolean) => void;
export function fill(input: HTMLInputElement) {
  const fraction = (input.valueAsNumber - Number(input.min)) / (Number(input.max) - Number(input.min));
  input.style.setProperty('--fill', 100 * fraction + '%');
}

export function showSettings(open: boolean) {
  $('settings').hidden = !open;
  $('panel').setAttribute('aria-expanded', String(open));
}

export function rename(name: string, label: string, symbol: string) {
  const input = $(name);
  const wrap = required(input.closest('label'), 'Missing label for ' + name);
  required(wrap.firstChild, 'Missing text for ' + name).textContent = label;
  input.setAttribute('aria-label', label);
  const em = wrap.querySelector('em');
  if (em) em.textContent = symbol;
}

// Build controls once per view. Only the changed slider and its readout
// need touching during a drag.
export function controls(config: Config, change: Change, signal: AbortSignal) {
  const limits = new Map<HTMLInputElement, string>();
  let inactive: readonly string[] = [];
  const update = new Map<string, (value: Value) => void>();
  for (const [group, defs] of [
    ['parameters', config.parameters],
    ['display-controls', config.display],
  ] as const) {
    const parent = $(group);
    parent.replaceChildren();
    for (const [name, field] of Object.entries(defs ?? {})) {
      const label = document.createElement('label');
      label.textContent = field.label;
      if (field.symbol) {
        const em = document.createElement('em');
        em.textContent = field.symbol;
        label.append(em);
      }
      if (field.options) {
        const input = document.createElement('select');
        input.id = name;
        input.setAttribute('aria-label', field.label);
        label.classList.add('select-row');
        field.options.forEach((value, i) => {
          const text =
            field.labels?.[i] ?? (typeof value === 'string' ? value : value.toLocaleString('en-US'));
          input.add(new Option(text, String(value)));
        });
        input.onchange = () => change(name, field.options[input.selectedIndex]);
        update.set(name, (value) => (input.value = String(value)));
        label.append(input);
      } else {
        const input = document.createElement('input');
        input.id = name;
        input.setAttribute('aria-label', field.label);
        if ('min' in field) {
          const output = document.createElement('output');
          output.id = 'out-' + name;
          output.htmlFor.add(name);
          label.append(output);
          input.type = 'range';
          input.min = String(field.min);
          input.max = String(field.max);
          if (field.limitBy) limits.set(input, field.limitBy);
          input.step = String(field.step);
          const digits = String(field.step).split('.')[1]?.length ?? 0;
          // A Firefox range drag can produce 5.00000000000001 even at step 1.
          // Exponents, indices and other integer settings must stay integral.
          const integer = Number.isInteger(field.min) && Number.isInteger(field.step);
          const read = () => (integer ? Math.round(input.valueAsNumber) : input.valueAsNumber);
          const show = () => {
            const value = read();
            output.value = field.format?.(value) ?? value.toFixed(digits);
            if (field.format) input.setAttribute('aria-valuetext', output.value);
            fill(input);
          };
          input.oninput = () => {
            show();
            change(name, read(), true);
          };
          update.set(name, (value) => {
            input.value = String(value);
            show();
          });
        } else {
          input.type = 'checkbox';
          input.setAttribute('role', 'switch');
          input.onchange = () => change(name, input.checked);
          update.set(name, (value) => (input.checked = Boolean(value)));
        }
        label.append(input);
      }
      parent.append(label);
    }
  }
  $('seed-row').hidden = !config.seeded;
  required($('seed-row').parentElement, 'Missing display panel').hidden =
    !config.seeded && !Object.keys(config.display ?? {}).length;
  const views = document.querySelectorAll<HTMLElement>('[data-view]');
  for (const el of views) {
    const view = el.dataset.view;
    if (view !== '2d' && view !== '3d') throw new Error('Unknown view control');
    const name = config.views[view];
    el.hidden = !name;
    if (name) {
      el.title = name + ' (v)';
      el.addEventListener('click', () => change('view', view), { signal });
    }
  }
  return {
    disable(names: readonly string[] = []) {
      for (const id of inactive) if (!names.includes(id)) $(id).removeAttribute('disabled');
      for (const id of names) if (!inactive.includes(id)) $(id).setAttribute('disabled', '');
      inactive = names;
    },
    field(name: string, value: Value) {
      update.get(name)?.(value);
    },
    show(state: State) {
      for (const [el, name] of limits) el.max = String(state[name]);
      for (const [name, show] of update) show(state[name]);
      for (const el of views) el.setAttribute('aria-pressed', String(el.dataset.view === state.view));
      $('views').hidden = Object.keys(config.views).length < 2;
      $('seed').textContent = config.seeded ? 'Seed ' + state.seed : '';
      const gesture = state.view === '3d' ? 'orbit' : 'pan';
      const zoom = matchMedia('(pointer: coarse)').matches ? 'Pinch' : 'Scroll';
      $('hint').textContent = 'Drag to ' + gesture + ' · ' + zoom + ' to zoom';
    },
  };
}
