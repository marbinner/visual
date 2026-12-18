use super::*;

impl State {
    pub(crate) fn script(&mut self, cfg: Config, next: &mut Vec<f32>, ttl: &mut Vec<f32>) {
        let Config {
            b: lifespan,
            c: mutation,
            ..
        } = cfg;
        next.fill(0.);
        ttl.fill(0.);
        for (i, &v) in self.cells.iter().enumerate() {
            if v < 0. && self.aux[i] > 1. {
                next[i] = v;
                ttl[i] = self.aux[i] - 1.;
            }
            if v <= 0. {
                continue;
            }
            next[i] = -v;
            ttl[i] = lifespan as f32;
            let code = v as usize - 1;
            let dir = code & 7;
            let word = (code >> 3) as u8;
            let fork = word & 1 != 0;
            let rotated = word.rotate_right(1);
            for k in 0..=usize::from(fork) {
                let d = if !fork {
                    dir
                } else if k == 0 {
                    (dir + 7) & 7
                } else {
                    (dir + 1) & 7
                };
                let w = if k == 1 && mutation < 8 {
                    rotated ^ (1 << mutation)
                } else {
                    rotated
                };
                let (dx, dy) = COMPASS[d];
                let j = cfg.offset(i, dx, dy);
                if self.cells[j] != 0. {
                    continue;
                }
                if next[j] == 0. {
                    next[j] = packet(w as usize, d);
                } else {
                    next[j] = -2049.;
                    ttl[j] = lifespan as f32;
                }
            }
        }
        std::mem::swap(&mut self.cells, next);
        std::mem::swap(&mut self.aux, ttl);
    }
    pub(crate) fn glass(&mut self, cfg: Config, next: &mut Vec<f32>) {
        let Config { w, h, a, b, c, .. } = cfg;
        let v = &self.cells;
        for y in 0..h {
            for x in 0..w {
                let i = y * w + x;
                let hor = (v[if x == 0 { i + w - 1 } else { i - 1 }] as u32 & 2)
                    | (v[if x + 1 == w { i + 1 - w } else { i + 1 }] as u32 & 8);
                let ver = (v[if y == 0 { i + (h - 1) * w } else { i - w }] as u32 & 4)
                    | (v[if y + 1 == h { x } else { i + w }] as u32 & 1);
                let bits = hor | ver;
                let mut debt = self.aux[i] as i32;
                if bits == 0 && c > 0 && (self.t + 1).is_multiple_of(c) {
                    debt -= debt.signum();
                }
                debt += hor.count_ones() as i32 - ver.count_ones() as i32;
                let turn = if debt.unsigned_abs() as usize >= a {
                    debt.signum()
                } else {
                    0
                };
                let moved = if turn == 0 {
                    bits
                } else {
                    debt -= turn * a as i32;
                    let cw = match b {
                        0 => turn > 0,
                        1 => true,
                        _ => (x / 8 + y / 8) % 2 == 0,
                    };
                    if cw {
                        ((bits << 1) & 15) | (bits >> 3)
                    } else {
                        (bits >> 1) | ((bits & 1) << 3)
                    }
                };
                self.aux[i] = debt as f32;
                next[i] = (moved + 16 * u32::from(turn != 0)) as f32;
            }
        }
        std::mem::swap(&mut self.cells, next);
    }
    pub(crate) fn rewind(&mut self, cfg: Config, next: &mut Vec<f32>) {
        let Config { w, h, a, b, c, .. } = cfg;
        let forward = self.t < 64;
        let (source, dest) = if forward {
            (&self.cells, &self.aux)
        } else {
            (&self.aux, &self.cells)
        };
        for y in 0..h {
            let above = if y == 0 { w * (h - 1) } else { (y - 1) * w };
            let below = if y + 1 == h { 0 } else { (y + 1) * w };
            for x in 0..w {
                let i = y * w + x;
                let l = if x == 0 || x == h { x + h - 1 } else { x - 1 };
                let r = if x + 1 == h || x + 1 == w {
                    x + 1 - h
                } else {
                    x + 1
                };
                // These planes contain only 0 and 1. Inequality is XOR,
                // avoiding a float-to-integer conversion for every neighbor.
                let u = source[y * w + l] != source[y * w + r];
                let v = source[above + x] != source[below + x];
                let hinge = (source[above + l] != source[below + r]) ^ (source[i] != 0.);
                let kick = match a {
                    0 => {
                        if hinge {
                            v
                        } else {
                            u
                        }
                    }
                    1 => u ^ v,
                    _ => (u | v) ^ hinge,
                };
                next[i] = ((dest[i] != 0.) ^ kick) as u8 as f32;
            }
        }
        std::mem::swap(&mut self.cells, &mut self.aux);
        if forward {
            std::mem::swap(&mut self.cells, next);
        } else {
            std::mem::swap(&mut self.aux, next);
        }
        if self.t + 1 == 64 {
            for j in 0..b {
                let at = (h / 2) * w + h + h / 2;
                let i = if j == 0 {
                    at
                } else {
                    (j * 17 + h / 2) % h * w + h + (j * 31 + h / 2) % h
                };
                let plane = if c == 0 {
                    &mut self.cells
                } else {
                    &mut self.aux
                };
                plane[i] = 1. - plane[i];
            }
        }
    }
}

// Preview the eight adjacent programs without touching the running world,
// its random sequence or its undo history. No edge is reached by tick 19.
const SIDE: usize = 43;
thread_local! {static ATLAS:RefCell<Vec<f32>>=const {RefCell::new(Vec::new())}}
#[unsafe(no_mangle)]
pub extern "C" fn variants(word: usize, lifetime: usize, flip: usize) -> *const f32 {
    ATLAS.with(|slot| {
        let mut atlas = slot.borrow_mut();
        atlas.clear();
        for bit in 0..8 {
            let cfg = Config {
                kind: Script,
                w: SIDE,
                h: SIDE,
                initial: 1,
                a: word ^ (1 << bit),
                b: lifetime,
                c: flip,
            };
            let mut r = World::new(cfg, 0);
            for _ in 0..19 {
                r.now.script(cfg, &mut r.scratch, &mut r.scratch_aux);
            }
            atlas.extend_from_slice(&r.now.cells);
        }
        atlas.as_ptr()
    })
}
