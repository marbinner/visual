import {
  chart,
  panels,
  fmt,
  night,
  mint,
  gold,
  purple,
  pct,
  type Chart,
} from '../../../rendering/chart.ts';
import { choice, slider, lab, snap } from '../../../runtime/lab.ts';
import { floats, memo } from '../../../runtime/model.ts';
import { contract as rules, settings, source, powers } from './model.ts';

const parameters = {
  a: choice('Power of X', [1, 2, 3, 4, 5], 2),
  b: choice('Power of Y', [0, 1, 2, 3, 4, 5], 2),
  rho: slider('Correlation', 'ρ', 0.6, -1, 1, 0.01),
  position: slider('Pairing position', '', 0, 0, 1, 0.001, (n) => pct(n, 1)),
};
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model, set }) => {
  const sample = source(model);
  const simulate = memo((seed: number, count: number, a: number, b: number, rho: number) => {
    const raw = sample(seed, count);
    const s = Math.sqrt(1 - rho * rho);
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const x = raw[i * 2],
        y = rho * x + s * raw[i * 2 + 1];
      sum += x ** a * y ** b;
    }
    return sum / count;
  });
  const size = memo((a: number, b: number) => floats(model, model.matchings(a, b, 0), 17)[0]);
  const matching = memo((a: number, b: number, j: number) =>
    floats(model, model.matchings(a, b, j), 17).slice(),
  );
  let diagram: Chart;
  return (s) => {
    const { a, b, rho } = s;
    const n = a + b,
      total = size(a, b);
    const j = total ? Math.round(s.position * (total - 1)) : 0;
    const info = matching(a, b, j);
    const cross = info.slice(1, 7);
    const edge = info.slice(7);
    let mixed = 0,
      answer = 0;
    for (let i = 0; i < n - 1 && total; i += 2) if (edge[i] < a && edge[i + 1] >= a) mixed++;
    const terms: string[] = [];
    for (let k = 0; k < cross.length; k++) {
      if (!cross[k]) continue;
      answer += cross[k] * rho ** k;
      terms.push(
        (k && cross[k] === 1 ? '' : String(cross[k])) + (k ? 'ρ' + (k > 1 ? powers(k) : '') : ''),
      );
    }
    const observed = simulate(s.seed, s.count, a, b, rho);
    const display = (v: number) => fmt(v, 4);
    const point = (i: number): [number, number] => [
      Math.sin((2 * Math.PI * i) / n),
      Math.cos((2 * Math.PI * i) / n),
    ];
    const next = () => set('position', snap(parameters.position, ((j + 1) % total) / (total - 1)));
    return {
      title: total ? 'Wick expansion' : 'Odd moment',
      metrics: [
        ['Pairings', String(total)],
        ['Selected term', total ? display(rho ** mixed) : '—'],
        ['Exact moment', display(answer)],
        ['Sample moment', display(observed)],
      ],
      formula:
        'E[X' +
        powers(a) +
        (b ? 'Y' + powers(b) : '') +
        '] = ' +
        (terms.join(' + ') || '0') +
        (total ? ' = ' + display(answer) : ''),
      evidence:
        'Sample average ' +
        display(observed) +
        ' over ' +
        s.count +
        ' pairs · Error ' +
        display(observed - answer),
      hint:
        total > 1
          ? 'Click for the next pairing'
          : total
            ? 'Only one pairing'
            : 'Odd numbers cannot pair up',
      disabled: total <= 1 ? ['position'] : [],
      hit: (at) => (total > 1 && diagram?.inside(at) ? { cursor: 'pointer', tap: next } : undefined),
      draw(frame) {
        const [first, second] = panels(frame, 0.5, true);
        diagram = chart(frame, first, {
          title: 'Paired factors',
          info: total ? j + 1 + ' / ' + total : 'No complete pairing',
          color: gold,
          x: [-1.35, 1.35],
          y: [-1.35, 1.35],
          axes: false,
          equal: true,
          fixed: true,
        });
        const rad = Math.max(6, Math.min(19, diagram.scaleX * 0.235));
        if (total)
          for (let i = 0; i < n; i += 2) {
            const f = edge[i],
              g = edge[i + 1];
            diagram.line(...point(f), ...point(g), f < a ? (g >= a ? gold : mint) : purple, 2.7);
          }
        for (let i = 0; i < n; i++) {
          const p = point(i);
          diagram.marker(...p, i < a ? mint : purple, rad);
          diagram.label(...p, i < a ? 'X' : 'Y', night, 'center', 0);
        }
        diagram.end();
        const end = Math.max(1, ...cross);
        const d = chart(frame, second, {
          title: 'Pairings by cross-pair count',
          info: total ? 'k = ' + mixed : 'Odd order',
          x: [-0.7, 5.7],
          y: [0, end * 1.31],
          xTicks: [0, 1, 2, 3, 4, 5],
          yTicks: end <= 3 ? Array.from({ length: end + 1 }, (_, i) => i) : undefined,
        });
        if (!total) d.label(2.5, 0.6, 'Every odd moment is zero', mint, 'center', 0);
        for (let i = 0; i < 6; i++)
          if (cross[i]) {
            d.rect(i - 0.34, 0, i + 0.34, cross[i], i === mixed ? gold + 'b9' : mint + 'ab');
            d.label(i, cross[i], String(cross[i]), i === mixed ? gold : mint, 'center', -9);
          }
        d.end();
      },
    };
  };
});
