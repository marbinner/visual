export type View = '2d' | '3d';
export interface Camera {
  zoom: number;
  angle: number;
  tilt: number;
  dx: number;
  dy: number;
}
export type Point = [number, number];
export type Bounds = { x: number; y: number; w: number; h: number };

// One orthographic frame for CPU drawing, GPU transforms and hit testing.
// The projected basis vectors map world units to CSS pixels.
export function project(
  w: number,
  h: number,
  dpr: number,
  view: View,
  cam: Camera,
  units: number,
  centerY = 0.5,
) {
  const surface = view === '3d';
  const scale = Math.max(1, units) * cam.zoom;
  const c = Math.cos(cam.angle),
    s = Math.sin(cam.angle);
  const tilt = surface ? Math.sin(cam.tilt) : 1;
  return {
    w,
    h,
    dpr,
    scale,
    surface,
    tilt,
    cx: w * (0.5 + cam.dx),
    cy: h * (centerY + cam.dy),
    xx: c * scale,
    xy: -s * scale * tilt,
    yx: -s * scale,
    yy: -c * scale * tilt,
    zy: surface ? -Math.cos(cam.tilt) * scale : 0,
  };
}
export type Projection = ReturnType<typeof project>;
export function position(f: Projection, x: number, y: number, z = 0): Point {
  return [f.cx + f.xx * x + f.yx * y, f.cy + f.xy * x + f.yy * y + f.zy * z];
}
