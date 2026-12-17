import type { CreateContext } from '../../../runtime/api.ts';
import type { State } from '../../../runtime/api.ts';
export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  return e;
}
export function button(text: string, action: () => void, title = '') {
  const b = element('button', text);
  b.type = 'button';
  b.onclick = action;
  if (title) {
    b.title = title;
    b.setAttribute('aria-label', title);
  }
  return b;
}
export function text(e: Element, v: string) {
  if (e.textContent !== v) e.textContent = v;
}
export function metrics(parent: HTMLElement) {
  const title = element('h2'),
    list = element('dl');
  list.className = 'metrics';
  parent.append(title, list);
  return (name: string, items: [string, string][]) => {
    text(title, name);
    if (list.childElementCount !== items.length * 2)
      list.replaceChildren(...items.flatMap(() => [element('dt'), element('dd')]));
    items.forEach(([key, v], i) => {
      text(list.children[i * 2], key);
      text(list.children[i * 2 + 1], v);
    });
  };
}

type Transport = Pick<
  CreateContext<unknown, State>,
  'activity' | 'setSpeed' | 'openWithSettings' | 'focusPlot'
>;
export function toolbar(
  context: Transport,
  subject: string,
  sections: Record<string, string>,
  seek: (n: number) => void,
  end: number,
  picker?: { label: string; select: (value: string) => void },
) {
  const root = context.activity;
  root.classList.add('sa-bar');
  const menu = element('select');
  menu.setAttribute('aria-label', picker?.label ?? 'Inspect the same settings in another view');
  for (const [id, title] of Object.entries(sections)) menu.add(new Option(title, id));
  menu.value = subject;
  menu.onchange = () => {
    const id = menu.value;
    if (picker) picker.select(id);
    else {
      menu.value = subject;
      context.openWithSettings(id);
    }
  };
  const back = button('‹', () => seek(-1), 'Step back (,)'),
    step = button('Step ›', () => seek(1), 'Step forward (.)');
  const speed = element('select');
  speed.setAttribute('aria-label', 'Playback speed');
  for (const n of [0.125, 0.25, 0.5, 1, 2, 4, 8, 16])
    speed.add(
      new Option(n === 0.125 ? '⅛×' : n === 0.25 ? '¼×' : n === 0.5 ? '½×' : n + '×', String(n)),
    );
  speed.value = '1';
  speed.onchange = () => context.setSpeed(+speed.value);
  const tools = element('div');
  tools.className = 'sa-tools';
  const buttons = element('div');
  buttons.className = 'sa-steps';
  buttons.append(back, step, speed);
  root.append(menu, tools, buttons);
  return {
    menu,
    tools,
    update: (t: number) => {
      back.disabled = t <= 0;
      step.disabled = t >= end;
    },
  };
}
