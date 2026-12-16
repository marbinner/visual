// Stable Wasm IDs. Menu order can change independently of the model.
export const processIds = {gaussian:0,symmetric:1,bridge:2};

export const config = {
  views: {'2d':'Planar paths', '3d':'Spatial paths'},
  parameters: {
    kind: {label:'Process', options:['gaussian','symmetric','bridge'],
      labels:['Gaussian walk','Symmetric walk','Brownian bridge'], value:'gaussian'},
    sigma: {label:'Volatility', symbol:'σ', min:0.1, max:2.5, step:0.01, value:1},
    drift: {label:'Drift along x', symbol:'μ', min:-2, max:2, step:0.01, value:0},
  },
  display: {
    radius: {label:'RMS radius', value:true},
    tips: {label:'Endpoints', value:true},
    count: {label:'Paths', options:[1,8,24,64,128,256], value:24},
  },
  seeded: true,
  timeline: {last:256, rate:32, start:184},
};
