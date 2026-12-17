import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { solver, contract, last } from '../families/annealing/web/search/model.ts';
import { bindModel } from '../runtime/model.ts';
import { stateFrom } from '../runtime/schema.ts';
import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url));
async function problem(kind) {
  const { instance } = await WebAssembly.instantiate(read('dist/families/annealing/model.wasm'));
  const { config } = await import('../families/annealing/web/views/' + kind + '/index.ts');
  const manifest = JSON.parse(read('scenes/annealing-' + kind + '/scene.json'));
  const sim = solver(bindModel(contract, instance.exports), kind);
  return (defaults = {}) => sim(stateFrom(config, { defaults: { ...manifest.defaults, ...defaults } }));
}

function energy(r, s) {
  if (r.kind === 'tsp')
    return s.reduce((sum, city, i) => {
      const [x, y] = r.point(city),
        [a, b] = r.point(s[(i + 1) % s.length]);
      return sum + Math.round(Math.hypot(x - a, y - b));
    }, 0);
  if (r.kind === 'queens')
    return s.reduce(
      (z, col, i) => z + s.slice(0, i).filter((other, j) => Math.abs(other - col) === i - j).length,
      0,
    );
  if (r.kind === 'partition')
    return Math.abs(s.reduce((z, v, i) => z + (v === 1 ? -1 : 1) * r.point(i)[0], 0));
  return r.edges.reduce((z, [i, j, w]) => z + (s[i] === s[j] ? w : 0), 0);
}

const sizes = { tsp: 32, queens: 32 };
test('browser states, proposed edits and greedy costs agree with independent scorers', async () => {
  for (const [kind, n] of Object.entries(sizes)) {
    const run = await problem(kind);
    for (const edit of ['local', 'mixed']) {
      for (const count of [undefined, n]) {
        const tr = run({ ...(count ? { count } : {}), edit });
        for (let t = 0; t < last; t += 13) {
          const k = tr.frame(t);
          if (['tsp', 'queens'].includes(kind))
            assert.deepEqual(
              [...k.current].sort((a, b) => a - b),
              tr.indices,
            );
          assert.equal(energy(tr, k.current), k.cost, kind);
          assert.equal(energy(tr, k.proposed), k.cost + k.delta, kind);
          assert.equal(energy(tr, tr.frame(t, 'greedy').show), k.greedy);
          assert.equal(energy(tr, tr.frame(t, 'record').show), k.best);
          assert.deepEqual(tr.state(t + 1), k.accepted ? k.proposed : k.current);
          assert.equal(k.accepted, k.u < k.chance);
          assert.ok(k.best <= k.cost && k.best >= tr.reference);
        }
      }
    }
    const orig = run();
    assert.equal(orig, run({ step: 333, board: 'record', span: 128 }));
    const other = run({ seed: 7665 });
    assert.deepEqual(orig.state(0), other.state(0));
    assert.deepEqual(orig.edges, other.edges);
    assert.equal(orig.reference, other.reference);
    assert.ok(orig.climb.length > 0);
    const down = run({ temperature: 0 });
    assert.equal(down.climb.length, 0);
    for (let t = 0; t <= last; t += 17) {
      assert.equal(down.at(t, 'cost'), orig.at(t, 'greedy'));
      assert.deepEqual(down.state(t), orig.state(t, true));
    }
  }
});
test('exact optima, upper and lower bounds, and an escaped solution', async () => {
  const tour = await problem('tsp');
  const small = tour(),
    large = tour({ count: 24, instance: 1 });
  assert.equal(small.exact, true);
  assert.equal(small.reference, 365);
  assert.equal(small.frame(last).best, 365);
  assert.equal(small.frame(last).greedy, 374);
  assert.equal(large.exact, false);
  assert.equal(large.reference, 436);
  assert.equal(large.frame(last).best, 501);
  const q = (await problem('queens'))();
  assert.equal(q.frame(617).cost, 0);
  assert.ok(q.frame(644).cost > 0);
  assert.equal(q.frame(644).best, 0);
});

test('Firefox steps through a climb, toggles a proposal, and compares records and greedy', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'annealing-tsp');
  const plot = page.locator('#viewport');
  const step = page.locator('#scrub');
  const summary = page.locator('#summary');
  const pick = page.getByLabel('Show solution');
  const before = await canvasDigest(page);
  assert.equal(await step.inputValue(), '19');
  await plot.press('a');
  await nextFrame(page);
  assert.equal(await pick.inputValue(), 'proposed');
  assert.match(await summary.innerText(), /Proposal Length 546/);
  assert.notEqual(before, await canvasDigest(page));
  await plot.press('a');
  assert.equal(await canvasDigest(page), before);
  await plot.press('.');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Current Length 546/);
  await plot.press('u');
  await nextFrame(page);
  assert.ok(+(await step.inputValue()) > 20);
  assert.match(await page.locator('.calculation').innerText(), /ΔE = \+.*accept/);
  await plot.press('b');
  await nextFrame(page);
  assert.equal(await step.inputValue(), '378');
  assert.match(await summary.innerText(), /Current Length 365/);
  await plot.press('c');
  await nextFrame(page);
  assert.equal(await pick.inputValue(), 'greedy');
  await page.locator('#count').selectOption('24');
  await nextFrame(page);
  assert.match(await summary.innerText(), /Lower bound/);
  await scene(page, url, 'annealing-queens', 'N-queens');
  await plot.press('e');
  await nextFrame(page);
  assert.equal(await step.inputValue(), '617');
  assert.match(await summary.innerText(), /Current Pairs 0/);
  await plot.press('G');
  await nextFrame(page);
  assert.equal(await step.inputValue(), '4096');
  assert.equal(await page.getByRole('button', { name: /Step forward/ }).isDisabled(), true);
});
