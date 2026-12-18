use super::*;

impl State {
    pub(super) fn start(&mut self, cfg: Config) {
        let Config {
            kind,
            w,
            h,
            initial,
            a,
            b,
            c,
        } = cfg;
        let mid = h / 2 * w + w / 2;
        if matches!(kind, Life | Brain | Fire) {
            self.aux.fill(255.);
        }
        match kind {
            Ant => {
                self.agents.push([(w / 2) as f32, (h / 2) as f32, 0., -1.]);
                if initial == 1 {
                    self.agents
                        .push([(w / 2 - 8) as f32, (h / 2 + 4) as f32, 0., 1.]);
                }
                if initial == 2 {
                    for i in 0..cfg.size() {
                        self.cells[i] = self.chance(8, 100) as u8 as f32;
                    }
                }
            }
            Line => match initial {
                0 => self.cells[w / 2] = 1.,
                1 => {
                    for i in 0..w {
                        self.cells[i] = self.chance(1, 2) as u8 as f32;
                    }
                }
                2 => {
                    self.cells[w / 2 - 12] = 1.;
                    self.cells[w / 2 + 12] = 1.;
                }
                _ => (),
            },
            Life if initial != 0 => {
                match initial {
                    1 => self.stamp(cfg, mid, 3),
                    2 => self.stamp(cfg, mid, 4),
                    3 => {
                        // A pentomino that sheds gliders
                        for j in [mid - w, mid - w + 1, mid, mid - 1, mid + w] {
                            self.cells[j] = 1.;
                        }
                    }
                    4 => {
                        for i in 0..10 {
                            self.cells[mid + i - 5] = 1.;
                        }
                    }
                    _ => (),
                }
            }
            Sand => {
                let base = match initial {
                    1 => 2.,
                    2 => 3.,
                    _ => 0.,
                };
                self.cells.fill(base);
                self.cells[mid] += a as f32;
                self.added = base as usize * cfg.size() + a;
            }
            Dye | Wave | Flock => self.init_field(cfg),
            Script | Glass | Rewind | Rails | Lace | Choir => self.init_invention(cfg),
            _ => {
                for i in 0..cfg.size() {
                    self.cells[i] = match kind {
                        Life => self.chance(c, 100) as u8 as f32,
                        Brain if initial == 0 => {
                            if self.chance(b, 100) {
                                1.
                            } else if self.chance(b, 100) {
                                2.
                            } else {
                                0.
                            }
                        }
                        Brain if initial == 1 && i % w % 22 < 2 && i / w % 18 < 6 => 1.,
                        Cyclic if initial == 0 => (self.random() as usize % a) as f32,
                        Cyclic if initial == 1 => (((i % w) / 6 + (i / w) / 6) % a) as f32,
                        Fire if self.chance(c, 100) => 1.,
                        _ => 0.,
                    }
                }
                if kind == Fire && initial == 0 {
                    self.cells[mid] = 2.;
                }
                if kind == Fire && initial == 1 {
                    for y in 0..h {
                        self.cells[y * w + w / 4] = 2.;
                    }
                }
            }
        }
    }
    pub(super) fn stroke(&mut self, cfg: Config, m: Mark) {
        let w = cfg.w;
        let x = (m.from % w) as i32;
        let y = (m.from / w) as i32;
        let dx = (m.to % w) as i32 - x;
        let dy = (m.to / w) as i32 - y;
        let n = dx.abs().max(dy.abs()).max(1);
        for i in (if m.from == m.to { n } else { 1 })..=n {
            let at = (y + i * dy / n) as usize * w + (x + i * dx / n) as usize;
            self.stamp(cfg, at, m.tool);
        }
    }
    fn stamp(&mut self, cfg: Config, at: usize, tool: usize) {
        let Config { kind, w, h, .. } = cfg;
        if matches!(kind, Script | Glass | Rewind | Rails | Lace | Choir) {
            self.edit_invention(cfg, at, tool);
            return;
        }
        if kind == Line {
            self.cells[(self.t % h) * w + at % w] = (tool != 0) as u8 as f32;
            return;
        }
        if kind == Life && (tool == 3 || tool == 4) {
            let offsets = if tool == 3 {
                &[(0, -1), (1, 0), (-1, 1), (0, 1), (1, 1)][..]
            } else {
                &[(-1, 0), (0, 0), (1, 0)]
            };
            for &(x, y) in offsets {
                let i = ((at / w + h) as i32 + y) as usize % h * w
                    + ((at % w + w) as i32 + x) as usize % w;
                self.cells[i] = 1.;
                self.aux[i] = 0.;
            }
            return;
        }
        let r: i32 = match (kind, tool) {
            (Flock, _) => 13,
            (Sand | Ant, _) => 0,
            (Wave, 3) => 0,
            (Wave | Dye, _) => 3,
            (_, 1) => 0,
            _ => 2,
        };
        if kind == Flock {
            self.steer(cfg, at, tool, r as f32);
            return;
        }
        for dy in -r..=r {
            for dx in -r..=r {
                if dx * dx + dy * dy > r * r {
                    continue;
                }
                let x = (at % w) as i32 + dx;
                let y = (at / w) as i32 + dy;
                if x < 0 || y < 0 || x >= w as i32 || y >= h as i32 {
                    continue;
                }
                let i = y as usize * w + x as usize;
                if kind == Wave
                    && (x == 0
                        || x == w as i32 - 1
                        || y == 0
                        || y == h as i32 - 1
                        || (self.cells[i] == WALL && tool != 0))
                {
                    continue;
                }
                if kind != Sand {
                    self.aux[i] = 0.;
                }
                self.cells[i] = match kind {
                    Sand => {
                        if tool == 0 {
                            self.loss += self.cells[i] as usize;
                            0.
                        } else {
                            let n = if tool == 1 { 4 } else { 256 };
                            self.added += n;
                            self.cells[i] + n as f32
                        }
                    }
                    Dye => {
                        self.aux[i] = if tool == 0 { 1. } else { 0.45 };
                        if tool == 0 { 0. } else { 0.9 }
                    }
                    Wave => {
                        let value = match tool {
                            0 => 0.,
                            3 => WALL,
                            _ => {
                                (if tool == 1 { 1. } else { -1. })
                                    * (1. - (dx * dx + dy * dy) as f32 / 10.)
                            }
                        };
                        self.aux[i] = value;
                        value
                    }
                    _ if tool == 0 => 0.,
                    Fire if tool == 2 => 2.,
                    Cyclic if tool == 2 => (self.random() as usize % cfg.a) as f32,
                    _ => 1.,
                }
            }
        }
    }

    #[inline(never)]
    pub(super) fn generation(&mut self, cfg: Config, out: &mut Vec<f32>) {
        let Config {
            w, h, kind, a, b, ..
        } = cfg;
        for y in 0..h {
            let up = if y == 0 { (h - 1) * w } else { (y - 1) * w };
            let down = if y == h - 1 { 0 } else { (y + 1) * w };
            let row = y * w;
            for x in 0..w {
                let l = if x == 0 { w - 1 } else { x - 1 };
                let r = if x + 1 == w { 0 } else { x + 1 };
                let i = row + x;
                let old = self.cells[i];
                let target = match kind {
                    Fire => 2.,
                    Cyclic => {
                        if old + 1. == a as f32 {
                            0.
                        } else {
                            old + 1.
                        }
                    }
                    _ => 1.,
                };
                let v = &self.cells;
                let mut n = (v[row + l] == target) as usize
                    + (v[row + r] == target) as usize
                    + (v[up + x] == target) as usize
                    + (v[down + x] == target) as usize;
                if kind != Fire && !(kind == Cyclic && cfg.c == 4) {
                    n += (v[up + l] == target) as usize
                        + (v[up + r] == target) as usize
                        + (v[down + l] == target) as usize
                        + (v[down + r] == target) as usize;
                }
                out[i] = match kind {
                    Life => ((if old == 0. { a } else { b }) >> n & 1) as f32,
                    Brain => {
                        if old == 1. {
                            2.
                        } else if old == 2. {
                            0.
                        } else {
                            (n == a) as u8 as f32
                        }
                    }
                    Cyclic => {
                        if n >= b {
                            target
                        } else {
                            old
                        }
                    }
                    Fire => {
                        // Draw for every site to keep the same random field
                        // under changes to planting or ignition.
                        let u = self.random() as u64;
                        if old == 0. {
                            (u * 10000 < (a as u64) << 24) as u8 as f32
                        } else if old == 2. {
                            0.
                        } else if n > 0 || u * 1000000 < (b as u64) << 24 {
                            2.
                        } else {
                            1.
                        }
                    }
                    _ => unreachable!(),
                };
                self.aux[i] = if out[i] == old {
                    (self.aux[i] + 1.).min(255.)
                } else {
                    0.
                };
            }
        }
        std::mem::swap(&mut self.cells, out);
    }

    pub(super) fn row(&mut self, cfg: Config) {
        let Config { w, h, a, .. } = cfg;
        let src = (self.t % h) * w;
        let dest = ((self.t + 1) % h) * w;
        let mut bits = 2 * self.cells[src + w - 1] as usize + self.cells[src] as usize;
        for x in 0..w {
            bits = (2 * bits + self.cells[src + (x + 1) % w] as usize) & 7;
            self.cells[dest + x] = ((a >> bits) & 1) as f32;
        }
    }
    pub(super) fn walk(&mut self, cfg: Config) {
        let Config { w, h, a, .. } = cfg;
        let turns: &[bool] = match a {
            0 => &[true, false],
            1 => &[false, false, true, true],
            _ => &[true, false, true, true, false],
        };
        for [x, y, dx, dy] in &mut self.agents {
            let slot = &mut self.cells[*y as usize * w + *x as usize];
            let colour = *slot as usize;
            (*dx, *dy) = if turns[colour] {
                (-*dy, *dx)
            } else {
                (*dy, -*dx)
            };
            *slot = ((colour + 1) % turns.len()) as f32;
            *x = (*x + *dx + w as f32) % w as f32;
            *y = (*y + *dy + h as f32) % h as f32;
        }
    }
    #[inline(never)]
    pub(super) fn sand(&mut self, cfg: Config, out: &mut Vec<f32>) {
        let Config { w, h, b, .. } = cfg;
        out.fill(0.);
        for (i, &height) in self.cells.iter().enumerate() {
            let d = (height as usize / 4) as f32;
            out[i] += height - 4. * d;
            if d == 0. {
                continue;
            }
            self.aux[i] += d;
            for j in [
                (i % w != 0).then(|| i - 1),
                (i % w != w - 1).then_some(i + 1),
                (i >= w).then(|| i - w),
                (i < w * (h - 1)).then_some(i + w),
            ] {
                if let Some(k) = j {
                    out[k] += d;
                } else {
                    self.loss += d as usize;
                }
            }
        }
        if b > 0 {
            out[(h / 2) * w + w / 2] += b as f32;
            self.added += b;
        }
        std::mem::swap(&mut self.cells, out);
    }
}
