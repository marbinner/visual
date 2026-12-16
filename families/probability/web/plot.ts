import { project, type Camera } from '../../../rendering/projection.ts';
import type { GaussianState } from './config.ts';
import type { GaussianModel } from './model.ts';
export type GaussianFrame = ReturnType<typeof frame>;
export type GaussianDriver = {
  upload?(samples: Float32Array<ArrayBuffer>): void;
  draw(f: GaussianFrame, radius: number, alpha: number): void;
};

export const contours = [
  { mass: 0.5, color: '#ffcb72' },
  { mass: 0.9, color: '#6ce7d4' },
  { mass: 0.99, color: '#91a6ff' },
];

export function frame(
  w: number,
  h: number,
  dpr: number,
  state: Pick<GaussianState, 'rho' | 'sx' | 'sy' | 'view'>,
  cam: Camera,
) {
  const { rho, sx, sy, view } = state;
  const surface = view === '3d';
  const fit = Math.max(1, Math.min((w - 30) / 9.4, (h - 30) / 7.1));
  const f = project(w, h, dpr, view, cam, fit * (surface ? 0.88 : 1), surface ? 0.63 : 0.5);
  const { xx, xy, yx, yy } = f;
  const tail = sy * Math.sqrt(1 - rho * rho);
  // Map independent unit normals to screen coordinates, including projection.
  const x = [xx * sx + yx * sy * rho, xy * sx + yy * sy * rho];
  const y = [yx * tail, yy * tail];
  return {
    ...f,
    x,
    y,
    peak: surface ? Math.min(h * 0.46, w * 0.38) * Math.cos(cam.tilt) * cam.zoom : 0,
  };
}

export function drawInk(
  ctx: CanvasRenderingContext2D,
  f: GaussianFrame,
  state: GaussianState,
  model: GaussianModel,
) {
  const { cx, cy, x, y, peak, surface } = f;
  if (state.contours) {
    for (const { mass, color } of contours) {
      const r = model.radius(mass);
      ctx.save();
      // At the radius enclosing mass p, density is 1-p times the peak.
      ctx.transform(x[0], x[1], y[0], y[1], cx, cy - peak * (1 - mass));
      ctx.beginPath();
      const start = surface ? Math.atan2(-x[1], y[1]) : 0;
      ctx.arc(0, 0, r, start, start + (surface ? Math.PI : 2 * Math.PI));
      ctx.restore();
      ctx.strokeStyle = '#08162a70';
      ctx.lineWidth = surface ? 4 : 3;
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = surface ? 2.4 : 1.65;
      ctx.stroke();
    }
  }
}
