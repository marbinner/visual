// Replay definitions belong to the presentation. They are build/test inputs
// only, so the browser never downloads a benchmark or a global registry.
import { readFileSync } from 'node:fs';

import { fields, slug, valid } from '../runtime/schema.ts';

export function planReplays(config, benchmark) {
  const specs = fields(config);
  const controls = { ...config.parameters, ...config.display };
  const { workload, sliders = [] } = benchmark;
  const sizes = workload?.values ?? [null];
  if (
    workload &&
    (!Array.isArray(workload.values) ||
      !sizes.length ||
      !controls[workload.field] ||
      !sizes.every((v) => valid(specs[workload.field], v)))
  ) {
    throw new Error('Invalid benchmark workload');
  }
  const motions = [];
  for (const view of Object.keys(config.views)) {
    for (const { field, min, max } of sliders) {
      const spec = specs[field];
      if (
        !controls[field] ||
        !spec ||
        !('min' in spec) ||
        !valid(spec, min) ||
        !valid(spec, max) ||
        min >= max
      ) {
        throw new Error('Invalid benchmark slider ' + field);
      }
      motions.push({ view, motion: view.toUpperCase() + ' ' + field, field, min, max });
    }
    for (const { name, keys, hold = 12 } of benchmark.motions ?? []) {
      if (
        typeof name !== 'string' ||
        !name.trim() ||
        !Array.isArray(keys) ||
        keys.length !== 2 ||
        !keys.every((key) => typeof key === 'string' && key.length) ||
        !Number.isSafeInteger(hold) ||
        hold < 1
      )
        throw new Error('Invalid benchmark keys');
      motions.push({ view, motion: view.toUpperCase() + ' ' + name, keys, hold });
    }
    motions.push({ view, motion: view === '3d' ? 'orbit' : 'pan' });
  }
  if (config.timeline) {
    motions.push({
      view: Object.keys(config.views)[0],
      motion: 'scrub',
      field: 'scrub',
      min: config.timeline.last * 0.6,
      max: config.timeline.last,
    });
  }
  return sizes.flatMap((size) =>
    motions.map((motion) => ({ ...motion, workload: workload?.field, size })),
  );
}

export async function replayCases(id) {
  if (!slug(id)) throw new Error('Invalid scene ID');
  const scene = JSON.parse(readFileSync(new URL('../scenes/' + id + '/scene.json', import.meta.url)));
  if (!slug(scene.family) || (scene.presentation && !slug(scene.presentation)))
    throw new Error('Invalid presentation');
  const path =
    '../families/' +
    scene.family +
    '/web/' +
    (scene.presentation ? 'views/' + scene.presentation + '/' : '');
  const { config } = await import(path + 'index.ts');
  const { benchmark } = await import(path + 'benchmark.ts');
  return planReplays(config, benchmark);
}

// This function is evaluated in the page. Measure real input handlers and
// animation callbacks without driver round trips in the measured loop.
export async function replay({ scenario, frames, warmup }) {
  const { motion, field, min, max, workload, size, view } = scenario;
  const el = (id) => document.getElementById(id);
  const viewport = el('viewport');
  const canvas = el('plot');
  const request = window.requestAnimationFrame;
  const next = () => new Promise((resolve) => request.call(window, resolve));
  el('reset').click();
  if (workload) {
    const input = el(workload);
    if (input.type === 'checkbox') input.checked = size;
    else input.value = size;
    input.dispatchEvent(new Event(input.type === 'range' ? 'input' : 'change'));
  }
  document.querySelector('[data-view="' + view + '"]').click();
  await next();
  await next();

  // A reset can need several simulation batches. Do not count a callback
  // from the previous workload as a response to the first measured input.
  const deadline = performance.now() + 10000;
  while (document.querySelector('#stage > .activity[aria-busy=true]')) {
    if (performance.now() > deadline) throw new Error('Simulation did not finish resetting');
    await next();
  }

  const times = [],
    draws = [],
    latencies = [];
  let inputTime;
  window.requestAnimationFrame = (callback) =>
    request.call(window, (time) => {
      const start = performance.now();
      callback(time);
      const submitted = performance.now();
      times.push(time);
      draws.push(submitted - start);
      latencies.push(submitted - inputTime);
    });
  try {
    for (let i = 0; i < warmup + frames; i++) {
      inputTime = performance.now();
      if (field) {
        const slider = el(field);
        // A score may be shorter than the timeline's configured upper bound.
        const ratio = field === 'scrub' ? Number(slider.max) / max : 1;
        slider.value = ratio * (min + (max - min) * (0.5 + 0.5 * Math.sin((i * Math.PI) / 32)));
        slider.dispatchEvent(new Event('input'));
      } else {
        const key =
          scenario.keys?.[Math.floor(i / (scenario.hold ?? 12)) % 2] ??
          (motion === 'orbit' || i % 24 < 12 ? 'h' : 'l');
        viewport.dispatchEvent(new KeyboardEvent('keydown', { key }));
      }
      await next();
    }
  } finally {
    window.requestAnimationFrame = request;
  }
  if (draws.length !== warmup + frames) throw new Error('Expected one plot update per input');
  return {
    motion,
    workload,
    count: size,
    renderer: el('renderer').textContent.trim(),
    bitmap: [canvas.width, canvas.height],
    overlay: el('ink').hidden ? undefined : [el('ink').width, el('ink').height],
    firstCallbackMs: draws[0],
    firstInputToSubmitMs: latencies[0],
    intervals: times.slice(warmup).map((t, i) => t - times[warmup + i - 1]),
    draws: draws.slice(warmup),
    latencies: latencies.slice(warmup),
  };
}

export function summarize({
  motion,
  count,
  renderer,
  bitmap,
  overlay,
  firstInputToSubmitMs,
  intervals,
  draws,
  latencies,
}) {
  const p95 = (times) =>
    Number([...times].sort((a, b) => a - b)[Math.ceil(times.length * 0.95) - 1].toFixed(2));
  return {
    motion,
    count,
    renderer,
    bitmap: bitmap.join('×'),
    overlay: overlay?.join('×'),
    firstInputMs: Number(firstInputToSubmitMs.toFixed(2)),
    updatesPerSec: Number(((intervals.length * 1000) / intervals.reduce((a, b) => a + b)).toFixed(1)),
    p95IntervalMs: p95(intervals),
    p95CallbackMs: p95(draws),
    p95InputToSubmitMs: p95(latencies),
    over25ms: intervals.filter((t) => t > 25).length,
  };
}
