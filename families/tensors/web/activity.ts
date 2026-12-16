import { expansion, grade, hint, question, solution } from './drills.ts';
import { button, field, node } from './elements.ts';
import { summands } from './inspector.ts';
import type { Calculation, Drill } from './model.ts';

interface Actions {
  refresh: () => void;
  focusPlot: () => void;
  term: (delta: number) => void;
  next: () => void;
  record: (first: boolean) => void;
}

export function activity(host: HTMLElement, actions: Actions) {
  let c: Calculation,
    task: Drill | 'explore',
    mode: 'ask' | 'solved' | 'shown' = 'ask';
  let guided = false,
    graded = false;
  let status = '';
  const box = node('div', 'tensor-activity');
  const row = node('div', 'tensor-terms');
  const prev = button('‹', () => actions.term(-1), 'Previous term');
  const next = button('›', () => actions.term(1), 'Next term');
  const pos = node('span');
  const expression = node('code');
  const track = node('div');
  track.append(prev, pos, next);
  row.append(track, expression);
  const form = node('form', 'tensor-form');
  const answer = field('Your answer');
  answer.id = 'tensor-answer';
  const prompt = node('label');
  prompt.htmlFor = answer.id;
  const controls = node('div', 'tensor-attempt');
  const check = node('button', 'tensor-primary', 'Check');
  check.type = 'submit';
  const negative = button(
    '±',
    () => {
      answer.value = answer.value.startsWith('-') ? answer.value.slice(1) : '-' + answer.value;
      answer.focus();
    },
    'Toggle minus sign',
  );
  const tools = node('div', 'tensor-help');
  const help = button('Hint', () => {
    guided = true;
    if (task !== 'explore') message(hint(task, c), 'hint');
    answer.focus();
  });
  const reveal = button('Show solution', () => finish(false));
  const advance = button('Skip', () => {
    const again = task !== 'explore';
    actions.next();
    if (again) answer.focus();
  });
  controls.append(negative, answer, check);
  tools.append(help, reveal, advance);
  form.append(prompt, controls, tools);
  const result = node('p', 'tensor-feedback');
  result.setAttribute('role', 'status');
  result.id = 'tensor-feedback';
  answer.setAttribute('aria-describedby', result.id + ' summary');
  box.append(row, form, result);
  host.append(box);
  function message(s: string, kind = '') {
    if (result.textContent !== s) result.textContent = s;
    result.hidden = !s;
    result.dataset.kind = kind;
  }
  function record(first: boolean) {
    if (!graded) actions.record(first);
    graded = true;
  }
  function finish(ok: boolean) {
    record(ok && !guided);
    mode = ok ? 'solved' : 'shown';
    status = ok ? 'Correct' : 'Solution';
    actions.refresh();
    advance.focus({ preventScroll: true });
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    if (task === 'explore' || mode !== 'ask') return;
    const verdict = grade(task, c, answer.value);
    if (verdict.kind === 'correct') {
      finish(true);
      return;
    }
    if (verdict.kind === 'retry') record(false);
    message((verdict.kind === 'retry' ? 'Try again. ' : '') + verdict.text, verdict.kind);
    answer.focus();
    answer.select();
  };
  answer.onkeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      actions.focusPlot();
    }
  };
  const inspecting = () => mode !== 'ask' || task === 'entry' || task === 'explore';
  return {
    inspecting,
    answers: () => task === 'explore' || mode !== 'ask',
    focus() {
      if (task === 'explore' || mode !== 'ask') advance.focus();
      else answer.focus();
    },
    update(data: Calculation, current: Drill | 'explore', fresh: boolean, signed: boolean) {
      const newTarget = !fresh && c && c.cell !== data.cell;
      c = data;
      task = current;
      if (fresh || (newTarget && task === 'entry' && mode === 'ask')) {
        mode = 'ask';
        guided = false;
        graded = false;
        status = '';
        answer.value = '';
        message('');
      }
      if (newTarget && task === 'entry' && mode !== 'ask') status = 'Inspecting';
      const open = task === 'explore' || mode !== 'ask';
      const arithmetic = inspecting();
      row.hidden = !arithmetic;
      if (arithmetic) {
        pos.textContent = 'Term ' + (c.term + 1) + ' / ' + c.terms;
        prev.disabled = next.disabled = c.terms === 1;
        expression.textContent = summands(c, open);
      }
      controls.hidden = help.hidden = reveal.hidden = open;
      advance.textContent = open ? (task === 'explore' ? 'New values' : 'Next exercise →') : 'Skip';
      advance.className = open ? 'tensor-primary' : '';
      prompt.className = open ? 'tensor-solution' : '';
      if (task !== 'explore' && !open) {
        const [label, example] = question(task, c);
        prompt.textContent = label;
        answer.placeholder = example;
        answer.inputMode = task === 'entry' || task === 'terms' ? 'numeric' : 'text';
        negative.hidden = task !== 'entry' || !signed;
      } else {
        const d = task === 'explore' ? 'entry' : task;
        prompt.textContent = (status ? status + ' · ' : '') + solution(d, c);
        const entry = solution('entry', c);
        const detail = expansion(c);
        message((d === 'entry' ? '' : entry + '   ·   ') + detail, 'answer');
      }
    },
  };
}
