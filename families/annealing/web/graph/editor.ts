import { element, button } from '../ui.ts';
import { edge, encode, names, nodes, pairs, type World } from './world.ts';

// Changes are drafted locally. Applying writes one validated graph to the
// shared state. Rewinding then reuses the seed, start and selected region.
export function editor(signal: AbortSignal, apply: (code: string) => void) {
  const dialog = element('dialog');
  dialog.className = 'sa-edit';
  dialog.setAttribute('aria-label', 'Edit graph');
  const header = element('div');
  header.className = 'panel-title';
  header.append(
    element('h2', 'Edit the state graph'),
    button('×', () => dialog.close(), 'Close editor'),
  );
  const top = element(
    'p',
    'Set the energy at each vertex. Choose a pair of letters to add or remove its undirected edge. A disconnected region may become unreachable.',
  );
  const fields = element('div');
  fields.className = 'sa-values';
  const energy = nodes.map((i) => {
    const wrap = element('label', names[i]);
    const input = element('input');
    input.type = 'number';
    input.min = '0';
    input.max = '15';
    input.step = '1';
    input.required = true;
    input.setAttribute('aria-label', 'Energy of ' + names[i]);
    wrap.append(input);
    fields.append(wrap);
    return input;
  });
  const grid = element('div');
  grid.className = 'sa-edges';
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', 'Edges');
  let links = 0;
  const info = element('div');
  info.className = 'sa-connectivity';
  const cells = pairs.map(([i, j]) => {
    const toggle = button(names[i] + names[j], () => {
      links ^= edge(i, j);
      update();
    });
    grid.append(toggle);
    return toggle;
  });
  function update() {
    const group = nodes.slice();
    let n = 0;
    pairs.forEach(([i, j], k) => {
      const on = !!(links & edge(i, j));
      cells[k].setAttribute('aria-pressed', String(on));
      if (!on) return;
      n++;
      const old = group[j];
      for (const v of nodes) if (group[v] === old) group[v] = group[i];
    });
    const groups = new Set(group).size;
    info.textContent = n + ' edges · ' + (groups === 1 ? 'Connected' : groups + ' separate components');
  }
  const footer = element('div');
  footer.className = 'sa-editor-actions';
  const commit = button('Apply graph', () => {
    for (const e of energy) if (!e.reportValidity()) return;
    apply(
      encode(
        energy.map((e) => +e.value),
        links,
      ),
    );
    dialog.close();
  });
  footer.append(
    button('Clear edges', () => {
      links = 0;
      update();
    }),
    button('All edges', () => {
      links = (1 << 28) - 1;
      update();
    }),
    commit,
  );
  dialog.append(
    header,
    top,
    element('h2', 'Energies · 0 to 15'),
    fields,
    element('h2', 'Linked neighbors'),
    grid,
    info,
    footer,
  );
  document.body.append(dialog);
  signal.addEventListener(
    'abort',
    () => {
      dialog.close();
      dialog.remove();
    },
    { once: true },
  );
  return (g: World) => {
    energy.forEach((e, i) => (e.value = String(g.energy[i])));
    links = g.links;
    update();
    dialog.showModal();
  };
}
