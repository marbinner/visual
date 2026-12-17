import { slider } from '../../../runtime/lab.ts';
export const coordinates = (a: number, b: number, x: number, y: number) => ({
  stretch: slider('Stretch', 's', a, 0.5, 2, 0.25),
  shear: slider('Shear', 't', b, -1.5, 1.5, 0.25),
  vx: slider('Gold x', 'v₁', x, -2, 2, 0.25),
  vy: slider('Gold y', 'v₂', y, -2, 2, 0.25),
});
export const benchmark = {
  sliders: [
    { field: 'stretch', min: 0.5, max: 2 },
    { field: 'shear', min: -1.5, max: 1.5 },
  ],
} as const;
