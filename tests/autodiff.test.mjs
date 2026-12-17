import assert from 'node:assert/strict';
import test from 'node:test';

import { firefox } from 'playwright';

import { transport } from '../families/autodiff/web/geometry.ts';
import { jacobian, directions, activations } from '../families/autodiff/web/jacobian.ts';
import { operations, algebra } from '../families/autodiff/web/operations.ts';
import { contributions, pairs } from '../families/autodiff/web/outer.ts';
import { branches, scalar } from '../families/autodiff/web/scalar.ts';
import { trace, upstream, viewCell } from '../families/autodiff/web/trace.ts';
import { model, close } from './autodiff-model.mjs';
import { openSite, nextFrame, canvasDigest } from './browser.mjs';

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
  assert.equal(
    await page.locator('.ad-practice').getAttribute('href'),
    '#/tensors?operation=dot&task=entry',
  );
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
  assert.equal(await page.locator('#task').inputValue(), 'gradient');
  assert.equal(await page.locator('.tensor-source').inputValue(), '0');
  assert.equal(await page.locator('.tensor-incoming').inputValue(), 'ones');
  await page.getByRole('link', { name: 'Learn ↗' }).click();
  await page.locator('.ad-practice').waitFor();
  assert.equal(await page.locator('#operation').inputValue(), 'dot');
  assert.equal(await page.locator('#scene-title').innerText(), 'Three vector products');
});

test('a reverse step sees only contributions already sent and the full gradient agrees with forward mode', async () => {
  const wasm = await model();
  for (const kind of branches) {
    const run = scalar(wasm, kind);
    for (const x of [-2, -0.5, 0, 0.3, 1, 2]) {
      const f = kind === 'relu' ? Math.max(0, x) : kind === 'square' ? x * x : Math.tanh(x);
      const slope = kind === 'relu' ? Number(x > 0) : kind === 'square' ? 2 * x : 1 - f * f;
      const r = x + f - 0.75;
      for (const step of [0, 4, 5, 9, 8, 7, 9]) {
        const p = run(x, 0.75, step);
        close(p.gradient, r * (1 + slope));
        close(p.tangents[4], p.gradient);
        if (step < 8) assert.equal(p.received[0], undefined);
        else close(p.received[0], step === 8 ? r : p.gradient);
      }
    }
  }
});

test('the four-index derivative agrees with the layer rule and both products contract its intended axes', async () => {
  const wasm = await model();
  for (const kind of activations)
    for (const weights of [true, false]) {
      const calc = jacobian(wasm, kind, weights);
      for (let q = 0; q < 4; q++)
        for (let p = 0; p < 6; p++)
          for (const d of directions) {
            const j = calc(q, p, d);
            const i = Math.floor(q / 2),
              k = q % 2;
            const dx = Math.floor(p / 3) === i ? [2, -1, 1, 3, -2, 2][2 * (p % 3) + k] : 0;
            const dw = p % 2 === k ? [1, 2, -1, 2, -1, 3][i * 3 + Math.floor(p / 2)] : 0;
            const z = [6, 3, -3, 1][q];
            const slope =
              kind === 'linear' ? 1 : kind === 'tanh' ? 1 - Math.tanh(z) ** 2 : Number(z > 0);
            close(j.entry, slope * (weights ? dw : dx));
            for (let row = 0; row < 4; row++)
              close(
                j.jv[row],
                j.v.reduce((s, v, c) => s + v * j.matrix[6 * row + c], 0),
              );
            for (let c = 0; c < 6; c++)
              close(
                j.jtu[c],
                j.u.reduce((s, u, r) => s + u * j.matrix[6 * r + c], 0),
              );
            close(j.right, j.left);
          }
    }
});

test('the pullback preserves the pairing at singular maps and the JVP misses exactly the quadratic term', async () => {
  const run = transport(await model());
  for (const stretch of [-1, 0, 1.5])
    for (const bend of [-1, 0, 0.8])
      for (const origin of [-1, 0, 0.5])
        for (const amount of [0.05, 0.5, 1]) {
          const v = run({
            origin,
            bend,
            stretch,
            amount,
            vx: 1.2,
            vy: -0.7,
            ux: 1.4,
            uy: 0.25,
            mesh: 'lines',
          });
          close(v.left, v.right);
          close(v.error, Math.abs(bend) * (amount * 1.2) ** 2);
          close(v.grad[0], stretch * 1.4 + 0.25 * 2 * bend * origin);
          close(v.grad[1], 0.25);
          for (const [i, n] of v.warp(v.hv).entries()) close(n, v.change[i]);
        }
});

test('reverse timeline, Jacobian products and draggable tangent diagrams work together on Firefox', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'tensor-backprop');
  const plot = page.locator('#viewport'),
    summary = page.locator('#summary');
  await plot.press('e');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Total ∂L\/∂x 0/);
  await plot.press(',');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Direct path −1\. Via q —/);
  await plot.press('}');
  await page.locator('#col').waitFor();
  await page.getByRole('button', { name: 'Pull Jᵀu' }).click();
  await plot.press('e');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Jᵀu −1, 3, 2, 0, 0, 0/);
  await page.goto(url + '#/tensor-jvp');
  await page.locator('#amount').waitFor();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Error 0.8/);
  await page.getByText('Reduce h', { exact: true }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Error 0.2/);
  await plot.press('}');
  await page.locator('#uy').waitFor();
  const { width, height } = await plot.boundingBox();
  await nextFrame(page);
  await plot.click({ position: { x: width * 0.75, y: (height - 78) / 2 } });
  await nextFrame(page);
  assert.equal(await page.locator('#ux').inputValue(), '0');
  assert.equal(await page.locator('#uy').inputValue(), '0');
  await plot.press('e');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Pull Jᵀu \(0, 0\)/);
});

test('linear weight gradients split into rank-one examples which can cancel exactly', async () => {
  const calc = contributions(await model());
  for (const pair of pairs)
    for (let k = -2; k <= 2; k++) {
      const { x, u, parts, ranks } = calc(pair, k);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 2; j++) {
          const idx = i * 2 + j;
          for (const b of [0, 1]) close(parts[b][idx], x[b][i] * u[b][j]);
          close(parts[2][idx], parts[0][idx] + parts[1][idx]);
        }
      const cancel = (pair === 'same' && k === -1) || (pair === 'opposite' && k === 1);
      assert.deepEqual(ranks, [1, k ? 1 : 0, cancel ? 0 : k && pair === 'independent' ? 2 : 1]);
    }
  assert.deepEqual(calc('independent', 1).parts[2], [4, 5, 3, -5, 1, 10]);
});
test('broadcast, lookup and window adjoints accumulate exactly the relevant uses', async () => {
  const wasm = await model();
  const back = (op, direction, upstream = 'ones') => {
    const g = algebra(op),
      run = g.g.compile(wasm);
    const view = trace(g, run, { cell: 0, part: 0, direction, upstream, edit: -1, edits: 'none' });
    return view.goal.cells.map(view.value);
  };
  assert.deepEqual(back('bias', 'right'), [3, 3, 3]);
  assert.deepEqual(back('bias', 'right', 'cancel'), [0, 0, 0]);
  assert.deepEqual(back('scale', 'right'), [2, 3, 2]);
  assert.deepEqual(back('embedding', 'left'), [2, 2, 2, 0, 0, 0, 1, 1, 1]);
  assert.deepEqual(back('unique', 'left'), Array(9).fill(1));
  assert.deepEqual(back('stride', 'right'), [5, 1, 5]);
  assert.deepEqual(back('conv', 'right'), [5, 4, 5]);
  assert.deepEqual(back('conv', 'left'), [1, 1, 0, 0, 0, -1, -1]);
});
test('touch-sized sliding windows keep the selected use when a repeated factor is edited', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 375, height: 780 } },
    'tensor-convolution',
  );
  const plot = page.locator('#viewport');
  await nextFrame(page);
  const { width, height } = await plot.boundingBox();
  // Tap the final weight in the last visible window.
  await plot.click({ position: { x: width * 0.73, y: height * 0.66 } });
  await nextFrame(page);
  const summary = page.locator('#summary');
  assert.match(await summary.innerText(), /X\[6\] × W\[2\]/);
  await page.locator('.ad-range input').fill('1');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Y entries 5, 0, 3, 0, 2/);
  await page.getByRole('button', { name: '∇W', exact: true }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /∇W entries 5, 4, 5/);
  await plot.press('e');
  await nextFrame(page);
  assert.match(await summary.innerText(), /∇W entries 5, 1, 5/);
});
