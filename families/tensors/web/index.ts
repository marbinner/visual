import type { CreateContext, Experiment, ModelOf, Pointer } from '../../../runtime/api.ts';
import { activity } from './activity.ts';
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
  // Family assets are only requested on a tensor route. Removing the
  // activity on disposal releases the stylesheet and its scoped rules.
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  const url = new URL('practice.css', import.meta.url);
  url.search = new URL(import.meta.url).search;
  style.href = url.href;
  context.activity.append(style);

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
  );
  const cycle = (k: number, n: number) => ((k % n) + n) % n;
  const shift = (delta: number) => {
    if (quiz.inspecting()) choose(cycle(c.cell + delta, c.count));
  };
  const moveTerm = (delta: number) => {
    if (quiz.inspecting()) set('term', cycle(c.term + delta, c.terms));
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
      const key = [s.seed, s.operation, s.custom, s.values, s.task].join('|');
      const fresh = previous !== s || key !== signature;
      previous = s;
      signature = key;
      const p = problem(s);
      c = compute(model, p, s);
      quiz.update(c, drill, fresh, s.values === 'signed', operations[s.operation][2]);
      const inspect = quiz.inspecting(),
        answers = quiz.answers();
      const writing = drill === 'notation' && !answers;
      info.update(s, c, inspect, answers, fresh, writing);
      if (editing && !writing) info.edit();
      editing = false;
      const caption = p.inputs.map((axes, i) => names[i] + ' ' + shapeText(p, axes)).join('  ·  ');
      const formula = writing ? (s.operation === 'custom' ? indexed(p) : caption) : p.code;
      // The accessible alternative exposes the input entries in row-major
      // order. Hidden answers never enter either the canvas or the summary.
      const inputs = p.inputs
        .map(
          (axes, i) =>
            names[i] +
            ' axes ' +
            axes +
            ', shape ' +
            shapeText(p, axes) +
            ', row-major entries ' +
            c.inputs[i].join(', '),
        )
        .join('. ');
      const cell = inspect
        ? '. Selected ' + location(p, 'Y', p.output, c.cell) + (answers ? ' = ' + c.result[c.cell] : '')
        : '';
      return {
        formula,
        // Naming the missing labels is the exercise. Show the general
        // rule until grading, then show the specific sum.
        mathSelection: drill === 'axes' && !answers ? { operation: 'custom' } : undefined,
        summary: inputs + '. Output labels ' + (p.output || 'none') + cell,
        hint: inspect
          ? 'Select an output · [ ] change cell · , . step through terms'
          : 'Press i to answer',
      };
    },
    hit(at) {
      const action = target?.(at);
      if (action) return { cursor: 'pointer', tap: () => set(action.key, action.value) };
      return undefined;
    },
    shortcuts: [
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
