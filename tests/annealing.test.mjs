import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { config, contract, simulator, proposals, last } from '../families/annealing/web/graph/model.ts';
import { nodes, world } from '../families/annealing/web/graph/world.ts';
import { schedules, rules } from '../families/annealing/web/rules.ts';
import { bindModel, doubles } from '../runtime/model.ts';
import { stateFrom } from '../runtime/schema.ts';
import { canvasDigest, nextFrame, openSite } from './browser.mjs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url));
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-11, a + ' differs from ' + b);
async function model() {
  const { instance } = await WebAssembly.instantiate(read('dist/families/annealing/model.wasm'));
  return bindModel(contract, instance.exports);
}

test('graph probabilities match independent enumeration under all rules, clocks and proposals', async () => {
  const wasm = await model(),
    simulate = simulator(wasm);
  assert.throws(() => doubles(wasm, 4, 10), RangeError);
  assert.throws(() => doubles(wasm, 8, NaN), RangeError);
  const g = world('bridge', '');
  assert.deepEqual(g.adjacent, [
    [1, 3],
    [0, 2],
    [1, 3, 4],
    [0, 2],
    [2, 5, 7],
    [4, 6],
    [5, 7],
    [4, 6],
  ]);
  const initial = 3,
    half = 8;
  for (const schedule of schedules)
    for (const proposal of proposals)
      for (const rule of rules) {
        const state = stateFrom(config, {
          defaults: { start: 0, temperature: initial, half, schedule, proposal, rule },
        });
        const tr = simulate(state);
        let pi = [1, 0, 0, 0, 0, 0, 0, 0],
          killed = pi.slice();
        for (let t = 0; t <= 48; t++) {
          const k = tr.frame(t),
            x = t / half;
          const temp =
            initial *
            {
              fixed: 1,
              geometric: 2 ** -x,
              linear: Math.max(0, 1 - x / 2),
              log: 1 / (1 + Math.log2(1 + x)),
              inverse: 1 / (1 + x),
              reheat: 2 ** -(x % 5),
            }[schedule];
          close(k.temperature, temp);
          const update = pi.map(() => 0),
            survive = pi.map(() => 0);
          for (const i of nodes) {
            close(k.mass(i), pi[i]);
            const d = g.adjacent[i].length,
              forward = proposal === 'symmetric' ? 1 / 3 : 1 / d;
            let stay = 1;
            for (const j of g.adjacent[i]) {
              const delta = g.energy[j] - g.energy[i];
              const ratio =
                (proposal === 'hastings' ? d / g.adjacent[j].length : 1) *
                Math.exp(delta === 0 ? 0 : -delta / temp);
              const chance = {
                metropolis: Math.min(1, ratio),
                lazy: Math.min(1, ratio) / 2,
                barker: 1 / (1 + 1 / ratio),
                greedy: Number(delta <= 0),
                threshold: Number(delta <= temp),
              }[rule];
              const p = forward * chance;
              close(k.q(i, j), forward);
              close(k.alpha(i, j), chance);
              close(k.p(i, j), p);
              stay -= p;
              update[j] += pi[i] * p;
              if (j < 4) survive[j] += killed[i] * p;
            }
            close(k.p(i, i), stay);
            update[i] += pi[i] * stay;
            survive[i] += killed[i] * stay;
          }
          const sum = (a) => a.reduce((v, x) => x + v, 0);
          close(sum(pi), 1);
          close(tr.at(t, 'mass'), sum(pi.slice(4)));
          close(tr.at(t, 'hit'), 1 - sum(killed));
          close(tr.at(t, 'mass') + tr.at(t, 'inflow') - tr.at(t, 'outflow'), sum(update.slice(4)));
          assert.equal(k.next, tr.frame(t + 1).current);
          assert.equal(k.moved, k.u < k.chance);
          pi = update;
          killed = survive;
        }
      }
});

test('changing the region or seed never changes the law of the walk', async () => {
  const simulate = simulator(await model());
  const settings = (defaults) => stateFrom(config, { defaults });
  const a = simulate(settings({ region: 15 })),
    b = simulate(settings({ region: 240 })),
    c = simulate(settings({ seed: 91 }));
  let changes = 0;
  for (let t = 0; t <= last; t++) {
    assert.equal(a.at(t, 'current'), b.at(t, 'current'));
    close(a.at(t, 'mass') + b.at(t, 'mass'), 1);
    close(b.at(t, 'mass'), c.at(t, 'mass'));
    close(b.at(t, 'hit'), c.at(t, 'hit'));
    if (b.at(t, 'current') !== c.at(t, 'current')) changes++;
  }
  assert.ok(changes > 0);
});

test('Firefox follows a proposal, rewinds and carries the walk into the matrix and region views', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'annealing');
  const value = page.locator('.calculation'),
    bar = page.locator('.sa-bar');
  const pick = bar.locator(':scope > select');
  const viewport = page.locator('#viewport');
  assert.match(await value.innerText(), /C → E.*12.26%/);
  const before = await canvasDigest(page);
  await bar.getByRole('button', { name: /Step forward/ }).click();
  await nextFrame(page);
  assert.match(await page.locator('#summary').textContent(), /From E/);
  assert.notEqual(before, await canvasDigest(page));
  await viewport.press(',');
  assert.equal(before, await canvasDigest(page));
  await viewport.press('e');
  assert.match(await value.innerText(), /0.61%/);
  await viewport.press('.');
  await nextFrame(page);
  assert.match(await page.locator('#summary').textContent(), /From C/);
  await page.locator('#schedule').selectOption('geometric');
  await page.locator('#scrub').fill('71');
  await pick.selectOption('annealing-matrix');
  await page.getByText('The transition matrix', { exact: true }).waitFor();
  await nextFrame(page);
  assert.equal(await page.locator('#scrub').inputValue(), '71');
  assert.equal(await page.locator('#temperature').inputValue(), '0.5');
  await pick.selectOption('annealing-region');
  await page.getByText('Probability in a region', { exact: true }).waitFor();
  await nextFrame(page);
  assert.equal(await page.locator('#schedule').inputValue(), 'geometric');
  const a = page.getByRole('button', { name: 'Include A in region' });
  await a.click();
  await nextFrame(page);
  assert.match(await page.locator('#readout h2').first().innerText(), /AEFGH/);
  await page.goBack();
  await page.getByText('The transition matrix', { exact: true }).waitFor();
  await nextFrame(page);
  assert.equal(await page.locator('#scrub').inputValue(), '71');
});

test('an edited, disconnected graph can be shared and reset with its energies and region intact', async (t) => {
  const { page } = await openSite(t, 'Canvas', undefined, {}, 'annealing-region');
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText(text) {
          window.saved = text;
        },
      },
    }),
  );
  await page.getByText('Edit graph', { exact: true }).click();
  await page.getByLabel('Energy of A').fill('9');
  await page.getByText('Clear edges', { exact: true }).click();
  await page.getByText('Apply graph', { exact: true }).click();
  await nextFrame(page);
  assert.match(await page.locator('#summary').innerText(), /A 9/);
  await page.locator('#viewport').press('G');
  await nextFrame(page);
  assert.match(await page.locator('.calculation').innerText(), /0%.*0%/);
  await page.locator('#share').click();
  const href = await page.evaluate(() => window.saved);
  assert.match(href, /network=custom/);
  await page.goto(href);
  await page.reload();
  await page.locator('#explorer:not([inert])').waitFor();
  assert.equal(await page.locator('#scrub').inputValue(), '512');
  assert.match(await page.locator('#summary').innerText(), /A 9/);
  await page.locator('#reset').click();
  assert.equal(await page.locator('#network').inputValue(), 'bridge');
  assert.match(await page.locator('#summary').innerText(), /A 2/);
});
