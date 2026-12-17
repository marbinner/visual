import { background, blue, gold, limit, mint, purple, type Chart } from '../../../../rendering/chart.ts';
import { clip, contains, heading } from '../../../../rendering/panels.ts';
import type { Bounds } from '../../../../rendering/projection.ts';
import type { CreateContext, Experiment } from '../../../../runtime/api.ts';
import { box, label, split } from '../draw.ts';
import { clockText, number, percent, signed } from '../rules.ts';
import { button, element, metrics, text, toolbar } from '../ui.ts';
import { comparison } from './batch.ts';
import type { Puzzle } from './board.ts';
import { history } from './history.ts';
import {
  boards,
  last,
  solver,
  type Board,
  type Model,
  type Run,
  type State,
  type Step,
} from './model.ts';

const colors = { current: blue, greedy: purple, record: mint, proposed: gold };
export function search(p: Puzzle) {
  return (host: CreateContext<Model, State>): Experiment<State> => {
    const { set, model, readout, pause } = host;
    host.legend.hidden = true;
    const simulate = solver(model, p.kind);
    const plot = history();
    const update = metrics(readout);
    let run: Run, k: Step, area: Bounds, chart: Chart;
    const seek = (n: number) => set('step', limit(k.t + n, 0, last));
    const select = (value: string) => {
      pause();
      set('board', value);
    };
    const preview = () => select(k.board === 'current' && k.t < last ? 'proposed' : 'current');
    const go = (t: number) => {
      select('current');
      set('step', t);
    };
    const best = () => go(run.at(last, 'record'));
    const climb = () => {
      const next = run.climb.find((i) => i > k.t) ?? run.climb[0];
      if (next !== undefined) go(next);
    };
    const bar = toolbar(host, 'current', boards, seek, last, { label: 'Show solution', select });
    const up = button('Climb', climb, 'Find the next accepted uphill move (u)');
    const status = element('span');
    status.className = 'sa-status';
    const end = button('End', () => go(last), 'Go to the end of this run (G)');
    end.className = 'sa-end';
    const jump = button('Best', best, 'Go to the best solution in this run (b)');
    bar.tools.append(up, jump, end, status);
    const compare = comparison(host, bar.tools);
    let batch: ReturnType<typeof compare.prepare>;
    const detail = element('p'),
      clock = element('p');
    detail.className = clock.className = 'sa-caption';
    readout.append(detail, clock);
    return {
      cameraSize: () => area,
      change(s, name) {
        if (name === 'instance' || name === 'count') s.threshold = -1;
      },
      describe(s) {
        run = simulate(s);
        k = run.frame(s.step, s.board as Board);
        bar.update(s.step);
        if (bar.menu.value !== k.board) bar.menu.value = k.board;
        bar.menu.options[1].disabled = k.t === last;
        end.disabled = s.step === last;
        up.disabled = run.climb.length === 0;
        const ref = run.exact ? 'Optimum' : 'Lower bound';
        const diff = k.best - run.reference;
        const same = diff === 0;
        const result = same ? 'Optimum reached' : diff + ' above ' + ref.toLowerCase();
        const extra = p.extra?.(run, k);
        const parts: [string, string][] = [
          ['Current', String(k.cost)],
          ['Best so far', k.best + ' at t = ' + k.record],
          ['Greedy', String(k.greedy)],
          [ref, String(run.reference)],
        ];
        if (extra) parts.push(extra);
        batch = compare.prepare(s, run);
        end.hidden = up.hidden = jump.hidden = !!batch;
        if (batch) update(batch.title, [...batch.metrics, [ref, String(run.reference)]]);
        else update(result, parts);
        text(
          detail,
          batch?.description ??
            'Resample keeps the problem and start fixed. Greedy tests the same edits and takes every tie or improvement.',
        );
        text(clock, clockText(s.schedule, s.half));
        text(
          status,
          'T = ' + number(k.temperature, 3) + '   ·   ' + (batch ? 'First seed ' + s.seed : result),
        );
        const decision = k.accepted ? 'accept' : 'reject';
        const trial =
          p.move(run, k) +
          '. Cost ' +
          k.cost +
          ' → ' +
          (k.cost + k.delta) +
          '. At T = ' +
          number(k.temperature, 3) +
          ', accept with probability ' +
          percent(k.chance, 2) +
          '. The draw is ' +
          number(k.u, 4) +
          ', so ' +
          decision +
          '.';
        const message = k.t === last ? 'The run has ended.' : trial;
        const evidence =
          batch?.evidence ??
          message +
            ' The lowest cost through step ' +
            k.t +
            ' is ' +
            k.best +
            ', first seen at step ' +
            k.record +
            '. Greedy has cost ' +
            k.greedy +
            '. ' +
            ref +
            ' ' +
            run.reference +
            '.';
        return {
          summary:
            batch?.summary ??
            p.title +
              '. ' +
              boards[k.board] +
              ' ' +
              p.metric +
              ' ' +
              k.value +
              '. ' +
              evidence +
              ' ' +
              p.caption(run, k) +
              '.',
          formula:
            batch?.formula ??
            (k.t === last
              ? 'Best ' + k.best + '   ·   ' + ref + ' ' + run.reference
              : 'ΔE = ' + signed(k.delta) + '   ·   a = ' + percent(k.chance) + '   ·   ' + decision),
          evidence,
          hint: batch ? 'Adjust cost limit · Drag time' : 'Tap to preview · Drag time',
          disabled: [
            ...(s.schedule === 'fixed' ? ['half' as const] : []),
            ...(p.kind === 'maxcut' && s.count === 4 ? ['instance' as const] : []),
          ],
        };
      },
      hit(at) {
        if (area && contains(area, at)) return { cursor: 'pointer', tap: preview };
        const d = chart;
        if (!d?.inside(at, 3)) return;
        const jump = (x: number) => set('step', limit(Math.round(d.xAt(x)), 0, last));
        return { cursor: 'ew-resize', tap: () => jump(at.x), drag: (q) => jump(q.x) };
      },
      shortcuts: [
        { label: 'w', description: 'Toggle 64 paired runs', bindings: { w: compare.toggle } },
        { label: 'b', description: 'Jump to the best solution in this run', bindings: { b: best } },
        { label: 'u', description: 'Inspect the next accepted uphill move', bindings: { u: climb } },
        {
          label: 'a',
          description: 'Preview the proposal or return to the current state',
          bindings: { a: preview },
        },
        {
          label: 'c',
          description: 'Compare against greedy',
          bindings: { c: () => select(k.board === 'greedy' ? 'current' : 'greedy') },
        },
      ],
      draw(frame) {
        background(frame);
        const { left, right } = split(frame, 0.52);
        const { x, width, small, bottom } = box(left);
        const top = small ? 30 : 48,
          base = small ? 27 : 41;
        area = { ...left, y: left.y + top, h: left.h - top - base };
        const { ctx } = frame;
        const title = p.title + ' · ' + boards[k.board].toLowerCase();
        heading(ctx, left, title, p.metric + ' ' + k.value, colors[k.board]);
        ctx.save();
        clip(ctx, area);
        p.draw(frame, area, run, k);
        ctx.restore();
        label(
          ctx,
          p.caption(run, k),
          x + width / 2,
          bottom,
          colors[k.board],
          small ? 11 : 13,
          'center',
          width,
        );
        chart = batch ? batch.draw(frame, right) : plot(frame, right, frame.state, run, k, p);
      },
    };
  };
}
