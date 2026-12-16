import { palette, type TrailFrame } from './index.ts';

// The GPU draws a ribbon per adjacent vertex pair. Vertex time 1 also
// marks path boundaries, so the last vertex never connects to another walk.
export function uniforms() {
  const buffer = new Float32Array(32);
  for (let i = 0; i < 4; i++) {
    const color = parseInt(palette[i + 1].slice(1), 16);
    buffer.set(
      [color >> 16, (color >> 8) & 255, color & 255, 255].map((v) => v / 255),
      16 + i * 4,
    );
  }
  return function update(f: TrailFrame, stride: number, t: number, opacity: number) {
    buffer.set(f.x, 0);
    buffer.set(f.y, 4);
    buffer.set([f.cx, f.cy, 2 / f.w, -2 / f.h], 8);
    buffer.set([t, opacity, f.dpr, stride], 12);
    return buffer;
  };
}
