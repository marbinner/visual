import { outline, indexURL } from './course.ts';
import { $ } from './dom.ts';
import { pageSize as limit } from './schema.ts';
type Entry = { id: string; title: string; tags: string[]; description?: string; preview?: string };
type Row = [string, string, string[], string?];
type Page = {
  courses?: { id: string; title: string; size: number }[];
  total: number;
  pageSize: number;
  entries: Entry[];
};
type Index = Array<Entry & { text: string }>;
export type Session = { index?: Index };
const path = (page: number, q: string) => {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (page > 1) params.set('page', String(page));
  return '#/catalog' + (params.size ? '?' + params : '');
};

// Ignore punctuation in both the query and the entry. Pasting a question
// or typing "Students t" and "Matern" should find the same lessons.
function searchable(value: string) {
  return value
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function link(entry: Entry, compact: boolean) {
  const a = document.createElement('a');
  a.href = '#/' + entry.id;
  if (!compact && entry.preview) {
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = entry.preview;
    a.append(img);
  }
  const h = document.createElement('h3');
  h.textContent = entry.title;
  const p = document.createElement('p');
  p.textContent = entry.description ?? entry.tags.join(' · ');
  a.append(h, p);
  return a;
}

export async function browse(params: URLSearchParams, signal: AbortSignal, session: Session) {
  const search = $('search');
  const results = $('entries');
  const course = params.get('course');
  const courses = $('course-links');
  $('curriculum').hidden = !course;
  $('all-scenes').hidden = !course;
  $('library-title').textContent = 'Experiments';
  $('pages').hidden = true;
  courses.hidden = true;
  results.hidden = !!course;
  $('result-count').textContent = '';
  if (search.parentElement) search.parentElement.hidden = !!course;
  if (course) return outline(course, signal);
  search.value = params.get('q') || '';
  if (!matchMedia('(pointer: coarse)').matches) search.focus({ preventScroll: true });
  let index: Promise<Index> | Index | undefined,
    last = 0,
    timer: number | undefined;
  async function load<T>(file: string | number): Promise<T> {
    const response = await fetch('./catalog/' + file + '.json', { signal, cache: 'no-cache' });
    if (!response.ok) throw new Error('Page unavailable');
    return response.json();
  }

  async function draw(page: number) {
    const sequence = ++last;
    const q = search.value.trim();
    $('pages').hidden = true;
    results.replaceChildren();
    $('result-count').textContent = 'Loading experiments…';
    try {
      let total: number, pageSize: number, entries: Entry[];
      if (q) {
        index ??=
          session.index ??
          load<Row[]>('search').then((rows) => {
            session.index = rows.map(([id, title, tags, goal]) => ({
              id,
              title,
              tags,
              description: goal,
              text: searchable([id, title, ...tags, goal].join(' ')),
            }));
            return session.index;
          });
        const terms = (searchable(q) || q).split(/\s+/);
        const matches = (await index).filter((entry) =>
          terms.every((term) => entry.text.includes(term)),
        );
        total = matches.length;
        pageSize = limit;
        entries = matches.slice((page - 1) * pageSize, page * pageSize);
      } else {
        const data = await load<Page>(page);
        if (signal.aborted || sequence !== last) return;
        ({ total, pageSize, entries } = data);
        courses.replaceChildren(
          ...(data.courses ?? []).map(({ id, title, size }) => {
            const a = document.createElement('a');
            a.href = indexURL(id);
            a.textContent = title + ' · ' + size + ' lessons →';
            return a;
          }),
        );
      }
      if (signal.aborted || sequence !== last) return;
      courses.hidden = !!q || !courses.childElementCount;
      const pages = Math.ceil(total / pageSize);
      if (page > Math.max(1, pages)) throw new Error('Page unavailable');
      $('result-count').textContent = total
        ? total.toLocaleString('en-US') + (total === 1 ? ' experiment' : ' experiments')
        : 'No experiments found. Try a topic or a few words from the question.';
      results.classList.toggle('compact', !!q);
      results.replaceChildren(...entries.map((entry) => link(entry, !!q)));
      $('pages').hidden = pages <= 1;
      $('page-number').textContent = page + ' / ' + pages;
      $('prev-page').hidden = page === 1;
      $('next-page').hidden = page === pages;
      $('prev-page').href = path(page - 1, q);
      $('next-page').href = path(page + 1, q);
    } catch {
      if (signal.aborted || sequence !== last) return;
      index = undefined;
      const first = document.createElement('a');
      first.href = '#/catalog';
      first.textContent = 'View all experiments';
      $('result-count').replaceChildren('Couldn’t load this page. ', first);
    }
  }
  function update() {
    history.replaceState(null, '', path(1, search.value.trim()));
    return draw(1);
  }
  search.addEventListener(
    'input',
    () => {
      last++;
      clearTimeout(timer);
      timer = setTimeout(update, 100);
    },
    { signal },
  );
  document.addEventListener(
    'keydown',
    async (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (!search.value) $('return').click();
        else {
          clearTimeout(timer);
          search.value = '';
          update();
        }
        return;
      }
      if (e.target === search) {
        if (e.key === 'Enter') {
          e.preventDefault();
          clearTimeout(timer);
          const ready = update();
          const sequence = last;
          await ready;
          if (!signal.aborted && sequence === last) results.querySelector('a')?.click();
        }
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          results.querySelector('a')?.focus();
        }
        return;
      }
      if (e.key === '/') {
        e.preventDefault();
        search.focus();
      }
      if (e.key === 'j' || e.key === 'k') {
        e.preventDefault();
        const current = e.target instanceof Element ? e.target.closest('#entries a') : null;
        const next =
          e.key === 'j'
            ? (current?.nextElementSibling ?? results.firstElementChild)
            : (current?.previousElementSibling ?? results.lastElementChild);
        if (next instanceof HTMLElement) next.focus();
      }
    },
    { signal },
  );
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timer);
      results.replaceChildren();
    },
    { once: true },
  );
  const n = Number(params.get('page'));
  await draw(Number.isSafeInteger(n) && n > 0 ? n : 1);
}
