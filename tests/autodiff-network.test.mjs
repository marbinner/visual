import assert from 'node:assert/strict';
import test from 'node:test';

import { firefox } from 'playwright';

import { coupling, entries } from '../families/autodiff/web/coupling.ts';
import { inspectPoint } from '../families/autodiff/web/net/probe.ts';
import { kinds, last, train, series, localTerm } from '../families/autodiff/web/net/program.ts';
import { field } from '../families/autodiff/web/net/training.ts';
import { model, close } from './autodiff-model.mjs';
import { openSite, nextFrame, canvasDigest } from './browser.mjs';

const settings = {
  dataset: 'xor',
  activation: 'tanh',
  seed: 42,
  initial: 1,
  rate: 0.5,
  weight: 0,
  example: 0,
  offset: 0,
  step: 0,
};

test('softmax and LayerNorm couple entries, ignore a common offset and differentiate all three coordinates', async () => {
  const wasm = await model();
  for (const map of ['softmax', 'norm']) {
    const pass = coupling(wasm, map);
    for (const target of [0, 1, 2])
      for (const exponent of [1, 4, 6])
        for (const values of [
          [-4, 0.8, -0.3],
          [1, 1, 1],
          [1, -1, 2],
        ]) {
          const [first, second, third] = values;
          const args = { target, exponent, first, second, third, shift: 0 };
          const p = pass(args),
            big = pass({ ...args, shift: 1000 });
          close(p.sum, 0);
          close(big.value, p.value);
          const soft = map === 'softmax';
          if (soft) {
            close(
              p.output.reduce((a, b) => a + b),
              1,
            );
            close(p.value, -Math.log(p.output[target]));
          } else {
            const eps = 10 ** -exponent;
            close(
              p.output.reduce((a, b) => a + b),
              0,
            );
            close(p.radial, (eps * p.output[target]) / (eps + p.variance));
          }
          for (const [j, key] of entries.entries()) {
            close(big.grad[j], p.grad[j]);
            close(p.grad[j], soft ? p.output[j] - Number(target === j) : p.jac[3 * target + j]);
            const h = 1e-7;
            const high = pass({ ...args, [key]: values[j] + h });
            const low = pass({ ...args, [key]: values[j] - h });
            close((high.value - low.value) / (2 * h), p.grad[j], 1e-7);
            let sum = 0;
            for (let i = 0; i < 3; i++) {
              const v = p.jac[3 * i + j];
              sum += v;
              close(v, big.jac[3 * i + j]);
              close(v, (high.output[i] - low.output[i]) / (2 * h), 1e-7);
            }
            close(sum, 0);
          }
        }
  }
});

test('every parameter gradient is the mean of four one-case gradients and matches a loss probe', async () => {
  const wasm = await model();
  for (const activation of kinds)
    for (const dataset of ['xor', 'split']) {
      const n = train(wasm, { ...settings, activation, dataset });
      const { weights, run } = n;
      assert.equal(n.n, 17);
      for (const step of [0, 37, last]) {
        n.restore(step);
        const mean = weights.map(run.grad);
        close(run.value(n.loss), n.losses[step]);
        for (const [i, w] of weights.entries()) {
          const terms = n.labels.map((_, row) => localTerm(n, w, row));
          close(
            terms.reduce((v, t) => v + t.x * t.bar, 0),
            mean[i],
          );
          const v = run.value(w),
            h = 1e-6;
          if (step < last) close(v - settings.rate * mean[i], n.path[(step + 1) * n.n + i]);
          const value = (d) => {
            run.input(w, v + d);
            run.run();
            return run.value(n.loss);
          };
          close((value(h) - value(-h)) / (2 * h), mean[i], 1e-7);
          value(0);
        }
        const sums = Array(n.n).fill(0);
        for (let row = 0; row < 4; row++) {
          n.restore(step, row);
          const prob = n.prediction(row);
          close(run.value(n.error.cells[row]), -Math.log(n.labels[row] ? prob : 1 - prob));
          for (const [k, c] of n.s.cells.entries()) {
            const value = k % 2 ? prob : 1 - prob;
            close(run.grad(c), Math.floor(k / 2) === row ? value - Number(k % 2 === n.labels[row]) : 0);
          }
          weights.forEach((w, i) => {
            const { x, bar } = localTerm(n, w, row);
            close(x * bar, run.grad(w));
            sums[i] += run.grad(w);
          });
        }
        sums.forEach((v, i) => close(v / 4, mean[i]));
      }
    }
});

test('the same run survives seeking and field sampling, and linear or symmetric networks fail on XOR', async () => {
  const data = series(await model());
  const n = data(settings);
  close(n.losses[0], 0.7420659672736);
  assert.equal(n.correct.indexOf(4), 47);
  assert.equal(n.correct[last], 4);
  close(n.losses[last], 0.012393496122746206);
  const replay = data({ ...settings, step: 47 });
  assert.equal(replay, n);
  const { run, weights } = n;
  const values = weights.map(run.value),
    grads = weights.map(run.grad);
  const before = n.input.cells.map(run.value);
  // A 9×9 mesh includes (±1, ±1) at offsets 1 and 7.
  const map = field(n, 9);
  assert.ok(map.every((v) => v >= 0 && v <= 1));
  for (const [i, k] of [64, 10, 70, 16].entries()) close(map[k], n.prediction(i));
  assert.deepEqual(n.input.cells.map(run.value), before);
  assert.deepEqual(weights.map(run.grad), grads);
  data({ ...settings, step: last });
  data({ ...settings, step: 47 });
  assert.deepEqual(weights.map(run.value), values);
  const linear = data({ ...settings, activation: 'linear' });
  assert.equal(linear.correct.indexOf(4), -1);
  const split = data({ ...settings, activation: 'linear', dataset: 'split' });
  assert.equal(split.correct[last], 4);
  const zero = data({ ...settings, initial: 0 });
  close(zero.losses[last], Math.log(2));
  assert.ok(zero.path.every((v) => v === 0));
  assert.deepEqual(data(settings).path, n.path);
});

test('differentiating the reverse pass gives the Hessian times any direction and a symmetric grid', async () => {
  const n = train(await model(), settings);
  const { weights, run } = n;
  n.restore(0);
  const g = inspectPoint(n, settings, false);
  close(g.slope, 0.08906694524113802);
  assert.ok(g.checks[5].cError < 1e-9);
  assert.ok(g.checks[5].fError > g.checks[5].cError);
  assert.ok(g.checks[15].cError > 1e-3);
  const direction = weights.map((_, i) => Math.sin(i + 1));
  for (const step of [0, 47, last]) {
    n.restore(step);
    const params = { ...settings, weight: step % 17, offset: step ? 0.4 : 0 };
    const p = inspectPoint(n, params, true);
    if (!step) close(p.curvature, -0.10176935888103569);
    const base = weights.map(run.value);
    close(p.quadratic(params.offset), n.run.value(n.loss));
    close(p.linear(params.offset), p.y);
    weights.forEach((w, i) => run.push(w, direction[i]));
    run.run();
    const hv = weights.map(run.curvature);
    const grad = (delta) => {
      weights.forEach((w, i) => run.input(w, base[i] + delta * direction[i]));
      run.run();
      return weights.map(run.grad);
    };
    const h = 1e-5,
      hi = grad(h),
      lo = grad(-h);
    for (let i = 0; i < n.n; i++) {
      for (let j = 0; j < n.n; j++) close(p.hessian[j][i], p.hessian[i][j]);
      close(
        hv[i],
        direction.reduce((v, x, j) => v + x * p.hessian[j][i], 0),
      );
      close(hv[i], (hi[i] - lo[i]) / (2 * h), 1e-8);
    }
  }
});

test('one parameter and case carry across the four linked network views and reload in Firefox', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'tensor-network');
  const plot = page.locator('#viewport'),
    summary = page.locator('#summary');
  const button = (name) => page.getByRole('button', { name, exact: true });
  async function jump(id) {
    await page.getByRole('combobox', { name: 'Inspect this network' }).selectOption(id);
    await page.waitForFunction(
      (id) =>
        document.querySelector('.ad-net select')?.value === id &&
        !document.getElementById('explorer').inert,
      id,
    );
    await nextFrame(page);
  }
  const initial = await canvasDigest(page);
  for (const key of ['b', 't', ']', 'n']) await plot.press(key);
  await nextFrame(page);
  assert.equal(await page.getByRole('combobox', { name: 'Network quantities' }).inputValue(), 'one');
  assert.match(await summary.innerText(), /Current case 1/);
  assert.notEqual(initial, await canvasDigest(page));
  await jump('tensor-training');
  await button('First 4/4').click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Update 47.*Correct 4 \/ 4/);
  assert.match(await summary.innerText(), /W\[0,1\]/);
  await jump('tensor-check');
  assert.match(await summary.innerText(), /Selected W\[0,1\]/);
  await plot.press('u');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Step h 1\.00e-6/);
  await jump('tensor-curvature');
  await plot.press('n');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Gradient entry W\[0,1\]/);
  const curvature = await summary.innerText();
  await jump('tensor-check');
  await jump('tensor-curvature');
  assert.match(page.url(), /response=1/);
  await page.reload();
  await page.locator('.ad-net').waitFor();
  await nextFrame(page);
  assert.equal(await summary.innerText(), curvature);
  await jump('tensor-network');
  assert.match(await summary.innerText(), /Mean loss 0.36431/);
  assert.match(await summary.innerText(), /Current case 1/);
  await button('Neurons').click();
});
test('a phone-sized display can shift logits, choose a new target and inspect a zero-variance token', async (t) => {
  const { page, url } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 375, height: 790 }, hasTouch: true },
    'tensor-softmax',
  );
  const summary = page.locator('#summary');
  const button = (name) => page.getByRole('button', { name, exact: true });
  await button('All equal').tap();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Cross-entropy 1.09861/);
  await button('Add 1000').tap();
  await button('Next target').tap();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Inputs 1001, 1001, 1001/);
  assert.match(await summary.innerText(), /Gradient 0\.3333, −0\.6667/);
  assert.match(await summary.innerText(), /∂L\/∂z1 −0.66667/);
  await page.goto(url + '#/tensor-normalization');
  await page.locator('#exponent').waitFor();
  await button('Collapse the variance').tap();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Variance 0.*Gradient 66.6667, −33.3333, −33.3333/);
});
