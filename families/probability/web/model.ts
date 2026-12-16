import type { Contract, ModelOf } from '../../../runtime/api.ts';

export const contract = {
  version: 1,
  functions: {
    sample: ['count', 'seed'],
    radius: ['mass'],
    rasterize: ['width', 'height', 'cx', 'cy', 'xx', 'xy', 'yx', 'yy', 'peak', 'dpr', 'radius', 'alpha'],
  },
} as const satisfies Contract;
export type GaussianModel = ModelOf<typeof contract>;
