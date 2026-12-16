import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { courses } from '../tools/courses.mjs';
import { openSite, canvasDigest, nextFrame, scene } from './browser.mjs';

const read = (file) => JSON.parse(readFileSync(new URL('../' + file, import.meta.url)));
const bell = read('scenes/normal/lesson.json');

test('lesson content and links are validated at build time', () => {
  const entry = { id: 'a', scene: { title: 'First' }, lesson: bell };
  const next = { id: 'b', scene: { title: 'Second' }, lesson: { ...bell, number: 2, review: ['a'] } };
  const { outlines, links } = courses([next, entry]);
  assert.deepEqual(
    outlines[0].rows.map((r) => r.id),
    ['a', 'b'],
  );
  assert.equal(links.get('a').next, 'b');
  assert.equal(links.get('b').previous, 'a');
  assert.deepEqual(links.get('b').review, [{ id: 'a', title: 'First' }]);
  for (const review of [['missing'], ['b'], ['a', 'a'], 'a']) {
    assert.throws(
      () => courses([entry, { ...next, lesson: { ...next.lesson, review } }]),
      /invalid review link/,
    );
  }
  assert.throws(() => courses([entry, { ...next, lesson: bell }]), /Duplicate lesson/);
  for (const bad of [
    { answer: -1 },
    { answer: 4 },
    { choices: ['a', 'a'] },
    { steps: ['one'] },
    { course: '../bad' },
    { formula: '' },
    { hint: '' },
    { explore: undefined },
    { explore: { ...bell.explore, action: '' } },
    { explore: { ...bell.explore, notice: '' } },
    { explore: { ...bell.explore, set: {} } },
  ]) {
    assert.throws(() => courses([{ ...entry, lesson: { ...bell, ...bad } }]), /invalid lesson/);
  }
});

test('lesson changes reuse Wasm, keep navigation lazy and save solved predictions locally', async (t) => {
  const { page } = await openSite(t, 'Canvas', undefined, {}, 'normal');
  const extra = [];
  page.on('request', (r) => extra.push(new URL(r.url()).pathname));
  const view = page.locator('#viewport');
  assert.match(await page.locator('#summary').textContent(), /68.27%/);
  const shot = await canvasDigest(page);
  const { x, y, width, height } = await view.boundingBox();
  await page.mouse.move(x + width * 0.5 + 15, y + height * 0.14);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.64, y + height * 0.14, { steps: 5 });
  await page.mouse.up();
  assert.ok(+(await page.locator('#mu').inputValue()) > 1);
  assert.notEqual(await canvasDigest(page), shot);
  await view.press('m');
  const guide = page.locator('.lesson-body');
  assert.match(await guide.innerText(), /inflection/);
  await view.press('m');
  const original = await page.locator('#seed').textContent();
  await guide.getByText('Run again').click();
  assert.notEqual(await page.locator('#seed').textContent(), original);
  await view.press('m');
  await guide.getByText('Next step').click();
  assert.match(await guide.innerText(), /2 \/ 3/);
  await view.press('m');
  await guide.getByText('Hint', { exact: true }).click();
  assert.equal(await guide.getByRole('status').innerText(), bell.hint);
  assert.equal(await guide.getByRole('link').count(), 0);
  await guide.getByText('It doubles', { exact: true }).click();
  assert.equal(await guide.getByRole('status').innerText(), 'Try again. ' + bell.hint);
  assert.equal(await page.evaluate(() => localStorage.getItem('visual.solved.normal')), null);
  await guide.getByText('It halves', { exact: true }).click();
  assert.match(await guide.innerText(), /Correct/);
  assert.equal(await guide.getByRole('link').getAttribute('href'), '#/interval');
  await view.press('}');
  await page.locator('#left').waitFor();
  assert.ok(!extra.some((path) => path.endsWith('.wasm') || path.includes('/catalog/')));
  await page.goBack();
  await page.locator('#mu').waitFor();
  await page.locator('.lesson-index.passed').waitFor();
  assert.match(page.url(), /mode=challenge/);
  assert.ok(+(await page.locator('#mu').inputValue()) > 1);
  await page.locator('.lesson-index').click();
  await page.locator('#curriculum section').first().waitFor();
  assert.match(await page.locator('.course-intro').innerText(), /^1 of/);
  assert.equal(await page.locator('.course-intro a').getAttribute('href'), '#/interval');
  assert.ok(extra.some((path) => path.includes('course-gaussian.json')));
  await page.keyboard.press('j');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('href')), '#/normal');
  await page.keyboard.press('j');
  await page.keyboard.press('Enter');
  await page.locator('#right').waitFor();
  assert.match(await page.locator('#summary').textContent(), /68.27%/);
});

test('Firefox handles small screens, quantiles, crossing endpoints and the 9σ tail', async (t) => {
  const { page, url } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 320, height: 568 } },
    'quantile?mode=theory&prob=97.5',
  );
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Cutoff x 1.96/);
  await page.locator('.lesson-bar select').selectOption({ label: 'Derive' });
  await page.getByText('Next step').click();
  await scene(page, url, 'interval?left=1&right=-1', 'Density and probability');
  assert.match(await summary.textContent(), /68.27%/);
  await scene(page, url, 'tails?cutoff=9&mode=simulate', 'Rare events and tails');
  assert.match(await summary.textContent(), /1.13e-19/);
  await nextFrame(page);
  const ok = await page.evaluate(() => {
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    return (
      document.documentElement.scrollWidth === innerWidth &&
      rect('#seed').left > rect('#readout').right - 1 &&
      rect('#viewport').height >= 240
    );
  });
  assert.ok(ok);
});

test('every published lesson draws on narrow screens and exposes both live explanations', async (t) => {
  const { rows } = read('dist/catalog/course-gaussian.json');
  const { page, url } = await openSite(
    t,
    'Canvas',
    undefined,
    { viewport: { width: 340, height: 780 } },
    rows[0].id,
  );
  for (const [index, row] of rows.entries()) {
    const { id, title } = row;
    const { lesson, math } = read('dist/scenes/' + id + '/scene.json');
    assert.ok(math.length >= 2, id + ' needs visible key formulas');
    assert.ok(
      math.every((entry) => entry[3]?.trim()),
      id + ' needs an explanation for each formula',
    );
    assert.equal(lesson.previous, rows[index - 1]?.id, id);
    assert.equal(lesson.next, rows[index + 1]?.id, id);
    await scene(page, url, id + '?mode=theory', title);
    const result = await page.evaluate(() => {
      const el = (id) => document.getElementById(id);
      document.querySelector('.lesson-body button[aria-haspopup=dialog]').click();
      const sheet = document.querySelector('.math-sheet');
      const notes = Array.from(sheet.querySelectorAll('section p'), (n) => n.textContent);
      const fits =
        sheet.open &&
        sheet.scrollWidth <= sheet.clientWidth + 1 &&
        [...sheet.querySelectorAll('.expression')].every((e) => e.scrollWidth <= e.clientWidth + 1);
      sheet.close();
      const live = () => el('study').querySelector('.lesson-body output')?.textContent;
      const theory = el('study').querySelector('.calculation')?.textContent;
      const example = el('study').querySelector('.lesson-example');
      const run = example.querySelector('button');
      el('study').querySelector('.lesson-tabs button').click();
      const instruction = example.querySelector('p[aria-hidden=false]').innerText;
      const label = run.innerText;
      const start = example.offsetHeight;
      run.click();
      const observed = example.querySelector('p[aria-hidden=false]').innerText;
      const pressed = run.getAttribute('aria-pressed');
      const delta = example.offsetHeight - start;
      run.click();
      const restored = el('study').querySelector('.calculation')?.textContent;
      el('study').querySelectorAll('.lesson-tabs button')[2].click();
      return {
        theory,
        notes,
        fits,
        instruction,
        label,
        observed,
        pressed,
        restored,
        delta,
        // Firefox rejects scripts and fractions with extra MathML children,
        // even when the visual HTML produced by the typesetter looks correct.
        invalid: Array.from(
          document.querySelectorAll(
            '.identities math :is(msub,msup,mfrac,mroot,munder,mover,msubsup,munderover)',
          ),
        )
          .filter(
            (el) => el.childElementCount !== (['msubsup', 'munderover'].includes(el.localName) ? 3 : 2),
          )
          .map((el) => el.outerHTML),
        math: Array.from(document.querySelectorAll('.identities button:not([hidden]) .katex')).filter(
          (n) => n.clientHeight || n.getBoundingClientRect().height > 0,
        ).length,
        simulate: live(),
        summary: el('summary').textContent,
        width: document.documentElement.scrollWidth,
        settings: el('settings').scrollWidth,
        height: el('viewport').clientHeight,
        room: el('settings').getBoundingClientRect().top - el('viewport').getBoundingClientRect().bottom,
      };
    });
    assert.equal(result.instruction, lesson.explore.action, id);
    assert.equal(result.observed, lesson.explore.notice, id);
    assert.equal(result.pressed, 'true', id);
    assert.equal(result.label, lesson.explore.label, id);
    assert.equal(result.restored, result.theory, id + ' must restore the original calculation');
    assert.equal(result.delta, 0, id + ' should keep a stable comparison');
    assert.deepEqual(result.invalid, [], id + ' has malformed MathML');
    assert.ok(result.math >= 2, id + ' has missing formulas');
    assert.equal(result.notes.length, result.math, id);
    assert.ok(
      result.notes.every((note) => math.some((entry) => entry[3] === note)),
      id,
    );
    assert.ok(result.fits, id + ' has overflowing equation notes');
    assert.ok(result.theory && result.simulate, id + ' needs live values');
    assert.doesNotMatch(result.theory + result.simulate + result.summary, /NaN|undefined|Infinity/, id);
    assert.ok(
      result.width <= 340 && result.settings <= 340 && result.height >= 225 && result.room >= 0,
      id + ' ' + JSON.stringify(result),
    );
  }
});

test('the polar integral, animated bins, CLT comparison and entropy recompute from controls', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'normalization?radius=5');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Volume 6.2832/);
  const before = await canvasDigest(page);
  await page.locator('#viewport').press('v');
  assert.notEqual(await canvasDigest(page), before);
  await scene(page, url, 'galton?rows=20&bias=0.25', 'Galton board');
  assert.match(await summary.textContent(), /Mean 5,.*Variance 3.75/);
  const landed = await canvasDigest(page);
  await page.locator('#viewport').press('g');
  assert.notEqual(await canvasDigest(page), landed);
  await page.locator('#viewport').press('G');
  await nextFrame(page);
  assert.equal(await page.locator('#scrub').inputValue(), '100');
  await page.waitForTimeout(260); // allow adaptive curve sampling to refine
  assert.equal(await canvasDigest(page), landed);
  await scene(page, url, 'central-limit?terms=32&law=0', 'Central limit theorem');
  assert.match(await summary.textContent(), /Terms 32/);
  await scene(page, url, 'clt-limits?terms=32', 'When averaging fails');
  assert.equal(await page.locator('#corr').isDisabled(), true);
  await page.locator('#law').selectOption('4');
  assert.equal(await page.locator('#corr').isDisabled(), false);
  assert.match(await summary.textContent(), /True IQR 0.969/);
  await scene(page, url, 'max-entropy?fraction=0', 'Maximum entropy');
  assert.match(await summary.textContent(), /Gap 0,/);
});

test('Gaussian algebra preserves singular limits and the distinction between products', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'affine?scale=0&shift=3');
  const summary = page.locator('#summary');
  assert.match(await summary.textContent(), /Mean 3, Variance 0/);
  await scene(page, url, 'sums?rho=1&factor=-1', 'Sums and differences');
  assert.match(await summary.textContent(), /Variance 0, SD 0, Sample SD 0/);
  await scene(page, url, 'convolution?total=0', 'Convolution');
  assert.match(await summary.textContent(), /Density 0.3192/);
  await scene(page, url, 'products', 'Two kinds of product');
  assert.match(await summary.textContent(), /Fused SD 0.707.*SD\(XY\) 1/);
  await scene(page, url, 'mixtures?a=0&b=0&sx=1&sy=1&weight=0.3&value=3', 'Gaussian mixtures');
  assert.match(await summary.textContent(), /From X 30%/);
});

test('guided examples compare with a custom starting point and preserve independent edits', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'normal?mu=1.2&sigma=0.5&seed=123');
  const example = page.locator('.lesson-example');
  const plot = page.locator('#viewport');
  const sigma = page.locator('#sigma');
  const notice = example.locator('p[aria-hidden=false]');
  assert.equal(await notice.innerText(), bell.explore.action);
  const initial = await canvasDigest(page);
  const frame = await plot.boundingBox();
  await example.getByRole('button', { name: bell.explore.label }).click();
  assert.equal(await sigma.inputValue(), '2');
  assert.equal(await notice.innerText(), bell.explore.notice);
  assert.notEqual(await canvasDigest(page), initial);
  assert.deepEqual(await plot.boundingBox(), frame);
  await plot.press('e');
  assert.equal(await sigma.inputValue(), '0.5');
  assert.equal(await canvasDigest(page), initial);
  await plot.press('e');
  await page.locator('#mu').press('ArrowRight');
  await example.getByRole('button', { name: 'Restore' }).click();
  assert.equal(await page.locator('#mu').inputValue(), '1.25');
  assert.equal(await sigma.inputValue(), '0.5');
  assert.equal((await page.locator('#seed').innerText()).trim(), 'Seed 123');
  await scene(page, url, 'brownian-bridge?step=7', 'Brownian bridge');
  await plot.press('Space');
  await example.locator('button').click();
  assert.equal(await page.locator('#play').getAttribute('aria-label'), 'Play');
  assert.equal(await page.locator('#scrub').inputValue(), '256');
  await scene(page, url, 'normal?sigma=2', 'The bell curve');
  await example.getByRole('button', { name: 'See default' }).click();
  assert.equal(await sigma.inputValue(), '1');
});

test('the course can be browsed by question and chapter with an unobstructed first view', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 320, height: 568 } },
    'normal',
  );
  await page.locator('.lesson-index').click();
  const first = page.locator('#curriculum section a').first();
  await first.waitFor();
  assert.match(await first.innerText(), /The bell curve/);
  await page.getByRole('button', { name: 'Questions', exact: true }).click();
  assert.ok((await first.innerText()).includes(bell.explore.goal));
  assert.equal(await first.getAttribute('href'), '#/normal');
  await page.getByLabel('Jump to chapter').selectOption({ label: 'Several dimensions' });
  assert.equal(await page.evaluate(() => document.activeElement.hash), '#/gaussian');
  assert.ok(
    await page.evaluate(() => scrollY > 0 && document.documentElement.scrollWidth <= innerWidth),
  );
  await page.keyboard.press('Enter');
  await page.locator('#rho').waitFor();
  await nextFrame(page);
  assert.equal(await page.evaluate(() => scrollY), 0);
  assert.equal(await page.locator('.lesson-example').isVisible(), true);
  const guide = page.locator('.lesson-body');
  await page.getByLabel('Lesson mode').selectOption({ label: 'Derive' });
  await guide.getByText('Next step').click();
  await guide.getByText('Next step').click();
  await guide.getByText('Try the challenge →').click();
  await guide.getByText('It falls to a quarter').click();
  await guide.getByText('Next lesson →').click();
  await page.locator('#varx').waitFor();
  assert.equal(await page.locator('.lesson-example').isVisible(), true);
});

test('review links restore the current experiment and search accepts a question or topic', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 375, height: 812 } },
    'gaussian-process?mode=theory&seed=87',
  );
  await page.locator('#noise').fill('0.35');
  await nextFrame(page);
  const links = page.locator('.lesson-resources');
  await links.getByRole('link', { name: 'Conditioning on a coordinate' }).click();
  await page.locator('#given').waitFor();
  assert.equal(await page.locator('.lesson-example').isVisible(), true);
  await page.goBack();
  await links.waitFor();
  await nextFrame(page);
  assert.equal(await page.locator('#noise').inputValue(), '0.35');
  assert.equal(await page.locator('#seed').innerText(), 'Seed 87');
  assert.equal(await page.getByLabel('Lesson mode').inputValue(), '1');
  await page.locator('#browse').click();
  await page.locator('#course-links a').first().waitFor();
  const search = page.locator('#search');
  const gap = await page.evaluate(
    () =>
      document.querySelector('#course-links').getBoundingClientRect().top -
      document.querySelector('.search').getBoundingClientRect().bottom,
  );
  assert.ok(gap > 0);
  for (const [query, id] of [
    ['Matern', 'kernels'],
    ["Why use Student's t?", 'sampling-laws'],
    ['wider bell', 'normal'],
  ]) {
    await search.fill(query);
    const match = page.locator('#entries.compact a[href="#/' + id + '"]');
    await match.waitFor();
    assert.equal(
      await match.locator('p').innerText(),
      read('scenes/' + id + '/lesson.json').explore.goal,
    );
  }
  await search.press('Enter');
  await page.locator('#mu').waitFor();
  assert.equal(await page.locator('.lesson-example h2').innerText(), bell.explore.goal);
});
