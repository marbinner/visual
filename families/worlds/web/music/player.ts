import type { CreateContext } from '../../../../runtime/api.ts';
import { worlds, freeLength, type Id, type Settings } from '../config.ts';
import type { Engine } from '../model.ts';
import { catalog, source } from './catalog.ts';
import {
  type Score,
  hz,
  clock,
  pitchName,
  maxBytes,
  maxSteps,
  original,
  parseMidi,
  hue,
} from './score.ts';
import { synth } from './synth.ts';

// All six entry points share this module for the lifetime of this page.
// A local score stays in memory and is never encoded in a shared link.
const library = new Map<string, Score>([['original', original()]]);
let audible = true;
function menu(label: string, options: readonly (readonly string[])[]) {
  const el = document.createElement('select');
  el.setAttribute('aria-label', label);
  for (const [id, title] of options) el.add(new Option(title, id));
  return el;
}
function button(text: string, action: () => void) {
  const el = document.createElement('button');
  el.textContent = text;
  el.onclick = action;
  return el;
}
export function player(ctx: CreateContext<Engine, Settings>, id: Id) {
  const { activity } = ctx;
  const panel = document.createElement('div');
  panel.className = 'world-player';
  const row = document.createElement('div');
  row.className = 'world-menus';
  const stage = menu('World', worlds);
  stage.value = id;
  stage.onchange = () => {
    ctx.openWithSettings('world-' + stage.value, ['score', 'drive', 'step']);
  };
  const music = menu('Music', [
    ['free', 'No MIDI · free run'],
    ['original', 'Original · Glass steps'],
    ...catalog,
    ['local', 'Your MIDI…'],
  ]);
  music.className = 'world-songs';
  const drive = menu('MIDI influence', [
    ['0', 'Detached'],
    ['1', 'Onsets'],
    ['2', 'Sustain'],
    ['3', 'Strong'],
  ]);
  drive.title =
    'Detached plays music over the free run. Onsets, Sustain and Strong inject increasing energy.';
  drive.onchange = () => ctx.set('drive', +drive.value);
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.mid,.midi,audio/midi,audio/x-midi';
  file.hidden = true;
  const load = button('Open MIDI', () => file.click());
  const msg = document.createElement('div');
  msg.className = 'world-message';
  msg.setAttribute('role', 'status');
  const report = (text: string) => {
    msg.textContent = text;
    msg.hidden = !text;
  };
  const strip = document.createElement('div');
  strip.className = 'world-strip';
  const canvas = document.createElement('canvas');
  canvas.width = 1100;
  canvas.height = 72;
  const pen = canvas.getContext('2d')!;
  const scrub = button('', () => {});
  scrub.setAttribute('aria-label', 'Jump in score');
  scrub.className = 'world-roll';
  scrub.append(canvas);
  const sound = synth(
    () => report('Audio unavailable. You can still play the simulation.'),
    (waiting) => scrub.classList.toggle('world-wait', waiting),
  );
  const status = document.createElement('span'),
    chord = document.createElement('span'),
    credits = document.createElement('a');
  credits.textContent = 'Source ↗';
  credits.target = '_blank';
  credits.rel = 'noopener noreferrer';
  let current: Score | undefined,
    key = '',
    playing = false,
    state: Settings,
    previousSpeed = 1;
  let generation = 0,
    peak = 0;
  const volume = button('', () => {
    audible = !audible;
    showSound();
    if (playing && current && audible) sound.play(current, state.step);
    else sound.stop();
  });
  function showSound() {
    volume.textContent = audible ? 'Sound on' : 'Muted';
    volume.setAttribute('aria-pressed', String(audible));
  }
  showSound();

  const undo = button('Undo', () => {
    ctx.pause();
    ctx.set('marks', state.marks.slice(0, state.marks.lastIndexOf('.')));
    ctx.focusPlot();
  });
  const clear = button('Clear', () => {
    ctx.pause();
    ctx.set('marks', 'x');
    ctx.focusPlot();
  });
  const edits = document.createElement('span');
  edits.className = 'world-edits';
  edits.append(undo, clear);
  chord.className = 'world-chord';
  strip.append(status, scrub, chord, credits);
  row.append(stage, music, load, file, drive, volume, edits);
  panel.append(row, strip, msg);
  activity.append(panel);
  function select(id: string) {
    ctx.pause();
    ctx.set('step', 0);
    ctx.set('marks', 'x');
    ctx.set('score', id);
    ctx.refresh();
    ctx.focusPlot();
  }
  music.onchange = () => {
    if (music.value === 'local' && !library.has('local')) {
      music.value = key;
      file.click();
      return;
    }
    select(music.value);
  };
  file.onchange = async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    ctx.pause();
    try {
      if (f.size > maxBytes) throw new Error('Choose a MIDI file up to 8 MiB.');
      const track = parseMidi(new Uint8Array(await f.arrayBuffer()), f.name);
      if (ctx.signal.aborted) return;
      const reconnect = key === 'local' && !current;
      library.set('local', track);
      key = '';
      if (reconnect) {
        ctx.refresh();
        ctx.focusPlot();
      } else select('local');
    } catch (e) {
      report(e instanceof Error ? e.message : 'Cannot read the MIDI file.');
    }
  };
  function attach(song: Score) {
    current = song;
    peak = song.notes.reduce((v, n) => Math.max(v, n.end - n.time), 0);
    strip.hidden = false;
    report(key === 'local' ? 'Local file · stays in this tab. Shared links require the same file.' : '');
    if (key === 'local') music.options[music.length - 1].text = 'Local · ' + song.title;
    const edition = catalog.some(([id]) => id === key);
    credits.hidden = !edition;
    if (edition) credits.href = source(key);
    if (playing && audible) sound.play(song, state.step);
  }
  function pick(id: string) {
    key = id;
    current = undefined;
    sound.stop();
    strip.hidden = true;
    const request = ++generation;
    music.value = id;
    report('');
    const cached = library.get(id);
    if (cached) {
      attach(cached);
      return;
    }
    if (id === 'free') return;
    if (id === 'local') {
      report('Choose Open MIDI to reconnect your local file.');
      return;
    }
    const track = catalog.find(([code]) => code === id);
    if (!track) return;
    report('Loading ' + track[1] + '…');
    fetch('./families/worlds/web/scores/' + id + '.mid', { signal: ctx.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const song = parseMidi(new Uint8Array(await response.arrayBuffer()), track[1]);
        if (ctx.signal.aborted || request !== generation) return;
        library.set(id, song);
        attach(song);
        ctx.refresh();
      })
      .catch(() => {
        if (!ctx.signal.aborted && request === generation) {
          ctx.pause();
          report('Could not open this piece. Choose another score or Open MIDI.');
          ctx.refresh();
        }
      });
  }
  function roll(song: Score, t: number) {
    const now = t / hz;
    const left = now - 1.4,
      right = now + 5.6;
    const x = (s: number) => ((s - left) * canvas.width) / 7;
    pen.clearRect(0, 0, canvas.width, canvas.height);
    const sounding = new Set<string>();
    // Binary search the first onset that could still be visible.
    let lo = 0,
      hi = song.notes.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (song.notes[mid].time < left - peak) lo = mid + 1;
      else hi = mid;
    }
    for (let i = lo; i < song.notes.length; i++) {
      const n = song.notes[i];
      if (n.time > right) break;
      if (n.end < left) continue;
      const active = n.time <= now && n.end > now;
      if (active) sounding.add(pitchName(n.pitch));
      pen.globalAlpha = active ? 1 : n.end <= now ? 0.35 : 0.67;
      pen.fillStyle = hue(n.pitch);
      pen.fillRect(
        x(n.time),
        Math.max(0, Math.min(68, 92 - n.pitch)),
        Math.max(3, ((n.end - n.time) * canvas.width) / 7),
        4,
      );
    }
    pen.globalAlpha = 1;
    pen.fillStyle = '#fff3bc';
    pen.fillRect(x(now), 0, 2, canvas.height);
    status.textContent = clock(now) + ' / ' + clock(song.length / hz);
    const pitches = [...sounding];
    scrub.title = pitches.join(' ') || 'Rest';
    const label =
      pitches.length > 3 ? pitches.slice(0, 3).join(' ') + ' +' + (pitches.length - 3) : scrub.title;
    if (label !== chord.textContent) chord.textContent = label;
  }
  // The roll shows a seven-second window. Click a note's position to seek.
  scrub.onclick = (e) => {
    const box = scrub.getBoundingClientRect();
    if (current)
      ctx.set(
        'step',
        e.detail
          ? Math.max(
              0,
              Math.min(
                current.length,
                state.step + Math.round(hz * ((7 * (e.clientX - box.left)) / box.width - 1.4)),
              ),
            )
          : 0,
      );
    ctx.focusPlot();
  };
  return {
    update(s: Settings) {
      state = s;
      if (s.score !== key) pick(s.score);
      drive.value = String(s.drive);
      drive.disabled = volume.disabled = !current;
      edits.hidden = s.marks === 'x';
      const speed =
        s.score === 'free'
          ? id === 'disk'
            ? 0.22
            : id === 'relay'
              ? 0.3
              : id === 'ribbon'
                ? 0.85
                : 0.55
          : 1;
      if (speed !== previousSpeed) {
        ctx.setSpeed(speed);
        previousSpeed = speed;
      }
      if (current) roll(current, s.step);
      return current;
    },
    last(s: Settings) {
      return s.score === 'free' ? freeLength : (library.get(s.score)?.length ?? maxSteps);
    },
    playhead: sound.playhead,
    playback(on: boolean, s: Settings) {
      playing = on;
      if (on && current && audible) sound.play(current, s.step);
      else sound.stop();
    },
    dispose() {
      sound.dispose();
    },
    undo: () => {
      if (state.marks !== 'x') undo.click();
    },
    report,
  };
}
