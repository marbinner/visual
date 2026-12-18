import { Board, edge } from '../../../rendering/board.ts';
import { blue, mint, purple, rose, white, night, dim, gold, limit } from '../../../rendering/chart.ts';
import type { Config, CreateContext, Experiment, StateOf, Shortcut } from '../../../runtime/api.ts';
import { decimalOK } from './exact.ts';
import { all, keys, type Key, type Format } from './formats.ts';
import type { Model } from './model.ts';
export { Board, edge, blue, mint, purple, rose, white, night, dim, gold, limit };
export const base = { views: { '2d': 'Inspect' }, layout: 'split' } as const;
export const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
export function el<K extends keyof HTMLElementTagNameMap>(type: K, text = '', className = '') {
  const n = document.createElement(type);
  n.textContent = text;
  n.className = className;
  return n;
}
function write(n: Element, text: string) {
  if (n.textContent !== text) n.textContent = text;
}
export function button(name: string, act: () => void, title = '') {
  const b = el('button', name);
  b.onclick = act;
  if (title) {
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  return b;
}
export function edit(label: string, apply: (value: string) => void, ok = decimalOK) {
  const line = el('label', label),
    input = el('input');
  line.append(input);
  input.type = 'text';
  input.spellcheck = false;
  input.maxLength = 80;
  input.autocomplete = 'off';
  input.setAttribute('aria-label', label);
  input.title = 'Enter a decimal such as −1.25 or 1e-7. Press Enter to return to the plot.';
  let last = '';
  const clean = () => input.value.trim().replaceAll('−', '-');
  input.oninput = () => {
    const s = clean();
    input.setAttribute('aria-invalid', String(!ok(s)));
    if (ok(s)) {
      last = s;
      apply(s);
    }
  };
  input.onblur = () => {
    input.value = last;
    input.removeAttribute('aria-invalid');
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !ok(clean())) {
      input.setCustomValidity('Use decimal digits and an optional exponent, for example 1.25e-3');
      input.reportValidity();
      input.setCustomValidity('');
      return;
    }
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      input.blur();
      document.getElementById('viewport')?.focus({ preventScroll: true });
    }
  };
  return {
    line,
    input,
    show: (s: string) => {
      if (last !== s || document.activeElement !== input) {
        last = s;
        input.value = s;
        input.removeAttribute('aria-invalid');
      }
    },
  };
}
export const decimalField = (value: string) => ({ value, accept: decimalOK });
export function pair(label: string, action: (n: number) => void, keys = ['[', ']']): Shortcut {
  return {
    label: keys.join(' '),
    description: label,
    repeat: true,
    bindings: { [keys[0]]: (n) => action(-n), [keys[1]]: (n) => action(n) },
  };
}
export function guide(text: string, action: () => void) {
  return { label: 'i', description: text, bindings: { i: action } };
}
export function links(ctx: { openWithSettings(id: string): void }, items: Record<string, string>) {
  const sel = el('select', '', 'fp-links');
  sel.setAttribute('aria-label', 'Open with these settings');
  sel.add(new Option('Explore with…', ''));
  for (const [k, v] of Object.entries(items)) sel.add(new Option(v, k));
  sel.onchange = () => {
    if (sel.value) ctx.openWithSettings(sel.value);
    sel.selectedIndex = 0;
  };
  return sel;
}
export type Plot = {
  title: string;
  rows: [string, string][];
  formula: string;
  evidence: string;
  hint: string;
  extra?: string;
  draw: (d: Board) => void;
  disabled?: string[];
};
type Lab<C extends Config> = {
  shortcuts?: Shortcut[];
  inspect: (s: Readonly<StateOf<C>>, f: Format) => Plot;
  change?: Experiment<StateOf<C>>['change'];
};
export function lesson<const C extends Config>(
  _config: C,
  build: (ctx: CreateContext<Model, StateOf<C>>, bar: HTMLElement) => Lab<C>,
) {
  return (ctx: CreateContext<Model, StateOf<C>>): Experiment<StateOf<C>> => {
    const { readout, activity } = ctx;
    ctx.legend.hidden = true;
    const bar = el('div', '', 'fp-bar'),
      title = el('h2'),
      list = el('dl', '', 'metrics'),
      note = el('p', '', 'fp-note'),
      details = el('details', '', 'fp-detail'),
      long = el('p');
    details.append(el('summary', 'Exact reading'), long);
    readout.replaceChildren(title, list, note, details);
    activity.append(bar);
    const lab = build(ctx, bar);
    let d: Board | undefined, plot: Plot, key: Key;
    const cycle = pair(
      'Change floating-point format',
      (n) =>
        (ctx.set as (k: string, v: string) => void)(
          'dtype',
          keys[(((keys.indexOf(key) + n) % keys.length) + keys.length) % keys.length],
        ),
      [',', '.'],
    );
    return {
      shortcuts: [cycle, ...(lab.shortcuts ?? [])],
      change: lab.change,
      describe(s) {
        key = (s as unknown as { dtype: Key }).dtype;
        plot = lab.inspect(s, all[key]);
        write(title, plot.title);
        write(note, plot.evidence);
        write(long, plot.extra ?? '');
        details.hidden = !plot.extra;
        if (list.children.length !== plot.rows.length * 2)
          list.replaceChildren(...plot.rows.flatMap(() => [el('dt'), el('dd')]));
        plot.rows.forEach(([k, v], i) => {
          write(list.children[i * 2], k);
          write(list.children[i * 2 + 1], v);
        });
        return {
          summary: [
            all[key].name,
            plot.title,
            ...plot.rows.map(([k, v]) => k + ' ' + v),
            plot.evidence,
            plot.extra,
          ]
            .filter(Boolean)
            .join('. '),
          hint: plot.hint,
          formula: plot.formula,
          evidence: plot.evidence,
          disabled: plot.disabled as (keyof StateOf<C> & string)[],
        };
      },
      draw(frame) {
        d = new Board(frame);
        plot.draw(d);
        d.done();
      },
      hit: (p) => d?.hit(p),
    };
  };
}
export function row(
  d: Board,
  y: number,
  left: string,
  right: string,
  color = mint,
  width = 0.56,
  size = 15,
) {
  const p = d.w < 500 ? 12 : 26,
    w = d.w - 2 * p;
  d.text(left, p, y, dim, d.w < 500 ? 12 : 14, w * (1 - width) - 3, 'left');
  d.text(right, d.w - p, y, color, d.w < 500 ? 13 : size, w * width, 'right', 'mono');
}
export function drag(d: Board, y: number, h: number, x: number, w: number, set: (v: number) => void) {
  d.target(box(0, y, d.w, h), {
    cursor: 'ew-resize',
    drag: (p) => set(limit((d.world(p)[0] - x) / w, 0, 1)),
  });
}
export const digits = (f: Format) => (f.bits === 64 ? 17 : f.bits === 32 ? 9 : 7);
