use super::*;
pub(super) const WALL: f32 = -9999.;
fn delta(d: f32, span: f32) -> f32 {
    if d > span * 0.5 {
        d - span
    } else if d < -span * 0.5 {
        d + span
    } else {
        d
    }
}
// Avoid copying the six slices for each of the two stencils per cell.
#[inline(always)]
fn lap([top, mid, bot]: [&[f32]; 3], l: usize, x: usize, r: usize) -> f32 {
    0.2 * (mid[l] + mid[r] + top[x] + bot[x]) + 0.05 * (top[l] + top[r] + bot[l] + bot[r]) - mid[x]
}
impl State {
    pub(super) fn init_field(&mut self, cfg: Config) {
        let Config {
            w,
            h,
            kind,
            initial,
            ..
        } = cfg;
        match kind {
            Dye => {
                self.aux.fill(1.);
                for _ in 0..[96, 1, 22][initial] {
                    let x = if initial == 1 {
                        w / 2 - 2
                    } else {
                        self.random() as usize % w
                    };
                    let y = if initial == 1 {
                        h / 2
                    } else {
                        self.random() as usize % h
                    };
                    self.stroke(
                        cfg,
                        Mark {
                            t: 0,
                            tool: 1,
                            from: y * w + x,
                            to: y * w + x + if initial == 1 { 5 } else { 0 },
                        },
                    );
                }
            }
            Wave if initial == 2 => {
                for y in 1..h - 1 {
                    if y.abs_diff(h / 2).abs_diff(12) > 2 {
                        self.cells[y * w + w / 2] = WALL;
                    }
                }
            }
            Flock => {
                for i in 0..[200, 96, 360][initial] {
                    let x = (self.random() % 10000) as f32 * w as f32 / 10000.;
                    let y = (self.random() % 10000) as f32 * h as f32 / 10000.;
                    let a = (self.random() % 6283) as f32 / 1000.;
                    self.agents.push([x, y, a.cos(), a.sin()]);
                    self.cells[y as usize * w + x as usize] = if i == 0 { 2. } else { 1. };
                }
            }
            _ => (),
        }
    }
    // Traverse three contiguous rows. Wrapping is confined to their ends.
    #[inline(never)]
    pub(super) fn diffuse(&mut self, cfg: Config, out: &mut Vec<f32>, other: &mut Vec<f32>) {
        let Config { w, h, a, b, .. } = cfg;
        let feed = a as f32 / 10000.;
        let remove = feed + b as f32 / 10000.;
        for y in 0..h {
            let row = y * w;
            let up = if y == 0 { (h - 1) * w } else { row - w };
            let down = if y + 1 == h { 0 } else { row + w };
            let rows = [up, row, down];
            let va = rows.map(|i| &self.cells[i..i + w]);
            let ua = rows.map(|i| &self.aux[i..i + w]);
            let out = &mut out[row..row + w];
            let other = &mut other[row..row + w];
            for x in 0..w {
                let l = if x == 0 { w - 1 } else { x - 1 };
                let r = if x + 1 == w { 0 } else { x + 1 };
                let v = va[1][x];
                let u = ua[1][x];
                let ab2 = u * v * v;
                out[x] = v + 0.5 * lap(va, l, x, r) + ab2 - remove * v;
                other[x] = u + lap(ua, l, x, r) - ab2 + feed * (1. - u);
            }
        }
        std::mem::swap(&mut self.aux, other);
        std::mem::swap(&mut self.cells, out);
    }
    #[inline(never)]
    pub(super) fn wave(&mut self, cfg: Config, out: &mut Vec<f32>) {
        let Config {
            w,
            h,
            a,
            b,
            initial,
            ..
        } = cfg;
        let speed = (a as f32 / 100.).powi(2);
        let damp = 1. - b as f32 / 1000.;
        out.fill(0.);
        for y in 1..h - 1 {
            for x in 1..w - 1 {
                let i = y * w + x;
                let v = self.cells[i];
                if v == WALL {
                    out[i] = WALL;
                    continue;
                }
                let mut lap = -4. * v;
                for j in [i - 1, i + 1, i - w, i + w] {
                    if self.cells[j] != WALL {
                        lap += self.cells[j];
                    }
                }
                out[i] = v + damp * (v - self.aux[i]) + speed * lap;
            }
        }
        let emit = ((self.t + 1) as f32 * std::f32::consts::TAU / cfg.c as f32).sin();
        let mut drive = |i: usize| {
            if out[i] != WALL {
                out[i] = emit
            }
        };
        if initial == 0 {
            drive(h / 2 * w + w / 2 - 17);
            drive(h / 2 * w + w / 2 + 17);
        }
        if initial == 1 {
            drive(h / 2 * w + w / 2);
        }
        if initial == 2 {
            for y in 1..h - 1 {
                drive(y * w + 5);
            }
        }
        std::mem::swap(&mut self.aux, &mut self.cells);
        std::mem::swap(&mut self.cells, out);
    }
    pub(super) fn steer(&mut self, cfg: Config, at: usize, tool: usize, r: f32) {
        for [x, y, vx, vy] in &mut self.agents {
            let dx = delta(*x - (at % cfg.w) as f32, cfg.w as f32);
            let dy = delta(*y - (at / cfg.w) as f32, cfg.h as f32);
            let d = (dx * dx + dy * dy).sqrt();
            if d > 0. && d <= r {
                (*vx, *vy) = match tool {
                    1 => (dx / d, dy / d),
                    2 => (-dx / d, -dy / d),
                    _ => (-dy / d, dx / d),
                };
            }
        }
    }
    #[inline(never)]
    pub(super) fn flock(&mut self, cfg: Config, next: &mut Vec<[f32; 4]>) {
        let Config { w, h, a, b, c, .. } = cfg;
        let width = w as f32;
        let height = h as f32;

        // Accumulate a pair's contributions to both endpoints once.
        let mut forces = [[0.0f32; 7]; 360];
        for (i, &[x, y, vx, vy]) in self.agents.iter().enumerate() {
            for (j, &[u, v, ux, uy]) in self.agents.iter().enumerate().skip(i + 1) {
                let dx = delta(u - x, width);
                if dx.abs() > 10. {
                    continue;
                }
                let dy = delta(v - y, height);
                let d2 = dx * dx + dy * dy;
                if d2 >= 100. {
                    continue;
                }
                let s = if d2 < 8. { 1. / (0.1 + d2) } else { 0. };
                for (k, f, px, py) in [(i, 1., ux, uy), (j, -1., vx, vy)] {
                    let p = &mut forces[k];
                    p[0] += f * dx;
                    p[1] += f * dy;
                    p[2] += px;
                    p[3] += py;
                    p[4] -= s * f * dx;
                    p[5] -= s * f * dy;
                    p[6] += 1.;
                }
            }
        }
        for value in &mut self.cells {
            *value *= 0.88;
        }
        for (i, &[x, y, vx, vy]) in self.agents.iter().enumerate() {
            let [cx, cy, ax, ay, sx, sy, n] = forces[i];
            let turn = |v: f32, align: f32, center: f32, sep: f32| {
                if n == 0. {
                    v
                } else {
                    v + a as f32 * 0.001 * (align / n - v)
                        + b as f32 * 0.0001 * center / n
                        + c as f32 * 0.001 * sep
                }
            };
            let dx = turn(vx, ax, cx, sx);
            let dy = turn(vy, ay, cy, sy);
            let speed = dx.hypot(dy);
            let (vx, vy) = if speed > 0.0001 {
                (dx / speed, dy / speed)
            } else {
                (vx, vy)
            };
            let xx = (x + 0.54 * vx + width) % width;
            let yy = (y + 0.54 * vy + height) % height;
            next[i] = [xx, yy, vx, vy];

            self.cells[yy as usize * w + xx as usize] = 1.;
        }

        std::mem::swap(&mut self.agents, next);
    }
}
