import type { Config, StateOf } from '../../../../runtime/api.ts';
import { choice, slider } from '../../../../runtime/lab.ts';
import { cycle, num, type Board } from '../draw.ts';
import { at } from '../model.ts';
import { element, stepper, lesson, button, type StateLab } from '../ui.ts';
import { kinds, last, series, type History } from './program.ts';

export const config = {
  layout: 'split',
  views: { '2d': 'Network' },
  seeded: true,
  parameters: {
    dataset: choice('Data', ['xor', 'split'], 'xor', ['XOR', 'Split by x₁']),
    activation: choice('Activation', kinds, 'tanh', ['Tanh', 'ReLU', 'Linear']),
    rate: slider('Learning rate', 'η', 0.5, 0.05, 1, 0.05),
    initial: slider('Initial scale', 'a', 1, 0, 1.5, 0.1),
  },
  timeline: { last, rate: 12, start: 0, label: 'Gradient updates' },
  storage: {
    weight: slider('Parameter', '', 0, 0, 16, 1),
    example: slider('Example', '', 0, 0, 3, 1),
    read: choice('Show', ['value', 'one', 'mean'], 'value'),
    diagram: choice('Diagram', ['neurons', 'tensors'], 'neurons'),
    offset: slider('Displacement', 'δ', 0, -2, 2, 0.025),
    response: slider('Gradient entry', '', 0, 0, 16, 1),
    power: slider('Power', '', 5, 0, 15, 1),
  },
} as const satisfies Config;

export type NetState = StateOf<typeof config>;
export type State = Readonly<NetState>;
const routes = {
  'tensor-network': 'Network',
  'tensor-training': 'Training',
  'tensor-check': 'Gradient check',
  'tensor-curvature': 'Curvature',
};
type Scenes = keyof typeof routes;
export type Actions = {
  choose: (index: number) => void;
  pick: (index: number) => void;
  seek: (step: number) => void;
  adjust: (offset: number) => void;
  response: (i: number) => void;
  precision: (power: number) => void;
};
type Description = {
  title: string;
  rows: [string, string][];
  evidence: string;
  formula: string;
  hint: string;
  summary?: string;
  draw: (d: Board) => void;
};
export type Presenter = (s: State, n: History, actions: Actions) => Description;

export function networkExperiment(scene: Scenes, present: () => Presenter) {
  return lesson<typeof config>(
    ({ model, openWithSettings, set, pause }, bar): StateLab<typeof config> => {
      const data = series(model);
      const show = present();
      const network = scene === 'tensor-network',
        training = scene === 'tensor-training';
      bar.classList.add('ad-net');
      const menu = element('select');
      menu.setAttribute('aria-label', 'Inspect this network');
      for (const [id, title] of Object.entries(routes)) menu.add(new Option(title, id));
      menu.value = scene;
      menu.onchange = () => openWithSettings(menu.value);
      let state: State, net: History, current: Description;
      const actions: Actions = {
        seek: (i) => set('step', Math.min(last, Math.max(0, i))),
        choose: (i) => {
          set('weight', i);
          set('offset', 0);
        },
        pick: (i) => set('example', i),
        adjust: (v) => set('offset', Math.min(2, Math.max(-2, Math.round(v * 40) / 40))),
        response: (i) => set('response', i),
        precision: (v) => set('power', Math.max(0, Math.min(15, Math.round(v)))),
      };
      const position = (n: number) => actions.choose(cycle(state.weight + n, 17));
      const response = (n: number) => actions.response(cycle(state.response + n, 17));
      const sample = (n: number) => actions.pick(cycle(state.example + n, 4));
      const weight = stepper('Parameter', position);
      const row = stepper('Example', sample);
      bar.append(menu);
      const toggle = () => set('diagram', state.diagram === 'neurons' ? 'tensors' : 'neurons');
      const switcher = button('Tensors', toggle);
      const select = element('select');
      select.setAttribute('aria-label', 'Network quantities');
      for (const [key, text] of [
        ['value', 'Values'],
        ['one', 'One gradient'],
        ['mean', 'Mean gradient'],
      ])
        select.add(new Option(text, key));
      select.onchange = () => set('read', select.value as State['read']);
      if (network) bar.append(switcher, select);
      const first = button('First 4/4', () => {
        const stop = net.correct.indexOf(4);
        if (stop >= 0) actions.seek(stop);
      });
      if (training) {
        bar.append(
          button('Step ›', () => actions.seek(state.step + 1)),
          first,
          button('End', () => actions.seek(last)),
        );
      }
      function shift(n: number) {
        if (scene === 'tensor-check') actions.precision(state.power + n);
        else actions.adjust(state.offset + 0.05 * n);
      }
      if (network || training) bar.append(row.group);
      else {
        const knob = element('label', '', 'ad-range');
        const input = element('input');
        const value = element('output');
        input.type = 'range';
        input.min = '-2';
        input.max = '2';
        input.step = '.025';
        input.setAttribute('aria-label', 'Perturb selected parameter');
        input.oninput = () => {
          pause();
          actions.adjust(input.valueAsNumber);
        };
        knob.append(value, input);
        bar.append(
          knob,
          button('Center', () => actions.adjust(0)),
        );
      }
      bar.append(weight.group);
      const rowGradient = stepper('Gradient entry', response);
      if (scene === 'tensor-curvature') bar.append(rowGradient.group);
      return {
        shortcuts: [
          {
            label: '[ ]',
            description: 'Previous or next trainable parameter',
            bindings: { '[': (n) => position(-n), ']': position },
            repeat: true,
          },
          ...(network || training
            ? [
                {
                  label: 'n N',
                  description: 'Change example',
                  bindings: { n: sample, N: (n: number) => sample(-n) },
                  repeat: true,
                },
              ]
            : [
                {
                  label: 'u d',
                  description:
                    scene === 'tensor-check'
                      ? 'Smaller or larger difference step'
                      : 'Shift selected parameter',
                  bindings: { u: shift, d: (n: number) => shift(-n) },
                  repeat: true,
                },
              ]),
          ...(scene === 'tensor-curvature'
            ? [
                {
                  label: 'n N',
                  description: 'Choose a gradient entry',
                  bindings: { n: response, N: (n: number) => response(-n) },
                  repeat: true,
                },
              ]
            : []),
          ...(network
            ? [
                {
                  label: 'b',
                  description: 'Show values, one gradient or the mean',
                  bindings: {
                    b: () =>
                      set(
                        'read',
                        state.read === 'value' ? 'one' : state.read === 'one' ? 'mean' : 'value',
                      ),
                  },
                },
                { label: 't', description: 'Switch tensors and neurons', bindings: { t: toggle } },
              ]
            : []),
        ],
        inspect(s) {
          state = s;
          net = data(s, network && s.read === 'one' ? s.example : -1);
          row.show('Case ' + s.example);
          weight.show(at(net.weights[s.weight]));
          rowGradient.show('∇' + at(net.weights[s.response]));
          first.disabled = net.correct.indexOf(4) < 0;
          if (network) {
            switcher.textContent = s.diagram === 'neurons' ? 'Tensors' : 'Neurons';
            select.value = s.read;
          }
          if (!network && !training) {
            const input = bar.querySelector('input')!;
            input.value = String(s.offset);
            input.style.setProperty('--fill', 50 + s.offset * 25 + '%');
            bar.querySelector('output')!.textContent = 'δ = ' + num(s.offset);
          }
          current = show(s, net, actions);
          return current;
        },
        draw: (d) => current.draw(d),
      };
    },
  );
}
