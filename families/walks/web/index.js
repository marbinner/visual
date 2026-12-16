import {config} from './config.js';
import {frame,statistics,paths,overlay} from './paths.js';
export {config};

export const renderers = {
  webgl2:async options=>(await import('./webgl.js')).webgl(options),
  webgpu:async options=>(await import('./webgpu.js')).webgpu(options),
};

export function create({model,readout,drawGrid,rename}) {
  const stride = model.steps()+1;
  if (stride!==config.timeline.last+1) throw new Error('Timeline does not match the model');
  readout.innerHTML = '<h2>RMS displacement</h2><dl class="metrics">'+
    '<dt>Observed</dt><dd></dd><dt>Theoretical</dt><dd></dd></dl>';
  const [observed,theoretical] = readout.querySelectorAll('dd');
  let key, data, stats, uploaded, process;

  return {
    // On slower, high-DPI devices allow single-pixel trails while moving.
    motionLimit() { return 1.15; },
    fit({sigma,drift,kind}) {
      return 2.5 / (Math.abs(drift)+(kind==='bridge' ? 1.5 : 2.5)*sigma);
    },
    describe(state) {
      const {count,seed,kind} = state;
      const next = [count,seed,kind].join('-');
      if (key!==next) {
        const index = config.parameters.kind.options.indexOf(kind);
        const address = model.generate(count,seed,index);
        if (!address) throw new Error('Cannot generate these paths');
        data = new Float32Array(model.memory.buffer,address,count*stride*4);
        key = next;
        uploaded = null;
      }
      if (process!==kind) {
        process = kind;
        if (kind==='bridge') rename('drift','Target along x','x₁');
        else rename('drift','Drift along x','μ');
      }
      stats = statistics(data,stride,state);
      observed.textContent = stats.observed.toFixed(3);
      theoretical.textContent = stats.theoretical.toFixed(3);
      return {
        note:'t = '+stats.t.toFixed(3)+(kind==='bridge' ? '  ·  Target at x = '+state.drift.toFixed(2) : ''),
        summary:count+' paths at step '+state.step+'. The gold line follows one path. '+
          'Root mean square distance from the origin is '+observed.textContent+
          ', compared to '+theoretical.textContent+' in theory.',
      };
    },
    draw({renderer,ctx,state,camera,w,h,dpr}) {
      const f = frame(w,h,dpr,state,camera);
      const opacity = Math.min(0.8,0.62*Math.sqrt(24/state.count));
      if (renderer.gpu) {
        if (uploaded!==renderer.name) {
          renderer.upload(data.subarray(stride*4));
          uploaded = renderer.name;
        }
        renderer.draw(f,stride,state.count,stats.t,opacity);
      } else {
        paths(ctx,f,data,stride,state,opacity);
      }
      drawGrid(ctx,f);
      overlay(ctx,f,data,stride,state,stats.theoretical);
    },
  };
}
