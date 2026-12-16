import type { Manifest, State, Value } from './api.ts';

export function equations(signal: AbortSignal, pause: () => void) {
  const region = document.createElement('section');
  region.className = 'equations';
  region.setAttribute('aria-label', 'Key formulas');
  const identities = document.createElement('div');
  identities.className = 'identities';
  const numbers = document.createElement('div');
  numbers.className = 'calculation';
  region.append(identities, numbers);
  const sheet = document.createElement('dialog');
  sheet.className = 'math-sheet';
  sheet.setAttribute('aria-label', 'Enlarged formulas');
  document.body.append(sheet);
  signal.addEventListener(
    'abort',
    () => {
      sheet.close();
      sheet.remove();
    },
    { once: true },
  );
  const rules: { element: HTMLElement; field: string; values: Value[] }[] = [];
  let scene: Manifest;
  function enlarge() {
    pause();
    const title = document.createElement('h2');
    title.textContent = scene.title;
    const close = document.createElement('button');
    close.textContent = '×';
    close.setAttribute('aria-label', 'Close formulas');
    close.onclick = () => sheet.close();
    const head = document.createElement('div');
    head.className = 'panel-title';
    head.append(title, close);
    sheet.replaceChildren(head);
    for (const entry of identities.children) {
      if (entry.hasAttribute('hidden')) continue;
      const formula = document.createElement('section');
      const label = document.createElement('h3');
      label.textContent = entry.firstElementChild?.textContent ?? '';
      const expression = entry.querySelector('.expression')!;
      const copy = document.createElement('button');
      copy.textContent = 'Copy TeX';
      copy.onclick = async () => {
        const tex = expression.querySelector('annotation')?.textContent ?? '';
        try {
          await navigator.clipboard.writeText(tex);
          copy.textContent = 'Copied';
        } catch {
          const code = document.createElement('code');
          code.textContent = tex;
          copy.replaceWith(code);
        }
      };
      formula.append(label, expression.cloneNode(true), copy);
      sheet.append(formula);
    }
    sheet.append(numbers.cloneNode(true));
    if (scene.lesson) {
      const context = document.createElement('p');
      context.textContent = scene.lesson.theory;
      sheet.append(context);
    }
    sheet.showModal();
  }
  return {
    region,
    attach(active: Manifest) {
      sheet.close();
      scene = active;
      const equations = scene.math ?? [];
      region.hidden = !equations.length;
      rules.length = 0;
      identities.replaceChildren(
        ...equations.map(([label, html, condition]) => {
          const section = document.createElement('button');
          section.title = 'Enlarge formulas';
          section.onclick = enlarge;
          section.setAttribute('aria-haspopup', 'dialog');
          const name = document.createElement('span');
          name.className = 'formula-name';
          name.textContent = label;
          const value = document.createElement('span');
          value.className = 'expression';
          // The static fragment comes exclusively from the build's validated
          // KaTeX output. User-controlled values are always text.
          value.innerHTML = html;
          section.append(name, value);
          if (condition) {
            const [field, ...values] = condition;
            rules.push({ element: section, field, values });
          }
          return section;
        }),
      );
    },
    update(state: State, formula: string) {
      for (const { element, field, values } of rules) {
        const hidden = !values.includes(state[field]);
        if (hidden !== element.hidden) element.hidden = hidden;
      }
      if (numbers.textContent !== formula) numbers.textContent = formula;
      if (numbers.hidden === !!formula) numbers.hidden = !formula;
    },
  };
}
