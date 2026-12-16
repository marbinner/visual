import type { Formula, Manifest, State, Value } from './api.ts';

function write(node: Element, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

// Reuse the cells so dragging a control doesn't rebuild the math panel.
function calculator(numbers: HTMLElement) {
  const matrix = document.createElement('span');
  matrix.className = 'matrix';
  const label = document.createElement('span');
  const grid = document.createElement('div');
  const suffix = document.createElement('span');
  matrix.append(label, grid, suffix);
  return (formula: Formula) => {
    if (numbers.hidden === !!formula) numbers.hidden = !formula;
    if (typeof formula === 'string') {
      if (numbers.firstElementChild) numbers.replaceChildren();
      write(numbers, formula);
      return;
    }
    const cols = formula.rows[0].length;
    if (grid.childElementCount !== formula.rows.length * cols) {
      grid.replaceChildren(
        ...formula.rows.flatMap((row, i) =>
          row.map((_, j) => {
            const cell = document.createElement('span');
            cell.setAttribute('aria-label', 'Row ' + (i + 1) + ', column ' + (j + 1));
            return cell;
          }),
        ),
      );
    }
    if (numbers.firstChild !== matrix) numbers.replaceChildren(matrix);
    grid.style.gridTemplateColumns = 'repeat(' + cols + ', auto)';
    write(label, formula.symbol + ' =');
    write(suffix, formula.suffix ?? '');
    formula.rows.forEach((row, i) =>
      row.forEach((entry, j) => write(grid.children[i * cols + j], entry)),
    );
  };
}

export function equations(signal: AbortSignal, pause: () => void) {
  const region = document.createElement('section');
  region.className = 'equations';
  region.setAttribute('aria-label', 'Key formulas');
  const identities = document.createElement('div');
  identities.className = 'identities';
  const numbers = document.createElement('div');
  numbers.className = 'calculation';
  const calculate = calculator(numbers);
  region.append(identities, numbers);
  const sheet = document.createElement('dialog');
  sheet.className = 'math-sheet';
  sheet.setAttribute('aria-label', 'Enlarged formulas');
  sheet.onclose = () => {
    if (!sheet.open) sheet.replaceChildren();
  };
  sheet.onclick = (e) => {
    if (e.target !== sheet) return;
    const { left, right, top, bottom } = sheet.getBoundingClientRect();
    if (e.clientX < left || e.clientX > right || e.clientY < top || e.clientY > bottom) sheet.close();
  };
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
  function enlarge(selected?: HTMLElement) {
    if (region.hidden) return;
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
    sheet.replaceChildren(head, numbers.cloneNode(true));
    let target: HTMLElement | undefined;
    for (const [index, entry] of Array.from(identities.children).entries()) {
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
      const reading = scene.math?.[index]?.[3];
      if (reading) {
        const note = document.createElement('p');
        note.textContent = reading;
        formula.append(note);
      }
      if (entry === selected) target = formula;
      sheet.append(formula);
    }
    if (scene.lesson && !sheet.querySelector('section p')) {
      const context = document.createElement('p');
      context.textContent = scene.lesson.theory;
      sheet.append(context);
    }
    sheet.showModal();
    sheet.scrollTop = 0;
    target?.scrollIntoView({ block: 'nearest' });
  }
  return {
    region,
    enlarge,
    attach(active: Manifest) {
      sheet.close();
      scene = active;
      const equations = scene.math ?? [];
      region.hidden = !equations.length;
      rules.length = 0;
      identities.replaceChildren(
        ...equations.map(([label, html, condition, reading]) => {
          const section = document.createElement('button');
          section.title = reading ? 'Explain this formula (f)' : 'Enlarge formulas (f)';
          section.onclick = () => enlarge(section);
          if (reading) section.className = 'has-reading';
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
    update(state: State, formula: Formula) {
      for (const { element, field, values } of rules) {
        const hidden = !values.includes(state[field]);
        if (hidden !== element.hidden) element.hidden = hidden;
      }
      calculate(formula);
    },
  };
}
