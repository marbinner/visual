export const steps = 256;
export const maxSites = 32;
export type Observation = { i: number; y: number };

// Integer grid sites and hundredths keep URL round trips exact. Sites stay
// distinct and sorted. Site zero is deterministic for the Brownian prior.
export function encode(points: readonly Observation[]) {
  return points.length ? points.map((p) => p.i + ':' + Math.round(p.y * 100)).join(',') : 'none';
}
export function decode(value: string): Observation[] {
  if (value === 'none') return [];
  return value.split(',').map((part) => {
    const [i, y] = part.split(':').map(Number);
    return { i, y: y / 100 };
  });
}
export function validSites(value: string) {
  if (value === 'none') return true;
  if (value.length > maxSites * 9 || !/^\d{1,3}:-?\d{1,3}(,\d{1,3}:-?\d{1,3})*$/.test(value))
    return false;
  const points = decode(value);
  return (
    points.length <= maxSites &&
    encode(points) === value &&
    points.every(({ i, y }, p) => i > (points[p - 1]?.i ?? 0) && i <= steps && Math.abs(y) <= 2.5)
  );
}
export const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
export const target = (y: number) => Math.round(clamp(y, -2.5, 2.5) * 100) / 100;
export function moved(points: readonly Observation[], index: number, point: Observation) {
  const next = points.slice();
  const low = (points[index - 1]?.i ?? 0) + 1;
  const high = (points[index + 1]?.i ?? steps + 1) - 1;
  next[index] = { i: clamp(Math.round(point.i), low, high), y: target(point.y) };
  return next;
}
export function gap(points: readonly Observation[]) {
  let best = 0,
    site = steps / 2;
  for (let p = 0; p <= points.length; p++) {
    const left = points[p - 1]?.i ?? 0;
    const right = points[p]?.i ?? steps + 1;
    if (right - left > best) {
      best = right - left;
      site = Math.floor((left + right) / 2);
    }
  }
  return site;
}
