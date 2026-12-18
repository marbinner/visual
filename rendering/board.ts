import { background, limit, dim, mint, white, type Surface } from './chart.ts';
import type { Bounds, Point } from './projection.ts';
import type { Hit, Pointer } from './types.ts';
export const edge = '#293d58';
// All hit tests use the same view transform as the drawing. An explicit
// list of targets avoids geometric searches or readbacks on pointer move.
export class Board {
  readonly frame: Surface;
  readonly ctx: Surface['ctx'];
  readonly w: number;
  readonly h: number;
  readonly small: boolean;
  private targets: { b: Bounds; hit: Hit; within?: (x: number, y: number) => boolean }[] = [];
  private dx: number;
  private dy: number;
  private scale: number;

  constructor(frame: Surface, spatial = false) {
    const { ctx, w, h, camera } = frame;
    this.ctx = ctx;
    this.frame = frame;
    this.w = w;
    this.h = h;
    this.small = w < 640 || h < 295;
    background(frame);
    ctx.save();
    this.scale = spatial ? 1 : camera.zoom;
    this.dx = w * ((1 - this.scale) / 2 + (spatial ? 0 : camera.dx));
    this.dy = h * ((1 - this.scale) / 2 + (spatial ? 0 : camera.dy));
    ctx.translate(this.dx, this.dy);
    ctx.scale(this.scale, this.scale);
  }
  done() {
    this.ctx.restore();
  }
  target(b: Bounds, action: Hit | (() => void), within?: (x: number, y: number) => boolean) {
    this.targets.push({
      within,
      b,
      hit: typeof action === 'function' ? { cursor: 'pointer', tap: action } : action,
    });
  }
  world(at: Pointer): Point {
    return [(at.x - this.dx) / this.scale, (at.y - this.dy) / this.scale];
  }
  hit(at: Pointer): Hit | undefined {
    const x = (at.x - this.dx) / this.scale,
      y = (at.y - this.dy) / this.scale;
    for (let i = this.targets.length - 1; i >= 0; i--) {
      const { b, hit, within } = this.targets[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h && (!within || within(x, y)))
        return hit.drag && !hit.tap ? { ...hit, tap: () => hit.drag!(at) } : hit;
    }
    return;
  }
  text(
    s: string,
    x: number,
    y: number,
    color = white,
    size = 13,
    max = this.w,
    align: CanvasTextAlign = 'center',
    face: 'mono' | 'plain' | 'bold' = 'plain',
  ) {
    if (!s || max <= 0) return;
    const c = this.ctx;
    c.fillStyle = color;
    c.textAlign = align;
    c.textBaseline = 'middle';
    c.font =
      (face === 'bold' ? '600 ' : '') +
      size +
      'px ' +
      (face === 'mono' ? 'ui-monospace,monospace' : 'system-ui,sans-serif');
    c.fillText(s, x, y, max);
  }
  box(b: Bounds, fill: string, border?: string, width = 1, r = 6) {
    const c = this.ctx;
    c.beginPath();
    c.roundRect(b.x, b.y, b.w, b.h, r);
    c.fillStyle = fill;
    c.fill();
    if (border) {
      c.strokeStyle = border;
      c.lineWidth = width;
      c.stroke();
    }
  }
  line(x: number, y: number, x1: number, y1: number, color = edge, width = 1) {
    const c = this.ctx;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x1, y1);
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke();
  }
  arrow(a: Point, b: Point, color = dim, width = 1.6) {
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]),
      h = limit(Math.hypot(b[1] - a[1], b[0] - a[0]) / 3, 3, 7);
    this.line(...a, ...b, color, width);
    for (const offset of [-0.57, 0.57])
      this.line(
        ...b,
        b[0] - h * Math.cos(angle + offset),
        b[1] - h * Math.sin(angle + offset),
        color,
        width,
      );
  }
  dot(x: number, y: number, r: number, color: string) {
    const c = this.ctx;
    c.beginPath();
    c.arc(x, y, r, 0, 2 * Math.PI);
    c.fillStyle = color;
    c.fill();
  }
  title(left: string, right = '', color = mint) {
    const small = this.w < 500;
    const pad = small ? 10 : 18,
      y = small ? 16 : 20,
      width = this.w - 2 * pad;
    this.text(left, pad, y, white, small ? 12 : 14, width * (right ? 0.56 : 1), 'left', 'bold');
    this.text(right, this.w - pad, y, color, small ? 11 : 13, width * 0.42, 'right', 'mono');
  }
}
