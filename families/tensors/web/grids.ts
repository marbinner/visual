import {
  background,
  blue,
  dim,
  gold,
  mint,
  night,
  purple,
  white,
  type Surface,
} from '../../../rendering/chart.ts';
import type { Pointer } from '../../../runtime/api.ts';
import type { Calculation } from './model.ts';
import { indices, offset, shapeText } from './pattern.ts';

const colors = [mint, blue, purple];
export type Target = { key: 'cell' | 'term'; value: number };
type GridHit = Target & { x: number; y: number; size: number };
export const names = 'ABC';

/** Keep reduced axes in view where possible. When more than two vary,
 * the selected summand fixes the others. Repeated axes retain their own
 * positions so a diagonal is visible against the whole input matrix. */
export function slice(axes: string, reduced: string) {
  const shown: number[] = [];
  for (let i = axes.length - 1; i >= 0 && shown.length < 2; i--)
    if (reduced.includes(axes[i])) shown.push(i);
  for (let i = axes.length - 1; i >= 0 && shown.length < 2; i--) if (!shown.includes(i)) shown.push(i);
  shown.sort((a, b) => a - b);
  return { row: shown.length === 2 ? shown[0] : -1, col: shown.at(-1) ?? -1 };
}
const mono = ' ui-monospace, monospace';
const sans = ' system-ui, sans-serif';

export function grids() {
  let targets: GridHit[] = [];
  function draw(frame: Surface, c: Calculation, inspect: boolean, visible: (cell: number) => boolean) {
    const { ctx, w, h, camera } = frame;
    const { p, inputs, result, cell, term, terms, at } = c;
    background(frame);
    targets = [];
    const n = p.inputs.length + 1;
    const cols = n > 2 && w < n * 164 ? 2 : n;
    const rows = Math.ceil(n / cols);
    const small = w / cols < 200 || h / rows < 230;
    const outer = small ? 5 : 8;
    const wide = (Math.min(w, cols * 340, cols * Math.max(245, h * 1.09)) - 2 * outer) / cols,
      high = (h - 2 * outer) / rows;
    const axes = [...p.inputs, p.output];
    const views = axes.map((s) => slice(s, p.reduced));
    let rowCount = 1,
      colCount = 1;
    views.forEach(({ row, col }, i) => {
      if (i === n - 1 && !inspect) return;
      rowCount = Math.max(rowCount, p.dimensions[axes[i][row]] ?? 1);
      colCount = Math.max(colCount, p.dimensions[axes[i][col]] ?? 1);
    });
    const step = Math.max(
      10,
      Math.floor(
        Math.min(
          (wide - (small ? 43 : 76)) / colCount,
          (high - (small ? 70 : 94)) / rowCount,
          small ? 44 : 80,
        ),
      ),
    );
    const gap = step > 40 ? 5 : step > 26 ? 3 : 1.5;
    const text = (s: string, x: number, y: number, font: string, color: string, max = wide - 12) => {
      ctx.fillStyle = color;
      ctx.font = font;
      ctx.fillText(s, x, y, Math.max(1, max));
    };
    const left = w * (0.5 + camera.dx),
      top = h * (0.5 + camera.dy);
    ctx.save();
    ctx.translate(left, top);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-w / 2, -h / 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let a = 0; a < n; a++) {
      const output = a === n - 1;
      const name = output ? c.destination : c.names[a],
        color = output ? gold : colors[a];
      const labels = axes[a],
        { row, col } = views[a];
      const height = p.dimensions[labels[row]] ?? 1,
        width = p.dimensions[labels[col]] ?? 1;
      const data = output ? result : inputs[a];
      const chosen = output ? cell : terms ? at(term, a) : 0;
      const coord = indices(p, labels, chosen);
      const line = Math.floor(a / cols);
      const across = Math.min(cols, n - line * cols);
      const cx = w / 2 + ((a % cols) + 0.5 - across / 2) * wide;
      const cy = outer + high * (line + 0.5);
      const gridX = cx - (width * step) / 2 + (row < 0 ? 0 : small ? 9 : 15);
      const gridY = cy - (height * step) / 2 + (small ? 19 : 30);
      const header = cy - (rowCount * step) / 2 - (small ? 24 : 34);
      if (a % cols > 0)
        text(
          output ? '→' : '×',
          cx - wide / 2,
          cy + (small ? 19 : 30),
          (small ? 15 : 24) + 'px' + sans,
          dim,
          small ? 14 : 28,
        );
      if (output && !inspect) {
        text(name, cx, header, '600 ' + (small ? 14 : 18) + 'px' + sans, color);
        text('?', cx, cy + 10, (small ? 32 : 55) + 'px' + mono, gold);
        continue;
      }
      const label = name + '   ' + shapeText(p, labels);
      text(label, cx, header, '600 ' + (small ? 12 : 17) + 'px' + sans, color, wide - 12);
      const sliceLabel = labels
        ? [...labels].map((k, i) => (i === row || i === col ? k : String(coord[i]))).join(', ')
        : '';
      if (sliceLabel)
        text(
          name + '[' + sliceLabel + ']',
          cx,
          header + (small ? 16 : 21),
          (small ? 10 : 13) + 'px' + mono,
          white,
          wide - 14,
        );

      const related = new Map<number, number>();
      if (!output && inspect)
        for (let i = 0; i < terms; i++) if (!related.has(at(i, a))) related.set(at(i, a), i);
      const labelSize = (small ? 10 : 13) + 'px' + mono;
      for (let j = 0; j < width && col >= 0; j++) {
        const key = labels[col];
        text(
          key + '=' + j,
          gridX + (j + 0.5) * step,
          gridY - (small ? 10 : 17),
          labelSize,
          inspect && (output || terms > 0) && j === coord[col] ? color : dim,
          step,
        );
      }
      for (let i = 0; i < height; i++) {
        if (row >= 0)
          text(
            labels[row] + '=' + i,
            gridX - (small ? 11 : 18),
            gridY + (i + 0.5) * step,
            labelSize,
            inspect && (output || terms > 0) && i === coord[row] ? color : dim,
            small ? 18 : 30,
          );
        for (let j = 0; j < width; j++) {
          const pos = coord.slice();
          if (row >= 0) pos[row] = i;
          if (col >= 0) pos[col] = j;
          const index = offset(p, labels, pos);
          const active = inspect && (output || terms > 0) && index === chosen,
            used = related.has(index);
          const x = gridX + j * step,
            y = gridY + i * step;
          ctx.beginPath();
          ctx.roundRect(x + gap / 2, y + gap / 2, step - gap, step - gap, Math.min(7, step * 0.13));
          ctx.fillStyle = active ? color : used ? color + '35' : '#192a42';
          ctx.fill();
          ctx.strokeStyle = active ? color : used ? color + 'bc' : '#2a3c57';
          ctx.lineWidth = used || active ? 1.4 : 1;
          ctx.stroke();
          const hidden = output && !visible(index);
          const value = hidden ? (active ? '?' : '·') : String(data[index]).replace('-', '−');
          const fs = Math.min(small ? 18 : 26, step * 0.52);
          text(
            value,
            x + step / 2,
            y + step / 2,
            (active ? '700 ' : '500 ') + fs + 'px' + mono,
            active ? night : used ? color : hidden ? dim : white,
            step - gap - 3,
          );
          if (output || used)
            targets.push({
              x: x + step / 2,
              y: y + step / 2,
              size: step,
              key: output ? 'cell' : 'term',
              value: output ? index : related.get(index)!,
            });
        }
      }
    }
    ctx.restore();
    return (point: Pointer) => {
      const x = (point.x - left) / camera.zoom + w / 2,
        y = (point.y - top) / camera.zoom + h / 2;
      return targets.find((t) => Math.max(Math.abs(t.x - x), Math.abs(t.y - y)) < t.size / 2);
    };
  }
  return draw;
}
