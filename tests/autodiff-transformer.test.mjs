import assert from 'node:assert/strict';
import test from 'node:test';

import { firefox } from 'playwright';

import { attention } from '../families/autodiff/web/attention.ts';
import { depthPass, activations } from '../families/autodiff/web/depth.ts';
import { close, model } from './autodiff-model.mjs';
import { openSite, nextFrame } from './browser.mjs';
const base = { mask: 'all', tau: 1, cell: 2, source: 2, edits: 'none', edit: 2 };

test('attention normalizes visible sources and differentiates the selected channel through Q, K and V', async () => {
  const pass = attention(await model());
  const example = pass(base);
  close(example.result, 0.6748496446456193);
  close(example.run.grad(example.q.cells[2]), 1.0404619658222853);
  for (const mask of ['all', 'causal'])
    for (const tau of [0.25, 1, 3])
      for (let cell = 0; cell < 6; cell++) {
        const p = pass({ ...base, cell, mask, tau });
        const { row, col, terms, inputs, result, run } = p;
        const visible = (i) => mask === 'all' || i <= row;
        const dot = (i) =>
          [0, 1].reduce(
            (a, d) => a + run.value(p.q.cells[2 * row + d]) * run.value(p.k.cells[2 * i + d]),
            0,
          );
        const weights = [0, 1, 2].map((i) => (visible(i) ? Math.exp(dot(i) / (Math.SQRT2 * tau)) : 0));
        const sum = weights.reduce((x, y) => x + y);
        close(
          terms.reduce((v, t) => v + t.p, 0),
          1,
        );
        close(
          terms.reduce((v, t) => v + t.partial, 0),
          0,
        );
        close(
          result,
          weights.reduce((v, t, j) => v + (t / sum) * terms[j].value, 0),
        );
        for (const [i, t] of terms.entries()) {
          close(t.p, weights[i] / sum);
          close(t.partial, t.p * (t.value - result));
          close(run.grad(t.src), t.p);
          close(run.grad(p.v.cells[2 * i + (1 - col)]), 0);
          if (!visible(i)) {
            assert.equal(t.p, 0);
            assert.equal(t.partial, 0);
            assert.equal(run.grad(p.k.cells[2 * i]), 0);
          }
        }
        for (const c of inputs) {
          const x = run.value(c),
            dy = run.grad(c),
            h = 1e-5;
          const f = (dx) => {
            run.input(c, x + dx);
            run.run();
            return run.value(p.target);
          };
          close((f(h) - f(-h)) / (2 * h), dy, 2e-8);
          f(0);
        }
      }
  const equal = pass({ ...base, edits: '12.1,13.-1,14.1,15.-1,16.1,17.-1' });
  for (const t of [equal.score, equal.q, equal.k]) for (const c of t.cells) close(equal.run.grad(c), 0);
  close(
    equal.terms.reduce((x, t) => x + equal.run.grad(t.src), 0),
    1,
  );
});

test('Firefox keeps the selected token, mask and edits across forward and reverse attention', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'tensor-attention');
  const summary = page.locator('#summary'),
    plot = page.locator('#viewport');
  await page.getByRole('button', { name: 'Hide future tokens' }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Score masked.*O\[1,0\] 1/);
  await plot.press(',');
  await plot.press('u');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Q by row 1, 0, 2, 1/);
  await plot.press('b');
  await page.getByRole('button', { name: /Forward →/ }).waitFor();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Token 1 reads source 1/);
  assert.equal(await page.locator('#mask').inputValue(), 'causal');
  assert.equal(await page.locator('.ad-range input').inputValue(), '2');
  await page.getByRole('button', { name: 'Copy this value row to all tokens' }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /∇S by row 0, 0, 0, 0, 0, 0, 0, 0, 0/);
  await plot.press('b');
  await page.getByRole('button', { name: /← Backprop/ }).waitFor();
  await nextFrame(page);
  assert.match(await summary.innerText(), /V by row 0, 2, 0, 2, 0, 2/);
});

test('each transposed block recovers its input gradient including cancellation of the skip', async () => {
  const calc = depthPass(await model());
  const defaults = { activation: 'linear', gain: 0.75, skip: 'plain', depth: 16, turn: 30, channel: 0 };
  close(calc(defaults).first.norm, 0.75 ** 16);
  for (const activation of activations)
    for (const skip of ['plain', 'residual'])
      for (const gain of [0, 0.5, 1, 1.5])
        for (const turn of [0, 25, 90, 180])
          for (const channel of [0, 1]) {
            const depth = 32;
            const flow = calc({ activation, gain, skip, depth, turn, channel });
            close(flow.last.norm, 1);
            for (let i = 1; i <= depth; i++) {
              const { jac, prev, next } = flow.block(i);
              for (let k = 0; k < 2; k++) {
                close(prev.grad[k], next.grad[0] * jac[k] + next.grad[1] * jac[2 + k], 2e-6);
              }
            }
            if (activation === 'linear') {
              const r = Number(skip === 'residual');
              const length = Math.sqrt(
                gain ** 2 + r ** 2 + 2 * r * gain * Math.cos((turn * Math.PI) / 180),
              );
              close(flow.first.norm, length ** depth, 1e-8);
              if (r && gain === 1 && turn === 180) assert.equal(flow.first.norm, 0);
            }
          }
});
test('depth controls can inspect the final layer and demonstrate an exact residual cancellation', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 365, height: 740 } },
    'tensor-depth',
  );
  const summary = page.locator('#summary');
  await page.getByRole('button', { name: 'Cancel the skip' }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Layer 16 in reverse.*Input gradient 0\./);
  await page.locator('#viewport').press('b');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Local ratio 1.*Input gradient 1\./);
});
