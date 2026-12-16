// Opt-in measurement, separate from correctness tests on shared CI runners.
import {parseArgs} from 'node:util';
import {chromium,firefox} from 'playwright';
import {preview} from './serve.mjs';

const {values} = parseArgs({options:{
  browser:{type:'string', default:'firefox'},
  dpr:{type:'string', default:'1'},
  frames:{type:'string', default:'120'},
  headed:{type:'boolean'},
  json:{type:'boolean'},
}});
const engine = new Map([['firefox',firefox],['chromium',chromium]]).get(values.browser);
const frames = Number(values.frames);
if (!engine || !Number.isInteger(frames) || frames < 2 || !(Number(values.dpr)>0)) {
  throw new Error('Use --browser firefox or chromium, --frames >= 2 and a positive --dpr');
}

// Run the entire replay in the browser so driver round trips do not count
// towards the frame time. Use the same input handlers as the interactive UI.
async function replay({motion, count, frames}) {
  const el = id => document.getElementById(id);
  const view = el('viewport');
  const slider = el('rho');
  const canvas = el('plot');
  const request = window.requestAnimationFrame;
  const next = () => new Promise(resolve => request.call(window,resolve));
  el('reset').click();
  el('count').value = count;
  el('count').dispatchEvent(new Event('change'));
  if (motion === 'orbit' || motion === '3D slider') document.querySelector('[data-view="3d"]').click();
  await next();
  await next();

  const warmup = 20;
  const times = [], draws = [];
  // Time the site's callbacks, excluding this benchmark's own animation loop.
  window.requestAnimationFrame = callback => request.call(window,time => {
    const start = performance.now();
    callback(time);
    times.push(time);
    draws.push(performance.now() - start);
  });
  try {
    for (let i=0; i<warmup+frames; i++) {
      if (motion.endsWith('slider')) {
        slider.value = (0.84*Math.sin(i*Math.PI/32)).toFixed(2);
        slider.dispatchEvent(new Event('input'));
      } else {
        const key = motion === 'orbit' || i%24 < 12 ? 'h' : 'l';
        view.dispatchEvent(new KeyboardEvent('keydown',{key}));
      }
      await next();
    }
  } finally {
    window.requestAnimationFrame = request;
  }
  if (draws.length !== warmup+frames) throw new Error('Expected one plot update per input');
  return {
    motion, count, renderer:el('renderer').innerText.trim(), bitmap:[canvas.width,canvas.height],
    intervals:times.slice(warmup).map((t,i) => t-times[warmup+i-1]), draws:draws.slice(warmup),
  };
}

const p95 = times => +[...times].sort((a,b) => a-b)[Math.ceil(times.length*0.95)-1].toFixed(2);
const viewport = {width:1440,height:900};
const site = process.env.VISUAL_URL ? null : await preview();
let browser;
try {
  browser = await engine.launch({
    headless:!values.headed,
    ...(engine === chromium ? {chromiumSandbox:true} : {}),
  });
  const page = await browser.newPage({viewport,deviceScaleFactor:Number(values.dpr)});
  const errors = [];
  page.on('pageerror',error => errors.push(error.message));
  await page.goto(process.env.VISUAL_URL || site.url);
  await page.locator('#loading').waitFor({state:'hidden'});
  const measurements = [];
  for (const count of [10_000,100_000]) {
    for (const motion of ['2D slider','pan','orbit','3D slider']) {
      const result = await page.evaluate(replay,{motion,count,frames});
      if (errors.length) throw new Error(errors.join('\n'));
      measurements.push(result);
    }
  }
  const setup = {browser:values.browser,version:browser.version(),headed:!!values.headed,
    viewport,dpr:Number(values.dpr),frames};
  if (values.json) {
    console.log(JSON.stringify({setup,measurements}));
  } else {
    console.log(setup);
    console.table(measurements.map(({motion,count,renderer,bitmap,intervals,draws}) => ({
      motion, count, renderer, bitmap:bitmap.join('×'),
      updatesPerSec:+(frames*1000/intervals.reduce((a,b)=>a+b)).toFixed(1),
      p95IntervalMs:p95(intervals), p95CallbackMs:p95(draws),
    })));
  }
} finally {
  await browser?.close();
  site?.server.close();
}
