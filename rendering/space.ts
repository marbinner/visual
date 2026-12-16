import { type Surface, dim, white, mint } from './chart.ts';
import { clip, heading, dot } from './panels.ts';
import { type Bounds, project, position } from './projection.ts';

export type Vec3 = [number, number, number];

/** Orthographic geometry uses the same yaw, tilt and zoom as the GPU drivers. */
export function space(
  frame: Surface,
  box: Bounds,
  title: string,
  info: string,
  range: number,
  center = 0.5,
) {
  const { ctx, camera } = frame;
  heading(ctx, box, title, info, mint);
  const top = box.h < 270 ? 27 : 44;
  const area = { ...box, y: box.y + top, h: Math.max(1, box.h - top) };
  const f = project(
    area.w,
    area.h,
    frame.dpr,
    '3d',
    camera,
    Math.min(area.w, area.h) / (2 * range),
    center,
  );
  f.cx += area.x;
  f.cy += area.y;
  ctx.save();
  clip(ctx, area);
  const at = (v: Vec3) => position(f, ...v);
  const depth = ([x, y, z]: Vec3) =>
    (x * Math.sin(camera.angle) + y * Math.cos(camera.angle)) * Math.cos(camera.tilt) - z * f.tilt;
  function path(points: Vec3[], color: string, size = 1, fill = '') {
    ctx.beginPath();
    for (const point of points) ctx.lineTo(...at(point));
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (size > 0) {
      ctx.strokeStyle = color;
      ctx.lineWidth = size;
      ctx.stroke();
    }
  }
  function line(a: Vec3, b: Vec3, color = dim, size = 1) {
    path([a, b], color, size);
  }
  function mark(p: Vec3, color: string, r = 4) {
    dot(ctx, at(p), r, color);
  }
  function label(p: Vec3, name: string, color = white) {
    const [x, y] = at(p);
    ctx.fillStyle = color;
    ctx.font = '12px system-ui,sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(name, x, y - 7);
  }
  function floor(n: number, step = 1) {
    const r = n * step;
    for (let i = -n; i <= n; i++) {
      const j = i * step,
        color = i ? '#253850' : '#45617b';
      line([j, -r, 0], [j, r, 0], color);
      line([-r, j, 0], [r, j, 0], color);
    }
  }
  const end = () => ctx.restore();
  return { at, depth, line, path, mark, label, floor, end, area, scale: f.scale };
}
export function ring(point: (t: number) => Vec3, n = 80) {
  return Array.from({ length: n + 1 }, (_, i) => point((2 * Math.PI * i) / n));
}
