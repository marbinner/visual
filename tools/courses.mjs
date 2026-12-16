import { slug } from '../runtime/schema.ts';

// A lesson is opt-in. Build links from order, keeping other lessons out of
// the current scene's payload and the full outline off the initial route.
export function courses(scenes) {
  const groups = new Map();
  const text = (v) => typeof v === 'string' && v.trim().length > 0;
  const list = (v) => Array.isArray(v) && v.length >= 2 && v.every(text);
  for (const { id, scene, lesson } of scenes) {
    if (!lesson) continue;
    const { course, chapter, number, formula, theory, simulate, steps, question, choices, answer, why } =
      lesson;
    const example = lesson.explore;
    if (
      !example ||
      ![example.goal, example.action, example.label, example.notice].every(text) ||
      !example.set ||
      typeof example.set !== 'object' ||
      Array.isArray(example.set) ||
      !Object.keys(example.set).length ||
      !slug(course) ||
      !Number.isSafeInteger(number) ||
      number < 1 ||
      ![chapter, formula, theory, simulate, question, lesson.hint, why].every(text) ||
      !list(steps) ||
      !list(choices) ||
      new Set(choices).size !== choices.length ||
      !Number.isInteger(answer) ||
      answer < 0 ||
      answer >= choices.length
    ) {
      throw new Error(id + ': invalid lesson');
    }
    if (!groups.has(course)) groups.set(course, []);
    groups.get(course).push({ id, title: scene.title, chapter, number, goal: example.goal });
  }
  const links = new Map();
  const outlines = [];
  for (const [id, rows] of groups) {
    rows.sort((a, b) => a.number - b.number);
    const title = id.replaceAll('-', ' ').replace(/^./, (s) => s.toUpperCase()) + ' course';
    for (const [i, row] of rows.entries()) {
      if (row.number === rows[i - 1]?.number)
        throw new Error('Duplicate lesson ' + row.number + ' in ' + id);
      links.set(row.id, { title, previous: rows[i - 1]?.id, next: rows[i + 1]?.id });
    }
    outlines.push({ id, title, rows });
  }
  return { outlines, links };
}
