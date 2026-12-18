//! Finite graphs and a continuous particle system, driven by the same score.
//! A score is a sorted sequence of (tick, site, pitch, strength) impulses.
use std::cell::RefCell;
mod gravity;
#[cfg(test)]
mod tests;
type Links = [u32; 9]; // degree followed by up to eight outgoing neighbors
type Strike = [u32; 4];
const ISLANDS: usize = 7;
const CLUSTER: usize = 37;
const PLANETS: usize = 5;
#[derive(Clone, Copy, Default)]
#[repr(C)]
struct Site {
    age: u8, // zero ready, one firing, higher values recovering
    color: u8,
    visits: u8,
    rotor: u8,
}
#[derive(Clone, Default)]
struct State {
    t: usize,
    sites: Vec<Site>,
    particles: Vec<[f32; 9]>,
    cursor: usize,
}
#[derive(Default)]
struct World {
    kind: usize,
    gate: usize,
    life: u8,
    stride: usize,
    links: Vec<Links>,
    music: Vec<Strike>,
    now: State,
    history: Vec<State>,
    counts: Vec<u8>,
    tones: Vec<u8>,
}
fn excite(s: &mut Site, color: u8) {
    s.age = 1;
    s.color = color;
    s.visits = s.visits.saturating_add(1);
}
impl World {
    fn reset(&mut self, kind: usize, gate: usize, life: u8, seed: u32, last: usize) {
        self.kind = kind;
        self.life = life;
        self.gate = gate;
        self.stride = 32.max(last.div_ceil(96));
        self.now = State {
            sites: vec![Site::default(); self.links.len()],
            ..State::default()
        };
        self.counts = vec![0; self.links.len()];
        self.tones = vec![0; self.links.len()];
        if kind == PLANETS {
            self.now.particles = gravity::seed(seed)
        }
        self.apply();
        self.history.clear();
        self.history.push(self.now.clone());
    }
    fn apply(&mut self) {
        let s = &mut self.now;
        while let Some(&[tick, site, pitch, force]) = self.music.get(s.cursor) {
            if tick as usize != s.t {
                break;
            }
            s.cursor += 1;
            let i = site as usize;
            if i >= s.sites.len() {
                continue;
            }
            if self.kind == PLANETS {
                s.sites[i].age = (force.clamp(8, 255)) as u8;
                s.sites[i].visits = s.sites[i].visits.saturating_add(1);
                continue;
            }
            let color = (pitch % 12) as u8;
            excite(&mut s.sites[i], color);
            if force >= 160 {
                let row = &self.links[i];
                for &j in &row[1..=row[0] as usize] {
                    excite(&mut s.sites[j as usize], color)
                }
            }
        }
    }
    fn pulse(&mut self) {
        let s = &mut self.now;
        self.counts.fill(0);
        for (i, node) in s.sites.iter_mut().enumerate() {
            if node.age != 1 {
                continue;
            }
            let mut send = |k: usize| {
                self.counts[k] += 1;
                self.tones[k] = node.color;
            };

            let row = &self.links[i];
            for &j in &row[1..=row[0] as usize] {
                send(j as usize)
            }
            if self.kind == 4 && i.is_multiple_of(CLUSTER) {
                let next = (i / CLUSTER + 1 + node.rotor as usize) % ISLANDS;
                send(next * CLUSTER);
                node.rotor = (node.rotor + self.gate as u8) % ((ISLANDS - 1) as u8);
            }
        }
        for (i, site) in s.sites.iter_mut().enumerate() {
            if site.age != 0 {
                if site.age < self.life {
                    site.age += 1
                } else if self.kind == 3
                    && self.gate >= 4
                    && self.links[i][0] < 7
                    && site.visits == 1
                {
                    // The outer shell echoes just its first pulse after recovery.
                    excite(site, site.color);
                } else {
                    site.age = 0
                }
                continue;
            }
            let n = self.counts[i];
            let take = match (self.kind, self.gate % 4) {
                (4, _) => n > 0,
                (_, 0) => n == 1,
                (_, 1) => n % 2 == 1,
                (_, 2) => n > 0,
                (_, 3) => n == 2,
                _ => false,
            };
            if take {
                excite(site, self.tones[i])
            }
        }
    }
    fn seek(&mut self, to: usize, budget: usize) -> usize {
        let snap = (to / self.stride).min(self.history.len() - 1);
        if self.now.t > to || self.now.t < snap * self.stride {
            self.now.clone_from(&self.history[snap]);
        }
        for _ in self.now.t..to.min(self.now.t + budget) {
            if self.kind == PLANETS {
                gravity::step(&mut self.now, self.gate, self.life)
            } else {
                self.pulse()
            }
            self.now.t += 1;
            self.apply();
            if self.now.t == self.history.len() * self.stride {
                self.history.push(self.now.clone());
            }
        }
        self.now.t
    }
}

thread_local! {static WORLD:RefCell<World>=RefCell::default();}
#[unsafe(no_mangle)]
pub extern "C" fn abi_version() -> u32 {
    1
}
#[unsafe(no_mangle)]
pub extern "C" fn reserve(channel: u32, len: usize) -> *mut u32 {
    WORLD.with_borrow_mut(|w| {
        if channel == 0 {
            w.links.resize(len, [0; 9]);
            w.links.as_mut_ptr().cast()
        } else {
            w.music.resize(len, [0; 4]);
            w.music.as_mut_ptr().cast()
        }
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn init(kind: usize, gate: usize, life: u8, seed: u32, last: usize) {
    WORLD.with_borrow_mut(|w| w.reset(kind, gate, life, seed, last));
}
#[unsafe(no_mangle)]
pub extern "C" fn advance(to: usize, budget: usize) -> usize {
    WORLD.with_borrow_mut(|w| w.seek(to, budget))
}
#[unsafe(no_mangle)]
pub extern "C" fn sites() -> *const u8 {
    WORLD.with_borrow(|w| w.now.sites.as_ptr().cast())
}
#[unsafe(no_mangle)]
pub extern "C" fn particles() -> *const f32 {
    WORLD.with_borrow(|w| w.now.particles.as_ptr().cast())
}
