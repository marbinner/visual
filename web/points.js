// Cholesky transform in the vertex shader. Under camera or covariance edits
// only the 40-byte uniform changes. The seeded pairs stay in GPU memory.
const shader = `
struct Frame {
  center: vec2f, radius: vec2f, colX: vec2f, colY: vec2f,
  peak: f32, alpha: f32
}
@group(0) @binding(0) var<uniform> frame: Frame;
struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f
}
@vertex fn vs(@builtin(vertex_index) vertex: u32, @location(0) pair: vec2f) -> Varyings {
  let uv = array<vec2f, 4>(vec2f(-1,-1), vec2f(1,-1), vec2f(-1,1), vec2f(1,1))[vertex];
  var center = frame.center + frame.colX * pair.x + frame.colY * pair.y;
  if frame.peak > 0.0 { center.y += frame.peak * exp(-0.5 * dot(pair,pair)); }
  return Varyings(vec4f(center + uv * frame.radius, 0, 1), uv);
}
@fragment fn fs(in: Varyings) -> @location(0) vec4f {
  let alpha = frame.alpha * (1.0 - smoothstep(0.35, 1.0, length(in.uv)));
  return vec4f(vec3f(0.31, 0.84, 1.0) * alpha, alpha);
}`;

export async function gpuPoints(canvas, lost) {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  device.lost.then(lost);
  const format = navigator.gpu.getPreferredCanvasFormat();
  const module = device.createShaderModule({code: shader});
  const blend = {srcFactor: 'one', dstFactor: 'one-minus-src-alpha'};
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: {module, entryPoint: 'vs', buffers: [{
      arrayStride: 8, stepMode: 'instance',
      attributes: [{format: 'float32x2', shaderLocation: 0, offset: 0}],
    }]},
    fragment: {module, entryPoint: 'fs', targets: [{format, blend: {color: blend, alpha: blend}}]},
    primitive: {topology: 'triangle-strip'},
  });
  const context = canvas.getContext('webgpu');
  context.configure({device, format, alphaMode: 'premultiplied'});
  const values = new Float32Array(10);
  const uniform = device.createBuffer({size: values.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
  const bind = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{binding: 0, resource: {buffer: uniform}}],
  });
  let pairs;
  return {
    upload(data) {
      if (!pairs || pairs.size < data.byteLength) {
        pairs?.destroy();
        pairs = device.createBuffer({size: data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST});
      }
      device.queue.writeBuffer(pairs, 0, data);
    },
    draw({w, h, cx, cy, x, y, peak}, state, radius, alpha) {
      values.set([cx * 2/w - 1, 1 - cy * 2/h, 2*radius/w, 2*radius/h,
        2*x[0]/w, -2*x[1]/h, 2*y[0]/w, -2*y[1]/h, 2*peak/h, alpha]);
      device.queue.writeBuffer(uniform, 0, values);
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({colorAttachments: [{
        view: context.getCurrentTexture().createView(),
        clearValue: [0,0,0,0], loadOp: 'clear', storeOp: 'store',
      }]});
      pass.setPipeline(pipeline);
      pass.setVertexBuffer(0, pairs);
      pass.setBindGroup(0, bind);
      pass.draw(4, state.count);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}

export function cpuPoints(canvas, model) {
  const ctx = canvas.getContext('2d');
  let heights;
  return {
    upload(data) {
      heights = new Float32Array(data.length/2);
      for (let i=0; i<data.length; i+=2) {
        heights[i/2] = Math.exp(-0.5*(data[i]**2 + data[i+1]**2));
      }
    },
    draw({w,h,dpr,cx,cy,xx,xy,yx,yy,peak}, state, radius, alpha) {
      const at = model.project(state.sx, state.sy, state.rho);
      const data = new Float32Array(model.memory.buffer, at, state.count * 2);
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,w,h);
      ctx.fillStyle = `rgba(79,214,255,${alpha})`;
      const r = radius * 0.67;
      for (let i=0; i<data.length; i+=2) {
        const px = cx + xx * data[i] + yx * data[i+1];
        const py = cy + xy * data[i] + yy * data[i+1] - peak*heights[i/2];
        ctx.fillRect(px-r, py-r, r*2, r*2);
      }
    },
  };
}
