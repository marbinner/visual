export const contours = [
  {mass: 0.50, color: '#ffcb72'},
  {mass: 0.90, color: '#6ce7d4'},
  {mass: 0.99, color: '#91a6ff'},
];

export function frame(w,h,dpr,state,cam) {
  const {rho,sx,sy,view} = state;
  const surface = view === '3d';
  const cx = w * (0.5 + cam.dx);
  const cy = h * ((surface ? 0.635 : 0.515) + cam.dy);
  const fit = Math.min((w-48)/8.7, (h-136)/6.55);
  const scale = fit * cam.zoom * (surface ? 0.88 : 1);
  const c = Math.cos(cam.angle), s = Math.sin(cam.angle);
  const tilt = surface ? Math.sin(cam.tilt) : 1;
  const xx = c*scale, xy = -s*scale*tilt;
  const yx = -s*scale, yy = -c*scale*tilt;
  const tail = sy * Math.sqrt(1-rho*rho);
  // Map independent unit normals to screen coordinates, including projection.
  const x = [xx*sx + yx*sy*rho, xy*sx + yy*sy*rho];
  const y = [yx*tail, yy*tail];
  return {w,h,dpr,cx,cy,xx,xy,yx,yy,x,y,scale,surface,tilt,
    peak: surface ? Math.min(h * 0.46, w * 0.38) * Math.cos(cam.tilt) * cam.zoom : 0};
}

export function drawGrid(ctx, f, state) {
  const {w,h,cx,cy,xx,xy,yx,yy,x,y,scale,surface} = f;
  ctx.clearRect(0,0,w,h);
  ctx.save();
  ctx.translate(cx,cy);
  const draw = (x1,y1,x2,y2) => {
    ctx.beginPath(); ctx.moveTo(x1,y1); ctx.lineTo(x2,y2); ctx.stroke();
  };
  const step = scale < 16 ? 5 : scale < 36 ? 2 : scale > 155 ? 0.5 : 1;
  const span = surface ? 4.5 : (w+h+Math.abs(cx)+Math.abs(cy))/scale;
  const limit = Math.floor(span / step);
  ctx.lineWidth = 1;
  ctx.font = '11px ui-monospace, monospace';
  for (let n=-limit; n<=limit; n++) {
    const k = n * step;
    ctx.strokeStyle = k === 0 ? '#617a98a6' : '#7396bd27';
    draw(xx*k-yx*span,xy*k-yy*span,xx*k+yx*span,xy*k+yy*span);
    draw(yx*k-xx*span,yy*k-xy*span,yx*k+xx*span,yy*k+xy*span);
    if (!surface && n !== 0) {
      ctx.fillStyle = '#829ab5';
      if (cy > 84 && cy < h-85 && cx+xx*k > 14 && cx+xx*k < w-14) {
        ctx.textAlign = 'center'; ctx.fillText(k,xx*k,18);
      }
      if (cy+yy*k > 78 && cy+yy*k < h-62) {
        ctx.textAlign = 'right'; ctx.fillText(k,-10,yy*k+4);
      }
    }
  }
  ctx.fillStyle = '#c1d4eb';
  ctx.textAlign = 'center';
  ctx.font = 'italic 17px Georgia, serif';
  if (surface) {
    ctx.fillText('x',xx*4.8,xy*4.8);
    ctx.fillText('y',yx*4.8,yy*4.8);
  } else {
    if (cy > 84 && cy < h-65) ctx.fillText('x', w-cx-18, -10);
    ctx.fillText('y', 13, (cx < 340 ? 81 : 28)-cy);
  }
  ctx.transform(x[0],x[1],y[0],y[1],0,0);
  const fog = ctx.createRadialGradient(0,0,0,0,0,3.8);
  fog.addColorStop(0, state.points ? '#0cacc977' : '#0cacc9cc');
  fog.addColorStop(0.55, '#1c6bd044');
  fog.addColorStop(1, '#1c6bd000');
  ctx.fillStyle = fog;
  ctx.fillRect(-4,-4,8,8);
  ctx.restore();
  if (surface) drawSurface(ctx, f);
}

export function drawInk(ctx, f, state, model) {
  const {w,h,cx,cy,x,y,peak,surface} = f;
  ctx.clearRect(0,0,w,h);
  if (state.contours) {
    for (const {mass,color} of contours) {
      const r = model.radius(mass);
      ctx.save();
      // At the radius enclosing mass p, density is 1-p times the peak.
      ctx.transform(x[0],x[1],y[0],y[1],cx,cy-peak*(1-mass));
      ctx.beginPath();
      const start = surface ? Math.atan2(-x[1],y[1]) : 0;
      ctx.arc(0,0,r,start,start+(surface ? Math.PI : 2*Math.PI));
      ctx.restore();
      ctx.strokeStyle = color; ctx.lineWidth = surface ? 2.4 : 1.65;
      ctx.shadowColor = '#08162a'; ctx.shadowBlur = 4;
      ctx.stroke(); ctx.shadowBlur = 0;
    }
  }
}

// Back-to-front slices at constant camera depth. Factor the projected
// covariance in screen coordinates so each slice follows the same samples.
function drawSurface(ctx, {cx,cy,x,y,peak}) {
  const depth = Math.hypot(x[1],y[1]);
  const skew = -(x[0]*x[1] + y[0]*y[1]) / depth;
  const width = Math.abs(x[0]*y[1] - x[1]*y[0]) / depth;
  const gradient = ctx.createLinearGradient(0,cy-peak,0,cy+depth*2);
  gradient.addColorStop(0, '#ffdc80');
  gradient.addColorStop(0.28, '#63e0cd');
  gradient.addColorStop(0.6, '#3a9ee7');
  gradient.addColorStop(1, '#556de9');
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 1.25;
  ctx.strokeStyle = gradient;
  ctx.fillStyle = '#0f213bec';
  const rows = Math.max(18, Math.min(40, Math.round(depth * 1.3)));
  for (let i=rows; i>=-rows; --i) {
    const v = i*3.2/rows;
    const bound = Math.sqrt(3.25**2-v*v);
    const base = cy - depth*v;
    const center = cx + skew*v;
    ctx.beginPath();
    for (let j=-80; j<=80; j++) {
      const u = bound*j/80;
      const z = Math.exp(-0.5*(u*u + v*v));
      ctx.lineTo(center + width*u, base - peak*z);
    }
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
