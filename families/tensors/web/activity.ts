import { direction, expansion, grade, hint, question, solution } from './drills.ts';
import { button, field, node } from './elements.ts';
import { summands } from './inspector.ts';
import type { Calculation, Drill } from './model.ts';
import { productText } from './pattern.ts';

interface Actions {
  refresh: () => void;
  focusPlot: () => void;
  term: (delta: number) => void;
  next: () => void;
  choose: (cell: number) => void;
  record: (first: boolean) => void;
}

export function activity(host: HTMLElement, actions: Actions) {
  let c: Calculation,
    task: Drill | 'explore',
    mode: 'ask' | 'solved' | 'shown' = 'ask';
  // Local only. Switching coordinates must not clear hints, count a retry
  // twice or put any answers into a shared link.
  const guided = new Set<number>(),
    graded = new Set<number>();
  const filled = new Map<number, 'solved' | 'shown'>();
  let filling = false,
    focusNext = false;
  const key = () => (task === 'entry' ? c.cell : 0);
  const nextEmpty = () => {
    if (filling)
      for (let i = 1; i < c.count; i++) {
        const candidate = (c.cell + i) % c.count;
        if (!filled.has(candidate)) return candidate;
      }
    return undefined;
  };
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
  answer.enterKeyHint = 'done';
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
    guided.add(key());
    if (task !== 'explore') message(hint(task, c), 'hint');
    answer.focus();
  });
  const reveal = button('Show solution', () => finish(false));
  const advance = button('Skip', () => {
    const empty = nextEmpty();
    if (empty !== undefined) {
      focusNext = true;
      actions.choose(empty);
      return;
    }
    const again = task !== 'explore';
    actions.next();
    if (again) answer.focus();
  });
  controls.append(negative, answer, check);
  tools.append(help, reveal, advance);
  const meter = node('span', 'tensor-complete');
  const header = node('div', 'tensor-question');
  header.append(prompt, meter);
  const result = node('p', 'tensor-feedback');
  result.setAttribute('role', 'status');
  result.id = 'tensor-feedback';
  answer.setAttribute('aria-describedby', result.id + ' summary');
  const response = node('div', 'tensor-response');
  const method = node('p', 'tensor-method');
  response.append(result, method);
  form.append(header, controls, tools, response);
  box.append(form, row);
  host.append(box);
  function message(s: string, kind = '') {
    if (result.textContent !== s) result.textContent = s;
    result.hidden = !s;
    result.dataset.kind = kind;
  }
  function record(first: boolean) {
    if (!graded.has(key())) actions.record(first);
    graded.add(key());
  }
  function finish(ok: boolean) {
    record(ok && !guided.has(key()));
    mode = ok ? 'solved' : 'shown';
    if (filling) filled.set(c.cell, mode);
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
    visible: (index: number) => (filling ? filled.has(index) : task === 'explore' || mode !== 'ask'),
    focus() {
      if (task === 'explore' || mode !== 'ask') advance.focus();
      else answer.focus();
    },
    update(
      data: Calculation,
      current: Drill | 'explore' | 'fill',
      fresh: boolean,
      signed: boolean,
      explanation: string,
    ) {
      const newTarget = !fresh && c && c.cell !== data.cell;
      c = data;
      filling = current === 'fill';
      task = current === 'fill' ? 'entry' : current;
      if (fresh) {
        graded.clear();
        guided.clear();
        filled.clear();
        focusNext = false;
      }
      if (fresh || (newTarget && task === 'entry' && (filling || mode === 'ask'))) {
        mode = filled.get(c.cell) ?? 'ask';
        status = mode === 'solved' ? 'Solved' : mode === 'shown' ? 'Solution' : '';
        answer.value = '';
        if (task !== 'explore') message(direction(task, c), 'direction');
      } else if (newTarget && task === 'entry') status = 'Inspecting';
      meter.hidden = !filling;
      if (filling) {
        const solved = [...filled.values()].filter((v) => v === 'solved').length;
        meter.textContent =
          filled.size +
          ' / ' +
          c.count +
          ' filled' +
          (filled.size > solved ? ' · ' + solved + ' solved' : '');
      }
      const open = task === 'explore' || mode !== 'ask';
      const arithmetic = inspecting();
      box.dataset.state = open ? 'worked' : 'practice';
      row.hidden = !arithmetic;
      if (arithmetic) {
        pos.textContent = c.terms ? 'Term ' + (c.term + 1) + ' / ' + c.terms : 'Off diagonal';
        prev.disabled = next.disabled = c.terms <= 1;
        expression.textContent = summands(c, open);
      }
      method.hidden = !open;
      if (open) method.textContent = explanation;
      controls.hidden = help.hidden = reveal.hidden = open;
      advance.textContent =
        nextEmpty() !== undefined
          ? open
            ? 'Next cell →'
            : 'Skip cell'
          : open
            ? task === 'explore'
              ? 'New values'
              : 'Next exercise →'
            : 'Skip';
      advance.className = open ? 'tensor-primary' : '';
      prompt.className = open ? 'tensor-solution' : '';
      if (task !== 'explore' && !open) {
        const [label, example] = question(task, c);
        if (task === 'entry') {
          prompt.replaceChildren('Find ', node('strong', '', label.slice(5)));
        } else prompt.textContent = label;
        answer.placeholder = example;
        answer.inputMode = task === 'entry' || task === 'terms' ? 'numeric' : 'text';
        negative.hidden = task !== 'entry' || !signed;
        if (focusNext) {
          focusNext = false;
          answer.focus();
        }
      } else {
        const d = task === 'explore' ? 'entry' : task;
        prompt.textContent = (status ? status + ' · ' : '') + solution(d, c);
        const entry = solution('entry', c);
        result.dataset.kind = 'answer';
        result.replaceChildren(d === 'entry' ? '' : entry + '   ·   ');
        const parts = expansion(c);
        if (parts) {
          parts.forEach((part, i) => {
            const negative = i > 0 && part.startsWith('-');
            if (i) result.append(negative ? ' − ' : ' + ');
            result.append(node(i === c.term ? 'mark' : 'span', '', negative ? part.slice(1) : part));
          });
        } else
          result.append(
            productText(c.factors(c.term)) + '  (term ' + (c.term + 1) + ' of ' + c.terms + ')',
          );
      }
    },
  };
}
