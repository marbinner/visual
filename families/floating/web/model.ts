import type { ModelOf } from '../../../runtime/api.ts';
export const contract = { version: 1, functions: { quantize: ['code', 'x'] } } as const;
export type Model = ModelOf<typeof contract>;
