import { choice } from '../../../runtime/lab.ts';
import { doubles, memo } from '../../../runtime/model.ts';
import { fmt } from './formats.ts';
import type { Model } from './model.ts';
import { edge, blue, gold, mint, rose, white, dim, drag, button, type Board } from './ui.ts';
export const measure = choice('Plot', ['values', 'errors'], 'values', ['Values', 'Signed errors']);
export function history(model: Model) {
  return memo((kind: number, code: number, pattern: number, exponent: number, seed: number) => {
    const count = kind === 0 ? 4097 : 257;
    const data = doubles(model, model.history(kind, code, pattern, exponent, seed), count * 7);
    // Copy once per setting change. Playback and camera edits only index this table.
    return Array.from({ length: 7 }, (_, j) =>
      Float64Array.from({ length: count }, (_, i) => data[i * 7 + j]),
    );
  });
}
export type Track = { name: string; data: Float64Array };
export const tracks = (a: Float64Array[], labels: string[]) =>
  labels.map((name, i) => ({ name, data: a[i] }));
const inks = [white, rose, blue, mint];
export function graph(
  d: Board,
  series: Track[],
  index: number,
  seek: (i: number) => void,
  error: boolean,
  caption: string,
  foot: string,
) {
  const { ctx: c, w, h } = d,
    small = w < 610;
  const top = h * 0.17,
    bottom = h * (small ? 0.6 : 0.643),
    x0 = small ? 64 : 92,
    width = w - x0 - 26;
  const target = series[0].data,
    n = target.length - 1;
  const val = (t: Track, i: number) => t.data[i] - (error ? target[i] : 0);
  let min = Infinity,
    max = -Infinity;
  for (const t of series)
    for (let i = 0; i <= n; i++) {
      const v = val(t, i);
      if (Number.isFinite(v)) {
        min = Math.min(min, v);
        max = Math.max(max, v);
      }
    }
  if (max === min) {
    const pad = Math.max(1, Math.abs(min) * 0.1);
    min -= pad;
    max += pad;
  }
  const x = (i: number) => x0 + (width * i) / n,
    y = (v: number) => bottom - ((bottom - top) * (v - min)) / (max - min);
  d.title(caption, (error ? 'Signed error' : 'Value') + '  ·  ' + index + '/' + n, gold);
  for (let j = 0; j <= 4; j++) {
    const i = Math.round((j * n) / 4),
      u = x(i);
    const v = min + (j * (max - min)) / 4,
      py = y(v);
    d.line(x0, py, x0 + width, py, edge);
    d.line(u, top, u, bottom, edge + 'a0');
    d.text(fmt(v, small ? 4 : 6), x0 - 10, py, dim, 11, x0 - 14, 'right', 'mono');
    d.text(String(i), u, bottom + 16, dim, 11, 42, 'center', 'mono');
  }
  if (min < 0 && max > 0) d.line(x0, y(0), x0 + width, y(0), dim);
  for (let j = series.length - 1; j >= 0; j--) {
    const t = series[j];
    c.strokeStyle = inks[j];
    c.lineWidth = j === 0 ? 1.35 : 1.9;
    c.setLineDash([[4, 5], [], [7, 4], []][j]);
    c.beginPath();
    let prev = -Infinity,
      first = true;
    for (let i = 0; i <= n; i++) {
      const v = val(t, i);
      if (!Number.isFinite(v)) {
        first = true;
        continue;
      }
      const px = x(i),
        py = y(v);
      if (first) {
        c.moveTo(px, py);
        first = false;
      } else if (i === n || Math.abs(py - prev) > 0.12 || i % 8 === 0) c.lineTo(px, py);
      else continue;
      prev = py;
    }
    c.stroke();
    c.setLineDash([]);
  }
  const cx = x(index);
  d.line(cx, top - 10, cx, bottom + 5, gold, 1.4);
  for (const [j, t] of series.entries()) {
    const v = val(t, index);
    if (Number.isFinite(v)) d.dot(cx, y(v), 6 - j, inks[j]);
    const col = small ? 2 : series.length,
      bar = w / col,
      xx = bar * (j % col),
      yy = small ? h * (0.732 + 0.096 * Math.floor(j / 2)) : h * 0.797;
    d.dot(xx + 15, yy, 4, inks[j]);
    const s = error && j === 0 ? 'Zero' : t.name;
    d.text(s, xx + 26, yy, inks[j], small ? 11 : 13, bar * 0.49 - 11, 'left', 'bold');
    d.text(fmt(v, 7), xx + bar - 10, yy, white, small ? 11 : 14, bar * 0.43 - 7, 'right', 'mono');
  }
  d.line(0, h * 0.883, w, h * 0.883, edge);
  d.text(foot, w / 2, h * 0.943, gold, small ? 12 : 15, w - 24, 'center', 'mono');
  drag(d, top - 16, bottom - top + 40, x0, width, (t) => seek(Math.round(t * n)));
}
export function nav(bar: HTMLElement, seek: (n: number) => void, steps: number[]) {
  const go = (n: number) => button(String(n), () => seek(n), 'Step ' + n);
  bar.append(...steps.map(go));
}
export function delta(a: Float64Array[], i: number, j: number) {
  return fmt(a[j][i] - a[0][i], 7);
}
export function firstMismatch(a: Float64Array[]) {
  return a[0].findIndex((v, i) => a[1][i] !== v);
}
