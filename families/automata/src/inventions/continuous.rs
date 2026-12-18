use super::*;
use std::f32::consts::TAU;

impl State {
    pub(super) fn seed_field(&mut self, cfg: Config) {
        let Config {
            kind,
            w,
            h,
            initial,
            ..
        } = cfg;
        if kind == Rails {
            for i in 0..1100 {
                let x = self.unit() * w as f32;
                let y = self.unit() * h as f32;
                let angle = match initial {
                    1 => (if i % 2 == 0 { 0. } else { TAU * 0.5 }) + (self.unit() - 0.5) * 0.7,
                    2 => (y - h as f32 * 0.5).atan2(x - w as f32 * 0.5) + TAU * 0.25,
                    _ => self.unit() * TAU,
                };
                let (dy, dx) = angle.sin_cos();
                self.agents.push([x, y, dx, dy]);
            }
            return;
        }
        for i in 0..cfg.size() {
            let x = (i % w) as f32 - w as f32 * 0.5;
            let y = (i / w) as f32 - h as f32 * 0.5;
            if kind == Lace {
                self.cells[i] = match initial {
                    0 => self.unit(),
                    1 if x * x + y * y < 11. => 1.,
                    2 if x.abs() < 1.5 && y.abs() < 13. => 1.,
                    _ => 0.5,
                };
                self.aux[i] = 0.5;
            } else {
                self.cells[i] = match initial {
                    0 => self.unit(),
                    1 => (y.atan2(x) / TAU).rem_euclid(1.),
                    2 => (x.hypot(y) * 0.04).fract(),
                    _ => 0.,
                };
                self.aux[i] = 0.;
            }
        }
    }
    fn unit(&mut self) -> f32 {
        self.random() as f32 / 16777216.
    }
    pub(super) fn touch_field(&mut self, cfg: Config, j: usize, tool: usize, x: i32, y: i32) {
        match cfg.kind {
            Rails => {
                let (a, b) = match tool {
                    0 => (0., 0.),
                    1 => (1., 0.),
                    2 => (-1., 0.),
                    _ => {
                        let r = (x * x + y * y).max(1) as f32;
                        (((y * y - x * x) as f32) / r, (-2 * x * y) as f32 / r)
                    }
                };
                self.cells[j] = a;
                self.aux[j] = b;
            }
            Lace => {
                if tool == 3 {
                    self.aux[j] = 1.;
                } else {
                    self.cells[j] = [0.5, 1., 0.][tool];
                    self.aux[j] = 0.5;
                }
            }
            Choir => {
                self.cells[j] = match tool {
                    1 => (y as f32).atan2(x as f32).rem_euclid(TAU) / TAU,
                    2 => self.unit(),
                    _ => 0.,
                };
            }
            _ => unreachable!(),
        }
    }
    pub(crate) fn rails(&mut self, cfg: Config, p: &mut Vec<f32>, q: &mut Vec<f32>) {
        let Config { w, h, a, b, c, .. } = cfg;
        let retain = b as f32 / 100.;
        for y in 0..h {
            for x in 0..w {
                let i = y * w + x;
                let l = if x == 0 { i + w - 1 } else { i - 1 };
                let r = if x + 1 == w { i + 1 - w } else { i + 1 };
                let u = if y == 0 { i + w * (h - 1) } else { i - w };
                let d = if y + 1 == h { x } else { i + w };
                let blur = |z: &[f32]| retain * (0.6 * z[i] + 0.1 * (z[l] + z[r] + z[u] + z[d]));
                p[i] = blur(&self.cells);
                q[i] = blur(&self.aux);
            }
        }
        for [x, y, vx, vy] in &mut self.agents {
            let i = wrap((*y + 3.0 * *vy).floor() as i32, h) * w
                + wrap((*x + 3.0 * *vx).floor() as i32, w);
            let dx = *vx * *vx - *vy * *vy;
            let dy = 2. * *vx * *vy;
            let turn = ((dx * self.aux[i] - dy * self.cells[i]) * a as f32 * 0.01)
                .clamp(-0.45, 0.45)
                + c as f32 * 0.001;
            let scale = 1. / (1. + turn * turn).sqrt();
            (*vx, *vy) = ((*vx - turn * *vy) * scale, (*vy + turn * *vx) * scale);
            *x = (*x + *vx + w as f32) % w as f32;
            *y = (*y + *vy + h as f32) % h as f32;
            let j = *y as usize * w + *x as usize;
            p[j] += 0.36 * dx;
            q[j] += 0.36 * dy;
        }
        std::mem::swap(&mut self.cells, p);
        std::mem::swap(&mut self.aux, q);
    }
    pub(crate) fn lace(&mut self, cfg: Config, next: &mut Vec<f32>) {
        let Config { w, h, a, b, c, .. } = cfg;
        let radius = a;
        let v = &self.cells;
        for y in 0..h {
            let top = ((y + h - 1) % h) * w;
            let bottom = ((y + 1) % h) * w;
            let up = ((y + h - radius) % h) * w;
            let down = ((y + radius) % h) * w;
            for x in 0..w {
                let i = y * w + x;
                let l = if x < radius {
                    x + w - radius
                } else {
                    x - radius
                };
                let r = if x + radius >= w {
                    x + radius - w
                } else {
                    x + radius
                };
                let left = if x == 0 { i + w - 1 } else { i - 1 };
                let right = if x + 1 == w { i + 1 - w } else { i + 1 };
                let near = 0.25 * (v[top + x] + v[bottom + x] + v[left] + v[right]);
                let axial = 0.25 * (v[up + x] + v[down + x] + v[y * w + l] + v[y * w + r]);
                let corner = 0.25 * (v[up + l] + v[up + r] + v[down + l] + v[down + r]);
                let trace = self.aux[i];
                let rivals = trace * corner + (1. - trace) * axial;
                let target =
                    0.5 + (near - rivals) * b as f32 * 0.01 - (trace - 0.5) * c as f32 * 0.01;
                next[i] = (0.6 * v[i] + 0.4 * target).clamp(0., 1.);
                self.aux[i] = trace + 0.075 * (v[i] - trace);
            }
        }
        std::mem::swap(&mut self.cells, next);
    }
    pub(crate) fn choir(&mut self, cfg: Config, next: &mut Vec<f32>) {
        let Config { w, h, a, b, c, .. } = cfg;
        let mut arms = [(0, 0); 64];
        for (i, p) in arms.iter_mut().enumerate() {
            let (y, x) = (TAU * i as f32 / 64.).sin_cos();
            *p = ((x * a as f32).round() as i32, (y * a as f32).round() as i32);
        }
        let v = &self.cells;
        for y in 0..h {
            let above = if y == 0 { w * (h - 1) } else { (y - 1) * w };
            let below = if y + 1 == h { 0 } else { (y + 1) * w };
            for x in 0..w {
                let i = y * w + x;
                let (dx, dy) = arms[(v[i] * 64.) as usize % 64];
                let peer = wrap(y as i32 + dy, h) * w + wrap(x as i32 + dx, w);
                let phase = |i: usize, j: usize| {
                    let d = v[j] - v[i];
                    if d >= 0.5 {
                        d - 1.
                    } else if d <= -0.5 {
                        d + 1.
                    } else {
                        d
                    }
                };
                let local = phase(i, if x == 0 { i + w - 1 } else { i - 1 })
                    + phase(i, if x + 1 == w { i + 1 - w } else { i + 1 })
                    + phase(i, above + x)
                    + phase(i, below + x);
                let speed = 0.0125 + b as f32 * 0.01 * phase(i, peer) + c as f32 * 0.0025 * local;
                self.aux[i] = speed;
                let turns = v[i] + speed;
                let unit = turns - turns.floor();
                next[i] = if unit == 1. { 0. } else { unit };
            }
        }
        std::mem::swap(&mut self.cells, next);
    }
}
