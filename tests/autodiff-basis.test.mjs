import assert from 'node:assert/strict';
import test from 'node:test';

import { firefox } from 'playwright';

import { inBasis, forms } from '../families/autodiff/web/basis.ts';
import { model, close } from './autodiff-model.mjs';
import { openSite, nextFrame } from './browser.mjs';

test('changing bases preserves the complete contraction and pulls each derivative back through B', async () => {
  const wasm = await model();
  for (const two of [false, true]) {
    const show = inBasis(wasm, two);
    for (const stretch of [0.5, 0.75, 1.25, 2])
      for (const shear of [-1.5, 0, 0.5, 1, 1.5])
        for (const form of Object.keys(forms)) {
          const opt = { stretch, shear, form, ux: 1.5, uy: -0.5, vx: 0.5, vy: 1.5 };
          const { value, base, changed: q } = show(opt);
          close(value, base.total);
          close(value, q.total);
          close(value, two ? { dot: 0, area: 2.5, product: -1, hessian: 4.25 }[form] : 3.5);
          for (const key of ['u', 'v']) {
            close(q[key][0] * stretch + q[key][1] * shear, base[key][0]);
            close(q[key][1], base[key][1]);
            const adj = 'd' + key;
            close(q[adj][0], base[adj][0] * stretch);
            close(q[adj][1], base[adj][0] * shear + base[adj][1]);
            for (const [i, [dx, dy]] of [
              [stretch, 0],
              [shear, 1],
            ].entries()) {
              const x = key + 'x',
                y = key + 'y';
              const moved = show({ ...opt, [x]: opt[x] + dx, [y]: opt[y] + dy });
              close(moved.value - value, q[adj][i]);
            }
          }
          if (two) {
            const swap = show({ ...opt, vx: opt.ux, vy: opt.uy, ux: opt.vx, uy: opt.vy });
            if (form === 'area') close(swap.value, -value);
            if (form === 'hessian' || form === 'dot') close(swap.value, value);
            if (form === 'product') close(q.matrix[0] * q.matrix[3], q.matrix[1] * q.matrix[2]);
          }
        }
  }
});

test('moving along a contour keeps its reading, and swapping slots negates signed area in Firefox', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 380, height: 770 } },
    'tensor-basis',
  );
  const summary = page.locator('#summary'),
    plot = page.locator('#viewport');
  await plot.press('[');
  await nextFrame(page);
  assert.equal(await page.locator('#vx').inputValue(), '1.5');
  assert.match(await summary.innerText(), /Reading 4/);
  await page.getByText('Skew grid', { exact: true }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /New α′ \(2, 3\).*Reading 4/);
  await plot.press('}');
  await page.locator('#form').waitFor();
  await page.getByRole('button', { name: 'Measure signed area' }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Same L 2.5/);
  await page.getByRole('button', { name: 'Swap u and v' }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /Same L −2.5/);
  await plot.press('b');
  await nextFrame(page);
  assert.equal(
    await page.getByRole('button', { name: 'Terms', exact: true }).getAttribute('aria-pressed'),
    'true',
  );
});
