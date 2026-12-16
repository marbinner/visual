import { slug } from '../runtime/schema.ts';

// A lesson is opt-in. Build links from order, keeping other lessons out of
// the current scene's payload and the full outline off the initial route.
export function courses(scenes) {
  const groups = new Map();
  const reviews = new Map();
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
    if (lesson.review !== undefined) {
      const refs = lesson.review;
      if (!Array.isArray(refs) || !refs.every(slug) || new Set(refs).size !== refs.length)
        throw new Error(id + ': invalid review links');
      reviews.set(id, refs);
    }
    if (!groups.has(course)) groups.set(course, []);
    groups.get(course).push({ id, title: scene.title, chapter, number, goal: example.goal });
  }
  const links = new Map();
  const outlines = [];
  for (const [id, rows] of groups) {
    rows.sort((a, b) => a.number - b.number);
    const title = id.replaceAll('-', ' ').replace(/^./, (s) => s.toUpperCase()) + ' course';
    const topics = new Map(rows.map((row) => [row.id, row.title]));
    for (const [i, row] of rows.entries()) {
      if (row.number === rows[i - 1]?.number)
        throw new Error('Duplicate lesson ' + row.number + ' in ' + id);
      const review = reviews.get(row.id)?.map((target) => {
        if (target === row.id || !topics.has(target))
          throw new Error(row.id + ': invalid review link ' + target);
        return { id: target, title: topics.get(target) };
      });
      links.set(row.id, { title, previous: rows[i - 1]?.id, next: rows[i + 1]?.id, review });
    }
    outlines.push({ id, title, rows });
  }
  return { outlines, links };
}
