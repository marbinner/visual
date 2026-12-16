import type { Family, Model, Renderer } from './api.ts';
import { $, required } from './dom.ts';

function link(gl: WebGL2RenderingContext, vertex: string, fragment: string) {
  const program = required(gl.createProgram(), 'Cannot create shader program');
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = required(gl.createShader(type), 'Cannot create shader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
      throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader compilation failed');
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? 'Link failed');
  return program;
}

interface Attempt {
  canvas: HTMLCanvasElement;
  ink: HTMLCanvasElement;
  events: AbortController;
  device?: GPUDevice;
  context?: GPUCanvasContext;
  gl?: WebGL2RenderingContext;
  driver?: object;
}

function dispose(driver?: object) {
  if (driver && 'dispose' in driver && typeof driver.dispose === 'function') driver.dispose();
}

// Families supply drawing code. The host owns each graphics context and the
// fallback order. A failed, lost or superseded attempt must release resources.
export function connect({
  renderers,
  layered,
  model,
  signal,
  activate,
  fail,
}: {
  renderers: Family['renderers'];
  layered: boolean;
  model: Model;
  signal: AbortSignal;
  activate: (renderer: Renderer | null) => void;
  fail: (error: unknown) => void;
}) {
  const order = ['webgpu', 'webgl2', 'canvas'] as const;
  const names = { webgpu: 'WebGPU', webgl2: 'WebGL2', canvas: 'Canvas' } as const;
  const preference = new URLSearchParams(location.search).get('renderer');
  let current: Attempt | null;
  function release() {
    if (!current) return;
    const { canvas, ink, device, context, gl, driver, events } = current;
    current = null;
    events.abort();
    dispose(driver);
    context?.unconfigure();
    device?.destroy();
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.width = canvas.height = 1;
    ink.width = ink.height = 1;
  }
  signal.addEventListener('abort', release, { once: true });

  async function attempt(first: number) {
    for (let i = first; i < order.length && !signal.aborted; i++) {
      const kind = order[i];
      const force = preference === kind;
      if (kind !== 'canvas' && !renderers?.[kind]) continue;
      const canvas = document.createElement('canvas');
      canvas.id = 'plot';
      const ink = document.createElement('canvas');
      ink.id = 'ink';
      const resources: Attempt = { canvas, ink, events: new AbortController() };
      current = resources;
      const options = { signal: resources.events.signal, once: true };
      let lost = false,
        ready = false;
      function onLoss() {
        lost = true;
        if (current !== resources || !ready || signal.aborted) return;
        activate(null);
        release();
        attempt(i + 1).catch(fail);
      }
      try {
        const gpu = kind !== 'canvas';
        const ctx = required(
          gpu ? ink.getContext('2d') : canvas.getContext('2d', { alpha: false }),
          'Canvas unavailable',
        );
        const base = { model, canvas, ctx };
        let driver: object;
        if (kind === 'webgpu' && renderers?.webgpu) {
          const adapter = await navigator.gpu?.requestAdapter();
          if (!adapter || signal.aborted || (!force && adapter.info?.isFallbackAdapter)) continue;
          const device = await adapter.requestDevice();
          if (signal.aborted) {
            device.destroy();
            return;
          }
          resources.device = device;
          device.lost.then(onLoss);
          device.addEventListener('uncapturederror', onLoss, options);
          const format = navigator.gpu.getPreferredCanvasFormat();
          const context = required(canvas.getContext('webgpu'), 'WebGPU unavailable');
          resources.context = context;
          context.configure({ device, format, alphaMode: 'opaque' });
          driver = await renderers.webgpu({ ...base, device, format, context });
        } else if (kind === 'webgl2' && renderers?.webgl2) {
          const gl = canvas.getContext('webgl2', {
            alpha: false,
            antialias: false,
            depth: false,
            stencil: false,
            failIfMajorPerformanceCaveat: !force,
          });
          if (!gl) continue;
          resources.gl = gl;
          if (
            !force &&
            /llvmpipe|softpipe|swiftshader|swrast|software rasterizer/i.test(
              gl.getParameter(gl.RENDERER),
            )
          )
            continue;
          canvas.addEventListener('webglcontextlost', onLoss, options);
          driver = await renderers.webgl2({ ...base, gl, program: (v, f) => link(gl, v, f) });
        } else {
          driver = (await renderers?.canvas(base)) ?? {};
        }
        if (lost || signal.aborted) {
          dispose(driver);
          continue;
        }
        resources.driver = driver;
        ink.hidden = !(gpu || layered);
        // A fresh overlay permits an opaque Canvas surface after GPU loss.
        // GPU backends need transparency to show the device canvas beneath.
        const background = layered && !gpu ? ctx : undefined;
        const overlay = ink.hidden
          ? ctx
          : required(ink.getContext('2d', { alpha: gpu }), 'Overlay unavailable');
        canvas.hidden = !!background;
        $('ink').replaceWith(ink);
        $('plot').replaceWith(canvas);
        ready = true;
        activate({ driver, canvas, ctx: overlay, background, gpu, name: names[kind] });
        return;
      } catch (error) {
        if (signal.aborted) return;
        if (kind === 'canvas') throw error;
        console.warn(names[kind] + ' initialization failed', error);
      } finally {
        if (!ready && current === resources) release();
      }
    }
  }
  attempt(
    Math.max(
      0,
      order.findIndex((name) => name === preference),
    ),
  ).catch(fail);
}
