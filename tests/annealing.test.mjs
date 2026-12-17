import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { firefox } from 'playwright';

import { timeWindow } from '../families/annealing/web/draw.ts';
import { lowPass } from '../families/annealing/web/graph/barriers.ts';
import { observe } from '../families/annealing/web/graph/ensemble.ts';
import { referenceDrift } from '../families/annealing/web/graph/equilibrium.ts';
import { forecastTable } from '../families/annealing/web/graph/forecast.ts';
import { histories } from '../families/annealing/web/graph/memory.ts';
import {
  config,
  contract,
  projection,
  simulator,
  proposals,
  last,
} from '../families/annealing/web/graph/model.ts';
import { reversed } from '../families/annealing/web/graph/order.ts';
import { nodes, world } from '../families/annealing/web/graph/world.ts';
import { schedules, rules } from '../families/annealing/web/rules.ts';
import { bindModel, doubles } from '../runtime/model.ts';
import { stateFrom } from '../runtime/schema.ts';
import { canvasDigest, nextFrame, openSite, scene } from './browser.mjs';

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

test('lowest pass distinguishes a shortcut, a zero-length trip and an unreachable target', async () => {
  const normal = world('bridge', ''),
    shortcut = world('bypass', '');
  assert.deepEqual(lowPass(normal, 0, 64), { ceiling: 6, rise: 4, path: [0, 1, 2, 4, 5, 6] });
  assert.deepEqual(lowPass(shortcut, 0, 64), { ceiling: 5, rise: 3, path: [0, 3, 7, 6] });
  assert.deepEqual(lowPass(normal, 4, 240), { ceiling: 6, rise: 0, path: [4] });
  assert.equal(lowPass(world('custom', '01234567:0000000'), 0, 64), undefined);
  assert.equal(lowPass(normal, 0, 0), undefined);
  const run = simulator(await model());
  const hit = (network) =>
    run(stateFrom(config, { defaults: { network, start: 0, region: 64 } })).at(80, 'hit');
  assert.equal((100 * hit('bridge')).toFixed(2), '56.73');
  assert.ok(hit('bypass') > 0.89);
});

test('frozen law, degree correction and periodicity stay distinct', async () => {
  const simulate = simulator(await model());
  const run = (defaults) =>
    simulate(
      stateFrom(config, { defaults: { network: 'star', rule: 'barker', start: 0, ...defaults } }),
    );
  for (const proposal of proposals) {
    const tr = run({ proposal });
    const k = tr.frame(last);
    close(referenceDrift(k), 0);
    for (const i of nodes) {
      close(k.reference(i), proposal === 'raw' ? (i === 0 ? 1 / 2 : 1 / 14) : 1 / 8);
      close(k.mass(i), k.reference(i));
      for (const j of nodes) close(k.reference(i) * k.p(i, j), k.reference(j) * k.p(j, i));
    }
  }
  const even = run({ network: 'flat', rule: 'metropolis', region: 85 });
  close(even.at(512, 'mass'), 1);
  close(even.at(511, 'mass'), 0);
  close(even.at(512, 'tv'), 0.5);
  close(referenceDrift(even.frame(512)), 0);
  for (const rule of ['greedy', 'threshold']) {
    // Flat star, uniform reference. With neighbor proposals the hub
    // receives the full mass from the seven leaves, going from 1/8 to 7/8.
    close(referenceDrift(run({ proposal: 'raw', rule }).frame(20)), 0.75);
    close(referenceDrift(run({ proposal: 'symmetric', rule }).frame(20)), 0);
  }
  close(run({ network: 'flat', rule: 'lazy' }).at(512, 'tv'), 0);
});

test('schedule comparison, acceptance probe and graph views respond on a narrow screen', async (t) => {
  const { page, url } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 360, height: 760 } },
    'annealing-schedules',
  );
  const formula = page.locator('.calculation');
  await nextFrame(page);
  assert.match(await formula.innerText(), /Geometric.*58\.8%/);
  await page.getByRole('button', { name: 'Cool too fast' }).click();
  await nextFrame(page);
  assert.match(await formula.innerText(), /Geometric.*6\.9%/);
  await page.getByLabel('Schedule objective').selectOption('mean');
  await nextFrame(page);
  assert.match(await page.locator('#summary').innerText(), /Mean energy at step 256/);
  await page.locator('#viewport').press('v');
  await nextFrame(page);
  await page.getByLabel('Schedule objective').selectOption('hit');
  await nextFrame(page);
  await page.getByRole('button', { name: 'Include A in region' }).click();
  await nextFrame(page);
  assert.match(await formula.innerText(), /100%/);
  for (const suffix of ['acceptance', 'barriers', 'equilibrium', 'flow', 'matrix', 'region']) {
    const id = 'annealing-' + suffix;
    await scene(page, url, id, JSON.parse(read('scenes/' + id + '/scene.json')).title);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id);
    if (suffix === 'barriers') {
      for (const [i, expected] of ['13.53%', '11.92%', '6.77%', '0%', '0%'].entries()) {
        await page.locator('#rule').selectOption(rules[i]);
        await nextFrame(page);
        assert.ok(
          (await page.locator('#summary').innerText()).includes('One climb · equal q ' + expected),
        );
        const name = await page
          .locator('.identities button:not([hidden]) .formula-name')
          .last()
          .innerText();
        assert.ok(name.startsWith(['Metropolis', 'Barker', 'Lazy', 'Threshold', 'Greedy'][i]));
      }
      await page.locator('#temperature').fill('4');
      await page.locator('#rule').selectOption('threshold');
      await nextFrame(page);
      assert.match(await page.locator('#summary').innerText(), /One climb · equal q 100%/);
    }
    if (suffix === 'equilibrium') {
      assert.match(await page.locator('#summary').innerText(), /One-step drift 0%/);
      await page.locator('#rule').selectOption('greedy');
      await nextFrame(page);
      assert.match(await formula.innerText(), /Drift = 0\.75/);
      assert.match(await page.locator('#summary').innerText(), /One-step drift 75%/);
    }
    if (suffix === 'acceptance') {
      await page.getByRole('button', { name: 'Try a tie' }).click();
      await nextFrame(page);
      assert.match(await formula.innerText(), /Barker.*50%/);
      await page.locator('#rule').selectOption('metropolis');
      await nextFrame(page);
      assert.match(await formula.innerText(), /Metropolis.*100%/);
      await page.locator('#viewport').press('ArrowRight');
      await nextFrame(page);
      assert.match(await formula.innerText(), /\+0\.25/);
    }
  }
});

test('schedule curves and nested samples agree with the full transition history', async () => {
  const wasm = await model(),
    sim = simulator(wasm);
  const settings = stateFrom(config, { defaults: { start: 0 } });
  assert.equal(wasm.graph_walks(0, 42), 0);
  assert.equal(wasm.graph_walks(8, 42), 0);
  const few = sim({ ...settings, walkers: 32 });
  const many = sim({ ...settings, walkers: 512 });
  const another = sim({ ...settings, walkers: 512, seed: 234 });
  const count = (tr, hit = false) => observe(tr.paths, 240, hit).counts;
  assert.equal(count(few)[80], 14);
  assert.equal(count(many)[80], 255);
  const now = count(many),
    ever = count(many, true);
  const countOther = count(another);
  assert.ok(now.some((v, i) => v !== countOther[i]));
  function verify(tr) {
    for (let t = 0; t <= last; t++) {
      assert.equal(tr.paths[t * 512], tr.frame(t).current);
      if (t === last) continue;
      const k = tr.frame(t);
      for (let i = 0; i < 512; i++)
        assert.ok(k.p(tr.paths[t * 512 + i], tr.paths[(t + 1) * 512 + i]) > 0);
    }
  }
  verify(many);
  for (let t = 0; t <= last; t++) {
    assert.deepEqual(
      few.paths.subarray(t * 32, (t + 1) * 32),
      many.paths.subarray(t * 512, t * 512 + 32),
    );
    assert.ok(ever[t] >= now[t] && (t === 0 || ever[t] >= ever[t - 1]));
    close(few.at(t, 'mass'), many.at(t, 'mass'));
    close(few.at(t, 'hit'), another.at(t, 'hit'));
  }
  assert.deepEqual(sim({ ...settings, walkers: 32 }).paths, few.paths);
  for (const [id, schedule] of schedules.entries()) {
    const curve = projection(wasm, id);
    for (const [i, rule] of rules.entries()) {
      const s = {
        ...settings,
        schedule,
        rule,
        proposal: proposals[i % 3],
        network: 'bypass',
        region: 70,
      };
      const tr = sim(s),
        proj = curve(s, tr.g);
      for (let t = 0; t <= last; t += 4)
        for (const name of ['mass', 'hit', 'mean', 'optimum', 'temperature'])
          close(tr.at(t, name), proj.at(t, name));
    }
  }
});

test('empirical counts track the selected event and resampling preserves the exact result', async (t) => {
  const { page } = await openSite(t, 'Canvas', firefox, {}, 'annealing-ensemble');
  const value = page.locator('.calculation');
  await nextFrame(page);
  assert.match(await value.innerText(), /51\.37%.*43\.75%/);
  await page.getByRole('button', { name: 'Run 512 walks' }).click();
  await nextFrame(page);
  assert.match(await value.innerText(), /51\.37%.*49\.8%/);
  await page.getByLabel('Event to count').selectOption('hit');
  await nextFrame(page);
  assert.match(await value.innerText(), /73\.3%.*70\.7%/);
  await page.locator('#sample').click();
  await nextFrame(page);
  assert.match(await value.innerText(), /73\.3%/);
  await page.locator('#walkers').selectOption('1');
  await nextFrame(page);
  assert.match(await value.innerText(), /Sample (0|100)%/);
});

test('temperature grid agrees with the exact chain across time and selects the right optimizer', async () => {
  const { calculate } = await import('../families/annealing/web/calculations.ts');
  const { gridJob, gridSlice } = await import('../families/annealing/web/graph/temperature.ts');
  const wasm = await model(),
    sim = simulator(wasm);
  const settings = stateFrom(config, { defaults: { start: 0, region: 64 } });
  const task = calculate(wasm, gridJob(settings, sim(settings).g));
  let result = task.next();
  while (!result.done) result = task.next();
  const grid = result.value;
  const cols = ['mass', 'mean', 'optimum', 'hit'].map((key) => [key, gridSlice(grid, key)]);
  for (const temp of [0, 0.05, 0.95, 1.2, 3.2, 12]) {
    const tr = sim({ ...settings, temperature: temp });
    for (const [field, { part }] of cols)
      for (let t = 0; t <= last; t += 4)
        close(tr.at(t, field), part[Math.round(temp * 20) * (last + 1) + t]);
  }
  for (const [metric, { column, part }] of cols) {
    assert.ok(column(0).flat);
    for (const t of [10, 40, 80, 256, 512]) {
      const values = Array.from({ length: 241 }, (_, i) => part[i * (last + 1) + t]);
      close(column(t).value, (metric === 'mean' ? Math.min : Math.max)(...values));
    }
  }
  assert.equal(cols[0][1].column(40).temperature, 3.2);
  assert.equal(cols[0][1].column(512).temperature, 1.2);
});

test('temperature sweeps discard superseded work, keep the marker live and release the worker', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', firefox, {}, 'annealing-temperature');
  const message = page.locator('#summary');
  await page.waitForFunction(() =>
    document.getElementById('summary').textContent.includes('Best T₀ on grid 3.2'),
  );
  assert.ok(page.workers().some((w) => w.url().includes('/web/worker.js?v=')));
  await page.locator('#viewport').press('e');
  await nextFrame(page);
  assert.match(await message.innerText(), /Best T₀ on grid 1\.2.*50\.12%/);
  const plot = page.locator('#viewport');
  const { width, height } = await plot.boundingBox();
  await plot.click({ position: { x: width * 0.79, y: height * 0.49 } });
  await nextFrame(page);
  const step = Number(await page.locator('#scrub').inputValue());
  const temp = Number(await page.locator('#temperature').inputValue());
  assert.ok(step > 120 && step < 390);
  assert.ok(temp > 3 && temp < 9);
  for (const rule of ['threshold', 'greedy', 'barker', 'metropolis'])
    await page.locator('#rule').selectOption(rule);
  await page.getByLabel('Event to count').selectOption('mean');
  await page.locator('#schedule').selectOption('geometric');
  await plot.press('G');
  await page.waitForFunction(
    () =>
      document.getElementById('summary').textContent.includes('At step 512.') &&
      !document.getElementById('summary').textContent.includes('Computing'),
  );
  await nextFrame(page);
  const s = await message.innerText();
  assert.match(s, /At step 512.*Mean energy/);
  await page.locator('#rule').selectOption('greedy');
  await page.waitForFunction(() => document.getElementById('summary').textContent.includes('All tied'));
  await page.locator('#rule').selectOption('metropolis');
  await page.waitForFunction(
    () => !document.getElementById('summary').textContent.includes('Computing'),
  );
  assert.equal(await message.innerText(), s);
  await scene(page, url, 'annealing-region', 'Probability in a region');
  assert.equal(page.workers().length, 0);
});

test('temperature sweeps also run when Workers are unavailable', async (t) => {
  const { page, url } = await openSite(t, 'Canvas', undefined, {}, 'annealing');
  await page.evaluate(() => Object.defineProperty(window, 'Worker', { value: undefined }));
  await scene(page, url, 'annealing-temperature', 'Temperature and time');
  await page.waitForFunction(() =>
    document.getElementById('summary').textContent.includes('Best T₀ on grid 3.2'),
  );
  assert.equal(page.workers().length, 0);
  assert.match(await page.locator('#summary').innerText(), /18\.71%/);
});

test('reordering kernels changes the law and the common future contracts total variation', async () => {
  const sim = simulator(await model());
  const run = (patch = {}) =>
    sim(
      stateFrom(config, {
        defaults: { start: 0, temperature: 4, half: 64, schedule: 'linear', region: 64, ...patch },
      }),
    );
  const tr = run(),
    two = reversed(tr, 2, 64);
  for (const j of nodes) {
    const expected = nodes.reduce((sum, i) => sum + tr.frame(1).p(0, i) * tr.frame(0).p(i, j), 0);
    close(two.at(2, j), expected);
  }
  const one = reversed(tr, 1, 64),
    backward = reversed(tr, 128, 64);
  close(backward.at(128, 6), 0.22315424142015372);
  close(tr.at(128, 'mass'), 0.6017163854610919);
  for (const schedule of schedules) {
    const direct = run({ schedule });
    const rev = reversed(direct, 128, 64);
    let prev = 1;
    for (let t = 0; t <= last; t++) {
      close(one.mass[t], tr.at(t, 'mass'));
      close(rev.temperature(t), direct.at(t < 128 ? 127 - t : t, 'temperature'));
      close(rev.mass[t], rev.at(t, 6));
      close(
        nodes.reduce((s, i) => s + rev.at(t, i), 0),
        1,
      );
      const tv = nodes.reduce((s, i) => s + Math.abs(direct.frame(t).mass(i) - rev.at(t, i)) / 2, 0);
      if (t > 128) assert.ok(tv <= prev + 1e-12);
      if (schedule === 'fixed') close(tv, 0);
      prev = tv;
    }
  }
});

test('Max gap selects the subset attaining the TV distance at this step', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 1140, height: 680 } },
    'annealing-order',
  );
  const formula = page.locator('.calculation');
  await nextFrame(page);
  assert.match(await formula.innerText(), /60\.17%.*22\.32%/);
  await page.getByRole('button', { name: /largest probability gap/ }).click();
  await nextFrame(page);
  assert.match(
    await page.locator('#summary').textContent(),
    /Region AG.*Difference \+61\.56 pp.*Largest gap 61\.56 pp/,
  );
  await page.locator('#viewport').press('e');
  await nextFrame(page);
  assert.match(await formula.innerText(), /60\.35%.*53\.8%/);
  await page.locator('#reverse').fill('1');
  await nextFrame(page);
  assert.match(await page.locator('#summary').textContent(), /Difference 0 pp.*Largest gap 0 pp/);
  assert.ok(
    await page.evaluate(
      () =>
        document.querySelector('.calculation').getBoundingClientRect().right <=
        document.querySelector('#stage').getBoundingClientRect().right,
    ),
  );
});

test('node forecasts work backward, and their forward average agrees at every time', async () => {
  const simulate = simulator(await model());
  for (const schedule of schedules)
    for (const [index, rule] of rules.entries()) {
      const region = [64, 165, 0, 255, 6][index];
      const network = ['bridge', 'bypass', 'cube', 'flat', 'custom'][index];
      const trace = simulate(
        stateFrom(config, {
          defaults: {
            schedule,
            rule,
            region,
            network,
            custom: '12345678:0000001',
            proposal: proposals[index % 3],
            temperature: 2,
            half: 64,
          },
        }),
      );
      const h = forecastTable(trace, region);
      for (let t = 0; t <= last; t++) {
        const k = trace.frame(t);
        let average = 0;
        for (const i of nodes) {
          const expected =
            t === last ? (region >> i) & 1 : nodes.reduce((sum, j) => sum + k.p(i, j) * h(t + 1, j), 0);
          close(h(t, i), expected);
          average += k.mass(i) * h(t, i);
        }
        close(average, trace.at(last, 'mass'));
      }
    }
});

test('forecasts distinguish a conditional next state from the chance over all paths', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 375, height: 812 } },
    'annealing-forecast',
  );
  const formula = page.locator('.calculation');
  assert.match(await formula.innerText(), /From C.*43\.48%.*If next at E.*73\.61%/);
  await page.getByRole('button', { name: 'Take the first step' }).click();
  await nextFrame(page);
  assert.match(await formula.innerText(), /From E.*73\.61%/);
  assert.match(await page.locator('#summary').innerText(), /All walks 43\.48%/);
  await page.locator('#viewport').press('G');
  await nextFrame(page);
  assert.match(await formula.innerText(), /Outside the target.*0%/);
  await page.getByRole('button', { name: 'Invert', exact: true }).click();
  await nextFrame(page);
  assert.match(await formula.innerText(), /Inside the target.*100%/);
  assert.match(await page.locator('#summary').innerText(), /All walks 56\.52%/);
});

test('previous sides partition occupancy and their conditional predictions recover the next outflow', async () => {
  const simulate = simulator(await model());
  for (const schedule of schedules) {
    for (const [i, region] of [240, 51, 1, 0, 255, 85].entries()) {
      const trace = simulate(
        stateFrom(config, {
          defaults: {
            start: 0,
            schedule,
            region,
            half: 12,
            rule: rules[i % rules.length],
            proposal: proposals[i % 3],
            network: ['bridge', 'bypass', 'cube', 'cycle', 'star', 'flat'][i],
          },
        }),
      );
      const { entered, stayed, pooled, exitFrom } = histories(trace, region);
      assert.ok(Number.isNaN(entered.exit[0]) && Number.isNaN(stayed.exit[0]));
      for (let t = 1; t <= last; t++) {
        const k = trace.frame(t);
        close(entered.share[t], trace.at(t - 1, 'inflow'));
        close(entered.share[t] + stayed.share[t], trace.at(t, 'mass'));
        let flow = 0;
        for (const g of [entered, stayed, pooled]) {
          if (!g.share[t]) {
            assert.ok(Number.isNaN(g.exit[t]));
            continue;
          }
          assert.ok(g.exit[t] >= 0 && g.exit[t] <= 1 + 1e-12);
          if (g === pooled) continue;
          close(
            nodes.reduce((total, j) => total + g.at(t, j), 0),
            1,
          );
          flow += g.share[t] * g.exit[t];
        }
        close(flow, trace.at(t, 'outflow'));
        if (pooled.share[t]) close(pooled.exit[t] * pooled.share[t], flow);
        for (const j of nodes) {
          const mass = entered.share[t] * entered.at(t, j) + stayed.share[t] * stayed.at(t, j);
          close(mass, region & (1 << j) ? k.mass(j) : 0);
          if (region & (1 << j))
            close(
              exitFrom(t, j),
              nodes.reduce((p, n) => p + (region & (1 << n) ? 0 : k.p(j, n)), 0),
            );
        }
      }
    }
  }
});

test('arrival through a single gate changes the prediction, and a lumpable ring erases the difference', async () => {
  const simulate = simulator(await model());
  const defaults = { start: 0, region: 240, temperature: 2 };
  const trace = simulate(stateFrom(config, { defaults }));
  const { entered, stayed, pooled } = histories(trace, 240);
  assert.ok(Number.isNaN(stayed.exit[3]));
  // At t=4 the group that entered at t=3 and stayed cannot leave next.
  assert.equal(stayed.exit[4], 0);
  close(entered.at(40, 4), 1);
  close(entered.exit[40], 1 / 3);
  close(stayed.exit[40], 0.00625780206176);
  close(pooled.exit[40], 0.01871461362591);
  const flat = simulate(stateFrom(config, { defaults: { ...defaults, network: 'flat', region: 51 } }));
  const both = histories(flat, 51);
  for (let t = 2; t <= last; t++) {
    for (const g of [both.entered, both.stayed, both.pooled]) close(g.exit[t], 0.5);
  }
  const alternating = histories(flat, 85);
  for (let t = 1; t <= last; t++) {
    assert.ok(Number.isNaN(alternating.stayed.exit[t]));
    if (t % 2) assert.ok(Number.isNaN(alternating.entered.exit[t]));
    else close(alternating.entered.exit[t], 1);
  }
});

test('region memory compares the same step and handles missing groups on a phone', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    firefox,
    { viewport: { width: 375, height: 812 } },
    'annealing-memory',
  );
  const summary = page.locator('#summary');
  const formula = page.locator('.calculation');
  await nextFrame(page);
  assert.match(
    await summary.textContent(),
    /If just entered 33\.33%.*If already inside 0\.63%.*All inside 1\.87%/,
  );
  await page.getByRole('button', { name: 'Try a flat ring' }).click();
  await nextFrame(page);
  assert.match(await summary.textContent(), /Leave ABEF next.*All inside 50%.*Exit gap 0 pp/);
  await page.locator('#viewport').press('g');
  await nextFrame(page);
  assert.match(await formula.innerText(), /No previous step/);
  assert.doesNotMatch(await summary.textContent(), /NaN|Infinity/);
  await page.locator('#viewport').press('G');
  await nextFrame(page);
  await page.locator('#viewport').press('v');
  await nextFrame(page);
  assert.match(await summary.textContent(), /step 512.*chances.*50% and 50%/);
  await page.getByRole('button', { name: 'Minima', exact: true }).click();
  await nextFrame(page);
  assert.match(await formula.innerText(), /No new arrivals/);
  await page.getByRole('button', { name: 'Invert', exact: true }).click();
  await nextFrame(page);
  assert.match(await formula.innerText(), /No walks inside/);
});

test('subnormal region mass still gives a valid conditional exit probability', async () => {
  const simulate = simulator(await model());
  for (const rule of ['metropolis', 'barker']) {
    // The only selected states share the maximum energy on a complete
    // graph. Rounding the raw outflows individually can give 0 or 150%.
    const trace = simulate(
      stateFrom(config, {
        defaults: {
          rule,
          network: 'custom',
          custom: '0f012f00:fffffff',
          region: 34,
          start: 3,
          proposal: 'raw',
          schedule: 'geometric',
          temperature: 1,
          half: 61,
        },
      }),
    );
    const { pooled } = histories(trace, 34);
    assert.ok(pooled.share[510] > 0 && pooled.share[510] < 1e-320);
    close(pooled.exit[510], 6 / 7);
  }
});

test('time windows keep both endpoints and whole ticks for every graph and solver step', () => {
  for (const [end, spans] of [
    [last, [16, 32, 64, 128, last]],
    [4096, [32, 128, 512, 4096]],
  ]) {
    for (const span of spans)
      for (let step = 0; step <= end; step++) {
        const { from, to, axis } = timeWindow(step, end, span);
        assert.ok(from >= 0 && from <= step && step <= to && to <= end);
        assert.equal(to - from, span);
        assert.ok(axis.xTicks.every(Number.isInteger));
        assert.equal(axis.xTicks[0], from);
        assert.equal(axis.xTicks.at(-1), to);
      }
  }
});

test('zooming a periodic chain keeps its law, seeks within the window and follows the full timeline', async (t) => {
  const { page } = await openSite(
    t,
    'Canvas',
    undefined,
    {},
    'annealing-region?network=flat&start=0&region=85&step=124',
  );
  const chart = page.locator('#viewport');
  const position = page.locator('#scrub');
  const summary = page.locator('#summary');
  await nextFrame(page);
  const full = await canvasDigest(page);
  const law = await summary.innerText();
  assert.match(law, /In region 100%/);
  await page.locator('#span').selectOption('16');
  assert.notEqual(await canvasDigest(page), full);
  assert.equal(await summary.innerText(), law);
  const { width, height } = await chart.boundingBox();
  await chart.click({ position: { x: width * 0.9, y: height * 0.5 } });
  await nextFrame(page);
  const value = Number(await position.inputValue());
  assert.ok(value > 124 && value <= 132);
  await position.fill('511');
  await nextFrame(page);
  assert.match(await summary.innerText(), /In region 0%/);
  await chart.press('.');
  await nextFrame(page);
  assert.match(await summary.innerText(), /In region 100%/);
  await page.locator('.sa-bar > select').selectOption('annealing-memory');
  await page.getByText('When a region has memory', { exact: true }).waitFor();
  await nextFrame(page);
  assert.equal(await page.locator('#span').inputValue(), '16');
  assert.equal(await position.inputValue(), '512');
  assert.match(await summary.innerText(), /All just entered/);
});
