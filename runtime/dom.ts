// All shell elements are present before the module executes. Fail locally if
// an element is removed rather than casting nullable lookups at every call.
type Special = {
  plot: HTMLCanvasElement;
  ink: HTMLCanvasElement;
  renderer: HTMLButtonElement;
  scrub: HTMLInputElement;
  search: HTMLInputElement;
  shortcuts: HTMLDialogElement;
  browse: HTMLAnchorElement;
  return: HTMLAnchorElement;
  'prev-page': HTMLAnchorElement;
  'next-page': HTMLAnchorElement;
};
export function $<K extends keyof Special>(id: K): Special[K];
export function $(id: string): HTMLElement;
export function $(id: string) {
  const element = document.getElementById(id);
  if (!element) throw new Error('Missing element #' + id);
  return element;
}
export function required<T>(value: T | null | undefined, message: string): T {
  if (value == null) throw new Error(message);
  return value;
}
