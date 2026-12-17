// How often do paired runs reach an energy sublevel set?
import {
  blue,
  chart,
  dim,
  gold,
  limit,
  mint,
  purple,
  white,
  type Surface,
} from '../../../../rendering/chart.ts';
import type { Bounds } from '../../../../rendering/projection.ts';
import type { CreateContext } from '../../../../runtime/api.ts';
import { background } from '../background.ts';
import { box, key, label } from '../draw.ts';
import { percent } from '../rules.ts';
import { button, element, text } from '../ui.ts';
import { argumentsFor, last, trials, type Model, type State, type Run } from './model.ts';

const series = [
  ['inside', 'Inside now', blue],
  ['greedy', 'Greedy', purple],
  ['hit', 'Ever hit', mint],
] as const;

// B is the subgraph of states with cost <= target. A running OR distinguishes
// a first visit to B from being inside B at the current deadline.
export function frequencies(costs: Uint16Array, target: number) {
  const inside = new Uint8Array(last + 1),
    greedy = new Uint8Array(last + 1),
    hit = new Uint8Array(last + 1);
  let k = 0;
  for (let i = 0; i < trials; i++) {
    let reached = 0;
    for (let t = 0; t <= last; t++) {
      const good = +(costs[k++] <= target);
      inside[t] += good;
      greedy[t] += +(costs[k++] <= target);
      reached |= good;
      hit[t] += reached;
    }
  }
  return { inside, greedy, hit };
}

export function comparison(host: CreateContext<Model, State>, tools: HTMLElement) {
  const { pause, set } = host;
  let compute: ReturnType<typeof background> | undefined;
  let prior: Uint16Array | undefined,
    lastGoal = -1;
  let stats: ReturnType<typeof frequencies> | undefined;
  let active = false;
  const toggle = () => {
    pause();
    set('comparison', active ? 'single' : 'batch');
  };
  const buttonMode = button('64 runs', toggle, 'Compare one run with 64 paired runs (w)');
  buttonMode.className = 'sa-compare';
  const target = element('label');
  target.className = 'sa-target';
  const caption = element('span');
  const input = element('input');
  input.type = 'range';
  input.step = '1';
  input.setAttribute('aria-label', 'Maximum cost for success');
  input.oninput = () => {
    pause();
    set('threshold', input.valueAsNumber);
  };
  target.append(caption, input);
  tools.prepend(buttonMode, target);

  function prepare(s: Readonly<State>, run: Run) {
    active = s.comparison === 'batch';
    target.hidden = !active;
    text(buttonMode, active ? 'One run' : '64 runs');
    buttonMode.setAttribute('aria-pressed', String(active));
    if (!active) return;
    compute ??= background(host);
    const costs = compute({ kind: 'batch', args: argumentsFor(run.kind, s) });
    if (costs && !(costs instanceof Uint16Array)) throw new Error('Expected integer search costs');
    const first = run.at(0, 'cost');
    const lower = run.reference;
    const upper = Math.max(first, lower + 1);
    const suggested = run.exact ? lower : Math.ceil(lower * 1.2);
    const goal = limit(s.threshold === -1 ? suggested : s.threshold, lower, upper);
    if (input.min !== String(lower)) input.min = String(lower);
    if (input.max !== String(upper)) input.max = String(upper);
    if (input.valueAsNumber !== goal) input.value = String(goal);
    input.style.setProperty('--fill', (100 * (goal - lower)) / (upper - lower) + '%');
    text(caption, 'E ≤ ' + goal);
    if (prior !== costs || lastGoal !== goal) {
      stats = costs ? frequencies(costs, goal) : undefined;
      prior = costs;
      lastGoal = goal;
    }
    const t = s.step,
      counts = stats;
    const unit = (n: number) => n + ' / ' + trials;
    const title = 'Target E ≤ ' + goal;
    const formula = counts
      ? 'Now ' + unit(counts.inside[t]) + '   ·   Hit ' + unit(counts.hit[t])
      : 'Running 64 pairs…';
    const evidence = counts
      ? 'Through step ' +
        t +
        ', ' +
        counts.hit[t] +
        ' of ' +
        trials +
        ' searches have reached cost ' +
        goal +
        ' or lower. ' +
        counts.inside[t] +
        ' inside now. The greedy count is ' +
        counts.greedy[t] +
        '.'
      : 'Computing 64 paired runs.';
    const metrics: [string, string][] = counts
      ? series.map(([id, name]) => [name, unit(counts[id][t])])
      : [['Trials', 'Computing…']];
    const description =
      'The diagram shows the first seed. The plot counts 64 paired runs. Greedy stays inside after its first hit.' +
      (run.exact
        ? ' The default target is the optimum.'
        : ' The default target is 20% above the bound, rounded up.');
    const summary = title + '. ' + evidence + ' ' + description;
    return {
      title,
      metrics,
      formula,
      evidence,
      description,
      summary,
      draw(frame: Surface, b: Bounds) {
        const { ctx } = frame;
        const { x, width, small, bottom } = box(b);
        const from = limit(t - Math.floor(s.span / 2), 0, last - s.span),
          to = from + s.span;
        const footer = small ? 63 : 98;
        const d = chart(
          frame,
          { ...b, h: b.h - footer },
          {
            title: 'Runs with E ≤ ' + goal,
            info: '64 seeds',
            color: gold,
            fixed: true,
            x: [from, to],
            xTicks: [0, 1, 2, 3, 4].map((i) => from + (i * s.span) / 4),
            y: [-2, trials + 2],
            yTicks: [0, 16, 32, 48, 64],
            yLabel: (v) => percent(v / trials, 0),
          },
        );
        if (!counts) {
          d.label((from + to) / 2, 32, 'Running 64 pairs…', white, 'center', 0);
          d.end();
          return d;
        }
        for (const [id, , color] of series) {
          d.run(
            s.span + 1,
            (i) => [from + i, counts[id][from + i]],
            color,
            id === 'inside' ? 1.4 : 2.3,
            id === 'greedy',
          );
        }
        d.line(t, 0, t, trials, white, 1.25, true);
        for (const [i, [id, , color]] of series.entries()) d.marker(t, counts[id][t], color, 5 - i);
        d.end();
        const y = b.y + b.h - footer;
        for (const [i, [id, name, color]] of series.entries()) {
          const xx = x + (i * width) / 3;
          key(ctx, xx, y + footer * 0.17, name, color, width / 3, small ? 10 : 12);
          label(
            ctx,
            unit(counts[id][t]),
            xx + 16,
            y + footer * 0.45,
            color,
            small ? 11 : 14,
            'left',
            width / 3 - 17,
            true,
            true,
          );
        }
        label(
          ctx,
          'At step ' +
            t +
            '   ·   ' +
            (counts.hit[t] - counts.inside[t]) +
            ' outside after an earlier hit',
          x + width / 2,
          bottom,
          dim,
          small ? 10 : 12,
          'center',
          width,
        );
        return d;
      },
    };
  }
  return { prepare, toggle };
}
