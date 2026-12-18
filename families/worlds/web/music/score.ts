export interface Note {
  time: number;
  end: number;
  pitch: number;
  force: number;
  channel: number;
}
export interface Score {
  title: string;
  notes: Note[];
  length: number;
}
export const hz = 20,
  maxSteps = 36000,
  maxBytes = 8 * 1024 * 1024;
export const clock = (t: number) =>
  Math.floor(t / 60) + '∶' + String(Math.floor(t % 60)).padStart(2, '0');
export const names = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const pitchName = (p: number) => names[p % 12] + (Math.floor(p / 12) - 1);
export const hue = (pitch: number) => 'hsl(' + ((pitch * 30 + 164) % 360) + ' 85% 70%)';
type Event = { tick: number; status: number; a: number; b: number };
function requireMidi(ok: boolean, message = 'Invalid or truncated MIDI file.') {
  if (!ok) throw new Error(message);
}

// Decode each track independently before merging. Delta ticks from every
// track then share a single piecewise-linear tempo map.
export function parseMidi(bytes: Uint8Array, title: string): Score {
  requireMidi(bytes.length <= maxBytes, 'Choose a MIDI file up to 8 MiB.');
  let pos = 0,
    limit = bytes.length;
  function byte() {
    requireMidi(pos < limit);
    return bytes[pos++];
  }
  function data() {
    const v = byte();
    requireMidi(v < 128);
    return v;
  }
  function integer(n: number) {
    let v = 0;
    while (n-- > 0) v = v * 256 + byte();
    return v;
  }
  function variable() {
    let v = 0;
    for (let i = 0; i < 4; i++) {
      const b = byte();
      v = v * 128 + (b & 127);
      if (b < 128) return v;
    }
    throw new Error('Invalid MIDI event length.');
  }
  function skip(n: number) {
    pos += n;
    requireMidi(pos <= limit);
  }
  requireMidi(integer(4) === 0x4d546864, 'Choose a Standard MIDI file (.mid or .midi).');
  const header = integer(4);
  requireMidi(header >= 6);
  const format = integer(2),
    tracks = integer(2),
    division = integer(2);
  requireMidi(format <= 1, 'Choose a type 0 or 1 MIDI file with a single timeline.');
  requireMidi(tracks > 0 && tracks <= 1024 && division !== 0 && (format !== 0 || tracks === 1));
  skip(header - 6);
  const fps = 256 - (division >> 8),
    smpte = !!(division & 32768);
  if (smpte) requireMidi([24, 25, 29, 30].includes(fps) && (division & 255) > 0);
  const events: Event[] = [];
  let final = 0;
  for (let track = 0; track < tracks;) {
    const type = integer(4),
      n = integer(4);
    if (type !== 0x4d54726b) {
      skip(n);
      continue;
    }
    track++;
    limit = pos + n;
    requireMidi(limit <= bytes.length);
    let tick = 0,
      running = 0;
    while (pos < limit) {
      tick += variable();
      const status = bytes[pos] >= 128 ? byte() : running;
      requireMidi(status >= 128);
      running = status < 240 ? status : 0;
      if (status === 255) {
        const tag = byte(),
          size = variable();
        if (tag === 81 && size === 3) {
          const tempo = integer(3);
          requireMidi(tempo > 0);
          events.push({ tick, status, a: tempo, b: 0 });
        } else skip(size);
        if (tag === 47) break;
      } else if (status === 240 || status === 247) skip(variable());
      else {
        requireMidi(status < 240);
        const cmd = status >> 4,
          a = data(),
          b = cmd === 12 || cmd === 13 ? 0 : data();
        if (cmd === 8 || cmd === 9 || (cmd === 11 && [64, 120, 123].includes(a)))
          events.push({ tick, status, a, b });
      }
      requireMidi(events.length < 300000, 'Too many MIDI events for this player.');
    }
    final = Math.max(tick, final);
    pos = limit;
    limit = bytes.length;
  }
  events.sort((a, b) => a.tick - b.tick);
  const notes: Note[] = [],
    pressed = new Map<number, Note[]>(),
    pedal = new Set<number>();
  const held = Array.from({ length: 16 }, () => new Set<Note>());
  let last = 0,
    time = 0,
    tempo = 500000;
  function advance(tick: number) {
    time +=
      (tick - last) *
      (smpte ? 1 / ((fps === 29 ? 30000 / 1001 : fps) * (division & 255)) : tempo / (1e6 * division));
    last = tick;
    requireMidi(time <= 1799, 'Choose a piece under 30 minutes.');
  }
  function release(note: Note) {
    note.end = Math.max(note.time + 0.025, time);
  }
  for (const { tick, status, a, b } of events) {
    advance(tick);
    if (status === 255) {
      tempo = a;
      continue;
    }
    const channel = status & 15,
      cmd = status >> 4,
      key = channel * 128 + a;
    if (cmd === 11) {
      if (a === 64 && b >= 64) {
        pedal.add(channel);
        continue;
      }
      pedal.delete(channel);
      held[channel].forEach(release);
      held[channel].clear();
      if (a !== 64)
        for (const [id, stack] of pressed)
          if (id >> 7 === channel) {
            stack.forEach(release);
            pressed.delete(id);
          }
    } else if (cmd === 9 && b) {
      const note = { time, end: 0, channel, pitch: a, force: b };
      notes.push(note);
      const stack = pressed.get(key) ?? [];
      requireMidi(stack.length < 1024, 'Too many simultaneous notes on one key.');
      stack.push(note);
      pressed.set(key, stack);
    } else {
      const note = pressed.get(key)?.shift();
      if (note) {
        if (pedal.has(channel)) held[channel].add(note);
        else release(note);
      }
    }
  }
  advance(final);
  requireMidi(notes.length > 0, 'This file contains no playable notes.');
  for (const n of notes) if (!n.end) n.end = Math.max(n.time + 0.2, time);
  // Bound the work of expanding held notes into 600 ms impulses.
  requireMidi(
    notes.reduce((sum, n) => sum + Math.ceil((n.end - n.time) / 0.6), 0) <= 400000,
    'This score has too many sustained voices.',
  );
  return { title, notes, length: Math.min(maxSteps, Math.ceil((time + 0.9) * hz)) };
}

// An original 16-bar study with staggered attacks and rests.
export function original(): Score {
  const notes: Note[] = [];
  for (let bar = 0; bar < 16; bar++) {
    const chord = [
      [45, 52, 60, 64, 71],
      [41, 48, 57, 60, 67],
      [48, 55, 62, 64, 72],
      [43, 50, 59, 62, 69],
    ][bar % 4];
    for (const [j, k] of [0, 2, 3, 4, 1, 3, 2, 4].entries()) {
      if (bar % 4 === 3 && j >= 5) break;
      const time = bar * 2.4 + j * 0.3;
      notes.push({
        time,
        end: time + (j === 0 ? 1.9 : 0.52),
        channel: 0,
        pitch: chord[k] + (bar >= 8 && j % 3 === 1 ? 12 : 0),
        force: j % 4 === 0 ? 96 : 68,
      });
    }
  }
  return { title: 'Glass steps', notes, length: 40 * hz };
}
