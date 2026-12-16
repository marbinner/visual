import { chart, panels, fmt, mint, gold, purple, night } from '../../../../../rendering/chart.ts';
import { cloud, contour } from '../../../../../rendering/linear.ts';
import { sequence } from '../../../../../rendering/stats.ts';
import { lab, slider, choice } from '../../../../../runtime/lab.ts';
import { coordinateDraws, floats } from '../../../../../runtime/model.ts';
import { contract as rules, settings, correlation } from '../../model.ts';

const parameters = {
  show: choice('Scatterplot', ['marginal', 'residual'], 'marginal', ['Original pair', 'Control for Z']),
  a: slider('Corr(X, Z)', 'a', 0.8, -0.95, 0.95, 0.01),
  b: slider('Corr(Y, Z)', 'b', 0.7, -0.95, 0.95, 0.01),
  partial: slider('Corr(X, Y | Z)', 'r', 0, -0.95, 0.95, 0.01),
};
export const { config, contract, create } = lab({ ...settings, parameters }, rules, ({ model }) => {
  const source = coordinateDraws(model);
  return (s) => {
    const { a, b, partial: r } = s;
    const p = Math.sqrt(1 - a * a),
      q = Math.sqrt(1 - b * b);
    const raw = source(s);
    const k = floats(model, model.precision(a, b, r), 9);
    const marginal = a * b + p * q * r;
    const cond = s.show === 'residual';
    const rho = cond ? r : marginal;
    const x = sequence(s.count, (i) => (cond ? raw[3 * i] : a * raw[3 * i + 2] + p * raw[3 * i]));
    const y = sequence(s.count, (i) => {
      const v = r * raw[3 * i] + Math.sqrt(1 - r * r) * raw[3 * i + 1];
      return cond ? v : b * raw[3 * i + 2] + q * v;
    });
    const empirical = correlation(x, y);
    const entry = (v: number) => (Math.abs(v) < 1e-7 ? '0' : fmt(v, 2));
    return {
      title: r === 0 ? 'X ⟂ Y given Z' : 'Direct dependence',
      metrics: [
        ['Corr(X, Y)', fmt(marginal)],
        ['Corr(X, Y | Z)', fmt(r)],
        ['Precision K₁₂', entry(k[1])],
        ['Sample r', fmt(empirical)],
      ],
      formula: { symbol: 'K', rows: [0, 3, 6].map((i) => Array.from(k.subarray(i, i + 3), entry)) },
      evidence:
        'Observed ' +
        fmt(empirical) +
        ' · Expected ' +
        fmt(rho) +
        ' for the ' +
        (cond ? 'standardized residuals' : 'original pair'),
      draw(frame) {
        const [one, two] = panels(frame, 0.45, true);
        const c = chart(frame, one, {
          title: 'Partial correlations',
          info: 'X · Y · Z',
          x: [-1.6, 1.6],
          y: [-1.4, 1.4],
          axes: false,
          fixed: true,
        });
        const nodes = [
          [-1, -0.75],
          [1, -0.75],
          [0, 0.92],
        ] as const;
        const size = Math.min(c.box.w, c.box.h);
        for (const [i, j] of [
          [0, 1],
          [0, 2],
          [1, 2],
        ]) {
          const [x0, y0] = nodes[i],
            [x1, y1] = nodes[j];
          const w = -k[3 * i + j] / Math.sqrt(k[3 * i + i] * k[3 * j + j]);
          const color = w < 0 ? purple : mint;
          if (Math.abs(w) > 1e-7) c.line(x0, y0, x1, y1, color, 1 + 6 * Math.abs(w));
          const x = (x0 + x1) / 2,
            y = (y0 + y1) / 2;
          const label = Math.abs(w) > 1e-7 ? fmt(w, 2) : 'No edge';
          const delta = label === 'No edge' ? 31 : 24;
          c.rect(
            x - delta / c.scaleX,
            y - 10 / c.scaleY,
            x + delta / c.scaleX,
            y + 10 / c.scaleY,
            night,
          );
          c.label(x, y, label, Math.abs(w) > 1e-7 ? color : gold, 'center', 0);
        }
        nodes.forEach(([x, y], i) => {
          c.marker(x, y, i === 2 ? purple : gold, Math.min(22, size * 0.103));
          c.label(x, y, 'XYZ'[i], night, 'center', 0);
        });
        c.end();
        const d = chart(frame, two, {
          title: cond ? 'Standardized residuals' : 'X and Y',
          info: 'ρ = ' + fmt(rho, 2),
          x: [-3.45, 3.45],
          y: [-3.45, 3.45],
          equal: true,
        });
        cloud(d, x, y);
        contour(d, [1, 0, rho, Math.sqrt(1 - rho * rho)], 2);
        d.end();
      },
    };
  };
});
