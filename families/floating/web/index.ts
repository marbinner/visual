import { choice } from '../../../runtime/lab.ts';
import { abs, div, finite, show, err, relative, ratio, sub } from './exact.ts';
import {
  bits,
  decode,
  dtype,
  encode,
  hex,
  neighbor,
  p2,
  type Entry,
  type Format,
  type Key,
} from './formats.ts';
import { accepts, conversion, exactText, parse, source } from './inspect.ts';
import {
  base,
  blue,
  box,
  button,
  dim,
  edge,
  edit,
  gold,
  guide,
  lesson,
  links,
  mint,
  night,
  pair,
  rose,
  white,
  type Board,
} from './ui.ts';
export { contract } from './model.ts';
export const config = {
  ...base,
  parameters: {
    dtype: dtype(),
    overflow: choice('FP8 overflow', ['clamp', 'extend'], 'clamp', ['Saturate', 'Overflow']),
  },
  storage: { value: { value: '1.375', accept: accepts } },
} as const;
function cells(d: Board, f: Format, v: Entry, toggle: (bit: number) => void) {
  const { w, h } = d,
    columns = w >= f.bits * 19 + 36 ? f.bits : w >= 680 ? 32 : 16;
  const rows = Math.ceil(f.bits / columns),
    text = bits(v.word, f.bits);
  const z = Math.min(64, (w - 22) / columns, (h * 0.36 - 4) / rows);
  const area = h * 0.35,
    height = Math.min(z * 1.35, area / rows, 70);
  const y0 = h * 0.35 - (rows * height) / 2;
  for (let i = 0; i < f.bits; i++) {
    const ink = i === 0 ? rose : i <= f.e ? blue : mint;
    const x = (w - columns * z) / 2 + (i % columns) * z,
      y = y0 + Math.floor(i / columns) * height;
    const on = text[i] === '1';
    d.box(
      box(x + 1, y + 1, z - 2, height - 2),
      on ? ink : ink + '13',
      on ? undefined : ink + '6a',
      1,
      Math.min(6, z / 5),
    );
    d.text(
      text[i],
      x + z / 2,
      y + height / 2,
      on ? night : ink,
      Math.max(11, Math.min(26, z * 0.6)),
      z - 3,
      'center',
      'mono',
    );
    d.target(box(x, y, z, height), () => toggle(f.bits - 1 - i));
  }
}
function line(d: Board, f: Format, v: Entry, x: ReturnType<typeof parse>, go: (n: number) => void) {
  const { w, h } = d,
    y = h * 0.819;
  const [left, right] = [-1, 1].map((n) => neighbor(f, v, n));
  if (!finite(v.x)) {
    d.text(
      v.kind === 'invalid'
        ? 'No bit pattern'
        : v.kind === 'NaN'
          ? 'NaN has no ordered neighbors'
          : 'At the end of the extended number line',
      w / 2,
      y,
      rose,
      17,
      w - 24,
    );
    return;
  }
  const dl = left && finite(left.x) ? sub(v.x, left.x) : null,
    dr = right && finite(right.x) ? sub(right.x, v.x) : null;
  const a = dl || dr!,
    b = dr || dl!,
    r = ratio(div(a, b));
  const cx = w * (0.15 + (0.7 * r) / (1 + r));
  d.line(0.08 * w, y, 0.92 * w, y, edge, 3);
  const gap = (dx: number, px: number, u: typeof dl) => {
    if (!u) return;
    const mid = (dx + px) / 2;
    d.line(dx + 6, y, px - 6, y, blue, 1.5);
    d.text('Δ ' + show(u, 5), mid, y - 20, blue, 12, px - dx - 5, 'center', 'mono');
  };
  gap(w * 0.15, cx, dl);
  gap(cx, w * 0.85, dr);
  if (finite(x)) {
    const diff = sub(x, v.x),
      t = ratio(div(abs(diff), diff.neg ? a : b));
    if (diff.n && t <= 1) {
      const loc = cx + (diff.neg ? w * 0.15 - cx : w * 0.85 - cx) * t;
      d.arrow([loc, y + 18], [loc, y + 3], rose, 2);
      d.text('input', loc, y + 26, rose, 11, 52);
    }
  }
  const ps = [w * 0.15, cx, w * 0.85];
  for (const [i, id] of [left, v, right].entries()) {
    const px = ps[i],
      ink = i === 1 ? gold : dim;
    d.dot(px, y, i === 1 ? 6 : 4, ink);
    d.text(i === 0 ? 'Previous' : i === 2 ? 'Next' : 'Stored', px, h * 0.925, ink, 11, w * 0.24);
    const label = id ? show(id.x, 17, true) : '—';
    const str = label.length > (w < 600 ? 12 : 22) && i !== 1 && id ? (i ? 'x + Δ' : 'x − Δ') : label;
    d.text(
      str,
      px,
      h * 0.972,
      i === 1 ? gold : white,
      w < 600 ? 12 : 14,
      (i === 1 ? 0.345 : 0.287) * w,
      'center',
      'mono',
    );
    if (id && i !== 1) d.target(box(px - w * 0.135, y - 11, w * 0.27, h - y + 11), () => go(i - 1));
  }
}
export const create = lesson(config, (ctx, bar) => {
  const { set } = ctx;
  let f: Format, v: Entry, key: Key;
  const update = (w: bigint) => set('value', source(key, w));
  const input = edit('Input', (s) => set('value', s), accepts);
  input.input.style.width = 'min(172px, 42vw)';
  const go = (n: number) => {
    const target = neighbor(f, v, n);
    if (target) update(target.word);
  };
  const flip = (i: number) => update(v.word ^ (1n << BigInt(i)));
  const prev = button('‹', () => go(-1), 'Previous number'),
    next = button('›', () => go(1), 'Next number');
  bar.append(
    input.line,
    prev,
    next,
    button('±', () => flip(f.bits - 1), 'Flip sign'),
    button('0.1', () => set('value', '0.1')),
    button('Smallest', () => update(1n)),
    button('Max', () => update(f.max)),
    links(ctx, {
      'float-formats': 'Compare formats',
      'float-density': 'Count values',
      'float-range': 'Show range',
      'float-spacing': 'Inspect spacing',
    }),
  );

  return {
    shortcuts: [
      pair('Step through adjacent values', go),
      guide('Edit the input', () => input.input.select()),
      { label: 'b', description: 'Flip lowest fraction bit', bindings: { b: () => flip(0) } },
    ],
    inspect(s, format) {
      f = format;
      key = s.dtype;
      const x = parse(s.value);
      v = s.value.startsWith(key + ':')
        ? decode(f, BigInt(s.value.split(':')[1]))
        : encode(f, x, 'even', f.clamps && s.overflow === 'clamp');
      input.show(s.value);
      prev.disabled = !neighbor(f, v, -1);
      next.disabled = !neighbor(f, v, 1);
      const rep = v.kind === 'invalid' ? '—' : hex(f, v.word);
      const factor = (v.E ? '1' : '0') + '.' + bits(v.F, f.m);
      const exp = v.E ? v.E + ' − ' + f.bias + ' = ' + v.k : '1 − ' + f.bias + ' = ' + f.emin;
      const final = show(v.x, 18, true);
      return {
        title: f.name + ' · ' + v.kind,
        formula: 'x = ' + final,
        evidence: conversion(f, v, x),
        hint: 'Flip any bit · , . neighbors · [ ] formats · i input',
        disabled: f.bits === 8 ? [] : ['overflow'],
        rows: [
          ['Encoding', rep],
          ['Exponent E', String(v.E)],
          ['Fraction F', String(v.F)],
          ['Stored − input', err(x, v.x)],
          ['Relative error', relative(x, v.x)],
        ],
        extra: (v.kind === 'invalid' ? '' : bits(v.word, f.bits) + '. ') + exactText(x, v),
        draw(d) {
          const { w, h } = d;
          d.title(f.name + '  ·  ' + v.kind, rep);
          for (const [i, t] of ['Sign · 1', 'Exponent · ' + f.e, 'Fraction · ' + f.m].entries()) {
            d.text(
              t,
              w * [0.16, 0.47, 0.81][i],
              h * 0.136,
              [rose, blue, mint][i],
              w < 540 ? 12 : 14,
              0.3 * w,
              'center',
              'bold',
            );
          }
          if (v.kind !== 'invalid') cells(d, f, v, flip);
          else d.text('Cannot encode NaN', w / 2, h * 0.35, rose, 20, w - 20);
          const long = f.m > 25;
          const value = finite(v.x)
            ? (v.neg ? '−' : '+') +
              (long ? '(' + Number(!!v.E) + ' + ' + v.F + ' / ' + p2(f.m) + ')' : factor + '₂') +
              ' × ' +
              p2(v.k)
            : v.kind;
          d.text(value, w / 2, h * 0.588, white, w < 560 ? 17 : 21, w - 24, 'center', 'mono');
          d.text(
            finite(v.x) ? 'Scale exponent    ' + exp : 'Reserved encoding',
            w / 2,
            h * 0.668,
            blue,
            13,
            w - 24,
            'center',
            'mono',
          );
          d.line(0, h * 0.718, w, h * 0.718);
          line(d, f, v, x, go);
        },
      };
    },
  };
});
