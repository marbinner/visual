//! Synchronous lattices and local field models. Time is an integer and edits
//! belong to the frame where they were made, including frame zero.
use std::cell::RefCell;
mod cells;
mod fields;
mod inventions;
#[cfg(test)]
mod tests;
use fields::WALL;

#[derive(Clone, Copy, Debug, PartialEq)]
enum Kind {
    Life,
    Line,
    Brain,
    Cyclic,
    Ant,
    Fire,
    Sand,
    Dye,
    Wave,
    Flock,
    Script,
    Glass,
    Rewind,
    Rails,
    Lace,
    Choir,
}
use Kind::*;
#[derive(Clone, Copy)]
struct Config {
    kind: Kind,
    w: usize,
    h: usize,
    initial: usize,
    a: usize,
    b: usize,
    c: usize,
}
impl Config {
    fn size(self) -> usize {
        self.w * self.h
    }
}
#[derive(Clone)]
struct State {
    t: usize,
    seed: u32,
    cells: Vec<f32>,
    aux: Vec<f32>,
    agents: Vec<[f32; 4]>,
    loss: usize,
    added: usize,
}
impl State {
    fn random(&mut self) -> u32 {
        self.seed = self.seed.wrapping_mul(1664525).wrapping_add(1013904223);
        self.seed >> 8
    }
    fn chance(&mut self, p: usize, out_of: usize) -> bool {
        (self.random() as u64) * (out_of as u64) < (p as u64) << 24
    }
}
#[derive(Clone, Copy)]
struct Mark {
    t: usize,
    tool: usize,
    from: usize,
    to: usize,
}

struct World {
    cfg: Config,
    now: State,
    scratch: Vec<f32>,
    scratch_aux: Vec<f32>,
    next_agents: Vec<[f32; 4]>,
    marks: Vec<Mark>,
    checkpoints: Vec<State>,
    // Keep the last few ticks between snapshots for single-frame rewind.
    recent: [Option<State>; 8],
    stride: usize,
}
impl World {
    fn new(cfg: Config, seed: u32) -> Self {
        let n = cfg.size();
        let mut now = State {
            t: 0,
            seed,
            cells: vec![0.; n],
            aux: vec![0.; n],
            agents: vec![],
            loss: 0,
            added: 0,
        };
        now.start(cfg);
        Self {
            cfg,
            scratch: vec![0.; n],
            scratch_aux: vec![0.; n],
            next_agents: now.agents.clone(),
            marks: vec![],
            checkpoints: vec![now.clone()],
            recent: std::array::from_fn(|_| None),
            now,
            stride: match cfg.kind {
                Ant => 512,
                Dye | Wave => 64,
                _ => 32,
            },
        }
    }
    fn paint(&mut self, m: Mark) {
        if m.from >= self.cfg.size()
            || m.to >= self.cfg.size()
            || self.marks.last().is_some_and(|x| x.t > m.t)
        {
            return;
        }
        self.marks.push(m);
        if m.t == self.now.t {
            self.now.stroke(self.cfg, m);
            for entry in &mut self.recent {
                if entry.as_ref().is_some_and(|s| s.t >= m.t) {
                    *entry = None;
                }
            }
            self.checkpoints.truncate(m.t / self.stride + 1);
            if m.t.is_multiple_of(self.stride) {
                self.checkpoints[m.t / self.stride].clone_from(&self.now)
            }
        }
    }
    // Return after a bounded batch. Large random seeks can yield back to
    // the browser between batches. Rewind includes PRNG and field history.
    fn seek(&mut self, target: usize, limit: usize) -> usize {
        if target == self.now.t {
            return target;
        }
        if let Some(past) = self.recent[target % self.recent.len()]
            .as_ref()
            .filter(|s| s.t == target)
        {
            self.now.clone_from(past);
            return target;
        }
        let idx = (target / self.stride).min(self.checkpoints.len() - 1);
        if self.now.t > target || self.now.t < idx * self.stride {
            self.now.clone_from(&self.checkpoints[idx]);
        }
        let mut event = self.marks.partition_point(|m| m.t <= self.now.t);
        let cfg = self.cfg;
        for _ in self.now.t..target.min(self.now.t + limit) {
            let s = &mut self.now;
            if target - s.t <= self.recent.len() && !matches!(cfg.kind, Ant | Line) {
                let slot = &mut self.recent[s.t % self.recent.len()];
                if let Some(old) = slot {
                    old.clone_from(s);
                } else {
                    *slot = Some(s.clone());
                }
            }
            match cfg.kind {
                Line => s.row(cfg),
                Ant => s.walk(cfg),
                Sand => s.sand(cfg, &mut self.scratch),
                Flock => s.flock(cfg, &mut self.next_agents),
                Dye => s.diffuse(cfg, &mut self.scratch, &mut self.scratch_aux),
                Wave => s.wave(cfg, &mut self.scratch),
                Life | Brain | Cyclic | Fire => s.generation(cfg, &mut self.scratch),
                Script => s.script(cfg, &mut self.scratch, &mut self.scratch_aux),
                Glass => s.glass(cfg, &mut self.scratch),
                Rewind => s.rewind(cfg, &mut self.scratch),
                Rails => s.rails(cfg, &mut self.scratch, &mut self.scratch_aux),
                Lace => s.lace(cfg, &mut self.scratch),
                Choir => s.choir(cfg, &mut self.scratch),
            }
            s.t += 1;
            while let Some(m) = self.marks.get(event).filter(|m| m.t == s.t) {
                s.stroke(cfg, *m);
                event += 1;
            }
            if s.t.is_multiple_of(self.stride) && self.checkpoints.len() == s.t / self.stride {
                self.checkpoints.push(s.clone());
            }
        }
        self.now.t
    }
}
thread_local! {static RUN:RefCell<Option<World>>=const {RefCell::new(None)}}
fn with_world<T>(f: impl FnOnce(&mut World) -> T) -> T {
    RUN.with(|cell| f(cell.borrow_mut().as_mut().expect("Initialize world first")))
}
#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}
#[unsafe(no_mangle)]
pub extern "C" fn init(
    id: usize,
    w: usize,
    h: usize,
    seed: u32,
    initial: usize,
    a: usize,
    b: usize,
    c: usize,
) {
    let kind = [
        Life, Line, Brain, Cyclic, Ant, Fire, Sand, Dye, Wave, Flock, Script, Glass, Rewind, Rails,
        Lace, Choir,
    ][id];
    let cfg = Config {
        kind,
        w,
        h,
        initial,
        a,
        b,
        c,
    };
    RUN.with(|cell| *cell.borrow_mut() = Some(World::new(cfg, seed)));
}
#[unsafe(no_mangle)]
pub extern "C" fn paint(t: usize, tool: usize, from: usize, to: usize) {
    with_world(|r| r.paint(Mark { t, tool, from, to }));
}
#[unsafe(no_mangle)]
pub extern "C" fn advance(target: usize, limit: usize) -> usize {
    with_world(|r| r.seek(target, limit))
}
#[unsafe(no_mangle)]
pub extern "C" fn data(channel: u32) -> *const f32 {
    with_world(|r| match channel {
        0 => r.now.cells.as_ptr(),
        1 => r.now.aux.as_ptr(),
        _ => r.now.agents.as_ptr().cast(),
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn counter(channel: u32) -> usize {
    with_world(|r| match channel {
        0 => r.now.loss,
        1 => r.now.added,
        _ => r.now.agents.len(),
    })
}
