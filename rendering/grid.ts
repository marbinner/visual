import type { Projection } from './projection.ts';
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  f: Projection & { extent?: number; axes?: [string, string] },
) {
  const { w, h, cx, cy, xx, xy, yx, yy, scale, surface } = f;
  ctx.save();
  ctx.translate(cx, cy);
  const draw = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  };
  const step =
    scale < 7 ? Math.ceil(36 / scale) : scale < 16 ? 5 : scale < 36 ? 2 : scale > 155 ? 0.5 : 1;
  const span = surface ? (f.extent ?? 4.5) : Math.max(cx, w - cx, cy, h - cy) / scale;
  const limit = Math.floor(span / step);
  ctx.beginPath();
  ctx.strokeStyle = '#7396bd27';
  ctx.lineWidth = 1;
  for (let n = -limit; n <= limit; n++) {
    const k = n * step;
    if (!n) continue;
    draw(xx * k - yx * span, xy * k - yy * span, xx * k + yx * span, xy * k + yy * span);
    draw(yx * k - xx * span, yy * k - xy * span, yx * k + xx * span, yy * k + xy * span);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = surface ? '#7396bd55' : '#809cba79';
  draw(-xx * span, -xy * span, xx * span, xy * span);
  draw(-yx * span, -yy * span, yx * span, yy * span);
  ctx.stroke();
  // Keep the tick labels out of the dense center of the sample cloud.
  ctx.textAlign = 'center';
  if (!surface) {
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillStyle = '#97acc6';
    ctx.strokeStyle = '#0d1a2f';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    const tick = (k: number, x: number, y: number) => {
      ctx.strokeText(String(k), x, y);
      ctx.fillText(String(k), x, y);
    };
    for (let n = -limit; n <= limit; n++) {
      const k = n * step;
      if (cx + xx * k > 39 && cx + xx * k < w - 18) tick(k, xx * k, h - cy - 11);
      if (cy + yy * k > 16 && cy + yy * k < h - 29) tick(k, 19 - cx, yy * k + 4);
    }
  }
  ctx.fillStyle = '#c1d4eb';
  ctx.font = f.axes ? 'italic 15px Georgia, serif' : 'italic 17px Georgia, serif';
  const [xLabel, yLabel] = f.axes ?? ['x', 'y'];
  if (surface) {
    ctx.fillText(xLabel, xx * (span + 0.3), xy * (span + 0.3));
    ctx.fillText(yLabel, yx * (span + 0.3), yy * (span + 0.3));
  } else {
    if (cy > 20 && cy < h - 20) ctx.fillText(xLabel, w - cx - (f.axes ? 24 : 18), -10);
    if (cx > 24 && cx < w - 26) ctx.fillText(yLabel, f.axes ? 20 : 13, 25 - cy);
  }
  ctx.restore();
}
