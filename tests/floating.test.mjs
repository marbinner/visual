import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import {
  q,
  decimal,
  add,
  div,
  sub,
  mul,
  scale,
  negate,
  pow,
  show,
  precise,
  err,
} from '../families/floating/web/exact.ts';
import { all, decode, encode, neighbor } from '../families/floating/web/formats.ts';
import { source, parse, accepts } from '../families/floating/web/inspect.ts';
import { contract } from '../families/floating/web/model.ts';
import { bindModel } from '../runtime/model.ts';
import { openSite, nextFrame } from './browser.mjs';
const { instance } = await WebAssembly.instantiate(readFileSync('dist/families/floating/model.wasm'));
const model = bindModel(contract, instance.exports);

test('all encodings up to 16 bits round trip and every finite midpoint chooses the even code', () => {
  for (const [key, f] of Object.entries(all)) {
    const words =
      f.bits > 16
        ? [
            0n,
            1n,
            f.unit - 1n,
            f.unit,
            f.unit + 1n,
            BigInt(f.bias) * f.unit,
            f.max - 1n,
            f.max,
            f.sign,
            f.mask,
          ]
        : Array.from({ length: 2 ** f.bits }, (_, i) => BigInt(i));
    for (const word of words) {
      const entry = decode(f, word),
        x = entry.x;
      if (!x.d) continue;
      assert.equal(encode(f, x).word, word);
      if (f.bits < 16 || word % 113n === 0n || f.bits > 16) {
        const s = source(key, word);
        assert.ok(accepts(s));
        assert.equal(encode(f, parse(s)).word, word);
      }
      if (entry.neg || entry.mag === f.max) continue;
      const y = neighbor(f, entry, 1).x;
      const mid = scale(add(x, y), -1);
      const tie = word + (word & 1n);
      assert.equal(encode(f, mid).word, tie);
      assert.equal(encode(f, negate(mid)).word, f.sign + tie);
      if (f.bits < 64) {
        const n = Number(show(mid, 18));
        assert.equal(model.quantize(f.code, n), Number(show(decode(f, tie).x, 18)));
      }
    }
  }
});
test('decimal inputs preserve the real error at binary64 precision and cover signed zero and exceptional codes', () => {
  const tenth = decimal('0.1');
  assert.equal(precise(sub(encode(all.fp64, tenth).x, tenth)), '1 / 180143985094819840');
  assert.equal(err(tenth, encode(all.fp64, tenth).x), '5.55112e-18');
  assert.equal(encode(all.fp64, add(decimal('1.0'), pow(-53))).word, 0x3ff0000000000000n);
  assert.equal(encode(all.fp64, decimal('1e-900')).word, 0n);
  assert.equal(encode(all.fp64, decimal('-0')).word, 1n << 63n);
  assert.equal(encode(all.fp64, decimal('1e999')).kind, 'infinity');
  assert.equal(encode(all.fp16, decimal('65520')).kind, 'infinity');
  assert.equal(encode(all.e4m3, decimal('464'), 'even', false).word, 126n);
  assert.equal(encode(all.e4m3, decimal('465'), 'even', false).kind, 'NaN');
  assert.equal(encode(all.e5m2, decimal('61440'), 'even', false).kind, 'infinity');
  assert.equal(encode(all.e5m2, decimal('61440')).word, 123n);
  assert.equal(encode(all.fp4, div(q(0n), q(0n))).kind, 'invalid');
  assert.equal(encode(all.fp16, mul(q(0n), parse('Infinity'))).kind, 'NaN');
  assert.equal(encode(all.fp16, negate(pow(-25)), 'down').word, 32769n);
  assert.equal(encode(all.fp16, pow(-24), 'even', false, true).word, 0n);
  assert.deepEqual(
    Array.from({ length: 8 }, (_, i) => show(decode(all.fp4, BigInt(i)).x)),
    ['0', '0.5', '1', '1.5', '2', '3', '4', '6'],
  );
});
test('edit and flip bits, follow exact decimal to another format, step at the precision limit in Firefox', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'floating-point');
  const summary = async () => {
    await nextFrame(page);
    return page.locator('#summary').innerText();
  };
  const plot = page.locator('#viewport');
  assert.match(await summary(), /0x3B/);
  await plot.press('b');
  assert.match(await summary(), /0x3A/);
  await page.getByLabel('Input', { exact: true }).fill('0.1');
  await page.locator('#dtype').selectOption('fp64');
  assert.match(await summary(), /5.55112e-18/);
  await page.locator('.fp-links').selectOption('float-formats');
  await page.locator('#explorer:not([inert]) #metric').waitFor();
  assert.match(await summary(), /5.55112e-18/);
  await page.locator('.lesson-bar a:nth-child(3)').click();
  await page.locator('#explorer:not([inert]) #extent').waitFor();
  await page.locator('#power').evaluate((input) => {
    Object.defineProperty(input, 'valueAsNumber', { value: 5.00000000000001, configurable: true });
    input.dispatchEvent(new Event('input'));
    delete input.valueAsNumber;
  });
  assert.match(await summary(), /Positive values in \[2⁵, 2⁶\)/);
  await plot.press('}');
  await page.locator('#explorer:not([inert]) #column').waitFor();
  await plot.press('}');
  await page.locator('#explorer:not([inert]) #radius').waitFor();
  await plot.press('e');
  assert.match(await summary(), /Selected 16777218/);
  await plot.press('}');
  await page.locator('#explorer:not([inert]) #position').waitFor();
  await page.getByRole('button', { name: '1.5 Δ', exact: true }).click();
  assert.match(await summary(), /Stored 1.25/);
});

import { operation, order, fused } from '../families/floating/web/arithmetic.ts';
test('exact arithmetic separates conversion, intermediate and output errors', () => {
  const { first, second, before, result, exact, tail } = operation(
    all.fp64,
    'add',
    decimal('0.1'),
    decimal('0.2'),
  );
  assert.equal(precise(exact), '3 / 10');
  assert.equal(tail.grs, '100');
  assert.ok(tail.inc);
  assert.equal(
    precise(sub(before, exact)),
    precise(add(sub(first.x, decimal('0.1')), sub(second.x, decimal('0.2')))),
  );
  assert.equal(precise(sub(result.x, before)), '1 / 36028797018963968');
  assert.equal(show(result.x, 17), String(0.1 + 0.2));
  const c = operation(all.fp16, 'sub', decimal('1.0003'), decimal('1.0001'));
  assert.equal(precise(c.exact), '1 / 5000');
  assert.equal(c.before.n, 0n);
  assert.equal(c.result.x.n, 0n);
  const e = fused(all.e4m3, decimal('1.125'), decimal('.875'), decimal('-1'));
  assert.equal(precise(e.once), '−1 / 64');
  assert.equal(e.split.n, 0n);
  const h = fused(all.fp16, q(256n), q(256n), q(-512n));
  assert.equal(show(h.split), '∞');
  assert.equal(show(h.once), '65024');
  const a = order(all.fp16, q(4096n), q(-4096n), q(1n));
  assert.equal(show(a.left), '1');
  assert.equal(show(a.right), '0');
});
test('four basic operations agree with host single and double precision over the exponent range', () => {
  const number = (x) => Number(show(x, 19).replace('−', '-').replace('∞', 'Infinity'));
  let seed = 123;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed;
  };
  const buf = new DataView(new ArrayBuffer(8));
  for (const f of [all.fp32, all.fp64]) {
    const pick = () => {
      buf.setUint32(0, next());
      buf.setUint32(4, next());
      const word = f.bits === 64 ? buf.getBigUint64(0) : BigInt(buf.getUint32(0));
      const val = f.bits === 64 ? buf.getFloat64(0) : buf.getFloat32(0);
      return [decode(f, word).x, val];
    };
    for (let i = 0; i < 1024; i++) {
      const [x, a] = pick(),
        [y, b] = pick();
      for (const [op, want] of Object.entries({ add: a + b, sub: a - b, mul: a * b, div: a / b })) {
        const out = operation(f, op, x, y);
        assert.equal(number(out.result.x), f.bits === 64 ? want : Math.fround(want));
      }
    }
  }
});
test('a phone-sized arithmetic view follows the stored operands into cancellation and fusion', async (t) => {
  const { page, url } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 360, height: 790 }, hasTouch: true },
    'float-arithmetic',
  );
  const summary = async () => {
    await nextFrame(page);
    return page.locator('#summary').innerText();
  };
  await page.getByRole('button', { name: '1 ÷ 3', exact: true }).tap();
  assert.match(await summary(), /Total error 0.0104167/);
  await page.locator('.fp-links').selectOption('float-cancellation');
  await page.getByRole('button', { name: 'Nearly equal' }).tap();
  await page.locator('#dtype').selectOption('fp16');
  assert.match(await summary(), /Subtraction error 0.*Relative error 100%/);
  await page.goto(url + '#/float-fma');
  await page.locator('.fp-bar').getByRole('button', { name: 'Close product' }).waitFor();
  assert.match(await summary(), /Fused −0.015625/);
  await page.locator('#viewport').press('e');
  assert.match(await summary(), /Separate ∞.*Fused 65024/);
});

import { weights, blocks } from '../families/floating/web/blocks.ts';
import { propagate } from '../families/floating/web/recurrence.ts';
import { history } from '../families/floating/web/timeline.ts';
test('local plus propagated error recovers total signed error as a rational number even in binary64', () => {
  for (const f of Object.values(all))
    for (const g of [0.5, 1, 1.125, -1.125]) {
      const p = propagate(f, g, '0.1');
      for (let i = 1; i <= 64; i++) {
        assert.equal(sub(add(p.local[i], p.inherited[i]), p.errors[i]).n, 0n);
      }
    }
});
test('bit cost and outlier isolation agree with the scale groups', () => {
  const x = weights(5),
    scaled = blocks(model, all.fp4, x, 'tensor');
  assert.equal(scaled.lost, 63);
  assert.equal(scaled.scales[11], 8);
  for (const [type, n, cost] of [
    ['mx', 32, '4.25'],
    ['fine', 16, '4.5 + global'],
  ]) {
    const r = blocks(model, all.fp4, x, type);
    assert.equal(r.width, n);
    assert.equal(r.bits, cost.split(' ')[0]);
    assert.equal(r.y[11], -0.125);
    for (let i = 0; i < 64; i++) {
      assert.ok([0, 0.5, 1, 1.5, 2, 3, 4, 6].includes(Math.abs(r.codes[i])));
      assert.equal(r.y[i], r.codes[i] * r.scales[i]);
    }
  }
  for (const f of Object.values(all)) {
    const z = blocks(model, f, x, 'mx');
    assert.ok(z.y.every(Number.isFinite));
    assert.ok(z.codes.every(Number.isFinite));
  }
});
test('scrubbing reuses the same path and seed changes only stochastic weights', () => {
  const run = history(model);
  const trace = run(0, 807, 0, 0, 0);
  assert.equal(trace, run(0, 807, 0, 0, 0));
  assert.equal(trace[1][4096], 256);
  assert.equal(trace[2][4096], 4096);
  const first = run(2, 807, 0, -10, 42),
    second = run(2, 807, 0, -10, 43);
  assert.notDeepEqual(first[2], second[2]);
  assert.deepEqual(first[3], second[3]);
  assert.equal(first[3][4], 1.5);
  assert.equal(first[3][5], 1.5 - 1 / 128);
  assert.deepEqual(first, run(2, 807, 0, -10, 42));
  const dot = run(1, 403, 0, 0, 0);
  assert.equal(dot[0][256], 99.6640625);
  assert.equal(dot[1][256], 16);
  assert.equal(dot[3][256], 99.1181640625);
  assert.equal(trace[1][4096], 256);
});
test('Firefox walks every float lesson, restores examples and distinguishes timeline keys from formats', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'floating-point');
  const rows = JSON.parse(readFileSync('dist/catalog/course-floating-point.json')).rows;
  const summary = async () => {
    await nextFrame(page);
    return page.locator('#summary').innerText();
  };
  const plot = page.locator('#viewport');
  for (const [i, row] of rows.entries()) {
    await page.waitForFunction(
      (title) =>
        !document.querySelector('#explorer').inert &&
        document.querySelector('#scene-title').innerText === title,
      row.title,
    );
    const before = await summary();
    assert.ok((await page.locator('.identities button:not([hidden])').count()) >= 2, row.id);
    await plot.press('e');
    assert.notEqual(await summary(), before, row.id);
    await plot.press('e');
    assert.equal(await summary(), before, row.id);
    if (row.id === 'float-sum') {
      await plot.press('G');
      assert.match(await summary(), /In-order error −3840/);
      await plot.press(']');
      assert.match(await summary(), /FP32.*After 4096/);
      await plot.press(',');
      assert.match(await summary(), /After 4095/);
    }
    if (row.id === 'float-gradients') {
      await page.getByRole('button', { name: 'Fit all', exact: true }).click();
      assert.match(await summary(), /34 of 34 fit/);
    }
    if (i + 1 < rows.length) await plot.press('}');
  }
});

import { atRank, below, ruler, ticks } from '../families/floating/web/density.ts';
test('signed counts merge the two zeros and zooming preserves every mark, including binary64 subnormals', () => {
  for (const f of Object.values(all)) {
    const full = ruler(f, -8n, f.emax - 2);
    assert.equal(full.total, 2n * f.max + 1n);
    assert.equal(below(f, negate(q(0n))), f.max);
    for (const i of [0n, 1n, f.max - 1n, f.max, f.max + 1n, 2n * f.max])
      assert.equal(below(f, atRank(f, i).x), i);
    const tail = ruler(f, -8n, f.emin - f.m);
    assert.equal(tail.bins[7], 1n);
    assert.equal(tail.bins[8], 1n);
    if (f.bits <= 8) {
      const counts = Array(16).fill(0n);
      for (let n = 0n; n <= f.mask; n++) {
        const v = decode(f, n);
        if (!v.x.d || (v.kind === 'zero' && v.neg)) continue;
        const bin = Math.floor(Number(show(v.x, 15).replace('−', '-')) / 2 ** (f.emax - 2)) + 8;
        counts[bin]++;
      }
      assert.deepEqual(full.bins, counts);
    }
    if (f.m >= 4) {
      const central = ruler(f, f.unit - 8n, -f.m);
      assert.equal(central.total, 24n);
      const marks = ticks(f, f.unit - 8n, -f.m, central.ranks);
      assert.deepEqual(
        marks.map((m) => m[0]),
        Array.from({ length: 24 }, (_, i) => (i < 16 ? i / 2 : i - 8)),
      );
    }
    for (let i = 0; i < 16; i++)
      assert.equal(ruler(f, BigInt(i - 8) * 16n, f.emax - 6).total, full.bins[i]);
  }
  const r = ruler(all.fp32, 0n, 0);
  assert.equal(r.bins[0], 1065353216n);
  assert.equal(r.bins[1], 8388608n);
});
