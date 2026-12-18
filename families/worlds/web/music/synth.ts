import { hz, type Score, type Note } from './score.ts';

// The simulation gets discrete onsets. The synth schedules the original
// sub-tick times a little ahead on the audio clock, including after a seek.
export function synth(onError: () => void, showWait: (waiting: boolean) => void) {
  let audio: AudioContext | undefined, wave: PeriodicWave | undefined, bus: GainNode | undefined;
  let timer: number | undefined,
    origin = 0,
    cursor = 0;
  let firstStep = 0,
    lastTime = 0,
    changedAt = 0,
    waiting = false;
  function wait(active: boolean) {
    if (active !== waiting) showWait((waiting = active));
  }
  const voices = new Set<OscillatorNode>();
  function stop() {
    wait(false);
    window.clearInterval(timer);
    if (bus && audio) {
      bus.gain.setTargetAtTime(0, audio.currentTime, 0.007);
      for (const v of voices) v.stop(audio.currentTime + 0.035);
    }
    voices.clear();
    bus = undefined;
  }
  function strike(ctx: AudioContext, n: Note, offset: number) {
    if (!bus || !wave || voices.size >= 96) return;
    const t = Math.max(ctx.currentTime, origin + n.time),
      end = origin + n.end;
    if (end <= t) return;
    const osc = ctx.createOscillator(),
      env = ctx.createGain(),
      drum = n.channel === 9;
    if (drum) {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(n.pitch < 40 ? 165 : 800, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.09);
    } else {
      osc.setPeriodicWave(wave);
      osc.frequency.value = 440 * 2 ** ((n.pitch - 69) / 12);
    }
    const peak = (n.force / 127) ** 1.35 * Math.exp(-offset * 0.75);
    const release = drum ? Math.min(t + 0.1, end) : end;
    const hold = Math.max(t + 0.008, release);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(peak, t + 0.006);
    env.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * Math.exp(-0.95 * (hold - t))), hold);
    env.gain.setTargetAtTime(0, hold, drum ? 0.018 : 0.065);
    osc.connect(env).connect(bus);
    voices.add(osc);
    osc.onended = () => {
      voices.delete(osc);
      osc.disconnect();
      env.disconnect();
    };
    osc.start(t);
    osc.stop(hold + 0.38);
  }
  function play(score: Score, step: number) {
    stop();
    try {
      if (!audio) {
        audio = new AudioContext();
        const harmonics = new Float32Array([0, 1, 0.44, 0.21, 0.13, 0.08, 0.05, 0.02, 0.015]);
        wave = audio.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
      }
      const ctx = audio;
      const ready = ctx.resume();
      bus = ctx.createGain();
      const active = bus;
      void ready.catch(() => {
        if (bus === active) fail();
      });
      bus.gain.value = 0.14;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -12;
      limiter.ratio.value = 8;
      bus.connect(limiter).connect(ctx.destination);
      const from = step / hz;
      firstStep = step;
      lastTime = ctx.currentTime;
      changedAt = performance.now();
      origin = lastTime + 0.015 - from;
      cursor = 0;
      while (cursor < score.notes.length && score.notes[cursor].time < from) {
        const note = score.notes[cursor++];
        if (note.end > from && note.channel !== 9) strike(ctx, note, from - note.time);
      }
      function schedule() {
        const now = ctx.currentTime - origin;
        while (cursor < score.notes.length && score.notes[cursor].time < now + 0.135) {
          const n = score.notes[cursor++];
          strike(ctx, n, Math.max(0, now - n.time));
        }
      }
      schedule();
      timer = window.setInterval(schedule, 32);
    } catch {
      fail();
    }
  }
  function fail() {
    stop();
    onError();
  }
  // The audio device can start much later than the first animation frame.
  // Use the same clock for the score and the simulation, even across a stall.
  function playhead() {
    if (!bus || !audio) return;
    const time = audio.currentTime;
    if (time !== lastTime) {
      changedAt = performance.now();
      lastTime = time;
      wait(false);
    } else {
      const delay = performance.now() - changedAt;
      if (delay > 4000) {
        fail();
        return;
      }
      if (delay > 300) wait(true);
    }
    return Math.max(firstStep, Math.floor((time - origin) * hz));
  }
  return {
    play,
    stop,
    playhead,
    dispose() {
      stop();
      void audio?.close();
    },
  };
}
