// Families supply shader and drawing code. The host owns the device, canvas
// and fallback order. Each failed or replaced attempt releases its resources.
function link(gl,vertex,fragment) {
  const program = gl.createProgram();
  for (const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    gl.attachShader(program,shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  return program;
}

export function connect({renderers={},model,signal,activate,fail}) {
  const order = ['webgpu','webgl2','canvas'];
  const names = {webgpu:'WebGPU',webgl2:'WebGL2',canvas:'Canvas'};
  const preference = new URLSearchParams(location.search).get('renderer');
  const ink = document.getElementById('ink');
  let current;
  function release() {
    if (!current) return;
    const {canvas,device,context,gl,driver,events} = current;
    current = null;
    events.abort();
    driver?.dispose?.();
    context?.unconfigure();
    device?.destroy();
    if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
    canvas.width = canvas.height = 1;
  }
  signal.addEventListener('abort',()=>{
    release();
    ink.width = ink.height = 1;
  },{once:true});

  async function attempt(first) {
    for (let i=first;i<order.length && !signal.aborted;i++) {
      const kind = order[i];
      const make = renderers[kind];
      if (kind!=='canvas' && !make) continue;
      const force = preference===kind;
      const canvas = document.createElement('canvas');
      canvas.id = 'plot';
      const resources = {canvas,events:new AbortController()};
      current = resources;
      const options = {signal:resources.events.signal,once:true};
      let lost = false, ready = false;
      function onLoss() {
        lost = true;
        if (current!==resources || !ready || signal.aborted) return;
        activate(null);
        release();
        attempt(i+1).catch(fail);
      }
      try {
        if (kind==='webgpu') {
          const adapter = await navigator.gpu?.requestAdapter();
          if (!adapter || signal.aborted || (!force && adapter.info?.isFallbackAdapter)) continue;
          const device = await adapter.requestDevice();
          if (signal.aborted) { device.destroy(); return; }
          resources.device = device;
          device.lost.then(onLoss);
          device.addEventListener('uncapturederror',onLoss,options);
          resources.format = navigator.gpu.getPreferredCanvasFormat();
          resources.context = canvas.getContext('webgpu');
          resources.context.configure({device,format:resources.format,alphaMode:'opaque'});
        } else if (kind==='webgl2') {
          const gl = resources.gl = canvas.getContext('webgl2',{
            alpha:false,antialias:false,depth:false,stencil:false,failIfMajorPerformanceCaveat:!force,
          });
          if (!gl) continue;
          // Some Linux drivers accept failIfMajorPerformanceCaveat for software GL.
          if (!force && /llvmpipe|softpipe|swiftshader|swrast|software rasterizer/i.test(gl.getParameter(gl.RENDERER))) continue;
          resources.program = (vertex,fragment)=>link(gl,vertex,fragment);
          canvas.addEventListener('webglcontextlost',onLoss,options);
        }
        const gpu = kind!=='canvas';
        const ctx = gpu ? ink.getContext('2d') : canvas.getContext('2d',{alpha:false});
        const driver = make ? await make({...resources,model,ctx}) : {};
        if (lost || signal.aborted) { driver?.dispose?.(); continue; }
        resources.driver = driver;
        ink.hidden = !gpu;
        document.getElementById('plot').replaceWith(canvas);
        ready = true;
        activate({...driver,canvas,ctx,gpu,name:names[kind]});
        return;
      } catch (error) {
        if (signal.aborted) return;
        if (kind==='canvas') throw error;
        console.warn(names[kind]+' initialization failed',error);
      } finally {
        if (!ready && current===resources) release();
      }
    }
  }
  attempt(Math.max(0,order.indexOf(preference))).catch(fail);
}
