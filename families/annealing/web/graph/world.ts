// A fixed vertex set lets the learner change edges, costs and target
// independently and compare the very same set across different chains.
export const names = 'ABCDEFGH';
export const nodes = Array.from(names, (_, i) => i);
export const pairs = nodes.flatMap((i) => nodes.slice(i + 1).map((j) => [i, j] as const));
export const edge = (i: number, j: number) => {
  const a = Math.min(i, j),
    b = Math.max(i, j);
  return 1 << ((a * (15 - a)) / 2 + b - a - 1);
};
export function encode(energy: number[], links: number) {
  return energy.map((n) => n.toString(16)).join('') + ':' + links.toString(16).padStart(7, '0');
}
export const validWorld = (raw: string) => /^[0-9a-f]{8}:[0-9a-f]{7}$/.test(raw);
export const types = ['bridge', 'bypass', 'cycle', 'star', 'cube', 'flat', 'custom'] as const;
export const labels = ['Two basins', 'Shortcut', 'Ring', 'Flat star', 'Cut cube', 'Flat ring', 'Custom'];
export type Network = (typeof types)[number];
function build(energy: number[], paths: string) {
  let links = 0;
  for (const side of paths.split(' ')) {
    for (let k = 1; k < side.length; k++)
      links |= edge(names.indexOf(side[k - 1]), names.indexOf(side[k]));
  }
  return encode(energy, links);
}
const bridge = 'ABCDA CE EFGHE';
const wells = [2, 3, 4, 5, 6, 3, 0, 1];
const level = nodes.map(() => 1);
const ring = 'ABCDEFGHA';

// One side of a weighted cut is pinned. Three free bits give eight
// assignments. Their energy is the total weight of the uncut edges.
export const cutEdges = [
  [0, 1, 2],
  [0, 2, 1],
  [0, 3, 3],
  [1, 2, 4],
  [1, 3, 1],
  [2, 3, 2],
] as const;
export const side = (node: number, index: number) => (index === 0 ? 0 : (node >> (index - 1)) & 1);
const cubeCost = nodes.map((x) =>
  cutEdges.reduce<number>((total, [i, j, w]) => total + (side(x, i) === side(x, j) ? w : 0), 0),
);
const worlds = {
  bridge: build(wells, bridge),
  bypass: build(wells, bridge + ' DH'),
  cycle: build([1, 2, 4, 6, 3, 1, 0, 5], ring),
  star: build(level, 'AB AC AD AE AF AG AH'),
  cube: build(cubeCost, 'ABDCA EFHGE AE BF CG DH'),
  flat: build(level, ring),
};
export const base = worlds.bridge;
export const members = (mask: number) => nodes.filter((i) => mask & (1 << i));
export const groupName = (mask: number) =>
  members(mask)
    .map((i) => names[i])
    .join('') || '∅';
export function world(network: Network, custom: string) {
  const raw = network === 'custom' ? custom : worlds[network];
  const energy = nodes.map((i) => parseInt(raw[i], 16));
  const links = parseInt(raw.slice(9), 16);
  const packed = parseInt(raw.slice(0, 8).split('').reverse().join(''), 16);
  const edges = pairs.filter(([i, j]) => links & edge(i, j));
  const adjacent = nodes.map((i) => nodes.filter((j) => j !== i && links & edge(i, j)));
  const min = Math.min(...energy);
  const optimal = nodes.reduce((mask, i) => mask | (energy[i] === min ? 1 << i : 0), 0);
  return { network, raw, energy, links, packed, edges, adjacent, min, optimal };
}
export type World = ReturnType<typeof world>;
