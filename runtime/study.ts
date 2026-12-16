import type { Formula, Manifest, State, Value } from './api.ts';
import { indexURL, link, numberLabel, record, solved } from './course.ts';
import { $ } from './dom.ts';
import { equations } from './equations.ts';
import { example } from './example.ts';

const modes = ['Explore', 'Theory', 'Simulate', 'Derive', 'Challenge'];

function button(label: string, run: () => void) {
  const el = document.createElement('button');
  el.textContent = label;
  el.onclick = run;
  return el;
}
function text(tag: string, value: string) {
  const el = document.createElement(tag);
  el.textContent = value;
  return el;
}

export function study(
  signal: AbortSignal,
  pause: () => void,
  apply: (values: Record<string, Value>) => void,
) {
  const box = $('study');
  const bar = document.createElement('div');
  bar.className = 'lesson-bar';
  const body = document.createElement('div');
  body.className = 'lesson-body';
  const index = document.createElement('a');
  index.className = 'lesson-index';
  const previous = document.createElement('a'),
    next = document.createElement('a');
  previous.textContent = '‹';
  next.textContent = '›';
  const title = document.createElement('span');
  title.className = 'lesson-name';
  const chooser = document.createElement('select');
  chooser.setAttribute('aria-label', 'Lesson mode');
  chooser.onchange = () => show(chooser.selectedIndex);
  const tabs = modes.map((label, i) => {
    chooser.add(new Option(label, String(i)));
    return button(label, () => show(i));
  });
  const group = document.createElement('div');
  group.className = 'lesson-tabs';
  group.append(...tabs);
  bar.append(previous, index, next, title, group, chooser);
  const math = equations(signal, pause);
  const demo = example(apply);
  box.replaceChildren(bar, demo.region, math.region, body);
  signal.addEventListener(
    'abort',
    () => {
      box.hidden = true;
      box.replaceChildren();
      delete $('explorer').dataset.study;
    },
    { once: true },
  );
  let scene: Manifest;
  let current = 0;
  const live = document.createElement('output');
  let observation = '';
  function update() {
    const value = observation;
    if (live.textContent !== value) live.textContent = value;
    live.hidden = !value;
  }
  function show(mode: number) {
    const lesson = scene.lesson;
    if (!lesson) return;
    current = mode;
    chooser.selectedIndex = mode;
    tabs.forEach((button, i) => button.setAttribute('aria-pressed', String(i === mode)));
    body.replaceChildren();
    body.hidden = mode === 0;
    demo.region.hidden = mode !== 0 || !lesson.explore;
    $('explorer').dataset.study = mode === 0 ? 'closed' : 'open';
    if (mode === 1) {
      if (!scene.math) body.append(text('strong', lesson.formula));
      body.append(text('p', lesson.theory));
    } else if (mode === 2) {
      body.append(text('p', lesson.simulate), live);
      if (!$('seed-row').hidden) body.append(button('Run again', () => $('sample').click()));
    } else if (mode === 3) {
      let step = 0;
      const line = document.createElement('p');
      const back = button('Back', () => {
        step--;
        draw();
      });
      const forward = button('Next step', () => {
        step++;
        draw();
      });
      const draw = () => {
        line.replaceChildren(
          text('b', step + 1 + ' / ' + lesson.steps.length + '   '),
          lesson.steps[step],
        );
        back.disabled = step === 0;
        forward.disabled = step === lesson.steps.length - 1;
      };
      draw();
      if (!scene.math) body.append(text('strong', lesson.formula));
      body.append(line, back, forward);
    } else if (mode === 4) {
      const result = document.createElement('p');
      result.setAttribute('role', 'status');
      const answers = lesson.choices.map((choice, i) =>
        button(choice, () => {
          const correct = i === lesson.answer;
          answers.forEach((b, k) => {
            b.dataset.result = k === i ? (correct ? 'yes' : 'no') : '';
          });
          if (correct) {
            record(scene.id);
            index.classList.add('passed');
          }
          result.textContent = correct
            ? 'Correct. ' + lesson.why
            : 'Try again. Check the theory or change the parameters.';
        }),
      );
      body.append(text('p', lesson.question), ...answers, result);
    }
    body.scrollTop = 0;
    update();
  }
  function go(el: HTMLAnchorElement, id: string | undefined, label: string) {
    el.hidden = !id;
    if (id) el.href = link(id);
    else el.removeAttribute('href');
    el.title = label;
    el.setAttribute('aria-label', label);
  }
  return {
    attach(active: Manifest, params: URLSearchParams, defaults: State) {
      scene = active;
      const lesson = scene.lesson;
      demo.attach(lesson, defaults);
      math.attach(scene);
      box.hidden = !lesson && math.region.hidden;
      bar.hidden = !lesson;
      body.hidden = true;
      current = 0;
      observation = '';
      if (!lesson) {
        delete $('explorer').dataset.study;
        return;
      }
      index.href = indexURL(lesson.course);
      index.textContent = lesson.title + ' · ' + numberLabel(lesson.number);
      index.title = 'Open ' + lesson.title;
      index.classList.toggle('passed', solved(scene.id));
      title.textContent = lesson.chapter === scene.title ? '' : lesson.chapter;
      go(previous, lesson.previous, 'Previous lesson');
      go(next, lesson.next, 'Next lesson');
      show(
        Math.max(
          0,
          modes.findIndex((value) => value.toLowerCase() === params.get('mode')),
        ),
      );
    },
    update(state: State, formula: Formula = '', evidence = '') {
      demo.update(state);
      math.update(state, formula);
      observation = evidence;
      if (current === 2) update();
    },
    snapshot() {
      return current ? '&mode=' + modes[current].toLowerCase() : '';
    },
    commands: {
      compare: () => {
        if (!scene.lesson?.explore) return;
        if (current !== 0) show(0);
        demo.compare();
      },
      cycle: () => {
        if (scene.lesson) show((current + 1) % modes.length);
      },
      previous: () => {
        if (scene.lesson?.previous) previous.click();
      },
      next: () => {
        if (scene.lesson?.next) next.click();
      },
    },
  };
}
