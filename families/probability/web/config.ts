import type { Config, StateOf } from '../../../runtime/api.ts';
export const config = {
  views: { '2d': 'Scatter plot', '3d': 'Density surface' },
  parameters: {
    rho: { label: 'Correlation', symbol: 'ρ', min: -0.98, max: 0.98, step: 0.01, value: 0.65 },
    sx: { label: 'Horizontal spread', symbol: 'σₓ', min: 0.25, max: 2.5, step: 0.01, value: 1.35 },
    sy: { label: 'Vertical spread', symbol: 'σᵧ', min: 0.25, max: 2.5, step: 0.01, value: 0.95 },
  },
  display: {
    contours: { label: 'Contours', value: true },
    points: { label: 'Sample points', value: true },
    count: { label: 'Sample size', options: [1000, 10000, 50000, 100000], value: 10000 },
  },
  seeded: true,
} as const satisfies Config;
export type GaussianState = StateOf<typeof config>;
