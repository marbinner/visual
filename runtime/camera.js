export const clamp = (value,min,max) => Math.max(min,Math.min(max,value));
const defaults = view => ({
  angle:view==='3d' ? -0.48 : 0,
  tilt:view==='3d' ? 0.47 : 0,
  dx:0,dy:0,zoom:1,
});

export function cameras(view,params) {
  const all = {'2d':defaults('2d'),'3d':defaults('3d')};
  const cam = all[view];
  function read(key, min,max) {
    const raw = params.get(key);
    if (raw && Number.isFinite(Number(raw))) cam[key] = clamp(Number(raw),min,max);
  }
  read('zoom',0.25,7);
  if (view==='3d') {
    read('angle',-2*Math.PI,2*Math.PI);
    read('tilt',0.12,1.45);
  } else {
    read('dx',-1,1);
    read('dy',-1,1);
  }
  return all;
}

export function snapshot(scene,state,cam) {
  const params = new URLSearchParams({v:scene.version,...state});
  const start = defaults(state.view);
  for (const key of Object.keys(start)) {
    if (cam[key]!==start[key]) params.set(key,String(Number(cam[key].toFixed(6))));
  }
  return '#/'+scene.id+'?'+params;
}

export function move(view,cam,w,h,dx,dy) {
  if (view==='3d') {
    cam.angle = (cam.angle + dx*0.008) % (Math.PI*2);
    cam.tilt = clamp(cam.tilt + dy*0.007,0.12,1.45);
  } else if (w && h) {
    cam.dx = clamp(cam.dx + dx/w,-1,1);
    cam.dy = clamp(cam.dy + dy/h,-1,1);
  }
}

export function fit(view,zoom) {
  return {...defaults(view),zoom:clamp(zoom,0.25,7)};
}
