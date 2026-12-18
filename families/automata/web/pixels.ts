import type { Spec } from './config.ts';
import type { Board, Fields } from './model.ts';

export const dark = 0x071325;
export const rgba = (v: number) => 0xff000000 | ((v & 255) << 16) | (v & 65280) | (v >> 16);
export function ramp(...stops: number[]) {
  const lut = new Uint32Array(256);
  for (let i = 0; i <= 255; i++) {
    const x = (i * (stops.length - 1)) / 255,
      j = Math.min(Math.floor(x), stops.length - 2);
    const mix = (b: number) =>
      Math.round(((stops[j] >> b) & 255) * (1 - x + j) + ((stops[j + 1] >> b) & 255) * (x - j));
    lut[i] = rgba((mix(16) << 16) + (mix(8) << 8) + mix(0));
  }
  return lut;
}
const glow = ramp(dark, 0x11244a, 0x294c8b, 0x607aca);
export const phases = ramp(0x58edc4, 0x138ebd, 0x4454bf, 0xc065d2, 0xff746f, 0xffcb72, 0x58edc4);
const reaction = ramp(
  0x061124,
  0x152556,
  0x24549a,
  0x0983ae,
  0x39d4c2,
  0xa0fbe0,
  0xffedbb,
  0xffb355,
  0xd85850,
);
const water = ramp(0xffebab, 0xff974c, 0x9e414f, 0x421f44, dark, 0x0e355e, 0x107ca5, 0x56e8fa, 0xe4fff7);
const trees = ramp(0x197b6a, 0x29996f, 0x54cf95);
const smoke = ramp(dark, 0x493345, 0xa33c48, 0xf98247);
const sand = [dark, 0x426aba, 0x55dec1, 0xffba63, 0xfff5c4].map(rgba);
const ant = [dark, 0x79e5df, 0x576dd4, 0xff8f65, 0xf3ca6b].map(rgba);
export const percentage = (v: number) => (100 * v).toFixed(1) + '%';
const digits = (mask: number) =>
  Array.from({ length: 9 }, (_, i) => ((mask >> i) & 1 ? i : '')).join('');
export const ruleName = (s: Board) => 'B' + digits(+s.birth) + '/S' + digits(+s.survive);
export const idx = (row: number, x: number, w: number, h: number, t: number) =>
  ((row + Math.max(0, t - h + 1)) % h) * w + x;

// One low-resolution pixel per lattice cell. A palette lookup and a single
// transfer replace thousands of drawing calls per frame.
export function pixels(spec: Spec, s: Board, f: Fields, buf: Uint32Array) {
  if (spec.art) return spec.art.pixels(s, f, buf);
  const { cells: v, aux, agents, t } = f,
    w = spec.width,
    h = w / 2,
    n = w * h;
  const rows: [string, string | number][] = [];
  let alive = 0,
    other = 0,
    third = 0,
    formula = '';
  switch (spec.kind) {
    case 'life':
    case 'brain': {
      const brain = spec.kind === 'brain';
      for (let i = 0; i < n; i++) {
        if (v[i] === 1) {
          alive++;
          if (!aux[i]) third++;
          buf[i] = rgba(brain ? 0xd4fbff : aux[i] ? 0x62e8dd : 0xffdc90);
        } else if (v[i] === 2) {
          other++;
          buf[i] = rgba(0xb089ff);
        } else buf[i] = glow[s.trails === false ? 0 : Math.max(0, 206 - aux[i] * 23)];
      }
      formula = brain ? 'k = ' + s.threshold : ruleName(s);
      rows.push(
        [brain ? 'Firing' : 'Living', alive],
        [brain ? 'Resting' : 'Age zero', brain ? other : third],
        ['Active fraction', percentage(alive / n)],
      );
      break;
    }
    case 'elementary':
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const on = v[idx(y, x, w, h, t)];
          if (on) alive++;
          if (y === Math.min(t, h - 1)) other += on;
          buf[y * w + x] = rgba(
            y === Math.min(t, h - 1) ? (on ? 0xffce72 : 0x402f32) : on ? 0x8af2dc : dark,
          );
        }
      formula = 'R = ' + s.rule;
      rows.push(
        ['Newest row', other + ' / ' + w],
        ['On in view', alive],
        ['First row', Math.max(0, t - h + 1)],
      );
      break;
    case 'cyclic': {
      const count = +s.states,
        hist = new Uint32Array(count);
      for (let i = 0; i < n; i++) {
        hist[v[i]]++;
        if (!aux[i]) alive++;
        buf[i] = phases[Math.round((255 * v[i]) / count)];
      }
      formula = 'q = ' + count + '   k = ' + s.threshold;
      rows.push(
        ['Colors left', hist.filter((x) => x > 0).length],
        ['Phase zero', hist[0]],
        ['Just changed', t ? percentage(alive / n) : '—'],
      );
      break;
    }
    case 'ant': {
      for (let i = 0; i < n; i++) {
        buf[i] = ant[v[i]];
        if (v[i]) alive++;
      }
      formula = ['RL', 'LLRR', 'RLRRL'][+s.turns];
      rows.push(
        ['Marked sites', alive],
        ['Ant 1 position', agents[0] + ', ' + agents[1]],
        ['Facing', agents[2] ? (agents[2] > 0 ? 'East' : 'West') : agents[3] > 0 ? 'South' : 'North'],
      );
      break;
    }
    case 'forest':
      for (let i = 0; i < n; i++) {
        if (v[i] === 1) {
          alive++;
          buf[i] = trees[Math.min(255, aux[i] * 5)];
        } else if (v[i] === 2) {
          other++;
          buf[i] = rgba(0xffda77);
        } else buf[i] = smoke[s.trails === false ? 0 : Math.max(0, 255 - aux[i] * 28)];
      }
      rows.push(['Tree cover', percentage(alive / n)], ['Burning', other], ['Bare', n - alive - other]);
      formula = 'p = ' + (+s.growth / 10000).toFixed(3);
      break;
    case 'sandpile':
      for (let i = 0; i < n; i++) {
        buf[i] = sand[Math.min(4, v[i])];
        if (v[i] >= 4) alive++;
        third += v[i];
        other += aux[i];
      }
      rows.push(
        ['Unstable sites', alive],
        ['Topplings', other],
        ['Grains left', third],
        ['Added / lost', f.added + ' / ' + f.lost],
      );
      formula = 'Σh = ' + third;
      break;
    case 'reaction':
      for (let i = 0; i < n; i++) {
        buf[i] = reaction[Math.max(0, Math.min(255, Math.round(v[i] * 500)))];
        alive += v[i];
        other += aux[i];
        third = Math.max(third, v[i]);
      }
      rows.push(
        ['Mean A', (other / n).toFixed(4)],
        ['Mean B', (alive / n).toFixed(4)],
        ['Peak B', third.toFixed(4)],
      );
      formula = 'F = ' + (+s.feed / 10000).toFixed(4);
      break;
    case 'waves':
      for (let i = 0; i < n; i++) {
        if (v[i] === -9999) {
          buf[i] = rgba(0xd2cfbb);
          continue;
        }
        buf[i] = water[Math.max(0, Math.min(255, Math.round(127.5 + v[i] * 460)))];
        alive = Math.max(alive, v[i]);
        other = Math.min(other, v[i]);
        third += v[i] * v[i];
      }
      rows.push(
        ['Crest', alive.toFixed(3)],
        ['Trough', other.toFixed(3)],
        ['RMS height', Math.sqrt(third / n).toFixed(3)],
      );
      formula = 'c = ' + (+s.speed / 100).toFixed(2);
      break;
    case 'flock': {
      for (let i = 0; i < n; i++)
        buf[i] = glow[s.trails === false ? 0 : Math.min(255, Math.round(v[i] * 185))];
      for (let i = 0; i < agents.length; i += 4) {
        alive += agents[i + 2];
        other += agents[i + 3];
      }
      const order = (Math.hypot(alive, other) * 4) / agents.length;
      rows.push(
        ['Agents', agents.length / 4],
        ['Order', order.toFixed(3)],
        ['Mean direction', Math.round((Math.atan2(other, alive) * 180) / Math.PI) + '°'],
      );
      formula = 'P = ' + order.toFixed(3);
    }
  }
  return { rows, formula };
}

export function inspect(spec: Spec, s: Board, f: Fields, cell: number) {
  if (spec.art) return spec.art.inspect(s, f, cell);
  const { cells, aux, t } = f;
  const w = spec.width,
    h = w / 2,
    x = cell % w,
    y = Math.floor(cell / w);
  const v = cells[cell];
  const read = (dx: number, dy: number) => cells[((y + h + dy) % h) * w + ((x + w + dx) % w)];
  const nine = [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => read(i, j)));
  const count = (target: number, four = false) =>
    nine.reduce((n, z, i) => n + Number(i !== 4 && (!four || i % 2 === 1) && z === target), 0);
  const n = count(1);
  switch (spec.kind) {
    case 'life':
      return n + ' live neighbors · ' + v + ' → ' + ((+(v ? s.survive : s.birth) >> n) & 1);
    case 'brain':
      return (
        n +
        ' firing · ' +
        ['quiet', 'firing', 'resting'][v] +
        ' → ' +
        (v === 1 ? 'resting' : v === 0 && n === s.threshold ? 'firing' : 'quiet')
      );
    case 'cyclic': {
      const next = (v + 1) % +s.states,
        matches = count(next, s.neighbors === 4);
      return matches + ' ahead · ' + v + ' → ' + (matches >= +s.threshold ? next : v);
    }
    case 'elementary': {
      const j = (t % h) * w;
      const bits = [cells[j + ((x + w - 1) % w)], cells[j + x], cells[j + ((x + 1) % w)]].join('');
      return bits + ' → ' + ((+s.rule >> parseInt(bits, 2)) & 1) + ' on next row';
    }
    case 'ant':
      return 'Color ' + v + ' · turn ' + ['RL', 'LLRR', 'RLRRL'][+s.turns][v];
    case 'forest':
      return ['Bare ground', 'Tree', 'Fire'][v] + ' · ' + count(2, true) + ' burning neighbors';
    case 'sandpile':
      return v + ' grains · sends ' + Math.floor(v / 4) + ' per edge';
    case 'reaction':
      return 'A = ' + aux[cell].toFixed(3) + '   B = ' + v.toFixed(3);
    case 'waves':
      return v === -9999 ? 'Fixed wall' : 'Height ' + v.toFixed(4);
    case 'flock': {
      let count = 0,
        dx = 0,
        dy = 0;
      for (let i = 0; i < f.agents.length; i += 4) {
        const u = Math.abs(f.agents[i] - x),
          v = Math.abs(f.agents[i + 1] - y);
        if (Math.min(u, w - u) ** 2 + Math.min(v, h - v) ** 2 >= 100) continue;
        dx += f.agents[i + 2];
        dy += f.agents[i + 3];
        count++;
      }
      return count + ' nearby · order ' + (count ? (Math.hypot(dx, dy) / count).toFixed(3) : '—');
    }
  }
}
