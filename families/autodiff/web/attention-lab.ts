import type { Config, StateOf } from '../../../runtime/api.ts';
import { choice, slider } from '../../../runtime/lab.ts';
import { attentionDraw } from './attention-draw.ts';
import { attention, type Mix } from './attention.ts';
import { cycle, num, small } from './draw.ts';
import { edits, validEdits, encode } from './edits.ts';
import { at, type Cell } from './model.ts';
import { button, lesson, stepper, editor, practice, type StateLab } from './ui.ts';

export const config = {
  layout: 'split',
  views: { '2d': 'Attention' },
  parameters: {
    mask: choice('Attend to', ['all', 'causal'], 'all', ['All tokens', 'Past and self']),
    tau: slider('Temperature', 'τ', 1, 0.25, 3, 0.05),
  },
  storage: {
    cell: slider('Output', '', 2, 0, 5, 1),
    source: slider('Source', '', 2, 0, 2, 1),
    edit: slider('Input entry', '', 2, 0, 17, 1),
    edits: {
      value: 'none',
      accept: (m: string) =>
        validEdits(m) && Array.from(edits(m)).every(([i, v]) => i < 18 && Math.abs(v) <= 4),
    },
  },
} as const satisfies Config;
type State = StateOf<typeof config>;

export function attentionLab(back: boolean) {
  return lesson<typeof config>(({ model, set, openWithSettings }, bar): StateLab<typeof config> => {
    const pass = attention(model);
    let s: Readonly<State>, p: Mix;
    const actions = {
      select: (i: number) => set('cell', i),
      source: (i: number) => set('source', i),
      edit: (c: Cell) => {
        const r = Math.floor(c.index / 2);
        set('edit', c.id);
        if (c.tensor === p.q) set('cell', r * 2 + p.col);
        else {
          set('source', r);
          if (c.tensor === p.v) set('cell', p.row * 2 + (c.index % 2));
        }
      },
    };
    const move = (n: number) => actions.select(cycle(s.cell + n, 6));
    const source = (n: number) => actions.source(cycle(s.source + n, 3));
    const pick = (n: number) => actions.edit(p.inputs[cycle(s.edit + n, 18)]);
    const swap = () => openWithSettings(back ? 'tensor-attention' : 'tensor-attention-backward');
    const out = stepper('Output', move),
      src = stepper('Source', source);
    const change = (v: number) => {
      const m = edits(s.edits);
      if (v === p.editing.initial) m.delete(s.edit);
      else m.set(s.edit, Math.max(-4, Math.min(4, v)));
      set('edits', encode(m));
    };
    const edit = editor(4, change);
    const adjust = (n: number) => change(p.run.value(p.editing) + n);
    const uniform = button(
      'Match values',
      () => {
        const m = edits(s.edits);
        for (const c of p.v.cells) m.set(c.id, p.run.value(p.v.cells[2 * p.j + (c.index % 2)]));
        set('edits', encode(m));
      },
      'Copy this value row to all tokens',
    );
    const drill = practice('scores');
    drill.textContent = 'Practice scores ↗';
    drill.title = 'Practice the unscaled query and key contraction';
    if (back) drill.href = '#/tensors?operation=scores&task=gradient';
    bar.append(
      button(back ? 'Forward →' : '← Backprop', swap),
      out.group,
      src.group,
      edit.box,
      uniform,
      button('Clear edits', () => set('edits', 'none')),
      drill,
    );
    return {
      shortcuts: [
        {
          label: '[ ]',
          description: 'Move through output coordinates',
          bindings: { '[': (n) => move(-n), ']': move },
          repeat: true,
        },
        {
          label: ', .',
          description: 'Change the source token',
          bindings: { ',': (n) => source(-n), '.': source },
          repeat: true,
        },
        {
          label: 'n N',
          description: 'Choose a query, key or value entry',
          bindings: { n: pick, N: (n) => pick(-n) },
          repeat: true,
        },
        {
          label: 'u d',
          description: 'Raise or lower the input entry',
          bindings: { u: adjust, d: (n) => adjust(-n) },
          repeat: true,
        },
        {
          label: 'b',
          description: 'Switch between attention and its backward pass',
          bindings: { b: swap },
        },
      ],
      inspect(state) {
        s = state;
        p = pass(s);
        const { run, target, result, term, row, j, terms } = p;
        src.show('Source ' + j);
        out.show(at(target));
        const input = run.value(p.editing);
        edit.show(at(p.editing), input, num(input));
        const name = at(term.a);
        const gradient = small(run.grad(p.editing), 5);
        const ratio = term.value - result;
        const same = terms.every((t) => t.blocked || Math.abs(t.value - result) < 1e-10);
        const normal = term.blocked
          ? 'This source lies in the future. Its effective score is −∞. The weight and the derivatives through this pair are exactly zero.'
          : back
            ? same
              ? 'Every visible source offers the same value in this coordinate. Changing the weights cannot change their average. Each value still receives its attention weight.'
              : 'A shows forward weights. All ∇ grids differentiate the selected output. ' +
                (Math.abs(ratio) < 1e-10
                  ? 'This value is already at the average, so its score gradient vanishes.'
                  : 'This value is ' +
                    (ratio < 0 ? 'below' : 'above') +
                    ' the average. Raising its score moves the output ' +
                    (ratio < 0 ? 'down.' : 'up.'))
            : 'Each query compares with every allowed key. Its weight row sums to one. The output mixes the value rows using these same weights for both channels.';
        return {
          title: 'Token ' + row + ' reads source ' + j,
          rows: [
            ['Score', term.blocked ? 'masked' : small(run.value(term.link), 4)],
            [name, small(term.p, 5)],
            [at(term.src), num(term.value)],
            [at(target), small(result, 5)],
            ...(back
              ? ([
                  ['Value − output', small(ratio, 5)],
                  ['∂L/∂' + at(term.link), small(term.partial, 5)],
                  ['∂L/∂' + at(p.editing), gradient],
                ] as [string, string][])
              : [['Weighted term', small(term.p * term.value, 5)] as [string, string]]),
          ],
          formula: back
            ? '∂L/∂' + at(term.link) + ' ≈ ' + small(term.partial, 4)
            : at(target) + ' ≈ ' + small(result, 4),
          evidence: normal,
          hint: 'Choose an output or weight · Edit Q, K or V · b switch pass',
          summary: p.list
            .map((t) => {
              const grad = back && t !== p.weight;
              return (
                (grad ? '∇' : '') +
                t.name +
                ' by row ' +
                t.cells
                  .map((c) =>
                    !grad && t === p.score && p.causal && c.index % 3 > Math.floor(c.index / 3)
                      ? 'masked'
                      : small((grad ? run.grad : run.value)(c), 4),
                  )
                  .join(', ')
              );
            })
            .join('. '),
        };
      },
      draw: (d) => attentionDraw(d, p, back, s.tau, actions),
    };
  });
}
