export const palette = ['#ffc66f','#5be0d2','#73a8ff','#9e9afd','#59d0fa'];
export const color = path => path===0 ? palette[0] : palette[1+(path-1)%4];

export function frame(w,h,dpr,state,cam) {
  const {sigma,drift,view} = state;
  const surface = view==='3d';
  const cx = w*(0.5+cam.dx), cy = h*(0.5+cam.dy);
  const scale = Math.max(1,Math.min((w-32)/6.8,(h-32)/5.4))*cam.zoom;
  const c = Math.cos(cam.angle), s = Math.sin(cam.angle);
  const tilt = surface ? Math.sin(cam.tilt) : 1;
  const xx = c*scale, xy = -s*scale*tilt;
  const yx = -s*scale, yy = -c*scale*tilt;
  const zy = surface ? -Math.cos(cam.tilt)*scale : 0;
  // Transform a raw [x,y,z,t] vertex in one dot product per screen axis.
  const x = [xx*sigma,yx*sigma,0,xx*drift];
  const y = [xy*sigma,yy*sigma,zy*sigma,xy*drift];
  return {w,h,dpr,cx,cy,xx,xy,yx,yy,zy,scale,surface,x,y,extent:2.75};
}

export function statistics(data,stride,{view,drift,sigma,step,count,kind}) {
  const t = step/(stride-1);
  const dimensions = view==='3d' ? 3 : 2;
  let sum = 0;
  for (let path=0; path<count; path++) {
    const i = (stride*path+step)*4;
    const x = data[i]*sigma + drift*t;
    const y = data[i+1]*sigma;
    const z = dimensions===3 ? data[i+2]*sigma : 0;
    sum += x*x+y*y+z*z;
  }
  const variance = sigma*sigma*t*(kind==='bridge' ? 1-t : 1);
  const theoretical = Math.sqrt(dimensions*variance+(drift*t)**2);
  return {t,theoretical,observed:Math.sqrt(sum/count)};
}

function project(axis,p,i) {
  return axis[0]*p[i]+axis[1]*p[i+1]+axis[2]*p[i+2]+axis[3]*p[i+3];
}

function line(ctx,f,data,start,step) {
  ctx.beginPath();
  ctx.moveTo(f.cx,f.cy);
  const end = (start+step)*4;
  for (let i=start*4+4; i<=end; i+=4) {
    ctx.lineTo(f.cx+project(f.x,data,i),f.cy+project(f.y,data,i));
  }
  ctx.stroke();
}

export function paths(ctx,f,data,stride,{count,step},opacity) {
  ctx.fillStyle = '#0d1a2f';
  ctx.fillRect(0,0,f.w,f.h);
  ctx.save();
  // Firefox can stroke thin trails much faster than wide, joined lines.
  // Keep a minimum CSS width on high-DPI screens for legibility.
  const width = Math.max(0.85,Math.min(1.4,0.99/f.dpr));
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.globalAlpha = Math.min(1,opacity*Math.sqrt(1.4/width));
  for (let path=1;path<count;path++) {
    ctx.strokeStyle = color(path);
    line(ctx,f,data,path*stride,step);
  }
  ctx.restore();
}

export function overlay(ctx,f,data,stride,state,rms) {
  const {cx,cy,scale,zy} = f;
  const {count,step,kind,drift} = state;
  ctx.save();
  if (f.surface) {
    ctx.strokeStyle = '#8ca8cb65';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx,cy-zy*2.5);
    ctx.lineTo(cx,cy+zy*2.5);
    ctx.stroke();
    ctx.fillStyle = '#c1d4eb';
    ctx.font = 'italic 17px Georgia, serif';
    ctx.fillText('z',cx+7,cy+zy*2.5);
  }
  if (state.radius && rms>0) {
    // Orthographic projection of the theoretical RMS sphere's silhouette.
    ctx.beginPath();
    ctx.arc(cx,cy,scale*rms,0,2*Math.PI);
    ctx.setLineDash([5,5]);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = '#b5d2f69c';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  if (kind==='bridge') {
    ctx.strokeStyle = '#f5f8ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx+f.xx*drift,cy+f.xy*drift,7,0,2*Math.PI);
    ctx.stroke();
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0d1a2f99';
  ctx.lineWidth = 4;
  line(ctx,f,data,0,step);
  ctx.strokeStyle = color(0);
  ctx.lineWidth = 2;
  ctx.stroke();

  function dot(x,y,r,fill) {
    ctx.beginPath();
    ctx.arc(x,y,r,0,2*Math.PI);
    ctx.strokeStyle = '#0d1a2f';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (state.tips && step) {
    for (let path=count-1;path>=0;path--) {
      const i = (stride*path+step)*4;
      dot(cx+project(f.x,data,i),cy+project(f.y,data,i),path ? 3.1 : 4.2,color(path));
    }
  }
  dot(cx,cy,3.4,'#f5f8ff');
  ctx.restore();
}
