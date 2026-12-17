export const benchmark = {
  sliders: [{ field: 'tau', min: 0.25, max: 3 }],
  motions: [
    { name: 'token', keys: ['.', ','] },
    { name: 'edit', keys: ['u', 'd'], hold: 2 },
  ],
} as const;
