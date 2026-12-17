import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { contract } from '../families/autodiff/web/model.ts';
import { operations, algebra } from '../families/autodiff/web/operations.ts';
import { trace, upstream, viewCell } from '../families/autodiff/web/trace.ts';
import { bindModel } from '../runtime/model.ts';
import { openSite, nextFrame, canvasDigest } from './browser.mjs';

async function model() {
  const { instance } = await WebAssembly.instantiate(readFileSync('dist/families/autodiff/model.wasm'));
  return bindModel(contract, instance.exports);
}
const close = (x, y, tol = 1e-9) =>
  assert.ok(Math.abs(x - y) <= tol * (1 + Math.abs(y)), x + ' versus ' + y);

test('every product and pullback trace sums to the displayed result and matches a direct perturbation', async () => {
  const wasm = await model();
  for (const op of Object.keys(operations)) {
    const graph = algebra(op),
      { a, b, y, g } = graph,
      run = g.compile(wasm);
    for (const [direction, t] of [
      ['value', y],
      ['left', a],
      ['right', b],
    ]) {
      if (!t) continue;
      for (const cell of t.cells) {
        const data = trace(graph, run, {
          direction,
          cell: cell.index,
          edit: -1,
          edits: 'none',
          part: 0,
          upstream: 'pattern',
        });
        assert.equal(data.target, cell);
        close(
          data.terms.reduce((acc, p) => acc + p.value, 0),
          data.result,
        );
        for (const part of data.terms)
          close(
            part.factors.reduce((v, c) => v * data.value(c), part.scale),
            part.value,
          );
        if (t === y) continue;
        // An increase of 1 is exact for these maps, separately linear or
        // affine in each input. Sum outputs independently of the edge list.
        run.input(cell, cell.initial + 1);
        run.run();
        const objective = y.cells.reduce((v, c) => v + run.value(c) * upstream('pattern', c.index), 0);
        close(objective - data.loss, data.result);
      }
    }
  }
});

test('independent references for layout, products, reductions and batch axes', async () => {
  const wasm = await model();
  const values = (op) => {
    const { g, y } = algebra(op);
    const run = g.compile(wasm);
    return y.cells.map(run.value);
  };
  assert.deepEqual(values('reshape'), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(values('transpose'), [0, 3, 1, 4, 2, 5]);
  assert.deepEqual(values('dot'), [-8]);
  assert.deepEqual(values('hadamard'), [2, -4, -6]);
  assert.deepEqual(values('outer'), [2, 8, -4, -1, -4, 2, 3, 12, -6]);
  assert.deepEqual(values('diagonal'), [1, 0, -2]);
  assert.deepEqual(values('trace'), [-1]);
  assert.deepEqual(values('sum'), [2, 3, 2]);
  assert.deepEqual(values('mean'), [2 / 3, 1, 2 / 3]);
  assert.deepEqual(values('matvec'), [6, -3]);
  assert.deepEqual(values('matmul'), [6, 3, -3, 1]);
  assert.deepEqual(values('single'), [6, 3, -3, 1, -3, 0, -3, 5]);
  assert.deepEqual(values('batch'), [6, 3, -3, 1, -3, 7, 0, -2]);
  assert.deepEqual(values('double'), [-2, 9, 12, 12]);
  const { y } = algebra('tensor');
  const tensor = values('tensor');
  assert.deepEqual(values('kron'), [1, -1, 2, -2, 2, 0, 4, 0, -2, 2, 3, -3, -4, 0, 6, 0]);
  assert.deepEqual(
    tensor.map((_, i) => tensor[viewCell(y, i)]),
    values('kron'),
  );
});

test('Firefox can rotate a batch, change slices and walk through contiguous coordinates', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'tensor-axes');
  const plot = page.locator('#viewport');
  const summary = page.locator('#summary');
  await nextFrame(page);
  assert.match(await summary.innerText(), /16, 17, 18, 19/);
  await page.getByRole('button', { name: 'Batch', exact: true }).click();
  assert.match(await summary.innerText(), /6, 18, 30/);
  const flat = await canvasDigest(page);
  await plot.press('v');
  await nextFrame(page);
  assert.notEqual(flat, await canvasDigest(page));
  await plot.press(']');
  await nextFrame(page);
  assert.match(await summary.innerText(), /7, 19, 31/);
  await plot.press('e');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Slice shape 3 × 4/);
  await plot.press('e');
  await nextFrame(page);
  assert.match(await summary.innerText(), /7, 19, 31/);
});

test('edited vectors survive a change of product, pullback seeds round trip and practice opens the right drill', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 375, height: 780 } },
    'tensor-products?cell=0',
  );
  const summary = page.locator('#summary'),
    plot = page.locator('#viewport');
  await page.locator('.ad-range input').fill('5');
  await nextFrame(page);
  await page.locator('#operation').selectOption('dot');
  assert.match(await summary.innerText(), /Y −5/);
  await plot.press('.');
  await nextFrame(page);
  assert.match(await summary.innerText(), /a\[1\] × b\[1\]/);
  await plot.press('b');
  await nextFrame(page);
  assert.match(await summary.innerText(), /∇a entries 1, 4, −2/);
  await page.locator('.ad-range input').fill('2');
  await nextFrame(page);
  assert.match(await summary.innerText(), /∇a entries 2, 8, −4/);
  const actual = await summary.innerText();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: (text) => {
          window.link = text;
        },
      },
    }),
  );
  await page.locator('#share').click();
  const url = await page.evaluate(() => window.link);
  await page.goto(url);
  await page.reload();
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await summary.innerText(), actual);
  await page.locator('.ad-bar select').selectOption('ones');
  await nextFrame(page);
  assert.match(await summary.innerText(), /∇a entries 1, 4, −2/);
  await page.locator('.ad-practice').click();
  await page.locator('#task').waitFor({ state: 'attached' });
  assert.equal(await page.locator('#operation').inputValue(), 'dot');
  assert.equal(await page.locator('#task').inputValue(), 'entry');
});
