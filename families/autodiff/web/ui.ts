import type { Config, CreateContext, Experiment, Shortcut, StateOf } from '../../../runtime/api.ts';
import { Board } from './draw.ts';
import type { Model } from './model.ts';

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = '') {
  const el = document.createElement(tag);
  el.textContent = text;
  if (className) el.className = className;
  return el;
}
export function button(text: string, click: () => void, label = '') {
  const b = element('button', text);
  if (label) {
    b.title = label;
    b.setAttribute('aria-label', label);
  }
  b.onclick = click;
  return b;
}
export function choiceBar<T extends string>(
  label: string,
  items: readonly (readonly [T, string])[],
  action: (key: T) => void,
) {
  const box = element('div', '', 'ad-choices');
  box.setAttribute('role', 'group');
  box.setAttribute('aria-label', label);
  const buttons = items.map(([key, name]) => button(name, () => action(key)));
  box.append(...buttons);
  return {
    box,
    show: (key: T) =>
      buttons.forEach((b, i) => {
        const active = String(items[i][0] === key);
        if (b.getAttribute('aria-pressed') !== active) b.setAttribute('aria-pressed', active);
      }),
  };
}
export function stepper(label: string, step: (n: number) => void) {
  const group = element('div', '', 'ad-step');
  const text = element('span', label);
  const prev = button('‹', () => step(-1), 'Previous ' + label.toLowerCase());
  const next = button('›', () => step(1), 'Next ' + label.toLowerCase());
  group.append(prev, text, next);
  return { group, show: (v: string) => write(text, v), prev, next };
}
export function practice(operation: string) {
  const a = element('a', 'Practice ↗', 'ad-practice');
  a.href = '#/tensors?operation=' + operation + '&task=entry';
  a.title = 'Practice this operation with fresh numbers';
  return a;
}
export function write(node: Element, s: string) {
  if (node.textContent !== s) node.textContent = s;
}
export type Detail<S> = {
  title: string;
  rows: [string, string][];
  formula: string;
  evidence: string;
  hint: string;
  summary?: string;
  disabled?: (keyof S & string)[];
  mathSelection?: Partial<S>;
};
export type Environment<C extends Config> = CreateContext<Model, StateOf<C>>;
export type StateLab<C extends Config> = {
  inspect: (state: Readonly<StateOf<C>>) => Detail<StateOf<C>>;
  draw: (d: Board, frame: Parameters<Experiment<StateOf<C>>['draw']>[0]) => void;
  shortcuts?: Shortcut[];
  change?: Experiment<StateOf<C>>['change'];
};
export function lesson<C extends Config>(build: (ctx: Environment<C>, bar: HTMLElement) => StateLab<C>) {
  return (ctx: Environment<C>): Experiment<StateOf<C>> => {
    const { readout, activity } = ctx;
    ctx.legend.hidden = true;
    const bar = element('div', '', 'ad-bar');
    activity.append(bar);
    const title = element('h2'),
      list = element('dl', '', 'metrics'),
      note = element('p', '', 'ad-note');
    readout.replaceChildren(title, list, note);
    const lab = build(ctx, bar);
    let board: Board | undefined;
    return {
      change: lab.change,
      shortcuts: lab.shortcuts,
      describe(s) {
        const info = lab.inspect(s);
        write(title, info.title);
        write(note, info.evidence);
        if (list.children.length !== info.rows.length * 2)
          list.replaceChildren(...info.rows.flatMap(() => [element('dt'), element('dd')]));
        info.rows.forEach(([k, v], i) => {
          write(list.children[i * 2], k);
          write(list.children[i * 2 + 1], v);
        });
        const summary = [
          info.title,
          ...info.rows.map(([k, v]) => k + ' ' + v),
          info.evidence.replace(/\.$/, ''),
          info.summary,
        ]
          .filter(Boolean)
          .join('. ');
        return {
          formula: info.formula,
          hint: info.hint,
          evidence: info.evidence,
          summary,
          disabled: info.disabled,
          mathSelection: info.mathSelection,
        };
      },
      hit: (p) => board?.hit(p),
      draw(frame) {
        board = new Board(frame, frame.state.view === '3d');
        lab.draw(board, frame);
        board.done();
      },
    };
  };
}

export function editor(max: number, onInput: (v: number) => void) {
  const box = element('label', '', 'ad-range');
  const label = element('output');
  const slider = element('input');
  slider.type = 'range';
  slider.min = String(-max);
  slider.max = String(max);
  slider.step = '1';
  slider.oninput = () => onInput(slider.valueAsNumber);
  box.append(label, slider);
  return {
    box,
    show: (name: string, value: number, text: string) => {
      write(label, name + ' = ' + text);
      slider.setAttribute('aria-label', 'Edit ' + name);
      slider.value = String(value);
      slider.style.setProperty('--fill', ((value + max) / (2 * max)) * 100 + '%');
    },
  };
}
