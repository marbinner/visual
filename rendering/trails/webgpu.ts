import type { GPU } from '../types.ts';
import type { Trails } from './index.ts';
import { uniforms } from './uniforms.ts';

const shader = `
struct Frame { x: vec4f, y: vec4f, screen: vec4f, style: vec4f, palette: array<vec4f,4> }
@group(0) @binding(0) var<uniform> f: Frame;
struct Out {
  @builtin(position) position: vec4f,
  @location(0) tint: vec3f,
  @location(1) edge: f32
}
fn project(p: vec4f) -> vec2f {
  return vec2f(dot(f.x,p),dot(f.y,p));
}
@vertex fn ribbon(@location(0) a: vec4f, @location(1) b: vec4f,
                  @builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> Out {
  if (a.w >= f.style.x) { return Out(vec4f(2,2,0,1),vec3f(0),0); }
  let delta = project(b-a);
  let dir = delta / max(0.00001,length(delta));
  let u = f32(vertex & 1u);
  let v = f32(vertex >> 1u)*2.0-1.0;
  let edge = v*(0.7+0.5/f.style.z);
  let p = f.screen.xy + project(a) + delta*u + dir*(u-0.5)*0.8 + vec2f(-dir.y,dir.x)*edge;
  let tint = f.palette[(index/u32(f.style.w))%4u].rgb;
  return Out(vec4f(p*f.screen.zw+vec2f(-1,1),0,1),tint,edge);
}
@fragment fn shade(in: Out) -> @location(0) vec4f {
  let alpha = clamp((0.7-abs(in.edge))*f.style.z+0.5,0.0,1.0)*f.style.y;
  return vec4f(in.tint*alpha,alpha);
}`;

export async function webgpu({ device, context, format }: GPU): Promise<Trails> {
  const module = device.createShaderModule({ code: shader });
  const blend: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const buffers: GPUVertexBufferLayout[] = [0, 1].map((shaderLocation) => ({
    arrayStride: 16,
    stepMode: 'instance',
    attributes: [{ shaderLocation, offset: 0, format: 'float32x4' }],
  }));
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: { module, entryPoint: 'ribbon', buffers },
    fragment: {
      module,
      entryPoint: 'shade',
      targets: [{ format, blend: { color: blend, alpha: blend } }],
    },
    primitive: { topology: 'triangle-strip' },
  });
  const update = uniforms();
  const frame = device.createBuffer({
    size: 128,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: frame } }],
  });
  let points: GPUBuffer;
  return {
    upload(data) {
      if (!data.length) return;
      if (!points || points.size < data.byteLength) {
        points?.destroy();
        points = device.createBuffer({
          size: data.byteLength,
          usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
      }
      device.queue.writeBuffer(points, 0, data);
    },
    draw(f, stride, count, t, opacity) {
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            loadOp: 'clear',
            storeOp: 'store',
            clearValue: [13 / 255, 26 / 255, 47 / 255, 1],
          },
        ],
      });
      if (count > 0 && t > 0) {
        if (f.clip) {
          const { x, y, w, h } = f.clip;
          pass.setScissorRect(
            Math.round(x * f.dpr),
            Math.round(y * f.dpr),
            Math.round(w * f.dpr),
            Math.round(h * f.dpr),
          );
        }
        device.queue.writeBuffer(frame, 0, update(f, stride, t, opacity));
        pass.setPipeline(pipeline);
        pass.setBindGroup(0, group);
        pass.setVertexBuffer(0, points);
        pass.setVertexBuffer(1, points, 16);
        pass.draw(4, count * stride - 1);
      }
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}
