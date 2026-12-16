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
