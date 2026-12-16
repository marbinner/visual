export const contours = [
  {mass: 0.50, color: '#ffcb72'},
  {mass: 0.90, color: '#6ce7d4'},
  {mass: 0.99, color: '#91a6ff'},
];

export function frame(w,h,dpr,state,cam) {
  const {rho,sx,sy,view} = state;
  const surface = view === '3d';
  const cx = w * (0.5 + cam.dx);
  const cy = h * ((surface ? 0.63 : 0.5) + cam.dy);
  const fit = Math.max(1,Math.min((w-30)/9.4, (h-30)/7.1));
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

export function drawGrid(ctx, f) {
  const {w,h,cx,cy,xx,xy,yx,yy,scale,surface} = f;
  ctx.save();
  ctx.translate(cx,cy);
  const draw = (x1,y1,x2,y2) => {
    ctx.moveTo(x1,y1); ctx.lineTo(x2,y2);
  };
  const step = scale < 7 ? Math.ceil(36/scale) : scale < 16 ? 5 : scale < 36 ? 2 : scale > 155 ? 0.5 : 1;
  const span = surface ? 4.5 : Math.max(cx,w-cx,cy,h-cy)/scale;
  const limit = Math.floor(span / step);
  ctx.beginPath();
  ctx.strokeStyle = '#7396bd27';
  ctx.lineWidth = 1;
  for (let n=-limit; n<=limit; n++) {
    const k = n * step;
    if (!n) continue;
    draw(xx*k-yx*span,xy*k-yy*span,xx*k+yx*span,xy*k+yy*span);
    draw(yx*k-xx*span,yy*k-xy*span,yx*k+xx*span,yy*k+xy*span);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.strokeStyle = surface ? '#7396bd55' : '#809cba79';
  draw(-xx*span,-xy*span,xx*span,xy*span);
  draw(-yx*span,-yy*span,yx*span,yy*span);
  ctx.stroke();
  // Keep the tick labels out of the dense center of the sample cloud.
  ctx.textAlign = 'center';
  if (!surface) {
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillStyle = '#97acc6';
    ctx.strokeStyle = '#0d1a2f';
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    const tick = (k,x,y) => {
      ctx.strokeText(k,x,y);
      ctx.fillText(k,x,y);
    };
    for (let n=-limit; n<=limit; n++) {
      const k = n*step;
      if (cx+xx*k > 39 && cx+xx*k < w-18) tick(k,xx*k,h-cy-11);
      if (cy+yy*k > 16 && cy+yy*k < h-29) tick(k,19-cx,yy*k+4);
    }
  }
  ctx.fillStyle = '#c1d4eb';
  ctx.font = 'italic 17px Georgia, serif';
  if (surface) {
    ctx.fillText('x',xx*4.8,xy*4.8);
    ctx.fillText('y',yx*4.8,yy*4.8);
  } else {
    if (cy > 20 && cy < h-20) ctx.fillText('x', w-cx-18, -10);
    if (cx > 24 && cx < w-26) ctx.fillText('y', 13, 25-cy);
  }
  ctx.restore();
}

export function drawInk(ctx, f, state, model) {
  const {cx,cy,x,y,peak,surface} = f;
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
      ctx.strokeStyle = '#08162a70'; ctx.lineWidth = surface ? 4 : 3;
      ctx.stroke();
      ctx.strokeStyle = color; ctx.lineWidth = surface ? 2.4 : 1.65;
      ctx.stroke();
    }
  }
}
