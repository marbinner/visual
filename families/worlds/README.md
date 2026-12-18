# [Musical worlds](https://marbinner.github.io/visual/#/catalog?course=musical-worlds)

## Can you see a rest?

1. Open [Resonant orbits](https://marbinner.github.io/visual/#/world-orbits?score=original&step=166). Press Space. In the last part of the fourth bar of *Glass steps*, the piano roll goes quiet. Watch the wells fade while the particles keep moving.
2. Press `r` to replay from the start. Increase **Power loss**. Does that shorten the time each well stays bright? Does it stop the particles?
3. Try **Detached**. Listen for the same attacks while the wells cycle through fifths on their own. **Muted** does a different experiment. It silences the synth and leaves the simulation inputs alone.
4. Pick a piece, then use the first menu under the plot to carry its score, influence and position to another world. Switching pauses playback. Press Space to resume. Back restores the previous world's controls and taps.

## Six ways to play a note

| World | Where the note enters | What to watch |
| --- | --- | --- |
| [Resonant orbits · Clair de lune](https://marbinner.github.io/visual/#/world-orbits?score=1778&step=160) | The pitch class powers one of twelve wells. Each of 1,440 particles feels its own well and the one a fifth above. | A note changes velocity. Motion continues under a central restoring force, damping and a tangential drive. |
| [Crystal pulse · Rondo alla turca](https://marbinner.github.io/visual/#/world-crystal?score=108&step=42) | Pitch class sets the angle in a 23 × 23 × 23 cube. Register sets height. | Lower **Top layer** to zero. With **Odd count**, two arriving pulses can leave a hole. Switch to **Any input** to fill it. |
| [Möbius loom · Maple Leaf Rag](https://marbinner.github.io/visual/#/world-ribbon?score=23&step=112) | Pitch selects a lane and channel selects a quarter turn. | Set **Branch every** to **Never**. A pulse crossing the twisted seam returns to its starting lane after two laps. Try a straight seam. |
| [Twelve gates · Invention No. 8](https://marbinner.github.io/visual/#/world-sphere?score=61&step=50) | Each pitch class excites a pentagon among 2,550 hexagons. | Press `v` for both hemispheres. Link opposite pentagons and watch the far side respond a step later. |
| [Hyperbolic echoes · Gymnopédie No. 1](https://marbinner.github.io/visual/#/world-disk?score=37&step=64) | MIDI pitch modulo seven picks a tile in the first ring. | Compare a rim that echoes once with one that absorbs. Most tiles in this patch lie in the last shell. |
| [Switchboard · Revolutionary Étude](https://marbinner.github.io/visual/#/world-relay?score=743&step=50) | Pitch plus channel modulo seven picks a hub. | Each hub changes its route after sending. Compare a fixed route with a rotating one. |

**Onsets** injects a pulse on each attack with strength equal to MIDI velocity. **Sustain** doubles that strength and adds pulses at 40% of the new strength every 0.6 seconds while a note is held. **Strong** uses three times the original velocity with the same refresh pattern. A well clips its power to 8–255. On the five graphs, strength 160 or more also fires the source's local neighbors.

Between inputs, each firing site sends one pulse along each outgoing link, then recovers. A ready site applies its firing rule to the count of incoming pulses. A new note or tap can excite even a recovering site. A wave can therefore split, cancel or return long after its original note ends. Choose **No MIDI · free run** to study this propagation in isolation.

## Controls and files

- The gold playhead crosses a seven-second window. Click the piano roll to seek nearby or drag the bottom slider to travel through the entire piece. Focus the plot and use `,` or `.` for one simulation step, `g` for the start, `r` to replay and `v` to switch views where available.
- Tap a site to excite it. Press `i` to probe its neighborhood, `b` to excite the selected site and `u` to undo. Editing an earlier step replaces later taps. Press `f` to read the equations.
- The [21 classical and ragtime editions](SCORES.md) load individually. **Source** opens the edition page. *Glass steps* is a short original study generated in the player.
- **Open MIDI** reads a Standard MIDI file of type 0 or 1 in this tab. The player supports multiple tracks, tempo changes, SMPTE timing and sustain pedal. Use files up to 8 MiB and under 30 minutes. The parser also limits event counts and sustained voices. A shared link contains the settings, time and taps. For a local score, reopen the same file to restore that passage. The file and its name stay out of the link.
- Browser audio schedules the score at its original note times. The animation follows the audio clock, including when the sound device takes time to start. Muting resumes from the same step on the browser clock. A stalled audio clock falls back to silent playback after four seconds. The built-in synth uses one pitched timbre, simple percussion on channel 10 and up to 96 simultaneous voices. It ignores instrument changes and pitch bends. The simulation rounds note times to the nearest 50 ms and caches checkpoints for replay and seeking.

## Adding a world

The [player](web/music/player.ts) and [score parser](web/music/score.ts) are shared. A [graph](web/graph.ts) supplies positions, outgoing links and a function mapping pitch and channel to a source. The [model adapter](web/model.ts) sends that graph and time-ordered impulses to [Rust](src/lib.rs). Use [a view](web/views/relay/index.ts) to specify controls, metrics, projection and hit targets. Keep camera changes independent of simulation state.

After building the site, run `cargo test -p worlds` and `node --test tests/worlds.test.mjs` to check the dynamics, scores, graph geometry and browser controls.
