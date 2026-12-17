import { background } from '../../../../rendering/chart.ts';
import { contains } from '../../../../rendering/panels.ts';
import type { Bounds } from '../../../../rendering/projection.ts';
import type { CreateContext, Experiment } from '../../../../runtime/api.ts';
import { split } from '../draw.ts';
import { clockText, number } from '../rules.ts';
import { button, element, metrics, text, toolbar } from '../ui.ts';
import { editor } from './editor.ts';
import { subjects, type Subject, type Detail, type Setup, type Context } from './lab.ts';
import { stateGraph } from './map.ts';
import { last, simulator, scores, type State, type Model } from './model.ts';
import { names, nodes } from './world.ts';

export function experiment(subject: Subject, setup: Setup) {
  return (host: CreateContext<Model, State>): Experiment<State> => {
    const { model, readout, set, pause } = host;
    host.legend.hidden = true;
    const run = simulator(model);
    const inspect = setup(model, host);
    const update = metrics(readout);
    let c: Context, d: Detail, area: Bounds, hit: ReturnType<typeof stateGraph>;
    const seek = (offset: number) => set('step', Math.max(0, Math.min(last, c.state.step + offset)));
    const bar = toolbar(host, subject, subjects, seek, last);
    const cube = subject === 'annealing-cut-space';
    const edit = cube
      ? undefined
      : editor(host.signal, (code) => {
          set('custom', code);
          set('network', 'custom');
          set('step', 0);
          set('probe', -1);
        });
    const open = () => {
      pause();
      edit?.(c.graph);
    };
    if (!cube) bar.tools.append(button('Edit graph', open));
    const clear = button('Follow walk', () => {
      set('probe', -1);
      set('gap', -16);
    });
    const status = element('span');
    status.className = 'sa-status';
    bar.tools.append(clear, status);
    const score = element('select');
    const ensemble = subject === 'annealing-ensemble';
    score.setAttribute(
      'aria-label',
      ensemble || subject === 'annealing-temperature' ? 'Event to count' : 'Schedule objective',
    );
    if (subject === 'annealing-schedules' || subject === 'annealing-temperature' || ensemble) {
      const options = ensemble ? { mass: scores.mass, hit: scores.hit } : scores;
      for (const [id, label] of Object.entries(options)) score.add(new Option(label, id));
      score.onchange = () => set('score', score.value);
      bar.tools.prepend(score);
    }
    const region = element('div');
    region.className = 'sa-region';
    region.append(element('h2', 'Select a region'));
    const checks = element('div');
    checks.className = 'sa-bits';
    const toggle = (i: number) => set('region', c.state.region ^ (1 << i));
    const buttons = nodes.map((i) =>
      button(names[i], () => toggle(i), 'Include ' + names[i] + ' in region'),
    );
    checks.append(...buttons);
    const presets = element('div');
    presets.className = 'sa-presets';
    presets.append(
      button('A–D', () => set('region', 15)),
      button('E–H', () => set('region', 240)),
      button('Minima', () => set('region', c.graph.optimal)),
      button('Invert', () => set('region', 255 - c.state.region)),
    );
    if (subject === 'annealing-order')
      presets.append(
        button(
          'Max gap',
          () => {
            pause();
            if (d.comparison) set('region', d.comparison.maxGap);
          },
          'Select a region with the largest probability gap',
        ),
      );
    region.append(checks, presets);
    const detail = element('p');
    detail.className = 'sa-caption';
    const clock = element('p');
    clock.className = 'sa-caption';
    readout.append(region, detail, clock);
    function adjust(n: number) {
      const gap = c.state.gap < -15 ? c.step.delta : c.state.gap;
      set('gap', Math.min(15, Math.max(-15, +(gap + 0.25 * n).toFixed(2))));
    }
    function start(i: number) {
      set('step', 0);
      set('start', i);
      set('probe', -1);
    }
    return {
      cameraSize: () => area,
      change(state, key) {
        if (key === 'start' || key === 'network') {
          pause();
          state.step = 0;
          state.probe = -1;
        }
      },
      describe(state) {
        const trace = run(state),
          k = trace.frame(state.step);
        c = { state, step: k, graph: trace.g, trace, model, set };
        d = inspect(c);
        update(d.title, d.metrics);
        bar.update(state.step);
        if (score.value !== state.score) score.value = state.score;
        text(
          status,
          'T = ' +
            number(k.temperature, 3) +
            '   ·   ' +
            names[k.current] +
            '   ·   Best ' +
            names[k.best] +
            ' (' +
            trace.g.energy[k.best] +
            ')',
        );
        clear.hidden = !(
          (subject === 'annealing-matrix' && state.probe >= 0) ||
          (subject === 'annealing-acceptance' && state.gap >= -15)
        );
        region.hidden = d.map !== 'region' && d.map !== 'flow';
        if (!region.hidden)
          buttons.forEach((button, i) => {
            const value = String(!!(state.region & (1 << i)));
            if (button.getAttribute('aria-pressed') !== value)
              button.setAttribute('aria-pressed', value);
          });
        text(
          detail,
          cube
            ? 'Vertex 1 stays blue. Click any other numbered vertex to flip its side and start there.'
            : state.proposal === 'symmetric'
              ? 'Every edge has the same proposal chance. Unused slots stay put.'
              : state.proposal === 'hastings'
                ? 'Pick one neighbor uniformly. The thermal rules correct for unequal degrees.'
                : 'Pick one neighbor uniformly. Without correction the thermal rules favor hubs.',
        );
        text(clock, clockText(state.schedule, state.half));
        return {
          summary:
            d.title +
            '. ' +
            d.metrics.map(([key, v]) => key + ' ' + v).join(', ') +
            '. ' +
            d.evidence +
            ' Energies ' +
            trace.g.energy.map((e, i) => names[i] + ' ' + e).join(', ') +
            '. Neighbors of ' +
            names[k.current] +
            ' ' +
            trace.g.adjacent[k.current].map((i) => names[i]).join(', ') +
            '.',
          evidence: d.evidence,
          hint: d.hint,
          formula: d.formula,
          disabled: [
            ...(subject !== 'annealing-schedules' && state.schedule === 'fixed'
              ? ['half' as const]
              : []),
            ...(cube ? ['network' as const] : []),
          ],
        };
      },
      hit(at) {
        if (area && contains(area, at)) {
          const i = hit(at);
          if (i >= 0)
            return {
              cursor: 'pointer',
              tap: () => {
                if (d.tap) d.tap(i);
                else if (d.map === 'region' || d.map === 'flow') toggle(i);
                else start(i);
              },
            };
        }
        return d.hit?.(at);
      },
      shortcuts: [
        ...(subject === 'annealing-acceptance'
          ? [
              {
                label: '← →',
                description: 'Probe a smaller or larger energy change',
                repeat: true,
                bindings: { ArrowLeft: (n: number) => adjust(-n), ArrowRight: (n: number) => adjust(n) },
              },
            ]
          : []),
        {
          label: '[ ]',
          description: 'Start at the previous or next node',
          repeat: true,
          bindings: {
            '[': (n) => start((c.state.start - (n % 8) + 8) % 8),
            ']': (n) => start((c.state.start + n) % 8),
          },
        },
        ...(cube
          ? []
          : [{ label: 'a', description: 'Edit the graph and energies', bindings: { a: open } }]),
      ],
      draw(frame) {
        background(frame);
        const { left, right } = split(
          frame,
          d.alternate ? 0.49 : subject === 'annealing-matrix' ? 0.51 : 0.55,
        );
        area = left;
        if (d.alternate) {
          hit = () => -1;
          frame.ctx.save();
          d.alternate(frame, left);
          frame.ctx.restore();
        } else hit = stateGraph(frame, left, c, d);
        frame.ctx.save();
        d.draw(frame, right);
        frame.ctx.restore();
      },
    };
  };
}
