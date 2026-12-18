use super::*;
mod continuous;
mod discrete;
#[cfg(test)]
mod tests;

const COMPASS: [(i32, i32); 8] = [
    (0, -1),
    (1, -1),
    (1, 0),
    (1, 1),
    (0, 1),
    (-1, 1),
    (-1, 0),
    (-1, -1),
];
fn wrap(x: i32, n: usize) -> usize {
    x.rem_euclid(n as i32) as usize
}
impl Config {
    fn offset(self, i: usize, dx: i32, dy: i32) -> usize {
        wrap((i / self.w) as i32 + dy, self.h) * self.w + wrap((i % self.w) as i32 + dx, self.w)
    }
}

impl State {
    pub(super) fn init_invention(&mut self, cfg: Config) {
        let Config {
            kind,
            w,
            h,
            initial,
            a,
            ..
        } = cfg;
        let middle = (h / 2) * w + w / 2;
        match kind {
            Script => {
                let n = match initial {
                    0 => 2,
                    1 => 1,
                    2 => 10,
                    _ => 0,
                };
                for k in 0..n {
                    let at = if n == 2 {
                        middle - w / 4 + k * w / 2
                    } else if n == 1 {
                        middle
                    } else {
                        self.random() as usize % cfg.size()
                    };
                    for d in (0..8).step_by(if n == 10 { 4 } else { 2 }) {
                        let (dx, dy) = COMPASS[d];
                        let i = cfg.offset(at, dx, dy);
                        self.cells[i] = packet(a, d);
                    }
                }
            }
            Glass => {
                for y in 0..h {
                    for x in 0..w {
                        let i = y * w + x;
                        let dx = x.abs_diff(w / 2);
                        let dy = y.abs_diff(h / 2);
                        self.cells[i] = match initial {
                            0 if dx > 8 && dx < w / 2 - 8 && dy < 10 => {
                                if x < w / 2 {
                                    2.
                                } else {
                                    8.
                                }
                            }
                            0 if dy > 12 && dy < h / 2 - 4 && dx < 7 => {
                                if y < h / 2 {
                                    4.
                                } else {
                                    1.
                                }
                            }
                            1 if self.chance(7, 100) => (1u32 << (self.random() % 4)) as f32,
                            2 if x % 24 < 9 && y % 20 < 7 => (1 << ((x / 24 + y / 20) % 4)) as f32,
                            _ => 0.,
                        }
                    }
                }
            }
            Rewind => {
                // Two copies of the same pair of bit planes. Each half wraps independently.
                let petals = 4. + (self.random() % 5) as f32;
                for y in 0..h {
                    for x in 0..h {
                        let u = (2 * x + 1) as f32 / h as f32 - 1.;
                        let v = (2 * y + 1) as f32 / h as f32 - 1.;
                        let r = u.hypot(v);
                        let angle = v.atan2(u);
                        let f = (angle * petals + 2.8 * r).cos();
                        let (now, past) = match initial {
                            0 => (
                                (r - 0.61 - 0.2 * f).abs() < 0.063 || r < 0.14,
                                (r - 0.4 + 0.16 * f).abs() < 0.088 || r < 0.08,
                            ),
                            1 => (x == h / 2 && y == h / 2, false),
                            2 => ((x / 8 + y / 8) % 2 == 0, (x / 8).is_multiple_of(2)),
                            _ => (false, false),
                        };
                        for i in [y * w + x, y * w + x + h] {
                            self.cells[i] = now as u8 as f32;
                            self.aux[i] = past as u8 as f32;
                        }
                    }
                }
            }
            _ => self.seed_field(cfg),
        }
    }
    pub(super) fn edit_invention(&mut self, cfg: Config, at: usize, tool: usize) {
        let Config { kind, w, h, a, .. } = cfg;
        if kind == Rewind {
            let i = (at / w) * w + (at % h);
            match tool {
                0 => {
                    for j in [i, i + h] {
                        self.cells[j] = 0.;
                        self.aux[j] = 0.;
                    }
                }
                1 => {
                    self.cells[i + h] = 1. - self.cells[i + h];
                }
                2 => {
                    self.cells[i] = 1.;
                    self.cells[i + h] = 1.;
                }
                _ => self.aux[i + h] = 1. - self.aux[i + h],
            }
            return;
        }
        if kind == Script && tool > 0 {
            for d in (0..8).step_by(2) {
                let (dx, dy) = COMPASS[d];
                let i = cfg.offset(at, dx, dy);
                self.cells[i] = packet(if tool == 1 { a } else { a ^ 255 }, d);
                self.aux[i] = 0.;
            }
            return;
        }
        let radius: i32 = match kind {
            Rails => 6,
            Glass if tool > 0 => 1,
            _ => 3,
        };
        for x in -radius..=radius {
            for y in -radius..=radius {
                if x * x + y * y > radius * radius {
                    continue;
                }
                let j = cfg.offset(at, x, y);
                if tool == 0 && kind != Lace {
                    self.cells[j] = 0.;
                    self.aux[j] = 0.;
                    continue;
                }
                if kind == Glass {
                    self.cells[j] = 1u32.wrapping_shl((tool - 1) as u32) as f32;
                } else {
                    self.touch_field(cfg, j, tool, x, y);
                }
            }
        }
    }
}
fn packet(word: usize, dir: usize) -> f32 {
    (1 + dir + 8 * word) as f32
}
