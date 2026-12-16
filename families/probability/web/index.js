import {frame,drawInk,contours} from './plot.js';
import {software} from './software.js';
export {config} from './config.js';

export const renderers = {
  canvas:software,
  webgl2:async options=>(await import('./webgl.js')).webgl(options),
  webgpu:async options=>(await import('./webgpu.js')).webgpu(options),
};

function radius(count,w) {
  const size = (w<550 ? 1.3 : 1.8)*Math.pow(10000/count,0.25);
  return Math.max(0.85,Math.min(2.7,size));
}

export function create({model,readout,legend,drawGrid}) {
  readout.innerHTML = '<h2>Covariance</h2><div class="matrix" aria-label="Covariance matrix">'+
    '<em>Σ =</em><div><span></span><span></span><span></span><span></span></div></div>';
  const cells = readout.querySelectorAll('.matrix span');
  legend.setAttribute('aria-label','Enclosed probability');
  legend.title = 'Probability enclosed by each contour';
  for (const {mass,color} of contours) {
    const label = document.createElement('span');
    const line = document.createElement('i');
    line.style.setProperty('--color',color);
    label.append(line,Math.round(mass*100)+'%');
    legend.append(label);
  }
  let sampleKey, uploaded;
  return {
    change(state,name) {
      if (name==='count' || name==='seed') state.points = true;
    },
    fit({sx,sy,view}) {
      const zoom = Math.min(1.35/sx,0.95/sy);
      return view==='3d' ? Math.min(1,zoom) : zoom;
    },
    describe({sx,sy,rho,count,view,points,contours}) {
      legend.hidden = !contours;
      const cov = sx*sy*rho;
      const values = [sx*sx,cov,cov,sy*sy];
      cells.forEach((cell,i)=>{
        const text = values[i].toFixed(2);
        if (cell.textContent!==text) cell.textContent = text;
      });
      const peak = 1/(2*Math.PI*sx*sy*Math.sqrt(1-rho*rho));
      return {
        note:view==='3d' ? 'Height relative to peak density ('+peak.toFixed(3)+')' : '',
        summary:'Centered bivariate Gaussian with correlation '+rho+' and standard deviations '+
          sx+' and '+sy+'. '+(points ? count : 0)+' samples shown.',
      };
    },
    motionLimit({points,count},w) {
      // Dense clouds on slower devices can use the single-pixel dot path.
      return points && count>=50_000 ? 0.84/radius(count,w) : Infinity;
    },
    draw({renderer,ctx,state,camera,w,h,dpr}) {
      const {count,seed,points} = state;
      const f = frame(w,h,dpr,state,camera);
      const key = seed+'-'+count;
      if (points && (key!==sampleKey || uploaded!==renderer.name)) {
        const at = model.sample(count,seed);
        if (!at) throw new Error('Sample size exceeds the model limit');
        renderer.upload?.(new Float32Array(model.memory.buffer,at,count*3));
        sampleKey = key;
        uploaded = renderer.name;
      }
      const alpha = points ? (f.surface ? 0.23 : 0.67)*Math.min(1,Math.sqrt(10000/count)) : 0;
      renderer.draw(f,radius(count,w),alpha);
      drawGrid(ctx,f);
      drawInk(ctx,f,state,model);
    },
  };
}
