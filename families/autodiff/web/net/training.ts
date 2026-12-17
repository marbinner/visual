import { chart } from '../../../../rendering/chart.ts';
import {
  blue,
  rose,
  dim,
  mint,
  white,
  gold,
  edge,
  night,
  rect,
  num,
  factor,
  centered,
  type Board,
  type Bounds,
} from '../draw.ts';
import { at } from '../model.ts';
import type { Actions, Presenter, State } from './config.ts';
import { last, points, type History } from './program.ts';

// Batch four locations per pass through the very same network as the
// training set. Restore both data and activations before returning.
export function field(n: History, size: number) {
  const cells = n.input.cells,
    run = n.run;
  const scores = new Float64Array(size * size);
  const base = cells.map(run.value);
  const coord = (i: number) => (3 * (i + 0.5)) / size - 1.5;
  for (let k = 0; k < scores.length; k += 4) {
    for (let j = 0; j < 4; j++) {
      run.input(cells[j * 2], coord((k + j) % size));
      run.input(cells[j * 2 + 1], -coord(Math.floor((k + j) / size)));
    }
    run.run();
    for (let j = 0; j < 4; j++) scores[k + j] = n.prediction(j);
  }
  cells.forEach((c, i) => run.input(c, base[i]));
  run.run();
  return scores;
}

function raster() {
  const layer = document.createElement('canvas');
  const ctx = layer.getContext('2d')!;
  let contour = new Path2D();
  let prev: History,
    epoch = -1;
  return (n: History, step: number, size: number) => {
    if (prev === n && step === epoch && layer.width === size) return { layer, contour };
    epoch = step;
    prev = n;
    layer.width = layer.height = size;
    const sample = field(n, size);
    const image = ctx.createImageData(size, size);
    for (let i = 0; i < sample.length; i++) {
      const x = (sample[i] - 0.5) * 2;
      const c = x > 0 ? [182, 69, 104] : [51, 113, 206];
      const w = Math.abs(x);
      image.data[4 * i] = 35 + (c[0] - 35) * w;
      image.data[4 * i + 1] = 48 + (c[1] - 48) * w;
      image.data[4 * i + 2] = 73 + (c[2] - 73) * w;
      image.data[4 * i + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    // A thin contour follows the interpolated p = 1/2 crossings.
    contour = new Path2D();
    for (let y = 0; y < size - 1; y++)
      for (let x = 0; x < size - 1; x++) {
        const i = y * size + x;
        const a = sample[i],
          b = sample[i + 1],
          c = sample[i + size + 1],
          e = sample[i + size];
        const cut = (f: number, g: number) => f > 0.5 !== g > 0.5;
        let begin = true;
        const mark = (u: number, v: number) => {
          const px = x + 0.5 + u,
            py = y + 0.5 + v;
          if (begin) contour.moveTo(px, py);
          else contour.lineTo(px, py);
          begin = !begin;
        };
        if (cut(a, b)) mark((0.5 - a) / (b - a), 0);
        if (cut(b, c)) mark(1, (0.5 - b) / (c - b));
        if (cut(c, e)) mark((0.5 - e) / (c - e), 1);
        if (cut(e, a)) mark(0, (0.5 - a) / (e - a));
      }
    return { layer, contour };
  };
}
function classify(
  d: Board,
  box: Bounds,
  n: History,
  s: State,
  pick: Actions['pick'],
  heat: { layer: HTMLCanvasElement; contour: Path2D },
) {
  const { x, y, w, h } = box;
  const tiny = h < 230 || w < 300;
  const size = Math.min(w - 20, h - (tiny ? 49 : 68));
  const X = x + w / 2 - size / 2,
    Y = y + (h - size) / 2;
  d.text(
    'Class regions',
    x + w * 0.5,
    y + (tiny ? 12 : 17),
    white,
    tiny ? 12 : 14,
    w - 12,
    'center',
    'bold',
  );
  d.ctx.drawImage(heat.layer, X, Y, size, size);
  d.ctx.save();
  const scale = size / heat.layer.width;
  d.ctx.translate(X, Y);
  d.ctx.scale(scale, scale);
  d.ctx.strokeStyle = '#d9e9ffe0';
  d.ctx.lineWidth = 1.45 / scale;
  d.ctx.lineCap = 'round';
  d.ctx.stroke(heat.contour);
  d.ctx.restore();
  d.ctx.strokeStyle = '#546685';
  d.ctx.lineWidth = 1;
  d.ctx.strokeRect(X, Y, size, size);
  for (const [i, [a, b]] of points.entries()) {
    const tx = X + size * (0.5 + a / 3),
      ty = Y + size * (0.5 - b / 3);
    const radius = tiny ? 9 : 12;
    const cls = n.labels[i],
      color = cls ? rose : blue;
    if (i === s.example) d.dot(tx, ty, radius + 4, gold);
    d.dot(tx, ty, radius + 2, night);
    d.dot(tx, ty, radius, color);
    d.text(String(cls), tx, ty, night, tiny ? 11 : 13, 20, 'center', 'bold');
    d.target(centered(tx, ty, 34, 34), () => pick(i));
  }
  d.text('0', X + size * 0.19, Y + size + (tiny ? 12 : 17), blue, 12);
  d.text('P(class 1)', X + size * 0.5, Y + size + (tiny ? 12 : 17), dim, tiny ? 10 : 12, size * 0.49);
  d.text('1', X + size * 0.81, Y + size + (tiny ? 12 : 17), rose, 12);
  if (w - size > 80) {
    d.text('x₁ →', X + size + 20, Y + size * 0.5, dim, 11);
    d.text('x₂ ↑', X - 20, Y + 12, dim, 11);
  }
}

function curve(d: Board, box: Bounds, n: History, s: State, seek: Actions['seek']) {
  const { w, h } = box;
  const max = Math.max(0.75, ...n.losses) * 1.08;
  const first = n.correct.indexOf(4);
  const plot = chart(d.frame, box, {
    title: 'Mean loss',
    x: [0, last],
    y: [0, max],
    xTicks: w < 380 ? [0, 128, 256] : [0, 64, 128, 192, 256],
    info: 'L = ' + num(n.losses[s.step], 4),
    fixed: true,
  });
  plot.run(last + 1, (i) => [i, n.losses[i]], '#546f90', 2);
  plot.run(s.step + 1, (i) => [i, n.losses[i]], mint, 2.7);
  if (first >= 0) {
    plot.line(first, 0, first, max, mint, 1, true);
    plot.marker(first, n.losses[first], mint, 3.6);
    plot.label(first, max * 0.86, '4/4 at ' + first, mint, first > last / 2 ? 'right' : 'left', 0);
  }
  plot.line(s.step, 0, s.step, max, gold, 1.5);
  plot.marker(s.step, n.losses[s.step], gold, 4.7);
  plot.end();
  d.target(plot.box, { cursor: 'ew-resize', drag: (p) => seek(Math.round(plot.xAt(d.world(p)[0]))) });
  d.text('Updates', box.x + w / 2, box.y + h + 4, dim, 11);
}
export function training(): Presenter {
  const paint = raster();
  return (s, n, { seek, pick }) => {
    const cell = n.weights[s.weight];
    const value = n.run.value(cell),
      grad = n.run.grad(cell);
    const after = value - s.rate * grad;
    const first = n.correct.indexOf(4);
    const atEnd = s.step === last;
    const p = n.prediction(s.example);
    const evidence =
      s.initial === 0 && s.dataset === 'xor'
        ? 'All hidden units start identical at zero. The opposite labels balance, so the full gradient vanishes here.'
        : s.activation === 'linear' && s.dataset === 'xor'
          ? 'Two affine layers compose to one affine map. A single straight boundary cannot separate these four XOR points.'
          : 'Each point shows its target. The background gives the model’s probabilities. Loss also measures confidence, so it can change while the number correct stays fixed.';
    return {
      title: 'Update ' + s.step,
      rows: [
        ['Correct', n.correct[s.step] + ' / 4'],
        ['First 4/4', first >= 0 ? String(first) : 'Not reached'],
        ['Case ' + s.example + ' · P(1)', num(p, 4)],
        [at(cell), num(value, 5)],
        ['Mean gradient', num(grad, 5)],
        ['Next value', num(after, 5)],
      ],
      evidence,
      formula: 'L = ' + num(n.losses[s.step], 4) + '    ·    ' + n.correct[s.step] + '/4',
      summary: n.labels
        .map((y, i) => 'Case ' + i + ' target ' + y + ' P(1) ' + num(n.prediction(i), 5))
        .join('. '),
      hint: 'Click a case · Drag the loss chart · Space play · R restart with new weights',
      draw(d) {
        const { w, h } = d;
        const stack = w < 595;
        const tail = stack ? 55 : 70,
          H = h - tail;
        const split = stack ? H * 0.55 : Math.min(w * 0.48, H + 65);
        const tiny = d.frame.motion;
        const heat = paint(n, s.step, tiny ? 32 : 64);
        classify(d, rect(0, 0, stack ? w : split, stack ? split : H), n, s, pick, heat);
        d.line(stack ? 0 : split, stack ? split : 0, stack ? w : split, stack ? split : H);
        curve(
          d,
          stack ? rect(0, split, w, H - split - 13) : rect(split, 0, w - split, H - 17),
          n,
          s,
          seek,
        );
        d.line(0, H, w, H, edge);
        d.text(
          (atEnd ? 'Preview' : 'Update ' + s.step + ' → ' + (s.step + 1)) + '    ·    ' + at(cell),
          w / 2,
          H + tail * 0.27,
          white,
          stack ? 12 : 13,
          w - 10,
          'center',
          'bold',
        );
        d.text(
          num(value, 4) + ' − ' + num(s.rate) + ' × ' + factor(grad) + ' ≈ ' + num(after, 4),
          w / 2,
          H + tail * 0.7,
          gold,
          stack ? 13 : 17,
          w - 14,
          'center',
          'mono',
        );
      },
    };
  };
}
