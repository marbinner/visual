export function node<K extends keyof HTMLElementTagNameMap>(tag: K, classes = '', text = '') {
  const el = document.createElement(tag);
  if (classes) el.className = classes;
  if (text) el.textContent = text;
  return el;
}
export function button(text: string, run: () => void, label?: string) {
  const b = node('button', '', text);
  b.type = 'button';
  b.onclick = run;
  if (label) {
    b.setAttribute('aria-label', label);
    b.title = label;
  }
  return b;
}
export function field(name: string) {
  const input = node('input');
  input.type = 'text';
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.autocapitalize = 'off';
  input.maxLength = 60;
  input.setAttribute('aria-label', name);
  return input;
}
