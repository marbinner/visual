import type { GL } from '../types.ts';
import { type CloudDriver, uniforms } from './index.ts';

const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec3 point;
uniform vec4 f[4];
out vec4 ink;
void main(){
 vec4 p=vec4(point,1);
 vec2 pos=vec2(dot(f[0],p),dot(f[1],p));
 gl_Position=vec4(pos*f[2].xy+vec2(-1,1),0,1);
 gl_PointSize=2.0*f[2].w*f[2].z;
 bool hit=abs(point.z-f[3].x)<=f[3].y;
 vec3 rgb=hit?vec3(255,196,119):vec3(79,190,249);
 ink=vec4(rgb/255.0,hit?min(0.98,3.0*f[3].z):f[3].z);
}`;
const fragment = `#version 300 es
precision highp float;
in vec4 ink;
out vec4 color;
void main(){
 float a=ink.a*(1.0-smoothstep(0.45,1.0,length(2.0*gl_PointCoord-1.0)));
 color=vec4(ink.rgb*a,a);
}`;
export function webgl({ gl, program: compile, canvas }: GL): CloudDriver {
  const program = compile(vertex, fragment);
  gl.useProgram(program);
  const matrix = gl.getUniformLocation(program, 'f[0]');
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.clearColor(13 / 255, 26 / 255, 47 / 255, 1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  let count = 0;
  return {
    upload(points) {
      gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
      count = points.length / 3;
    },
    draw(frame) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4fv(matrix, uniforms(frame));
      gl.drawArrays(gl.POINTS, 0, count);
    },
  };
}
