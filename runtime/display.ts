import type { Camera, Experiment, Renderer, State } from './api.ts';
import { $ } from './dom.ts';

function resize(canvas: HTMLCanvasElement, width: number, height: number) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
}

// Only count real updates. Enabling the meter never schedules a frame.
export function display(experiment: Experiment) {
  const adaptive = new URLSearchParams(location.search).get('quality') !== 'full';
  let slowFrames = 0;
  let meter: { last: number; start: number; frames: number } | null = null;
  let name: string | undefined;
  function label() {
    $('renderer').setAttribute('aria-pressed', String(!!meter));
    $('renderer').disabled = !name;
    $('renderer').title = meter
      ? 'Recent plot updates per second. Click to hide.'
      : 'Show the frame rate while dragging';
    $('backend').textContent = name ? name + (meter ? ' · Drag for fps' : ' · Rust/Wasm') : 'Rust/Wasm';
  }
  function measure(time: number) {
    if (!meter) return;
    if (!meter.last || time - meter.last > 150) {
      meter.start = time;
      meter.frames = 0;
    } else {
      meter.frames++;
      const elapsed = time - meter.start;
      if (elapsed >= 300) {
        const rate = Math.round((meter.frames * 1000) / elapsed);
        $('backend').textContent = name + ' · ' + rate + ' fps';
        meter.frames = 0;
        meter.start = time;
      }
    }
    meter.last = time;
  }
  label();
  return {
    activate(renderer: Renderer | null) {
      name = renderer?.name;
      slowFrames = 0;
      label();
    },
    meter() {
      meter = meter ? null : { last: 0, start: 0, frames: 0 };
      label();
    },
    paint(
      renderer: Renderer,
      state: State,
      camera: Camera,
      w: number,
      h: number,
      motion: boolean,
      time: number,
    ) {
      if (meter && motion) measure(time);
      const percent = Math.round(camera.zoom * 100) + '%';
      if ($('zoom').textContent !== percent) $('zoom').textContent = percent;

      // Bound pixel work on high-DPI displays. Keep all samples and restore
      // full detail once the interaction settles.
      const full = Math.min(devicePixelRatio, 2, 4096 / w, 4096 / h);
      const reduced = slowFrames >= 4;
      let dpr = full;
      if (motion && adaptive) {
        const pixels = renderer.gpu ? 2_000_000 : reduced ? 410_000 : 1_000_000;
        dpr = Math.min(dpr, Math.sqrt(pixels / (w * h)));
        if (reduced) dpr = Math.min(dpr, experiment.motionLimit?.(state, w) ?? Infinity);
      }
      const bw = Math.max(1, Math.round(w * dpr)),
        bh = Math.max(1, Math.round(h * dpr));
      const { ctx, canvas, gpu, background, layered } = renderer;
      // Resizing clears a canvas. Preserve a retained plot even when the
      // dynamic overlay switches resolution at the start or end of a drag.
      const plotRatio = layered ? full : dpr;
      resize(canvas, Math.max(1, Math.round(w * plotRatio)), Math.max(1, Math.round(h * plotRatio)));
      if (ctx.canvas !== canvas) resize(ctx.canvas, bw, bh);
      // Cover the full backing store even at fractional CSS widths.
      ctx.setTransform(bw / w, 0, 0, bh / h, 0, 0);
      background?.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      if (ctx.canvas !== canvas) ctx.clearRect(0, 0, w, h);

      const start = gpu ? 0 : performance.now();
      experiment.draw({ renderer, ctx, state, camera, w, h, dpr: plotRatio, motion, time });
      if (!gpu) {
        const duration = performance.now() - start;
        if (motion && !reduced)
          slowFrames = duration > 13 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
        if (!motion && duration < 9) slowFrames = 0;
      }
      return dpr < full;
    },
  };
}
