export const edits = (s: string) =>
  s === 'none'
    ? new Map<number, number>()
    : new Map(
        s.split(',').map((pair) => {
          const [i, v] = pair.split('.');
          return [+i, +v] as const;
        }),
      );
export const validEdits = (s: string) =>
  s === 'none' ||
  (s.length <= 310 && /^(?:[0-9]|[1-4][0-9])\.-?[0-9](?:,(?:[0-9]|[1-4][0-9])\.-?[0-9])*$/.test(s));
export function encode(m: Map<number, number>) {
  return Array.from(m, ([key, v]) => key + '.' + v).join(',') || 'none';
}
