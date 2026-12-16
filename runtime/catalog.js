import {pageSize as limit} from './schema.js';
const $ = id => document.getElementById(id);
const path = (page,q) => {
  const params = new URLSearchParams();
  if (q) params.set('q',q);
  if (page>1) params.set('page',page);
  return '#/catalog'+(params.size?'?'+params:'');
};

function link(entry,compact) {
  const a = document.createElement('a');
  a.href = '#/'+entry.id;
  if (!compact) {
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = entry.preview;
    a.append(img);
  }
  const h = document.createElement('h3');
  h.textContent = entry.title;
  const p = document.createElement('p');
  p.textContent = compact ? entry.tags.join(' · ') : entry.description;
  a.append(h,p);
  return a;
}

export async function browse(params,signal,session) {
  const search = $('search');
  const results = $('entries');
  search.value = params.get('q') || '';
  if (!matchMedia('(pointer: coarse)').matches) search.focus({preventScroll:true});
  let index, last = 0, timer;
  async function load(file) {
    const response = await fetch('./catalog/'+file+'.json',{signal,cache:'no-cache'});
    if (!response.ok) throw new Error('Page unavailable');
    return response.json();
  }

  async function draw(page) {
    const sequence = ++last;
    const q = search.value.trim();
    $('pages').hidden = true;
    results.replaceChildren();
    $('result-count').textContent = 'Loading experiments…';
    try {
      let total,pageSize,entries;
      if (q) {
        index ??= session.index ?? load('search').then(rows=>{
          session.index = rows.map(([id,title,tags])=>({
            id,title,tags,text:[id,title,...tags].join(' ').toLowerCase(),
          }));
          return session.index;
        });
        const terms = q.toLowerCase().split(/\s+/);
        const matches = (await index).filter(entry=>terms.every(term=>entry.text.includes(term)));
        total = matches.length;
        pageSize = limit;
        entries = matches.slice((page-1)*pageSize,page*pageSize);
      } else {
        ({total,pageSize,entries} = await load(page));
      }
      if (signal.aborted || sequence!==last) return;
      const pages = Math.ceil(total/pageSize);
      if (page>Math.max(1,pages)) throw new Error('Page unavailable');
      $('result-count').textContent = total
        ? total.toLocaleString('en-US')+(total===1 ? ' experiment' : ' experiments')
        : 'No experiments found. Try another name or topic.';
      results.classList.toggle('compact',!!q);
      results.replaceChildren(...entries.map(entry=>link(entry,!!q)));
      $('pages').hidden = pages <= 1;
      $('page-number').textContent = page+' / '+pages;
      $('prev-page').hidden = page === 1;
      $('next-page').hidden = page === pages;
      $('prev-page').href = path(page-1,q);
      $('next-page').href = path(page+1,q);
    } catch {
      if (signal.aborted || sequence!==last) return;
      index = null;
      const first = document.createElement('a');
      first.href = '#/catalog';
      first.textContent = 'View all experiments';
      $('result-count').replaceChildren('Couldn’t load this page. ',first);
    }
  }
  function update() {
    history.replaceState(null,'',path(1,search.value.trim()));
    return draw(1);
  }
  search.addEventListener('input',()=>{
    last++;
    clearTimeout(timer);
    timer = setTimeout(update,100);
  },{signal});
  document.addEventListener('keydown',async e=>{
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key==='Escape') {
      e.preventDefault();
      if (!search.value) $('return').click();
      else {
        clearTimeout(timer);
        search.value = '';
        update();
      }
      return;
    }
    if (e.target===search) {
      if (e.key==='Enter') {
        e.preventDefault();
        clearTimeout(timer);
        const ready = update();
        const sequence = last;
        await ready;
        if (!signal.aborted && sequence===last) results.firstElementChild?.click();
      }
      if (e.key==='ArrowDown') { e.preventDefault(); results.firstElementChild?.focus(); }
      return;
    }
    if (e.key==='/') { e.preventDefault(); search.focus(); }
    if (e.key==='j' || e.key==='k') {
      e.preventDefault();
      const current = e.target.closest('#entries a');
      if (e.key==='j') (current?.nextElementSibling ?? results.firstElementChild)?.focus();
      else (current?.previousElementSibling ?? results.lastElementChild)?.focus();
    }
  },{signal});
  signal.addEventListener('abort',()=>{clearTimeout(timer); results.replaceChildren();},{once:true});
  const n = Number(params.get('page'));
  await draw(Number.isSafeInteger(n) && n>0 ? n : 1);
}
