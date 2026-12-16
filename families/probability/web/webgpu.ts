import type { GPU } from '../../../runtime/api.ts';
import { surfaceMesh, uniforms } from './geometry.ts';
import type { GaussianDriver } from './plot.ts';

const shader = `
struct Frame { center: vec4f, axes: vec4f, shape: vec4f, style: vec4f }
@group(0) @binding(0) var<uniform> f: Frame;
struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) local: vec3f
}
fn corner(vertex: u32) -> vec2f {
  return vec2f(f32(vertex & 1u),f32(vertex >> 1u))*2.0-1.0;
}
fn transform(uv: vec2f) -> vec2f {
  return f.center.xy + f.axes.xy*uv.x + f.axes.zw*uv.y;
}

@vertex fn glow(@builtin(vertex_index) vertex: u32) -> Varyings {
  let uv = corner(vertex);
  return Varyings(vec4f(transform(uv*3.8),0,1), vec3f(uv,0));
}
@fragment fn shadeGlow(in: Varyings) -> @location(0) vec4f {
  let r = length(in.local.xy);
  let center = select(vec3f(12,141,170),vec3f(13,87,119),f.style.y > 0.0);
  let inner = mix(center,vec3f(19,55,95),min(1.0,r/0.55));
  return vec4f(mix(inner,vec3f(13,26,47),clamp((r-0.55)/0.45,0.0,1.0))/255.0,1);
}

@vertex fn surface(@location(0) point: vec3f) -> Varyings {
  let xy = vec2f(dot(f.shape.xy,point.xy),dot(f.shape.zw,point.yz));
  let t = (f.shape.w-xy.y)/(f.shape.w+2.0*f.shape.z);
  return Varyings(vec4f(f.center.xy+xy,0,1),vec3f(point.xy,t));
}
@fragment fn shadeSurface(in: Varyings) -> @location(0) vec4f {
  let level = in.local.y * f.style.x;
  let stepSize = length(vec2f(dpdx(level), dpdy(level)));
  if dot(in.local.xy,in.local.xy) > 3.25*3.25 { discard; }
  let d = abs(fract(level+0.5)-0.5)/max(0.00001,stepSize);
  let line = clamp(0.5+0.63*f.style.z-d,0.0,1.0);
  let t = in.local.z;
  var ramp = mix(vec3f(255,220,128),vec3f(99,224,205),clamp(t/0.28,0.0,1.0));
  ramp = mix(ramp,vec3f(58,158,231),clamp((t-0.28)/0.32,0.0,1.0));
  ramp = mix(ramp,vec3f(85,109,233),clamp((t-0.6)/0.4,0.0,1.0));
  return vec4f(mix(vec3f(15,33,59),ramp,line)/255.0,1);
}

@vertex fn samples(@builtin(vertex_index) vertex: u32, @location(0) point: vec3f) -> Varyings {
  let uv = corner(vertex);
  let center = transform(point.xy) + vec2f(0, f.shape.w*point.z);
  return Varyings(vec4f(center + uv * f.center.zw, 0, 1), vec3f(uv,0));
}
@fragment fn shadeSamples(in: Varyings) -> @location(0) vec4f {
  let alpha = f.style.y * (1.0 - smoothstep(0.35, 1.0, length(in.local.xy)));
  return vec4f(vec3f(0.31,0.84,1.0)*alpha,alpha);
}`;

export async function webgpu({ device, context, format }: GPU): Promise<GaussianDriver> {
  const module = device.createShaderModule({ code: shader });
  const group = device.createBindGroupLayout({
    entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT, buffer: {} }],
  });
  const layout = device.createPipelineLayout({ bindGroupLayouts: [group] });
  const blend: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' };
  const pipeline = (
    entryPoint: string,
    fragment: string,
    stepMode: GPUVertexStepMode | null,
    topology: GPUPrimitiveTopology,
  ) =>
    device.createRenderPipelineAsync({
      layout,
      vertex: {
        module,
        entryPoint,
        buffers: stepMode
          ? [
              {
                arrayStride: 12,
                stepMode,
                attributes: [{ format: 'float32x3', shaderLocation: 0, offset: 0 }],
              },
            ]
          : [],
      },
      fragment: {
        module,
        entryPoint: fragment,
        targets: [
          {
            format,
            blend: stepMode === 'instance' ? { color: blend, alpha: blend } : undefined,
          },
        ],
      },
      primitive: { topology },
    });
  const [glow, surface, samples] = await Promise.all([
    pipeline('glow', 'shadeGlow', null, 'triangle-strip'),
    pipeline('surface', 'shadeSurface', 'vertex', 'triangle-list'),
    pipeline('samples', 'shadeSamples', 'instance', 'triangle-strip'),
  ]);

  const values = new Float32Array(16);
  const uniform = device.createBuffer({
    size: values.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const bind = device.createBindGroup({
    layout: group,
    entries: [{ binding: 0, resource: { buffer: uniform } }],
  });
  const upload = (
    data: Float32Array<ArrayBuffer> | Uint16Array<ArrayBuffer>,
    usage: GPUBufferUsageFlags,
  ) => {
    const buffer = device.createBuffer({
      size: data.byteLength,
      usage: usage | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const mesh = surfaceMesh();
  const surfaceVertices = upload(mesh.positions, GPUBufferUsage.VERTEX);
  const indices = upload(mesh.indices, GPUBufferUsage.INDEX);
  const indexCount = mesh.indices.length;
  let points: GPUBuffer,
    count = 0;
  return {
    upload(data) {
      count = data.length / 3;
      if (!points || points.size < data.byteLength) {
        points?.destroy();
        points = upload(data, GPUBufferUsage.VERTEX);
      } else {
        device.queue.writeBuffer(points, 0, data);
      }
    },
    draw(f, radius, alpha) {
      device.queue.writeBuffer(uniform, 0, uniforms(values, f, radius, alpha));
      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            clearValue: [13 / 255, 26 / 255, 47 / 255, 1],
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
      });
      pass.setBindGroup(0, bind);
      pass.setPipeline(glow);
      pass.draw(4);
      if (f.surface) {
        pass.setPipeline(surface);
        pass.setVertexBuffer(0, surfaceVertices);
        pass.setIndexBuffer(indices, 'uint16');
        pass.drawIndexed(indexCount);
      }
      if (alpha > 0) {
        pass.setPipeline(samples);
        pass.setVertexBuffer(0, points);
        pass.draw(4, count);
      }
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}
