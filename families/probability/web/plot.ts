import { gaussianAxes, drawContours } from '../../../rendering/gaussian.ts';
import { project, type Camera } from '../../../rendering/projection.ts';
import type { GaussianState } from './config.ts';
import type { GaussianModel } from './model.ts';
export type GaussianFrame = ReturnType<typeof frame>;
export type GaussianDriver = {
  upload?(samples: Float32Array<ArrayBuffer>): void;
  draw(f: GaussianFrame, radius: number, alpha: number): void;
};

export { contours } from '../../../rendering/gaussian.ts';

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
  return {
    ...f,
    ...gaussianAxes(f, sx, sy, rho),
    peak: surface ? Math.min(h * 0.46, w * 0.38) * Math.cos(cam.tilt) * cam.zoom : 0,
  };
}

export function drawInk(
  ctx: CanvasRenderingContext2D,
  f: GaussianFrame,
  state: GaussianState,
  model: GaussianModel,
) {
  if (state.contours) drawContours(ctx, f, model.radius);
}
