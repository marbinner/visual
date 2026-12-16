import type { Value } from './api.ts';
import { $ } from './dom.ts';
import { slug } from './schema.ts';

export type Lesson = {
  course: string;
  chapter: string;
  title: string;
  number: number;
  previous?: string;
  next?: string;
  explore: {
    goal: string;
    action: string;
    label: string;
    set: Record<string, Value>;
    notice: string;
  };
  formula: string;
  theory: string;
  simulate: string;
  steps: string[];
  question: string;
  choices: string[];
  answer: number;
  why: string;
};

export type Outline = {
  id: string;
  title: string;
  rows: { id: string; title: string; chapter: string; number: number }[];
};
export const indexURL = (id: string) => '#/catalog?course=' + id;
export const numberLabel = (n: number) => String(n).padStart(2, '0');
export const link = (id: string) => '#/' + id;

const progressKey = (id: string) => 'visual.solved.' + id;
export function solved(id: string) {
  try {
    return localStorage.getItem(progressKey(id)) === '1';
  } catch {
    return false;
  }
}
export function record(id: string) {
  try {
    localStorage.setItem(progressKey(id), '1');
  } catch {
    /* Progress is optional. */
  }
}

export async function outline(course: string, signal: AbortSignal) {
  if (!slug(course)) throw new Error('Invalid course');
  const response = await fetch('./catalog/course-' + course + '.json', { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error('This course is unavailable.');
  const data: Outline = await response.json();
  if (signal.aborted) return;
  const box = $('curriculum');
  const title = $('library-title');
  const done = data.rows.filter((row) => solved(row.id)).length;
  const next = data.rows.find((row) => !solved(row.id));
  title.textContent = data.title;
  document.title = data.title + ' · Visual';
  const intro = document.createElement('div');
  intro.className = 'course-intro';
  const label = document.createElement('span');
  label.textContent = done + ' of ' + data.rows.length + ' challenges solved';
  const meter = document.createElement('progress');
  meter.setAttribute('aria-label', 'Course progress');
  meter.max = data.rows.length;
  meter.value = done;
  const resume = document.createElement('a');
  resume.href = link((next ?? data.rows[0]).id);
  resume.textContent = (done === 0 ? 'Start learning' : next ? 'Continue' : 'Review') + ' →';
  intro.append(label, meter, resume);
  box.replaceChildren(intro);
  let section = document.createElement('section');
  let chapter = '';
  let count = 0;
  for (const row of data.rows) {
    if (row.chapter !== chapter) {
      section = document.createElement('section');
      chapter = row.chapter;
      const h = document.createElement('h3');
      h.textContent = chapter;
      section.append(h);
      box.append(section);
      count++;
    }
    const a = document.createElement('a');
    a.href = link(row.id);
    const num = document.createElement('span');
    num.textContent = numberLabel(row.number);
    const mark = document.createElement('span');
    mark.textContent = solved(row.id) ? '✓' : '→';
    if (solved(row.id)) {
      mark.className = 'passed';
      mark.setAttribute('aria-label', 'Solved');
    }
    a.append(num, row.title, mark);
    section.append(a);
  }
  $('result-count').textContent =
    data.rows.length + ' interactive lessons · ' + count + (count === 1 ? ' chapter' : ' chapters');
  const lessons = Array.from(box.querySelectorAll(':scope > section a'));
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === 'Escape') $('return').click();
      if (e.key === '/') {
        e.preventDefault();
        location.hash = '/catalog';
      }
      if (e.key === 'j' || e.key === 'k') {
        e.preventDefault();
        const current = lessons.findIndex((a) => a === document.activeElement);
        const target =
          current < 0 ? (e.key === 'j' ? 0 : lessons.length - 1) : current + (e.key === 'j' ? 1 : -1);
        (lessons[target] as HTMLElement | undefined)?.focus();
      }
    },
    { signal },
  );
  signal.addEventListener('abort', () => box.replaceChildren(), { once: true });
}
