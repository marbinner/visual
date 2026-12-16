import type { Camera, View, Scene, State } from './api.ts';
export const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const defaults = (view: View): Camera => ({
  angle: view === '3d' ? -0.48 : 0,
  tilt: view === '3d' ? 0.47 : 0,
  dx: 0,
  dy: 0,
  zoom: 1,
});

export function cameras(view: View, params: URLSearchParams) {
  const all = { '2d': defaults('2d'), '3d': defaults('3d') };
  const cam = all[view];
  function read(key: keyof Camera, min: number, max: number) {
    const raw = params.get(key);
    if (raw && Number.isFinite(Number(raw))) cam[key] = clamp(Number(raw), min, max);
  }
  read('zoom', 0.25, 7);
  if (view === '3d') {
    read('angle', -2 * Math.PI, 2 * Math.PI);
    read('tilt', 0.12, 1.45);
  } else {
    read('dx', -1, 1);
    read('dy', -1, 1);
  }
  return all;
}

export function snapshot(scene: Scene, state: State, cam: Camera) {
  const params = new URLSearchParams({ v: String(scene.version) });
  for (const [key, value] of Object.entries(state)) params.set(key, String(value));
  const start = defaults(state.view);
  for (const key of Object.keys(start) as (keyof Camera)[]) {
    if (cam[key] !== start[key]) params.set(key, String(Number(cam[key].toFixed(6))));
  }
  return '#/' + scene.id + '?' + params;
}

export function move(view: View, cam: Camera, w: number, h: number, dx: number, dy: number) {
  if (view === '3d') {
    cam.angle = (cam.angle + dx * 0.008) % (Math.PI * 2);
    cam.tilt = clamp(cam.tilt + dy * 0.007, 0.12, 1.45);
  } else if (w && h) {
    cam.dx = clamp(cam.dx + dx / w, -1, 1);
    cam.dy = clamp(cam.dy + dy / h, -1, 1);
  }
}

export function fit(view: View, zoom: number) {
  return { ...defaults(view), zoom: clamp(zoom, 0.25, 7) };
}
