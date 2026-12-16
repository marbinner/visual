import {uniforms} from './uniforms.js';

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 a;
layout(location=1) in vec4 b;
uniform vec4 f[8];
out vec3 tint;
out float edge;
vec2 project(vec4 p) {
  return vec2(dot(f[0],p),dot(f[1],p));
}
void main() {
  if (a.w >= f[3].x) {
    gl_Position = vec4(2.,2.,0.,1.);
    return;
  }
  vec2 delta = project(b-a);
  vec2 dir = delta / max(0.00001,length(delta));
  float u = float(gl_VertexID & 1);
  float v = float(gl_VertexID >> 1)*2.-1.;
  edge = v*(0.7+0.5/f[3].z);
  vec2 p = f[2].xy + project(a) + delta*u + dir*(u-0.5)*0.8 + vec2(-dir.y,dir.x)*edge;
  gl_Position = vec4(p*f[2].zw+vec2(-1.,1.),0.,1.);
  tint = f[4+(gl_InstanceID/int(f[3].w))%4].rgb;
}`;

const fragment = `#version 300 es
precision highp float;
uniform vec4 f[8];
in vec3 tint;
in float edge;
out vec4 rgba;
void main() {
  float alpha = clamp((0.7-abs(edge))*f[3].z+0.5,0.,1.)*f[3].y;
  rgba = vec4(tint*alpha,alpha);
}`;

export function webgl({canvas,gl,program}) {
  const pipeline = program(vertex,fragment);
  gl.useProgram(pipeline);
  const frame = gl.getUniformLocation(pipeline,'f[0]');
  const update = uniforms();
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  for (const i of [0,1]) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i,4,gl.FLOAT,false,16,16*i);
    gl.vertexAttribDivisor(i,1);
  }
  gl.clearColor(13/255,26/255,47/255,1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  return {
    upload(data) { gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW); },
    draw(f,stride,count,t,opacity) {
      gl.viewport(0,0,canvas.width,canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      if (count===1 || !t) return;
      gl.uniform4fv(frame,update(f,stride,t,opacity));
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,(count-1)*stride-1);
    },
  };
}
