import type { Config, StateOf } from '../../../runtime/api.ts';
import { choice, slider } from '../../../runtime/lab.ts';
import { num, cycle } from './draw.ts';
import { shape, type Cell, type Run } from './model.ts';
import { algebra, operations, type Operation } from './operations.ts';
import { traceDraw } from './trace-draw.ts';
import {
  trace,
  viewCell,
  validEdits,
  encode,
  edits,
  explanation,
  type Trace,
  type Direction,
} from './trace.ts';
import { choiceBar, stepper, element, practice, lesson, write, type StateLab } from './ui.ts';

export function laboratory(ops: Operation[]) {
  const config = {
    layout: 'split',
    views: { '2d': 'Trace entries' },
    parameters: {
      operation: choice(
        ops[0] === 'linear' ? 'Batch size' : ops[0] === 'embedding' ? 'Token IDs' : 'Operation',
        ops,
        ops[0],
        ops.map((k) => operations[k][0]),
      ),
    },
    storage: {
      cell: slider('Cell', '', 0, 0, 39, 1),
      part: slider('Term', '', 0, 0, 39, 1),
      edit: slider('Edit', '', -1, -1, 49, 1),
      direction: choice('Quantity', ['value', 'left', 'right'], 'value'),
      upstream: choice('Incoming gradient', ['ones', 'pattern', 'first', 'cancel'], 'ones'),
      edits: { value: 'none', accept: validEdits },
    },
  } as const satisfies Config;
  type State = StateOf<typeof config>;
  const create = lesson<typeof config>(({ model, set }, bar): StateLab<typeof config> => {
    let graph: ReturnType<typeof algebra>, run: Run, t: Trace, s: Readonly<State>;
    let active: Operation;
    const choose = (cell: number) => {
      set('edit', -1);
      set('part', 0);
      set('cell', cell);
    };
    const term = (i: number) => {
      set('edit', -1);
      set('part', i);
    };
    const move = (n: number) => choose(cycle(t.target.index + n, t.goal.cells.length));
    const next = (n: number) => {
      if (t.terms.length) term(cycle(t.part + n, t.terms.length));
    };
    const pick = (c: Cell) => {
      const locate = (target: Cell) =>
        t.back
          ? target.uses.findIndex((u) => u.to === c || u.part.a === c || u.part.b === c)
          : target.parts.findIndex((p) => p.a === c || p.b === c);
      const target = locate(t.target) >= 0 ? t.target : t.goal.cells.find((v) => locate(v) >= 0);
      if (target) {
        set('cell', target.index);
        set('part', locate(target));
      }
      set('edit', c.id);
    };
    const adjust = (v: number) => {
      const m = edits(s.edits);
      const cell = t.editing;
      set('edit', cell.id);
      m.set(cell.id, Math.max(-9, Math.min(v, 9)));
      set('edits', encode(m));
    };
    const fields = element('div', '', 'ad-choices');
    let buttons: ReturnType<typeof choiceBar<Direction>>;
    const step = stepper('Term', next);
    const edit = element('label', '', 'ad-range');
    const label = element('output');
    const slider = element('input');
    slider.type = 'range';
    slider.min = '-9';
    slider.max = '9';
    slider.step = '1';
    slider.oninput = () => adjust(slider.valueAsNumber);
    edit.append(label, slider);
    const seed = element('select');
    seed.setAttribute('aria-label', 'Incoming gradient G');
    for (const [v, text] of [
      ['ones', 'G · all ones'],
      ['pattern', 'G · mixed'],
      ['first', 'G · first cell'],
      ['cancel', 'G · signs'],
    ])
      seed.add(new Option(text, v));
    const custom = new Option('G · edited', 'edit');
    custom.disabled = true;
    seed.add(custom);
    seed.onchange = () => {
      const m = edits(s.edits);
      for (const c of graph.y.cells) m.delete(c.id);
      set('edits', encode(m));
      set('upstream', seed.value as State['upstream']);
    };
    const drills = practice('');
    bar.append(fields, seed, step.group, edit, drills);
    function backward() {
      set('direction', !t.back ? 'left' : t.back === t.a && t.b ? 'right' : 'value');
    }
    return {
      shortcuts: [
        {
          label: '[ ]',
          description: 'Previous or next result entry',
          bindings: { '[': (n) => move(-n), ']': move },
          repeat: true,
        },
        {
          label: ', .',
          description: 'Previous or next contribution',
          bindings: { ',': (n) => next(-n), '.': next },
          repeat: true,
        },
        { label: 'b', description: 'Cycle values and input gradients', bindings: { b: backward } },
        {
          label: 'u d',
          description: 'Raise or lower the gold entry',
          bindings: {
            u: (n) => adjust(t.value(t.editing) + n),
            d: (n) => adjust(t.value(t.editing) - n),
          },
          repeat: true,
        },
      ],
      change(state, key) {
        if (key === 'operation') {
          // Keep edited factors when the same tensor appears in both operations.
          const next = algebra(state.operation);
          const saved = edits(state.edits);
          const kept = new Map<number, number>();
          for (const [old, fresh] of [
            [graph.a, next.a],
            [graph.b, next.b],
          ]) {
            if (old && fresh && old.name === fresh.name && shape(old) === shape(fresh)) {
              for (const c of old.cells)
                if (saved.has(c.id)) kept.set(fresh.cells[c.index].id, saved.get(c.id)!);
            }
          }
          state.edits = encode(kept);
          if ((active === 'tensor' || active === 'kron') && !t.back) {
            state.cell = viewCell(active === 'tensor' ? graph.y : next.y, t.target.index);
          }
          state.part = 0;
          state.edit = -1;
          if (state.direction === 'right' && !next.b) state.direction = 'value';
        }
        if (key === 'direction') {
          state.part = 0;
          state.edit = -1;
        }
      },
      inspect(state) {
        s = state;
        if (active !== s.operation) {
          active = s.operation;
          graph = algebra(active);
          run = graph.g.compile(model);
          const opts: [Direction, string][] = [
            ['value', 'Value'],
            ['left', '∇' + graph.a.name],
          ];
          if (graph.b) opts.push(['right', '∇' + graph.b.name]);
          buttons = choiceBar('Calculate', opts, (v) => set('direction', v));
          fields.replaceChildren(buttons.box);
          drills.href = '#/tensors?operation=' + operations[active][3] + '&task=entry';
        }
        t = trace(graph, run, s);
        buttons.show(t.back ? s.direction : 'value');
        seed.hidden = !t.back;
        const changed = edits(s.edits);
        seed.value = graph.y.cells.some((c) => changed.has(c.id)) ? 'edit' : s.upstream;
        step.group.hidden = t.terms.length < 2;
        step.show(t.part + 1 + ' / ' + t.terms.length);
        const text = t.label(t.editing);
        const val = t.value(t.editing);
        write(label, text + ' = ' + num(val));
        slider.setAttribute('aria-label', 'Edit ' + text);
        slider.value = String(val);
        slider.style.setProperty('--fill', ((val + 9) / 18) * 100 + '%');
        const evidence = t.back
          ? explanation(active, t) + ' G gives the weights in L = Σ G·Y.'
          : operations[active][2];
        return {
          title: t.back ? 'Backward pass' : operations[active][0],
          rows: [
            ...t.fields.map((m) => [t.name(m) + ' shape', shape(m)] as [string, string]),
            [t.name(t.goal) + ' shape', t.shape],
            ['Terms here', String(t.terms.length)],
            [t.label(t.target), num(t.result)],
            ...(t.back ? [['Loss L', num(t.loss)] as [string, string]] : []),
          ],
          formula:
            t.resultText + '   ·   ' + t.terms.length + (t.terms.length === 1 ? ' term' : ' terms'),
          evidence,
          summary:
            t.text +
            '. ' +
            [...t.fields, t.goal]
              .map((m) => t.name(m) + ' entries ' + m.cells.map((c) => num(t.value(c))).join(', '))
              .join('. '),
          hint: 'Pick a result · Click a factor to edit · b change direction',
          mathSelection: { direction: t.back ? s.direction : 'value' },
        };
      },
      draw(d) {
        traceDraw(d, t, active, {
          target: choose,
          edit: pick,
          part: term,
          pin: (c) => set('edit', c.id),
        });
      },
    };
  });
  return { config, create };
}
