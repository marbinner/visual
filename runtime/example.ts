import type { State, Value } from './api.ts';
import type { Lesson } from './course.ts';

type Patch = Record<string, Value>;

// Both captions share one grid cell. Toggling an example must not move the
// chart, especially when the comparison is about scale or position.
export function example(apply: (values: Patch) => void) {
  const region = document.createElement('section');
  region.className = 'lesson-example';
  region.setAttribute('aria-label', 'Guided experiment');
  const question = document.createElement('h2');
  const run = document.createElement('button');
  run.title = 'Compare the example with your settings (e)';
  const caption = document.createElement('div');
  caption.setAttribute('aria-live', 'polite');
  const action = document.createElement('p'),
    notice = document.createElement('p');
  caption.append(action, notice);
  region.append(question, run, caption);
  let guide: Lesson['explore'] | undefined;
  let keys: string[] = [];
  let state: State;
  let baseline: Patch;
  let previous: Patch | undefined;
  let shown: boolean | undefined;
  function select(from: Patch) {
    const values: Patch = {};
    for (const key of keys) values[key] = from[key];
    return values;
  }
  function compare() {
    if (!guide) return;
    if (shown) {
      apply(previous ?? baseline);
    } else {
      previous = select(state);
      apply(guide.set);
    }
  }
  run.onclick = compare;
  return {
    region,
    compare,
    attach(lesson: Lesson | undefined, defaults: Patch) {
      guide = lesson?.explore;
      region.hidden = !guide;
      previous = undefined;
      shown = undefined;
      if (!guide) return;
      keys = Object.keys(guide.set);
      baseline = select(defaults);
      run.dataset.label = guide.label;
      question.textContent = guide.goal;
      action.textContent = guide.action;
      notice.textContent = guide.notice;
    },
    update(values: State) {
      if (!guide) return;
      state = values;
      let match = true;
      for (const key of keys)
        if (state[key] !== guide.set[key]) {
          match = false;
          break;
        }
      if (match === shown) return;
      shown = match;
      if (!shown) previous = undefined;
      action.setAttribute('aria-hidden', String(shown));
      notice.setAttribute('aria-hidden', String(!shown));
      run.textContent = shown ? (previous ? 'Restore' : 'See default') : guide.label;
      run.setAttribute('aria-pressed', String(shown));
    },
  };
}
