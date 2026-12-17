import type { CreateContext, Experiment, ModelOf, Pointer } from '../../../runtime/api.ts';
import { activity } from './activity.ts';
import { explain, gradientRule } from './backward.ts';
import { grids, names, type Target } from './grids.ts';
import { inspector } from './inspector.ts';
import {
  compute,
  contract,
  drills,
  keys,
  operations,
  pick,
  problem,
  type State,
  type Calculation,
} from './model.ts';
import { location, shapeText } from './pattern.ts';

export { config, contract } from './model.ts';

function indexed(p: ReturnType<typeof problem>) {
  const sum = p.reduced ? '∑(' + [...p.reduced].join(',') + ') ' : '';
  const out = p.output ? '[' + [...p.output].join(',') + ']' : '';
  return (
    'Y' + out + ' = ' + sum + p.inputs.map((a, i) => names[i] + '[' + [...a].join(',') + ']').join(' × ')
  );
}

type Context = CreateContext<ModelOf<typeof contract>, State>;

export function create(context: Context): Experiment<State> {
  const { model, set, refresh, focusPlot, showSettings } = context;
  const paint = grids();
  let target: ((point: Pointer) => Target | undefined) | undefined;
  let c: Calculation;
  let editing = false;
  let previous: Readonly<State> | undefined,
    signature = '';
  const next = () => {
    const seed = crypto.getRandomValues(new Uint32Array(1))[0];
    set('seed', seed === previous?.seed ? (seed + 1) >>> 0 : seed);
  };
  const choose = (cell: number) => set('cell', cell);
  const side = document.createElement('div');
  side.className = 'tensor-options';
  function panel(open: boolean) {
    showSettings(open);
    if (!open) {
      window.scrollTo(0, 0);
      focusPlot();
    }
  }
  const info = inspector(
    context.readout,
    side,
    choose,
    (spec) => {
      set('custom', spec);
      set('operation', 'custom');
      panel(false);
      quiz.focus();
    },
    panel,
    { wrt: (v) => set('wrt', v), incoming: (v) => set('incoming', v) },
  );
  const cycle = (k: number, n: number) => ((k % n) + n) % n;
  const shift = (delta: number) => {
    if (quiz.inspecting()) choose(cycle(c.cell + delta, c.count));
  };
  const moveTerm = (delta: number) => {
    if (quiz.inspecting() && c.terms > 0) set('term', cycle(c.term + delta, c.terms));
  };
  const quiz = activity(context.activity, {
    next,
    choose,
    focusPlot,
    refresh,
    term: moveTerm,
    record: info.record,
  });
  context.activity.append(side);
  return {
    change(s, name) {
      if (name === 'operation') editing = s.operation === 'custom';
      if (name === 'term' || name === 'shuffle') return;
      s.term = 0;
      if (name === 'cell') return;
      if (name === 'seed' && s.shuffle) {
        const others = keys.filter((k) => k !== 'custom' && k !== s.operation);
        s.operation = others[pick(s.seed, 73, others.length)];
      }
      if (name !== 'task') s.cell = -1;
    },
    describe(s) {
      const drill = s.task === 'mixed' ? drills[pick(s.seed, 71, drills.length)] : s.task;
      const key = [s.seed, s.operation, s.custom, s.values, s.task, s.wrt, s.incoming].join('|');
      const fresh = previous !== s || key !== signature;
      previous = s;
      signature = key;
      c = compute(model, problem(s), s);
      const { p } = c;
      const explanation = c.wrt >= 0 ? explain(c) : operations[s.operation][2];
      quiz.update(c, drill === 'gradient' ? 'entry' : drill, fresh, s.values === 'signed', explanation);
      const inspect = quiz.inspecting(),
        answers = quiz.answers();
      const writing = drill === 'notation' && !answers;
      info.update(s, c, inspect, answers, fresh, writing);
      if (editing && !writing) info.edit();
      editing = false;
      const caption = p.inputs.map((axes, i) => names[i] + ' ' + shapeText(p, axes)).join('  ·  ');
      const formula = writing
        ? s.operation === 'custom'
          ? indexed(p)
          : caption
        : c.wrt >= 0
          ? (s.operation === 'custom' ? c.original.code + '   ·   ' : '') + gradientRule(c)
          : p.code;
      // The accessible alternative exposes the input entries in row-major
      // order. Hidden answers never enter either the canvas or the summary.
      const inputs = p.inputs
        .map(
          (axes, i) =>
            c.names[i] +
            ' axes ' +
            axes +
            ', shape ' +
            shapeText(p, axes) +
            ', row-major entries ' +
            c.inputs[i].join(', '),
        )
        .join('. ');
      const cell = inspect
        ? '. Selected ' +
          location(p, c.destination, p.output, c.cell) +
          (answers ? ' = ' + c.result[c.cell] : '')
        : '';
      return {
        formula,
        // Naming the missing labels is the exercise. Show the general
        // rule until grading, then show the specific sum.
        mathSelection: drill === 'axes' && !answers ? { operation: 'custom' } : undefined,
        summary:
          (c.wrt >= 0
            ? 'Reverse pass through ' + c.original.code + '. G is the incoming gradient. '
            : '') +
          inputs +
          '. Output labels ' +
          (p.output || 'none') +
          cell,
        hint: inspect
          ? (c.wrt >= 0 ? 'b change gradient · ' : '') + '[ ] change cell · , . step through terms'
          : 'Press i to answer',
      };
    },
    hit(at) {
      const action = target?.(at);
      if (action) return { cursor: 'pointer', tap: () => set(action.key, action.value) };
      return undefined;
    },
    shortcuts: [
      {
        label: 'b',
        description: 'Cycle through gradient entries and forward practice',
        bindings: {
          b: () => {
            if (c.wrt < 0) {
              set('wrt', 0);
              set('task', 'gradient');
            } else if (c.wrt + 1 < c.inputs.length) set('wrt', (c.wrt + 1) as State['wrt']);
            else set('task', 'entry');
          },
        },
      },
      { label: 'i', description: 'Focus the answer or next exercise', bindings: { i: quiz.focus } },
      {
        label: '[ ]',
        description: 'Previous or next output cell',
        bindings: { '[': (n) => shift(-n), ']': shift },
        repeat: true,
      },
      {
        label: ', .',
        description: 'Previous or next term',
        bindings: { ',': (n) => moveTerm(-n), '.': moveTerm },
        repeat: true,
      },
      { label: 'n', description: 'New exercise or values', bindings: { n: next } },
    ],
    draw(frame) {
      target = paint(frame, c, quiz.inspecting(), quiz.visible);
    },
  };
}
