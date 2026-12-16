import type { GPU } from '../types.ts';
import { type CloudDriver, uniforms } from './index.ts';

const shader = `
struct Frame { x:vec4f, y:vec4f, screen:vec4f, style:vec4f }
@group(0) @binding(0) var<uniform> f:Frame;
struct Out {
  @builtin(position) position:vec4f,
  @location(0) ink:vec4f,
  @location(1) uv:vec2f
}
@vertex fn point(@location(0) xyz:vec3f,@builtin(vertex_index) i:u32)->Out{
 let p=vec4f(xyz,1);
 let uv=vec2f(f32(i & 1u), f32(i >> 1u))*2.0-1.0;
 let xy=vec2f(dot(f.x,p),dot(f.y,p))+f.screen.w*uv;
 let hit=abs(xyz.z-f.style.x)<=f.style.y;
 let rgb=select(vec3f(79,190,249),vec3f(255,196,119),hit)/255.0;
 let alpha=select(f.style.z,min(0.98,3.0*f.style.z),hit);
 return Out(vec4f(xy*f.screen.xy+vec2f(-1,1),0,1),vec4f(rgb,alpha),uv);
}
@fragment fn shade(p:Out)->@location(0) vec4f{
 let alpha=p.ink.a*(1.0-smoothstep(0.45,1.0,length(p.uv)));
 return vec4f(p.ink.rgb*alpha,alpha);
}`;

export async function webgpu({ device, context, format }: GPU): Promise<CloudDriver> {
  const module = device.createShaderModule({ code: shader });
  const blend: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: {
      module,
      entryPoint: 'point',
      buffers: [
        {
          arrayStride: 12,
          stepMode: 'instance',
          attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }],
        },
      ],
    },
    fragment: {
      module,
      entryPoint: 'shade',
      targets: [{ format, blend: { color: blend, alpha: blend } }],
    },
    primitive: { topology: 'triangle-strip' },
  });
  const frame = device.createBuffer({
    size: 64,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const group = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [{ binding: 0, resource: { buffer: frame } }],
  });
  let points: GPUBuffer,
    count = 0;
  return {
    upload(data) {
      if (!points || points.size < data.byteLength) {
        points?.destroy();
        points = device.createBuffer({
          size: data.byteLength,
          usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
        });
      }
      count = data.length / 3;
      device.queue.writeBuffer(points, 0, data);
    },
    draw(f) {
      device.queue.writeBuffer(frame, 0, uniforms(f));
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
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, group);
      pass.setVertexBuffer(0, points);
      pass.draw(4, count);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}
