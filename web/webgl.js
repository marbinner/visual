import {surfaceMesh, uniforms} from './geometry.js';

const common = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 frame[4];
uniform int layer;
`;

const vertex = common + `
layout(location=0) in vec3 point;
out vec3 surface;
void main() {
  vec4 axes = frame[1], shape = frame[2];
  vec2 xy;
  surface = vec3(0.0);
  if (layer == 0) {
    // Draw the glow only within the projected square that encloses it.
    vec2 uv = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.0 - 1.0;
    xy = mat2(axes.xy, axes.zw) * uv * 3.8;
    surface.xy = uv;
  } else if (layer == 1) {
    xy = vec2(dot(shape.xy,point.xy), dot(shape.zw,point.yz));
    surface = vec3(point.xy,(shape.w-xy.y)/(shape.w+2.0*shape.z));
  } else {
    xy = mat2(axes.xy, axes.zw) * point.xy + vec2(0,shape.w*point.z);
    gl_PointSize = frame[3].w;
  }
  gl_Position = vec4(frame[0].xy + xy, 0, 1);
}`;

const fragment = common + `
in vec3 surface;
out vec4 color;
void main() {
  if (layer == 0) {
    float r = length(surface.xy);
    vec3 center = frame[3].y > 0.0 ? vec3(13,87,119) : vec3(12,141,170);
    vec3 inner = mix(center,vec3(19,55,95),min(1.0,r/0.55));
    color = vec4(mix(inner,vec3(13,26,47),clamp((r-0.55)/0.45,0.0,1.0))/255.0,1);
  } else if (layer == 1) {
    float level = surface.y * frame[3].x;
    float stepSize = length(vec2(dFdx(level), dFdy(level)));
    if (dot(surface.xy,surface.xy) > 3.25*3.25) discard;
    float d = abs(fract(level+0.5)-0.5)/max(0.00001,stepSize);
    float line = clamp(0.5+0.63*frame[3].z-d,0.0,1.0);
    float t = surface.z;
    vec3 ramp = mix(vec3(255,220,128),vec3(99,224,205),clamp(t/0.28,0.0,1.0));
    ramp = mix(ramp,vec3(58,158,231),clamp((t-0.28)/0.32,0.0,1.0));
    ramp = mix(ramp,vec3(85,109,233),clamp((t-0.6)/0.4,0.0,1.0));
    color = vec4(mix(vec3(15,33,59),ramp,line)/255.0,1);
  } else {
    float a = frame[3].y * (1.0 - smoothstep(0.35,1.0,length(gl_PointCoord*2.0-1.0)));
    color = vec4(vec3(0.31,0.84,1.0)*a,a);
  }
}`;

export function webgl(canvas, lost, force) {
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false,
    failIfMajorPerformanceCaveat: !force,
  });
  if (!gl) return null;
  // Some Linux drivers accept failIfMajorPerformanceCaveat even when every
  // fragment runs on the CPU. Wasm is faster for these software renderers.
  if (!force && /llvmpipe|softpipe|swiftshader|swrast|software rasterizer/i.test(gl.getParameter(gl.RENDERER))) {
    return null;
  }
  const program = gl.createProgram();
  function attach(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  attach(gl.VERTEX_SHADER,vertex);
  attach(gl.FRAGMENT_SHADER,fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program));
  }
  gl.useProgram(program);
  const layer = gl.getUniformLocation(program,'layer');
  const frame = gl.getUniformLocation(program,'frame[0]');
  const data = new Float32Array(16);

  function vertexArray(buffer) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
    return vao;
  }
  const mesh = vertexArray(gl.createBuffer());
  const {positions,indices} = surfaceMesh();
  const indexCount = indices.length;
  gl.bufferData(gl.ARRAY_BUFFER,positions,gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);
  const points = gl.createBuffer();
  const samples = vertexArray(points);
  let count = 0;
  gl.clearColor(13/255,26/255,47/255,1);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  canvas.addEventListener('webglcontextlost', lost, {once:true});
  return {
    name: 'WebGL2',
    gpu: true,
    upload(buffer) {
      gl.bindBuffer(gl.ARRAY_BUFFER,points);
      gl.bufferData(gl.ARRAY_BUFFER,buffer,gl.STATIC_DRAW);
      count = buffer.length/3;
    },
    draw(f,radius,alpha) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4fv(frame,uniforms(data,f,radius,alpha));
      gl.bindVertexArray(mesh);
      gl.uniform1i(layer,0);
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
      if (f.surface) {
        gl.uniform1i(layer,1);
        gl.drawElements(gl.TRIANGLES,indexCount,gl.UNSIGNED_SHORT,0);
      }
      if (alpha > 0) {
        gl.enable(gl.BLEND);
        gl.bindVertexArray(samples);
        gl.uniform1i(layer,2);
        gl.drawArrays(gl.POINTS,0,count);
        gl.disable(gl.BLEND);
      }
    },
  };
}
