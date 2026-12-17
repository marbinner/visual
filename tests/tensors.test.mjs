import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { grade } from '../families/tensors/web/drills.ts';
import { compute, config, contract, keys, problem } from '../families/tensors/web/model.ts';
import { parse, validCustom } from '../families/tensors/web/pattern.ts';
import { bindModel } from '../runtime/model.ts';
import { stateFrom } from '../runtime/schema.ts';
import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

async function model() {
  const { instance } = await WebAssembly.instantiate(
    readFileSync(new URL('../dist/families/tensors/model.wasm', import.meta.url)),
  );
  const wasm = bindModel(contract, instance.exports);
  return (params) => {
    const s = stateFrom(config, { defaults: {} }, new URLSearchParams(params));
    return compute(wasm, problem(s), s);
  };
}

test('all tensor presets match an independent recursive evaluation, including each highlighted factor', async () => {
  const draw = await model();
  // Bind free indices first in output order, then bind summation indices.
  // Rust instead walks every assignment in input order using tensor strides.
  function check(c) {
    const { p, inputs, result, at, cell } = c;
    const coords = {};
    let selected = 0,
      flat = 0;
    function each(labels, visit) {
      if (!labels) return visit();
      const k = labels[0];
      for (let i = 0; i < p.dimensions[k]; i++) {
        coords[k] = i;
        each(labels.slice(1), visit);
      }
    }
    each(p.output, () => {
      let total = 0;
      each(p.reduced, () => {
        let product = 1;
        p.inputs.forEach((axes, i) => {
          let pos = 0;
          for (const k of axes) pos = pos * p.dimensions[k] + coords[k];
          if (flat === cell) assert.equal(at(selected, i), pos, p.code);
          product *= inputs[i][pos];
        });
        if (flat === cell) selected++;
        total += product;
      });
      assert.equal(result[flat++], total, p.code);
    });
    assert.equal(selected, c.terms);
    assert.equal(flat, result.length);
  }
  for (const operation of keys) {
    for (const seed of [0, 1, 42, 0xffffffff]) {
      for (const values of ['positive', 'signed', 'binary']) check(draw({ operation, values, seed }));
    }
  }
  for (const custom of [
    'iij,jk->ki:324',
    'abc,abc->:234',
    'bijk,bkl->blij:23242',
    'abcd,cdef,efab->:444444',
    'ij,ij->ji:13',
    'ij->i:21',
    'ijkl->:1234',
  ]) {
    assert.ok(validCustom(custom), custom);
    check(draw({ operation: 'custom', custom, cell: 255, term: 4095 }));
  }
});

test('drills distinguish scalars from one-element vectors, shared labels and alpha renaming', async () => {
  const draw = await model();
  for (const bad of ['ij->ii', 'ab->c', 'abc,d,e,f->', '...i->i', 'abc,def,g->', 'a2,a2->a']) {
    assert.throws(() => parse(bad), bad);
  }
  for (const bad of ['i->i:0', 'i,j->ij:222', 'ii->:5', 'ij->:', '<i>->i:2', 'i->i:2:'])
    assert.ok(!validCustom(bad));
  const mat = draw({ operation: 'matmul' });
  for (const good of ['ik,kj->ij', 'ab, bc → ac', 'xy,yz->xz'])
    assert.equal(grade('notation', mat, good).kind, 'correct');
  for (const bad of ['ab,bc->ca', 'ab,cb->ac', 'ab,ab->ab', 'ab,b->a'])
    assert.equal(grade('notation', mat, bad).kind, 'retry');
  const batch = draw({ operation: 'batch' });
  assert.equal(grade('axes', batch, 'k').kind, 'correct');
  assert.match(grade('axes', batch, 'bk').text, /kept/);
  const dot = draw({ operation: 'dot' });
  for (const good of ['scalar', '()', '[]']) assert.equal(grade('shape', dot, good).kind, 'correct');
  assert.equal(grade('shape', dot, '1').kind, 'retry');
  const outer = draw({ operation: 'custom', custom: 'i,j->ji:13' });
  for (const good of ['3x1', '(3, 1)', '[3 1]', '3 × 1'])
    assert.equal(grade('shape', outer, good).kind, 'correct', good);
  assert.equal(grade('terms', outer, '1').kind, 'correct');
  assert.equal(grade('axes', outer, 'none').kind, 'correct');
  assert.equal(grade('axes', outer, ',').kind, 'invalid');
  const double = draw({ operation: 'double' });
  assert.equal(grade('axes', double, '{k, j}').kind, 'correct');
});

test('Firefox tensor practice supports keyboard traces, hints, retries, scoring and fresh exercises', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'tensors');
  const plot = page.locator('#viewport'),
    ans = page.locator('#tensor-answer'),
    response = page.locator('.tensor-feedback');
  const terms = page.locator('.tensor-terms');
  assert.match(await page.locator('.tensor-form label').innerText(), /Find Y\[1, 0, 0\]/);
  assert.doesNotMatch(await page.locator('#summary').innerText(), /= 11/);
  assert.match(await response.innerText(), /Step through k.*3 products/);
  const before = await canvasDigest(page);
  await plot.press('.');
  await nextFrame(page);
  assert.match(await terms.innerText(), /Term 2 \/ 3/);
  assert.notEqual(await canvasDigest(page), before);
  await plot.press('i');
  assert.equal(await ans.evaluate((el) => el === document.activeElement), true);
  await ans.fill('abc');
  await ans.press('Enter');
  assert.match(await response.innerText(), /integer/);
  assert.match(await page.locator('.tensor-stats').innerText(), /0 \/ 0/);
  await ans.fill('11');
  await ans.press('Enter');
  await nextFrame(page);
  assert.match(await page.locator('.tensor-solution').innerText(), /Correct.*11/);
  assert.match(await response.innerText(), /2 × 3 \+ 1 × 1 \+ 2 × 2/);
  assert.match(await terms.innerText(), /Running sum 7/);
  assert.equal(await response.locator('mark').innerText(), '1 × 1');
  assert.match(await page.locator('.tensor-stats').innerText(), /1 \/ 1 .*Streak 1/);
  await plot.press(']');
  await nextFrame(page);
  assert.match(await page.locator('.tensor-solution').innerText(), /Inspecting.*15/);
  await page.getByText('Next exercise →').click();
  assert.notEqual(await page.locator('#seed').innerText(), 'Seed 42');
  assert.equal(await ans.inputValue(), '');
  await page.getByText('Hint', { exact: true }).click();
  assert.match(await response.innerText(), /start at zero/);
  await ans.fill('9999');
  await ans.press('Enter');
  assert.match(await response.innerText(), /Try again/);
  await page.getByText('Show solution').click();
  await nextFrame(page);
  assert.match(await page.locator('.tensor-stats').innerText(), /1 \/ 2 .*Streak 0/);
  await scene(page, url, 'normal', 'The bell curve');
  assert.equal(await page.locator('.activity').count(), 0);
  assert.equal(await page.locator('#settings #parameters').isVisible(), true);
  await scene(page, url, 'tensors', 'Tensor practice');
  assert.match(await page.locator('.tensor-stats').innerText(), /1 \/ 2/);
});

test('custom einsum, first-attempt practice and shared input state stay separate', async (t) => {
  const { page, url } = await openSite(
    t,
    'Canvas',
    undefined,
    {},
    'tensors?operation=matmul&task=notation',
  );
  const answer = page.getByRole('textbox', { name: 'Your answer' });
  assert.doesNotMatch(await page.locator('.calculation').innerText(), /->/);
  await answer.fill('ab,bc->ac');
  await answer.press('Enter');
  await nextFrame(page);
  assert.match(await page.locator('.tensor-solution').innerText(), /Correct.*ik,kj->ij/);
  await page.locator('#task').selectOption('axes');
  assert.doesNotMatch(await page.locator('.identities').innerText(), /ik|kj/);
  const notes = page.locator('.math-sheet section p').first();
  await page.locator('#viewport').press('f');
  assert.match(await notes.innerText(), /every label that appears in the output/);
  await page.keyboard.press('Escape');
  await answer.fill('k');
  await answer.press('Enter');
  await nextFrame(page);
  assert.match(await page.locator('.tensor-solution').innerText(), /Sum over k/);
  await page.locator('#viewport').press('f');
  assert.match(await notes.innerText(), /Move k along that row/);
  await page.keyboard.press('Escape');
  await page.locator('#task').selectOption('explore');
  await page.getByText('Customize expression').click();
  const expr = page.getByRole('textbox', { name: 'Einsum expression' });
  assert.equal(await expr.evaluate((el) => el === document.activeElement), true);
  await expr.fill('ii->z');
  assert.match(await page.locator('.tensor-error').innerText(), /must occur/);
  assert.equal(await page.getByRole('button', { name: 'Apply' }).isDisabled(), true);
  await expr.fill('ii->');
  await page.getByLabel('Length of i').selectOption('3');
  await page.getByRole('button', { name: 'Apply' }).click();
  await nextFrame(page);
  assert.match(await page.locator('.tensor-solution').innerText(), /Y = 7/);
  assert.equal(await page.locator('#settings').isVisible(), false);
  assert.equal(await page.getByText('Edit expression').isVisible(), true);
  await page.getByRole('button', { name: 'Next term' }).click();
  await nextFrame(page);
  assert.match(await page.locator('.tensor-terms').innerText(), /A\[1, 1\]/);
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.locator('#share').click();
  await page.locator('#notice').waitFor();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(link.startsWith(url + '#/tensors?'));
  const params = new URLSearchParams(link.split('?')[1]);
  assert.equal(params.get('custom'), 'ii->:3');
  assert.equal(params.get('term'), '1');
  assert.equal(params.get('task'), 'explore');
  assert.ok(!params.has('answer') && !params.has('stats'));
  const before = await canvasDigest(page);
  await page.goto(link);
  await page.reload();
  await page.locator('#loading').waitFor({ state: 'hidden' });
  assert.equal(await canvasDigest(page), before);
});

test('the practice panel, grids and controls do not cover each other at phone widths', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 375, height: 812 } },
    'tensors?operation=rankfour',
  );
  for (const [width, height] of [
    [375, 812],
    [320, 660],
    [540, 730],
    [800, 1024],
  ]) {
    await page.setViewportSize({ width, height });
    for (const task of ['entry', 'shape', 'explore', 'gradient']) {
      await page.locator('#panel').click();
      assert.equal(await page.locator('#settings').isVisible(), true);
      assert.ok((await page.locator('#settings').boundingBox()).y < height - 60);
      await page.locator('#task').selectOption(task);
      await nextFrame(page);
      const layout = await page.evaluate(() => {
        const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
        return [
          document.documentElement.scrollWidth - innerWidth,
          rect('#viewport').height,
          rect('aside').top - rect('.plot-bar').bottom,
          rect('.activity').top - rect('#viewport').bottom,
        ];
      });
      assert.ok(
        layout[0] <= 0 && layout[1] >= 290 && layout[2] >= -1 && layout[3] >= -1,
        task + ' ' + width + ' ' + JSON.stringify(layout),
      );
      await page.getByText('Back to practice').click();
      assert.equal(await page.locator('#settings').isVisible(), false);
      if (task !== 'explore') {
        const box = await page.locator('#tensor-answer').boundingBox();
        assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 2);
      }
    }
  }
});

test('practice puts the question and answer on a stable centerline on laptops and desktops', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'tensors');
  const input = page.locator('#tensor-answer');
  assert.equal(await page.locator('header #parameters').isVisible(), true);
  assert.equal(await page.locator('#settings').isVisible(), false);
  for (const [width, height] of [
    [1120, 690],
    [1280, 720],
    [1366, 768],
    [1440, 900],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    for (const task of ['entry', 'axes', 'notation', 'fill', 'gradient']) {
      await page.locator('#task').selectOption(task);
      await nextFrame(page);
      const box = await input.boundingBox();
      const middle = (box.y + box.height / 2) / height;
      assert.ok(
        Math.abs(box.x + box.width / 2 - width / 2) < 2 && middle > 0.42 && middle < 0.66,
        task + ' ' + width + ' ' + JSON.stringify(box),
      );
      assert.equal(await page.locator('.tensor-feedback[data-kind=direction]').isVisible(), true);
      await page.getByText('Hint', { exact: true }).click();
      await nextFrame(page);
      assert.deepEqual(await input.boundingBox(), box, 'hints keep the answer in place');
    }
  }
});

test('fill the output traverses slices, keeps other answers hidden and remembers graded cells', async (t) => {
  const { page } = await openSite(t, 'Canvas', undefined, {}, 'tensors?task=fill');
  const plot = page.locator('#viewport'),
    input = page.locator('#tensor-answer');
  const counter = page.locator('.tensor-complete'),
    stats = page.locator('.tensor-stats');
  const check = async (value) => {
    await input.fill(String(value));
    await input.press('Enter');
    await nextFrame(page);
  };
  const advance = async () => {
    await page.getByText('Next cell →').click();
    await nextFrame(page);
    assert.equal(await input.evaluate((el) => el === document.activeElement), true);
  };
  assert.equal(await counter.innerText(), '0 / 8 filled');
  await check(16);
  assert.equal(await counter.innerText(), '1 / 8 filled');
  await advance();
  assert.match(await page.locator('.tensor-form label').innerText(), /Y\[0, 0, 1\]/);
  assert.doesNotMatch(await page.locator('#summary').textContent(), /= 26/);
  await check(123);
  await plot.press('[');
  await nextFrame(page);
  assert.match(await page.locator('.tensor-solution').innerText(), /Solved.*16/);
  await advance();
  await check(26);
  assert.match(await stats.innerText(), /1 \/ 2/);
  await advance();
  await page.getByText('Show solution').click();
  await nextFrame(page);
  assert.match(await counter.innerText(), /3 \/ 8 filled .*2 solved/);
  for (const value of [19, 11, 15, 19, 30]) {
    await advance();
    await check(value);
  }
  assert.match(await counter.innerText(), /8 \/ 8 filled .*7 solved/);
  assert.match(await stats.innerText(), /6 \/ 8/);
  await page.getByText('Next exercise →').click();
  assert.match(await counter.innerText(), /^0 \//);
});

test('a slow practice stylesheet holds back the first frame and leaves no rules on navigation', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'normal');
  const css = 'link[href*="/families/tensors/web/style.css"]';
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await page.route('**/families/tensors/web/style.css*', async (route) => {
    await held;
    await route.continue();
  });
  const requested = page.waitForRequest('**/families/tensors/web/style.css*');
  try {
    await page.goto(url + '#/tensors');
    await requested;
    // Font readiness can depend on the stylesheet being held by this test.
    // Wait for a paint opportunity independently of document.fonts.ready.
    await page.waitForFunction(
      () => !!document.querySelector('link[href*="/families/tensors/web/style.css"]'),
    );
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    assert.equal(await page.locator('#explorer').evaluate((el) => el.inert), true);
    assert.equal(await page.locator('#tensor-answer').count(), 0);
  } finally {
    release();
  }
  await page.locator('#tensor-answer').waitFor();
  assert.equal(await page.locator(css).count(), 1);
  assert.equal(await page.locator('.tensor-form label').innerText(), 'Find Y[1, 0, 0]');
  await scene(page, url, 'normal', 'The bell curve');
  assert.equal(await page.locator(css).count(), 0);
});

test('every contraction pullback pairs with the original forward map, including diagonal scatter and broadcast', async () => {
  const draw = await model();
  const cases = keys.filter((k) => k !== 'custom').map((operation) => ({ operation }));
  for (const custom of [
    'iij,jk->ki:324',
    'ij->i:33',
    'ii->:3',
    'ijij,k->:323',
    'i,ijk,k->j:323',
    'abcd,cdef,efab->:444444',
    'ijkm,ab->ab:432211',
    'abcd,ef->fcab:444444',
  ])
    cases.push({ operation: 'custom', custom });
  for (const item of cases)
    for (const values of ['binary', 'signed', 'positive']) {
      const opt = { ...item, values, seed: 77 };
      const forward = draw(opt);
      const args = forward.inputs.map((t) => Array.from(t)),
        y = Array.from(forward.result);
      const { p } = forward;
      const inner = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
      for (const incoming of ['ones', 'first', 'values']) {
        let upstream;
        for (let wrt = 0; wrt < args.length; wrt++) {
          const c = draw({ ...opt, task: 'gradient', wrt, incoming });
          assert.equal(c.wrt, wrt);
          assert.equal(c.destination, '∇' + 'ABC'[wrt]);
          assert.equal(c.p.output, p.inputs[wrt]);
          const g = Array.from(c.inputs[wrt]);
          if (upstream) assert.deepEqual(g, upstream);
          upstream = g;
          if (incoming !== 'values')
            assert.deepEqual(
              g,
              y.map((_, i) => Number(incoming === 'ones' || i === 0)),
            );
          for (let k = 0; k < args.length; k++)
            if (k !== wrt) assert.deepEqual(Array.from(c.inputs[k]), args[k]);
          // Linearity in any single slot gives <G,Y> = <grad_x L,x>.
          assert.equal(inner(args[wrt], c.result), inner(g, y));
          const expected = Array(args[wrt].length).fill(0);
          const contributions = expected.map(() => []);
          const index = {};
          const offset = (axes) => [...axes].reduce((n, key) => n * p.dimensions[key] + index[key], 0);
          const walk = (depth) => {
            if (depth < p.labels.length) {
              const k = p.labels[depth];
              for (index[k] = 0; index[k] < p.dimensions[k]; index[k]++) walk(depth + 1);
              return;
            }
            const addresses = p.inputs.map(offset);
            const target = addresses[wrt];
            addresses[wrt] = offset(p.output);
            const add = addresses.reduce((v, i, k) => v * (k === wrt ? g : args[k])[i], 1);
            expected[target] += add;
            contributions[target].push(addresses);
          };
          walk(0);
          assert.deepEqual(Array.from(c.result), expected, p.code + ' wrt ' + wrt);
          for (const cell of new Set([0, 1 % c.count, c.cell, c.count - 1])) {
            const q = draw({ ...opt, task: 'gradient', cell, wrt, incoming, term: 4095 });
            assert.equal(q.terms, contributions[cell].length);
            assert.equal(q.term, q.terms ? 4095 % q.terms : 0);
            contributions[cell].forEach((addrs, t) =>
              addrs.forEach((address, k) => assert.equal(q.at(t, k), address)),
            );
            assert.equal(grade('entry', q, String(expected[cell])).kind, 'correct');
          }
        }
      }
    }
});

test('gradient practice keeps input, hint, grade and matching lesson together', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    {},
    'tensors?operation=matmul&task=gradient&wrt=1',
  );
  const summary = page.locator('#summary'),
    answer = page.locator('#tensor-answer'),
    plot = page.locator('#viewport');
  const g = page.getByRole('combobox', { name: 'Gradient to find' });
  assert.match(await summary.innerText(), /Selected ∇B\[1, 1\]$/);
  assert.equal(await g.inputValue(), '1');
  assert.equal(await page.locator('.calculation').innerText(), '∇B[kj] = Σ(i) A[ik] G[ij]');
  assert.equal(
    await page.getByText('Learn ↗', { exact: true }).getAttribute('href'),
    '#/tensor-linear?direction=right',
  );
  await plot.press('.');
  await nextFrame(page);
  assert.match(await page.locator('.tensor-terms code').innerText(), /A\[1, 1\] × G\[1, 1\]/);
  await answer.fill('29');
  await answer.press('Enter');
  await page.locator('.tensor-solution').waitFor();
  assert.match(await summary.innerText(), /∇B\[1, 1\] = 29/);
  await plot.press('b');
  await nextFrame(page);
  assert.equal(await page.locator('#task').inputValue(), 'entry');
  await plot.press('b');
  await nextFrame(page);
  assert.equal(await g.inputValue(), '0');
  await g.selectOption('1');
  await page.getByRole('combobox', { name: 'Incoming gradient G' }).selectOption('ones');
  await nextFrame(page);
  assert.equal(await answer.inputValue(), '');
  await page.getByRole('button', { name: 'Show solution' }).click();
  await nextFrame(page);
  assert.match(await summary.innerText(), /∇B\[1, 1\] = 10/);
});

test('off-diagonal gradient practice never invents a use and custom editing starts with the original einsum', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 365, height: 750 } },
    'tensors?operation=trace&task=gradient&cell=1',
  );
  const plot = page.locator('#viewport'),
    answer = page.locator('#tensor-answer');
  await plot.press('.');
  await nextFrame(page);
  assert.match(await page.locator('.tensor-terms').innerText(), /Off diagonal/);
  assert.equal(await page.getByRole('button', { name: 'Next term' }).isDisabled(), true);
  await answer.fill('1');
  await answer.press('Enter');
  assert.match(await page.locator('#tensor-feedback').innerText(), /No term reads/);
  await answer.fill('0');
  await answer.press('Enter');
  await page.locator('.tensor-solution').waitFor();
  assert.match(await page.locator('#tensor-feedback').innerText(), /No uses/);
  await page.getByRole('button', { name: 'Customize expression' }).click();
  const text = page.getByRole('textbox', { name: 'Einsum expression' });
  assert.equal(await text.inputValue(), 'ii->');
  await text.fill('i,ij,j->');
  await page.getByRole('button', { name: 'Apply' }).click();
  await page.getByRole('combobox', { name: 'Gradient to find' }).selectOption('2');
  await nextFrame(page);
  assert.match(await page.locator('#summary').innerText(), /Selected ∇C/);
  await page.getByRole('button', { name: 'Edit expression' }).click();
  assert.equal(await text.inputValue(), 'i,ij,j->');
});
