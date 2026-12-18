import type { CreateContext, Experiment, Pointer } from '../../../runtime/api.ts';
import { configure, kindId, type Spec } from './config.ts';
import { stage } from './draw.ts';
import { simulation, append, limit, type Engine, type Board, type Fields } from './model.ts';
import { pixels, inspect } from './pixels.ts';

function button(title: string, action: () => void) {
  const b = document.createElement('button');
  b.textContent = title;
  b.onclick = action;
  return b;
}
function menu(label: string, items: string[], onchange: (i: number) => void) {
  const group = document.createElement('label');
  group.textContent = label;
  const select = document.createElement('select');
  select.setAttribute('aria-label', label);
  for (const text of items) select.add(new Option(text));
  select.onchange = () => onchange(select.selectedIndex);
  group.append(select);
  return { group, select };
}
function show(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text;
}
export function createView(spec: Spec) {
  const config = configure(spec);
  const { kind, width: w } = spec;
  const line = kind === 'elementary';
  const pace = [0.125, 0.5, 1, 2, 4];
  function create(ctx: CreateContext<Engine, Board>): Experiment<Board> {
    const { activity, readout, model, legend } = ctx;
    legend.hidden = true;
    const play = simulation(model, kindId(spec), w, w / 2, spec.args);
    const plot = stage(spec);
    let state: Board,
      frame: Fields,
      probe = -1,
      brush = spec.brush,
      rate = 1;
    let was: Readonly<Board> | undefined;
    const note = document.createElement('p');
    note.className = 'ca-note';
    note.textContent = spec.note;
    const title = document.createElement('h2');
    const stats = document.createElement('dl');
    stats.className = 'metrics';
    const switches = document.createElement('div');
    switches.className = 'ca-rules';
    const bits: [HTMLButtonElement, string, number][] = [];
    function mask(name: string, label: string) {
      const heading = document.createElement('p');
      heading.textContent = label;
      switches.append(heading);
      const row = document.createElement('div');
      row.className = 'ca-bits';
      for (let pos = 0; pos < (line ? 8 : 9); pos++) {
        const bit = line ? 7 - pos : pos;
        const input = line ? bit.toString(2).padStart(3, '0') : String(bit);
        const b = button(input, () => {
          ctx.set(name, +state[name] ^ (1 << bit));
          ctx.focusPlot();
        });
        b.setAttribute('aria-label', label + ' ' + input);
        bits.push([b, name, bit]);
        row.append(b);
      }
      switches.append(row);
    }
    if (kind === 'life') {
      mask('birth', 'Birth');
      mask('survive', 'Survival');
    }
    if (line) mask('rule', 'Output for');
    const updatePanel = spec.art?.panel?.(ctx, switches);
    readout.append(title, switches, stats, note);
    const bar = document.createElement('div');
    bar.className = 'ca-bar';
    activity.append(bar);
    const modes = [...spec.tools, 'Probe', 'Pan'];
    function setTool(i: number) {
      brush = i;
      tool.select.selectedIndex = i;
      probe = -1;
      ctx.refresh();
    }
    const tool = menu('Tool', modes, setTool);
    tool.select.selectedIndex = brush;
    const speed = menu(
      'Speed',
      pace.map((x) => x + '×'),
      (i) => ctx.set('pace', pace[i]),
    );
    const undo = button('Undo', () => {
      if (state.marks !== 'x') {
        ctx.pause();
        ctx.set('marks', state.marks.slice(0, state.marks.lastIndexOf('.')));
        ctx.focusPlot();
      }
    });
    const clear = button('Clear edits', () => {
      ctx.pause();
      ctx.set('marks', 'x');
      ctx.focusPlot();
    });
    const presets = document.createElement('div');
    presets.className = 'ca-presets';
    const choices = Object.entries(spec.presets).map(([label, patch]) => {
      const b = button(label, () => {
        ctx.pause();
        if (label === '+104') ctx.set('step', Math.min(state.step + 104, spec.last));
        else for (const [key, value] of Object.entries(patch)) ctx.set(key, value);
        ctx.focusPlot();
      });
      presets.append(b);
      return { b, patch };
    });
    bar.append(tool.group, undo, clear, presets, speed.group);
    const full = document.createElement('span');
    full.textContent = 'Edit limit reached. Undo or clear edits to continue.';
    bar.append(full);
    const rotate = (by: number) => setTool((brush + (by % modes.length) + modes.length) % modes.length);
    function moveProbe(dx: number, dy: number) {
      if (brush !== modes.length - 2) setTool(modes.length - 2);
      const h = w / 2,
        center = Math.floor(h / 2) * w + (kind === 'rewind' ? h + Math.floor(h / 2) : w / 2);
      const k = probe < 0 ? center : probe;
      probe = ((Math.floor(k / w) + (dy % h) + h) % h) * w + (((k % w) + (dx % w) + w) % w);
      ctx.refresh();
    }
    function hit(at: Pointer) {
      const first = plot.locate(at);
      if (first < 0 || brush === modes.length - 1) return;
      let last = -1;
      const place = (cell: number) => {
        if (cell < 0 || cell === last) return;
        if (brush === modes.length - 2) {
          probe = cell;
          last = cell;
          ctx.refresh();
          return;
        }
        ctx.pause();
        if (frame.t !== state.step) ctx.set('step', frame.t);
        const next = append(state.marks, frame.t, brush, last < 0 ? cell : last, cell, last < 0);
        if (next.length <= limit) {
          ctx.set('marks', next);
          last = cell;
        }
      };
      return {
        cursor: 'crosshair',
        tap: () => place(first),
        drag: (p: Pointer) => {
          if (last < 0) place(first);
          place(plot.locate(p));
        },
      };
    }
    return {
      hit,
      shortcuts: [
        {
          label: '[ ]',
          description: 'Previous or next tool',
          bindings: { '[': (n) => rotate(-n), ']': rotate },
        },
        { label: 'i', description: 'Probe a site', bindings: { i: () => moveProbe(0, 0) } },
        {
          label: '← ↑ ↓ →',
          description: 'Move the probe',
          repeat: true,
          bindings: {
            ArrowLeft: (n) => moveProbe(-n, 0),
            ArrowRight: (n) => moveProbe(n, 0),
            ArrowUp: (n) => moveProbe(0, -n),
            ArrowDown: (n) => moveProbe(0, n),
          },
        },
        {
          label: 'b',
          description: 'Use the starting brush',
          bindings: { b: () => setTool(spec.brush) },
        },
        { label: 'u', description: 'Undo the last stroke', bindings: { u: () => undo.click() } },
      ],
      change(_s, key) {
        if (key === 'initial') probe = -1;
      },
      describe(s) {
        if (was && was !== s) {
          probe = -1;
          brush = spec.brush;
          tool.select.selectedIndex = brush;
        }
        was = s;
        state = s;
        if (rate !== s.pace) {
          ctx.setSpeed(s.pace);
          rate = s.pace;
        }
        speed.select.selectedIndex = pace.indexOf(s.pace);
        updatePanel?.(s);
        frame = play(s);
        activity.setAttribute('aria-busy', String(frame.t !== s.step));
        const { rows, formula } = pixels(spec, s, frame, plot.buf);
        plot.update();
        show(title, (line ? 'Row ' : 'Time ') + frame.t + '  ·  ' + w + ' × ' + w / 2);
        if (stats.children.length !== rows.length * 2)
          stats.replaceChildren(
            ...rows.flatMap(() => [document.createElement('dt'), document.createElement('dd')]),
          );
        rows.forEach(([label, value], i) => {
          show(stats.children[2 * i], label);
          show(stats.children[2 * i + 1], String(value));
        });
        for (const [b, name, bit] of bits) {
          const pressed = !!(+s[name] & (1 << bit));
          b.setAttribute('aria-pressed', String(pressed));
          if (line) show(b, bit.toString(2).padStart(3, '0') + '\n' + Number(pressed));
        }
        for (const { b, patch } of choices)
          if (Object.keys(patch).length)
            b.setAttribute(
              'aria-pressed',
              String(Object.entries(patch).every(([key, v]) => s[key] === v)),
            );
        clear.disabled = undo.disabled = s.marks === 'x';
        full.hidden = s.marks.length <= limit - 11;
        const evidence =
          rows.map(([k, v]) => k + ' ' + v).join(' · ') +
          (probe >= 0 ? ' · ' + inspect(spec, s, frame, probe) : '');
        const disabled: string[] = [];
        if ((kind === 'life' || kind === 'brain') && s.initial !== 0) disabled.push('density');
        if (kind === 'waves' && s.initial === 3) disabled.push('period');
        return {
          summary: 'Time ' + frame.t + '. ' + formula + '. ' + evidence,
          formula,
          evidence,
          disabled,
          hint: 'Space play · , . step · [ ] tools · i probe',
        };
      },
      draw(view) {
        plot.draw(view, frame, probe);
        if (frame.t !== state.step) ctx.refresh();
      },
    };
  }
  return { config, create };
}
