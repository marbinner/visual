import type { Projection } from '../../../rendering/projection.ts';
import type { Graph, Vec } from './graph.ts';

// Rasterize a static projected mesh only when the camera or geometry changes.
// During playback each covered pixel just looks up its current tile color.
export class Mesh {
  private canvas?: HTMLCanvasElement;
  private g!: CanvasRenderingContext2D;
  private image!: ImageData;
  private cells!: Uint16Array;
  private pixels!: Uint32Array;
  private colors!: Uint32Array;
  private xs = new Float64Array(16);
  private ys = new Float64Array(16);
  private spans = new Float64Array(16);
  private scale = 1;
  private offset = 0;
  private source?: Graph;
  private key = '';
  private cache = new Map<string, number>();
  prepare(graph: Graph, m: Projection, extent: number, faces = 1) {
    const key = [m.w, m.h, m.scale, m.cx, m.cy, m.xx, m.yx, m.zy, extent].join(',');
    if (this.source === graph && this.key === key) {
      if (faces > 1) this.cells.fill(0);
      return false;
    }
    this.source = graph;
    this.key = key;
    const width = Math.min(m.w, Math.ceil(extent * 2 * m.scale) + 4);
    this.offset = Math.max(0, Math.min(m.w - width, Math.floor(m.cx - width / 2)));
    this.scale = Math.min(faces === 1 ? 2 : 1.5, Math.sqrt(780000 / (width * m.h)));
    const w = Math.ceil(width * this.scale),
      h = Math.ceil(m.h * this.scale);
    if (!this.canvas || this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = w;
      this.canvas.height = h;
      this.g = this.canvas.getContext('2d')!;
      this.image = this.g.createImageData(w, h);
      this.pixels = new Uint32Array(this.image.data.buffer);
      this.cells = new Uint16Array(w * h);
    } else this.cells.fill(0);
    this.colors = new Uint32Array(graph.points.length * faces + 1);
    return true;
  }
  tile(i: number, face: Vec[], m: Projection, inset: number, ox = m.cx, oy = m.cy) {
    const x = this.xs,
      y = this.ys,
      spans = this.spans,
      n = face.length;
    const w = this.image.width,
      h = this.image.height;
    let min = h,
      max = 0,
      cx = 0,
      cy = 0;
    for (let j = 0; j < n; j++) {
      const [a, b, c] = face[j];
      x[j] = this.scale * (ox - this.offset + a * m.xx + b * m.yx);
      y[j] = this.scale * (oy + a * m.xy + b * m.yy + c * m.zy);
      cx += x[j] / n;
      cy += y[j] / n;
    }
    for (let j = 0; j < n; j++) {
      x[j] += inset * (cx - x[j]);
      y[j] += inset * (cy - y[j]);
      min = Math.min(min, y[j]);
      max = Math.max(max, y[j]);
    }
    // Even-odd scan conversion also handles the curved disk boundaries.
    for (let row = Math.max(0, Math.ceil(min - 0.5)); row < Math.min(max - 0.5, h); row++) {
      let hits = 0;
      const v = row + 0.5;
      for (let a = 0, b = n - 1; a < n; b = a++) {
        if (y[a] > v === y[b] > v) continue;
        const at = x[a] + ((v - y[a]) * (x[b] - x[a])) / (y[b] - y[a]);
        let p = hits++;
        while (p > 0 && spans[p - 1] > at) {
          spans[p] = spans[p - 1];
          p--;
        }
        spans[p] = at;
      }
      for (let j = 0; j < hits; j += 2) {
        const end = Math.min(w, spans[j + 1] - 0.5);
        for (let k = Math.max(0, Math.ceil(spans[j] - 0.5)); k < end; k++)
          this.cells[row * w + k] = i + 1;
      }
    }
  }
  color(i: number, css: string, light = 1) {
    let packed = this.cache.get(css);
    if (packed === undefined) {
      // Resolve the same CSS colors used by labels and the flat views once.
      this.g.fillStyle = css;
      const hex = Number.parseInt(String(this.g.fillStyle).slice(1), 16);
      packed = (hex >>> 16) | (hex & 65280) | ((hex & 255) << 16);
      this.cache.set(css, packed);
    }
    this.colors[i + 1] =
      0xff000000 |
      (light === 1
        ? packed
        : ((packed & 255) * light) |
          ((((packed >> 8) & 255) * light) << 8) |
          (((packed >> 16) * light) << 16));
  }
  draw(g: CanvasRenderingContext2D) {
    const { pixels, cells, colors } = this;
    for (let i = 0; i < cells.length; i++) pixels[i] = colors[cells[i]];
    this.g.putImageData(this.image, 0, 0);
    g.drawImage(
      this.canvas!,
      this.offset,
      0,
      this.image.width / this.scale,
      this.image.height / this.scale,
    );
  }
}
