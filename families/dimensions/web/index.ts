import { chart, panels, mint, gold, purple, fmt, pct, type Chart } from '../../../rendering/chart.ts';
import { contour, unit, cloud } from '../../../rendering/linear.ts';
import { lab, slider, snap, handles } from '../../../runtime/lab.ts';
import { memo } from '../../../runtime/model.ts';
import { contract as rules, settings, dimension, radii } from './model.ts';

const parameters = { d: dimension, width: slider('Half-width', 'w', 1, 0.01, 3, 0.01) };
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const data = radii(model);
  const disk = memo((seed: number, d: number, count: number) => {
    const { values } = data(seed, d, count);
    const n = Math.min(values.length, 6000);
    const x = new Float32Array(n),
      y = new Float32Array(n);
    // A golden-angle layout encodes only the measured lengths.
    for (let i = 0; i < n; i++) {
      const a = i * 2.399963229728653;
      x[i] = values[i] * Math.cos(a);
      y[i] = values[i] * Math.sin(a);
    }
    return { x, y };
  });
  let h: Chart;
  return (s) => {
    const { d, count, seed, width } = s;
    const { values, ref, range, hist, mode, info } = data(seed, d, count);
    const { x, y } = disk(seed, d, count);
    const low = Math.max(0, ref - width),
      high = ref + width;
    const prob = model.region(d, low, high);
    let inside = 0;
    for (const r of values) if (r >= low && r <= high) inside++;
    const move = (r: number) => set('width', snap(parameters.width, Math.abs(r - ref)));
    return {
      title: 'Shell around √d',
      metrics: [
        ['Reference radius', fmt(ref)],
        ['Relative half-width', pct(width / ref)],
        ['Inside shell', pct(prob)],
        ['Observed', pct(inside / count)],
      ],
      formula: 'P(' + fmt(low, 2) + ' ≤ R ≤ ' + fmt(high, 2) + ') = ' + pct(prob),
      evidence: inside + ' of ' + count + ' vectors inside · ' + info,
      hint: 'Drag either gold boundary',
      hit: (at) =>
        handles(at, h, [
          [low, move],
          [high, move],
        ]),
      draw(frame) {
        const [first, second] = panels(frame, 0.48, true);
        const bound = ref + 3;
        const c = chart(frame, first, {
          title: 'Lengths around the origin',
          info: 'd = ' + d,
          x: [-bound, bound],
          y: [-bound, bound],
          equal: true,
          axes: false,
        });
        c.ctx.beginPath();
        c.ctx.arc(c.px(0), c.py(0), high * c.scaleX, 0, Math.PI * 2);
        c.ctx.arc(c.px(0), c.py(0), low * c.scaleX, 0, Math.PI * 2, true);
        c.ctx.fillStyle = gold + '24';
        c.ctx.fill('evenodd');
        cloud(c, x, y);
        contour(c, unit, ref, purple, [0, 0], 1.4, true);
        for (const r of [low, high]) contour(c, unit, r, gold);
        c.marker(0, 0, mint, 3.7);
        c.end();
        h = chart(frame, second, {
          x: range,
          y: [0, 1.16 * Math.max(hist.peak, model.radial(d, mode))],
          title: 'Density of length R',
          info: pct(prob),
          color: gold,
        });
        const pdf = (r: number) => model.radial(d, r);
        hist.draw(h);
        h.curve(pdf, mint);
        h.curve(pdf, gold, 2, low, high, false, gold + '42');
        h.line(ref, 0, ref, h.y1, purple, 1.6, true);
        for (const r of [low, high]) {
          h.line(r, 0, r, h.y1, gold);
          h.marker(r, pdf(r));
        }
        h.end();
      },
    };
  };
});
