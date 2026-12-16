const $ = id => document.getElementById(id);
export function fill(input) {
  const fraction = (input.valueAsNumber-input.min)/(input.max-input.min);
  input.style.setProperty('--fill',100*fraction+'%');
}

export function rename(name,label,symbol) {
  const input = $(name);
  const wrap = input.closest('label');
  wrap.firstChild.textContent = label;
  input.setAttribute('aria-label',label);
  const em = wrap.querySelector('em');
  if (em) em.textContent = symbol;
}

// Build controls once per family. Only the changed slider and its readout
// need touching during a drag.
export function controls(config,change,signal) {
  const update = new Map();
  for (const [group,defs] of [['parameters',config.parameters],['display-controls',config.display]]) {
    const parent = $(group);
    parent.replaceChildren();
    for (const [name,field] of Object.entries(defs ?? {})) {
      const label = document.createElement('label');
      label.textContent = field.label;
      if (field.symbol) {
        const em = document.createElement('em');
        em.textContent = field.symbol;
        label.append(em);
      }
      const input = document.createElement(field.options ? 'select' : 'input');
      input.id = name;
      input.setAttribute('aria-label',field.label);
      if (field.options) {
        label.classList.add('select-row');
        field.options.forEach((value,i)=>{
          const text = field.labels?.[i] ?? value.toLocaleString('en-US');
          input.add(new Option(text,value));
        });
        input.onchange = ()=>change(name,field.options[input.selectedIndex]);
        update.set(name,value=>input.value=value);
      } else if (typeof field.value==='boolean') {
        input.type = 'checkbox';
        input.setAttribute('role','switch');
        input.onchange = ()=>change(name,input.checked);
        update.set(name,value=>input.checked=value);
      } else {
        const output = document.createElement('output');
        output.id = 'out-'+name;
        output.htmlFor.add(name);
        label.append(output);
        input.type = 'range';
        input.min = field.min;
        input.max = field.max;
        input.step = field.step;
        const digits = String(field.step).split('.')[1]?.length ?? 0;
        const show = () => {
          output.value = input.valueAsNumber.toFixed(digits);
          fill(input);
        };
        input.oninput = () => { show(); change(name,input.valueAsNumber,true); };
        update.set(name,value=>{ input.value=value; show(); });
      }
      label.append(input);
      parent.append(label);
    }
  }
  $('seed-row').hidden = !config.seeded;
  $('seed-row').parentElement.hidden = !config.seeded && !Object.keys(config.display ?? {}).length;
  const views = document.querySelectorAll('[data-view]');
  for (const el of views) {
    const name = config.views[el.dataset.view];
    el.hidden = !name;
    if (name) el.title = name+' (v)';
    el.addEventListener('click',()=>change('view',el.dataset.view),{signal});
  }
  return state=>{
    for (const [name,show] of update) show(state[name]);
    for (const el of views) el.setAttribute('aria-pressed', el.dataset.view===state.view);
    $('views').hidden = Object.keys(config.views).length < 2;
    $('seed').textContent = config.seeded ? 'Seed '+state.seed : '';
    const gesture = state.view==='3d' ? 'orbit' : 'pan';
    const zoom = matchMedia('(pointer: coarse)').matches ? 'Pinch' : 'Scroll';
    $('hint').textContent = 'Drag to '+gesture+' · '+zoom+' to zoom';
  };
}
