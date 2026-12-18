use super::{Format, exponent, pow2};
use std::cell::RefCell;

type Row = [f64; 7];
thread_local! {static TRACE:RefCell<Vec<Row>>=const {RefCell::new(Vec::new())};}

// Binary carry merges neighboring subtrees of equal size. The remaining
// subtrees make the right spine of the prefix sum's reduction tree.
#[derive(Default)]
struct Tree([f64; 13]);
impl Tree {
    fn push(&mut self, f: Format, n: usize, x: f64) -> f64 {
        let mut v = x;
        let count = n.trailing_zeros() as usize;
        for &y in &self.0[..count] {
            v = f.round(y + v)
        }
        self.0[count] = v;
        for j in count + 1..self.0.len() {
            if n & (1 << j) != 0 {
                v = f.round(self.0[j] + v)
            }
        }
        v
    }
}
fn sum(rows: &mut Vec<Row>, f: Format, pattern: u32) {
    rows.push([0.; 7]);
    let mut tree = Tree::default();
    let (mut acc, mut comp, mut carry, mut wide, mut target) = (0., 0., 0., 0., 0.);
    for n in 1..=4096 {
        let x = match pattern {
            1 => 0.1,
            2 => {
                if n == 1 {
                    1.
                } else {
                    1. / 512.
                }
            }
            3 => [1., 1. / 1024., -1., 1. / 1024.][(n - 1) % 4],
            _ => 1.,
        };
        if pattern == 1 {
            target = n as f64 / 10.
        } else {
            target += x
        }
        let stored = f.round(x);
        acc = f.round(acc + stored);
        let pair = tree.push(f, n, stored);
        let y = f.round(stored - carry);
        let t = f.round(comp + y);
        carry = f.round(f.round(t - comp) - y);
        comp = t;
        wide = ((wide + stored) as f32) as f64;
        rows.push([target, acc, pair, comp, wide, stored, carry]);
    }
}

fn dot(rows: &mut Vec<Row>, f: Format, pattern: u32, scale: f64) {
    rows.push([0.; 7]);
    let (mut exact, mut narrow, mut wide, mut both, mut inputs) = (0., 0., 0., 0., 0.);
    for i in 0..256 {
        // Small dyadic inputs make the FP64 reference exact for all prefixes.
        let a = (7 + (i * 13 + 3) % 29) as f64 / 32.;
        let b = (8 + (i * 17 + 1) % 23) as f64 / 32.;
        let b = match pattern {
            1 if i % 2 == 1 => -b,
            2 if i % 32 == 0 => b * 16.,
            _ => b,
        };
        let a = a * scale;
        let product = f.round(a) * f.round(b);
        let rounded = f.round(product);
        exact += a * b;
        inputs += product;
        narrow = f.round(narrow + rounded);
        wide = f64::from((wide + product) as f32);
        both = f64::from((both + rounded) as f32);
        rows.push([exact, narrow, both, wide, inputs, a, b]);
    }
}

fn uniform(seed: &mut u32) -> f64 {
    *seed = seed.wrapping_mul(1664525).wrapping_add(1013904223);
    f64::from(*seed) / 4294967296.
}
// Stochastic rounding on a fixed exponent band, with an explicit
// saturation policy at the edge of the finite grid.
fn stochastic(f: Format, x: f64, u: f64) -> f64 {
    if x == 0. || f.m >= 52 {
        return x;
    }
    if x.abs() >= f.max {
        return f.max.copysign(x);
    }
    let h = pow2(exponent(x).max(f.emin) - f.m);
    let lower = (x / h).floor();
    (lower + f64::from(u < x / h - lower)) * h
}
fn weights(rows: &mut Vec<Row>, f: Format, delta: f64, mut seed: u32) {
    let mut nearest = 1.5;
    let mut samples = [1.5; 128];
    let mut master = 1.5f32;
    rows.push([1.5, 1.5, 1.5, 1.5, 1.5, 1.5, 0.]);
    for n in 1..=256 {
        let trial = nearest - delta;
        nearest = f.round(trial);
        master -= delta as f32;
        let mut mean = 0.;
        for sample in &mut samples {
            *sample = stochastic(f, *sample - delta, uniform(&mut seed));
            mean += *sample;
        }
        rows.push([
            1.5 - f64::from(n) * delta,
            nearest,
            samples[0],
            f.round(f64::from(master)),
            mean / 128.,
            f64::from(master),
            trial,
        ]);
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn history(kind: u32, code: u32, pattern: u32, power: i32, seed: u32) -> *const f64 {
    let f = Format::from(code);
    TRACE.with_borrow_mut(|rows| {
        rows.clear();
        match kind {
            1 => dot(rows, f, pattern, pow2(power.clamp(-16, 4))),
            2 => weights(rows, f, pow2(power.clamp(-26, -6)), seed),
            _ => sum(rows, f, pattern),
        }
        rows.as_ptr().cast()
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn reduction_and_stalling() {
        let mut rows = vec![];
        sum(&mut rows, Format::from(807), 0);
        assert_eq!(rows[4096][..5], [4096., 256., 4096., 4096., 4096.]);
        assert_eq!(rows[257][6], -1.);
        rows.clear();
        sum(&mut rows, Format::from(510), 0);
        assert_eq!(rows[4096][1], 2048.);
        for (i, row) in rows.iter().enumerate() {
            assert_eq!(row[2], Format::from(510).round(i as f64))
        }
    }
    #[test]
    fn dot_reference_and_separate_roundings() {
        for p in 0..3 {
            let mut rows = vec![];
            dot(&mut rows, Format::from(1152), p, 1.);
            for row in &rows {
                assert!(row[0..5].iter().all(|x| *x == row[0]))
            }
            rows.clear();
            dot(&mut rows, Format::from(403), p, 1.);
            assert_eq!(rows[256][3], rows[256][4]);
            assert_ne!(rows[256][2], rows[256][3]);
        }
    }
    #[test]
    fn stochastic_neighbors_and_master() {
        let mut rows = vec![];
        let f = Format::from(807);
        weights(&mut rows, f, 1. / 1024., 42);
        assert!(rows.iter().all(|r| r[1] == 1.5 && r[0] == r[5]));
        assert_eq!(rows[256][3], 1.25);
        assert!((rows[256][4] - 1.25).abs() < 0.02);
        for x in [
            -1.0625,
            0.5,
            1. - 1. / 1024.,
            1. + 1. / 1024.,
            1.,
            -1. + 1. / 1024.,
        ] {
            let mut y = 0.;
            for i in 0..32 {
                y += stochastic(f, x, (f64::from(i) + 0.5) / 32.)
            }
            assert_eq!(y / 32., x);
        }
    }
}
