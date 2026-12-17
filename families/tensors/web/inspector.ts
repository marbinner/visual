import { backwardControls, tutor, explain } from './backward.ts';
import { button, field, node } from './elements.ts';
import { operations, type Calculation, type State } from './model.ts';
import { bindings, indices, location, offset, parse, shapeText, type Plan } from './pattern.ts';

function editor(apply: (spec: string) => void) {
  const form = node('form', 'tensor-edit');
  const label = node('label', '', 'Einsum expression');
  const input = field('Einsum expression');
  label.append(input);
  const choices = node('div', 'axis-lengths'),
    status = node('p', 'tensor-error');
  status.setAttribute('role', 'status');
  const submit = node('button', '', 'Apply');
  submit.type = 'submit';
  const notes = node('p', '', '1–3 inputs · Up to 4 axes each. Use the same letter for matching axes.');
  const dims = new Map<string, number>();
  form.append(label, choices, notes, status, submit);
  function update() {
    choices.replaceChildren();
    status.textContent = '';
    try {
      const { labels } = parse(input.value);
      for (const key of labels) {
        const el = node('label', '', key);
        const pick = node('select');
        pick.setAttribute('aria-label', 'Length of ' + key);
        for (let n = 1; n <= 4; n++) pick.add(new Option(String(n), String(n)));
        pick.value = String(dims.get(key) ?? 2);
        pick.onchange = () => dims.set(key, Number(pick.value));
        el.append(pick);
        choices.append(el);
      }
      submit.disabled = false;
    } catch (error) {
      status.textContent = (error as Error).message;
      submit.disabled = true;
    }
  }
  input.oninput = update;
  form.onsubmit = (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    const { code, labels } = parse(input.value);
    apply(code + ':' + [...labels].map((k) => dims.get(k) ?? 2).join(''));
  };
  return {
    form,
    open(p: Plan) {
      input.value = p.code;
      dims.clear();
      for (const k of p.labels) dims.set(k, p.dimensions[k]);
      update();
      input.focus();
      input.select();
    },
  };
}

export function inspector(
  host: HTMLElement,
  side: HTMLElement,
  choose: (value: number) => void,
  customize: (code: string) => void,
  panel: (open: boolean) => void,
  action: Parameters<typeof backwardControls>[0],
) {
  const box = node('div', 'tensor-inspector');
  const slots = node('div', 'tensor-coordinates');
  const caption = node('h2', '', 'Output cell'),
    coords = node('div', 'axis-lengths');
  const origin = node('span', '', 'Indices start at 0');
  const grad = backwardControls(action);
  slots.append(caption, grad.wrt, coords, origin, grad.incoming);
  const facts = node('div', 'tensor-facts');
  const note = node('p', 'tensor-note');
  const edit = editor(customize);
  function startEdit() {
    panel(true);
    edit.form.hidden = false;
    edit.open(active.original);
  }
  const copy = button('Customize expression', startEdit);
  const help = node('details');
  const body = node('p');
  help.append(node('summary', '', 'How to read the grids'), body);
  body.textContent =
    'In A[1, j, k], the first axis is fixed at 1. Row and column labels give the other indices. A solid cell supplies the current term. Outlines show the other entries used in the sum. Select any output cell to trace it.';
  const stats = node('p', 'tensor-stats');
  const reset = button(
    'Clear',
    () => {
      if (reset.textContent === 'Clear') {
        reset.textContent = 'Confirm';
      } else {
        progress = { first: 0, total: 0, streak: 0 };
        save();
        reset.textContent = 'Clear';
      }
    },
    'Clear practice score',
  );
  reset.onblur = () => {
    reset.textContent = 'Clear';
  };
  const score = node('div', 'tensor-score');
  score.append(stats, reset);
  const close = button('Back to practice', () => {
    edit.form.hidden = true;
    panel(false);
  });
  box.append(edit.form, facts, note, help, close);
  const links = node('div', 'tensor-links');
  const learn = node('a', '', 'Learn ↗');
  learn.title = 'Open a related lesson';
  links.append(copy, learn);
  side.append(links, slots, score);
  host.append(box);
  const key = 'visual.tensors.v1';
  let progress = { first: 0, total: 0, streak: 0 };
  try {
    const raw = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (
      raw &&
      [raw.first, raw.total, raw.streak].every((v) => Number.isSafeInteger(v) && v >= 0) &&
      raw.first <= raw.total &&
      raw.streak <= raw.first
    )
      progress = { total: raw.total, first: raw.first, streak: raw.streak };
  } catch {
    /* Local scores are optional. */
  }
  function show() {
    stats.textContent =
      'First try ' + progress.first + ' / ' + progress.total + ' · Streak ' + progress.streak;
    reset.hidden = progress.total === 0;
  }
  function save() {
    try {
      localStorage.setItem(key, JSON.stringify(progress));
    } catch {
      /* Allow private practice. */
    }
    show();
  }
  show();
  let active: Calculation,
    fields: HTMLSelectElement[] = [];
  return {
    edit: startEdit,
    record(first: boolean) {
      progress.total++;
      if (first) {
        progress.first++;
        progress.streak++;
      } else progress.streak = 0;
      save();
    },
    update(
      s: Readonly<State>,
      c: Calculation,
      inspect: boolean,
      answers: boolean,
      fresh: boolean,
      writing: boolean,
    ) {
      active = c;
      const { p, cell } = c;
      learn.href = tutor(s, c);
      learn.hidden = writing;
      grad.show(s, c);
      caption.hidden = origin.hidden = c.wrt >= 0;
      const customized = s.operation === 'custom';
      if (fresh || writing) edit.form.hidden = true;
      copy.hidden = writing;
      copy.textContent = customized ? 'Edit expression' : 'Customize expression';
      if (fresh) {
        fields = [];
        coords.replaceChildren();
        for (const [idx, k] of [...p.output].entries()) {
          const label = node('label', '', k);
          const sel = node('select');
          sel.setAttribute(
            'aria-label',
            'Output index ' +
              k +
              (p.output.lastIndexOf(k) !== p.output.indexOf(k) ? ' axis ' + idx : ''),
          );
          for (let n = 0; n < p.dimensions[k]; n++) sel.add(new Option(String(n), String(n)));
          sel.onchange = () =>
            choose(
              offset(
                active.p,
                active.p.output,
                fields.map((input) => Number(input.value)),
              ),
            );
          label.append(sel);
          coords.append(label);
          fields.push(sel);
        }
      }
      const values = indices(p, p.output, cell);
      fields.forEach((f, i) => (f.value = String(values[i])));
      slots.hidden = !inspect || p.output.length === 0;
      origin.textContent = 'Indices start at 0';
      facts.replaceChildren();
      const details = p.inputs.map((axes, i) => [
        c.names[i] + ' axes',
        axes.split('').join(' · ') || 'Scalar',
      ]);
      if (answers) {
        details.push(
          ['Output', shapeText(p, p.output)],
          ['Summed', p.reduced.split('').join(' · ') || 'None'],
        );
      }
      for (const [label, value] of details) {
        const line = node('div');
        line.append(node('span', '', label), node('strong', '', value));
        facts.append(line);
      }
      note.hidden = !answers;
      note.textContent = answers ? (c.wrt >= 0 ? explain(c) : operations[s.operation][2]) : '';
      score.hidden = s.task === 'explore';
    },
  };
}

export function summands(c: Calculation, show: boolean) {
  const { p, term, at } = c;
  if (!c.terms) return 'Repeated indices must agree';
  const fixed = bindings(p, p.reduced, term);
  const factors = p.inputs.map((axes, i) => location(p, c.names[i], axes, at(term, i)));
  let text = (fixed ? fixed + '   ·   ' : '') + factors.join(' × ');
  if (show) {
    const product = (t: number) => c.factors(t).reduce((prod, x) => prod * x, 1);
    text += ' = ' + product(term);
    if (c.terms > 1) {
      let sum = 0;
      for (let i = 0; i <= term; i++) sum += product(i);
      text += '   ·   Running sum ' + sum;
    }
  }
  return text;
}
