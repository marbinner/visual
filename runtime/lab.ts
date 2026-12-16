import { background, type Chart, type Surface } from '../rendering/chart.ts';
import type {
  Config,
  Contract,
  CreateContext,
  Experiment,
  Field,
  Formula,
  Hit,
  ModelOf,
  Pointer,
  Range,
  StateOf,
} from './api.ts';

export const normalMath = {
  density: ['z'],
  cumulative: ['z'],
  tail: ['z'],
  interval: ['a', 'b'],
  inverse: ['p'],
} as const;

export const slider = (
  label: string,
  symbol: string,
  value: number,
  min: number,
  max: number,
  step: number,
  format?: (n: number) => string,
) => ({ label, symbol, value, min, max, step, format });
export function choice<const T extends readonly (number | string)[]>(
  label: string,
  options: T,
  value: T[number],
  labels?: string[],
) {
  return { label, options, value, labels } satisfies Field;
}
export function snap(spec: Range, value: number) {
  const rounded = spec.min + spec.step * Math.round((value - spec.min) / spec.step);
  return Math.min(spec.max, Math.max(spec.min, +rounded.toFixed(10)));
}

export interface Illustration<S> {
  title: string;
  metrics: [string, string][];
  formula: Formula;
  evidence: string;
  hint?: string;
  disabled?: readonly (keyof S & string)[];
  draw(frame: Surface): void;
  hit?(at: Pointer): Hit | undefined;
}

/** Lightweight lab adapter. Recompute when the parameters change, retain
 * the resulting geometry and simulation through camera and layout changes. */
export function lab<const C extends Config, T extends Contract>(
  config: C,
  contract: T,
  setup: (
    context: CreateContext<ModelOf<T>, StateOf<C>>,
  ) => (state: Readonly<StateOf<C>>) => Illustration<StateOf<C>>,
) {
  function create(context: CreateContext<ModelOf<T>, StateOf<C>>): Experiment<StateOf<C>> {
    const { legend, readout } = context;
    legend.hidden = true;
    const title = document.createElement('h2');
    const list = document.createElement('dl');
    list.className = 'metrics';
    readout.replaceChildren(title, list);
    const compute = setup(context);
    let scene: Illustration<StateOf<C>>;
    const show = (node: Element, text: string) => {
      if (node.textContent !== text) node.textContent = text;
    };
    return {
      // Redraw at the final curve resolution after a gesture settles.
      refine: () => true,
      describe(state) {
        scene = compute(state);
        const { metrics, hint, formula, evidence, disabled } = scene;
        show(title, scene.title);
        if (list.childElementCount !== metrics.length * 2) {
          list.replaceChildren(
            ...metrics.flatMap(() => [document.createElement('dt'), document.createElement('dd')]),
          );
        }
        metrics.forEach(([key, value], i) => {
          show(list.children[2 * i], key);
          show(list.children[2 * i + 1], value);
        });
        return {
          formula,
          evidence,
          hint: hint ?? 'Drag to pan · Scroll to zoom',
          disabled,
          summary:
            scene.title + '. ' + metrics.map(([key, v]) => key + ' ' + v).join(', ') + '. ' + evidence,
        };
      },
      hit(at) {
        return scene?.hit?.(at);
      },
      draw(frame) {
        background(frame);
        scene.draw(frame);
      },
    };
  }
  return { config, contract, create };
}

/** Pick the closest draggable vertical guide without stealing background panning. */
export function handles(
  at: Pointer,
  plot: Chart | undefined,
  items: [number, (x: number) => void][],
): Hit | undefined {
  if (!plot?.inside(at, 6)) return;
  let nearest = at.type === 'touch' ? 25 : 13,
    hit: Hit | undefined;
  for (const [x, move] of items) {
    const dx = Math.abs(plot.px(x) - at.x);
    if (dx < nearest) {
      nearest = dx;
      hit = { cursor: 'ew-resize', drag: (p) => move(plot.xAt(p.x)) };
    }
  }
  return hit;
}
