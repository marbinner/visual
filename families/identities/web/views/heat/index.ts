import { chart, panels, fmt, mint, purple, gold, type Chart } from '../../../../../rendering/chart.ts';
import { histogram, sequence } from '../../../../../rendering/stats.ts';
import { lab, slider, handles, snap } from '../../../../../runtime/lab.ts';
import { memo } from '../../../../../runtime/model.ts';
import { contract as rules, settings, source } from '../../model.ts';

const parameters = {
  separation: slider('Half separation', 'a', 1.7, 0, 3, 0.05),
  sigma: slider('Initial SD', 'σ', 0.45, 0.2, 1, 0.05),
  diffusion: slider('Diffusivity', 'D', 0.7, 0.05, 1.5, 0.05),
  frequency: slider('Frequency', 'ω', 1.8, 0, 8, 0.01),
};
const timeline = {
  start: 30,
  last: 200,
  rate: 35,
  label: 'Diffusion time',
  format: (n: number) => 't = ' + (n / 100).toFixed(2),
};
export const { config, contract, create } = lab(
  { ...settings, parameters, timeline },
  rules,
  ({ model, set }) => {
    const samples = source(model);
    const state = memo((seed: number, count: number, a: number, sd: number, bound: number) => {
      const raw = samples(seed, count);
      const x = sequence(count, (i) => (raw[2 * i + 1] < 0 ? -a : a) + sd * raw[2 * i]);
      const hist = histogram(x, [-bound, bound], 76);
      return { x, hist };
    });
    let spectrum: Chart;
    return (s) => {
      const { separation: a, frequency: w, diffusion: D, sigma, seed, count } = s;
      const t = s.step / 100,
        variance = sigma ** 2 + 2 * D * t;
      const sd = Math.sqrt(variance),
        bound = a + 3.4 * Math.sqrt(sigma ** 2 + 4 * D);
      const { hist, x } = state(seed, count, a, sd, bound);
      const f = (v: number) => (x: number) =>
        (model.density((x + a) / v) + model.density((x - a) / v)) / (2 * v);
      const initial = (w: number) => Math.cos(a * w) * Math.exp(-0.5 * sigma * sigma * w * w);
      const attenuation = (w: number) => Math.exp(-D * t * w * w);
      const coefficient = (w: number) => initial(w) * attenuation(w);
      let real = 0;
      for (const value of x) real += Math.cos(value * w);
      return {
        title: 'Heat flow',
        metrics: [
          ['Component SD', fmt(sd)],
          ['Total variance', fmt(variance + a * a)],
          ['Attenuation', fmt(attenuation(w), 4)],
          ['Real transform', fmt(coefficient(w), 4)],
        ],
        formula:
          'v(t) = ' + fmt(variance, 4) + '   ·   φₜ(' + fmt(w, 2) + ') = ' + fmt(coefficient(w), 4),
        evidence: 'Mean of cos(ωX) ' + fmt(real / count, 4) + ' · Theory ' + fmt(coefficient(w), 4),
        hint: 'Drag the gold frequency',
        hit: (at) =>
          handles(at, spectrum, [[w, (u) => set('frequency', snap(parameters.frequency, u))]]),
        draw(frame) {
          const [one, two] = panels(frame, 0.53);
          const original = f(sigma),
            peak = Math.max(original(a), original(0));
          const density = chart(frame, one, {
            title: 'Spatial density',
            info: 't = ' + t,
            x: [-bound, bound],
            y: [0, Math.max(hist.peak, peak) * 1.16],
          });
          hist.draw(density);
          density.curve(original, purple, 1.6, density.x0, density.x1, true);
          density.curve(f(sd), mint, 2.5);
          density.end();
          spectrum = chart(frame, two, {
            title: 'Real Fourier transform',
            info: 'ω = ' + w,
            color: gold,
            x: [-0.1, 8.1],
            y: [-1.1, 1.14],
          });
          spectrum.curve(initial, purple, 1.6, 0, spectrum.x1, true);
          spectrum.curve(coefficient, mint, 2.5, 0, spectrum.x1);
          spectrum.line(w, spectrum.y0, w, spectrum.y1, gold, 1.3);
          spectrum.line(w, initial(w), w, coefficient(w), gold, 3);
          spectrum.marker(w, initial(w), purple);
          spectrum.marker(w, coefficient(w), gold);
          spectrum.end();
        },
      };
    };
  },
);
