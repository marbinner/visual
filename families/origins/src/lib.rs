//! Finite sums, tails and entropy. Increment streams use a fixed stride per
//! trial so changing the number of terms keeps each trial's prefix.
use sampling::SplitMix64;
use std::f64::consts::{PI, SQRT_2};

normal::export_math!();

fn stream(seed: u32, trial: usize) -> SplitMix64 {
    SplitMix64((seed as u64).wrapping_add((trial as u64).wrapping_mul(0x510e_527f_ade6_82d1)))
}

struct Trial {
    rng: SplitMix64,
    total: f64,
    shared: f64,
}
impl Trial {
    fn new(seed: u32, i: usize, kind: u32) -> Self {
        let mut rng = stream(seed, i);
        let shared = if kind == 4 {
            rng.next_point()[0] as f64
        } else {
            0.
        };
        Self {
            rng,
            total: 0.,
            shared,
        }
    }
    fn increment(&mut self, kind: u32) -> f64 {
        let x = match kind {
            1 => -self.rng.open_unit().ln() - 1.,
            2 => {
                if self.rng.open_unit() < 0.5 {
                    -1.
                } else {
                    1.
                }
            }
            3 => loop {
                // A uniform direction in the disk has a Cauchy slope.
                let u = 2. * self.rng.open_unit() - 1.;
                let v = 2. * self.rng.open_unit() - 1.;
                if u * u + v * v < 1. {
                    break u / v;
                }
            },
            4 => self.rng.next_point()[0] as f64,
            _ => (2. * self.rng.open_unit() - 1.) * 3f64.sqrt(),
        };
        self.total += x;
        self.total
    }
}

#[derive(Default)]
struct Sums {
    seed: u32,
    kind: u32,
    trials: Vec<Trial>,
    // Contiguous output per term count. A moved slider extends the stream
    // just once and scrolling back incurs no random number generation.
    prefix: Vec<f32>,
}

impl Sums {
    fn generate(&mut self, seed: u32, n: usize, kind: u32, rho: f64, data: &mut [f32]) {
        let count = data.len() / 2;
        if self.seed != seed || self.trials.len() != count || self.kind != kind {
            self.seed = seed;
            self.kind = kind;
            self.trials = (0..count).map(|i| Trial::new(seed, i, kind)).collect();
            self.prefix.clear();
        }
        while self.prefix.len() < count * n {
            let k = 1 + self.prefix.len() / count;
            self.prefix.extend(
                self.trials
                    .iter_mut()
                    .map(|t| (t.increment(kind) / k as f64) as f32),
            );
        }
        let rho = if kind == 4 { rho.clamp(0., 1.) } else { 0. };
        let scale = (1. - rho).sqrt();
        for (i, pair) in data.chunks_exact_mut(2).enumerate() {
            let common = rho.sqrt() * self.trials[i].shared;
            pair[0] = (common + scale * self.prefix[i] as f64) as f32;
            pair[1] = (common + scale * self.prefix[(n - 1) * count + i] as f64) as f32;
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn trials(seed: u32, count: u32, terms: u32, kind: u32, rho: f64) -> *const f32 {
    thread_local! {static SUMS:std::cell::RefCell<Sums>=std::cell::RefCell::new(Sums::default());}
    normal::output(2 * count.min(8192) as usize, |data| {
        SUMS.with_borrow_mut(|s| s.generate(seed, terms.clamp(1, 96) as usize, kind, rho, data))
    })
}

fn board(seed: u32, p: f64, rows: usize, data: &mut [f32]) {
    for (i, path) in data.chunks_exact_mut(rows + 1).enumerate() {
        let mut rng = stream(seed, i);
        path[0] = 0.;
        for j in 1..=rows {
            path[j] = path[j - 1] + f32::from(rng.open_unit() < p);
        }
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn galton(seed: u32, count: u32, rows: u32, p: f64) -> *const f32 {
    let rows = rows.clamp(1, 40) as usize;
    normal::output((rows + 1) * count.min(8192) as usize, |data| {
        board(seed, p, rows, data)
    })
}

/// Integrate the unnormalized bell over a disk with uniform area samples.
/// Sampling the squared radius uniformly accounts for the factor r.
fn integrate(seed: u32, count: usize, r: f64) -> f64 {
    let mut rng = SplitMix64(seed.into());
    let sum = (0..count)
        .map(|_| (-0.5 * r * r * rng.open_unit()).exp())
        .sum::<f64>();
    PI * r * r * sum / count as f64
}
#[unsafe(no_mangle)]
pub extern "C" fn disk(seed: u32, count: u32, r: f64) -> f64 {
    integrate(seed, count.clamp(1, 65536) as usize, r)
}

fn alternative(x: f64, kind: u32) -> f64 {
    if kind == 0 {
        (-SQRT_2 * x.abs()).exp() / SQRT_2
    } else if x.abs() <= 3f64.sqrt() {
        0.5 / 3f64.sqrt()
    } else {
        0.
    }
}
fn mixed(x: f64, kind: u32, fraction: f64) -> f64 {
    (1. - fraction) * normal::pdf(x) + fraction * alternative(x, kind)
}
#[unsafe(no_mangle)]
pub extern "C" fn mix_pdf(x: f64, kind: u32, fraction: f64) -> f64 {
    mixed(x, kind, fraction)
}

fn entropy(kind: u32, fraction: f64) -> f64 {
    // Two-point Gauss–Legendre quadrature split at the uniform support boundary.
    let boundary = 3f64.sqrt();
    let mut h = 0.;
    for (a, b, n) in [(0., boundary, 384), (boundary, 30., 1536)] {
        let step = (b - a) / n as f64;
        for i in 0..n {
            for sign in [-1., 1.] {
                let t = i as f64 + 0.5 + sign / (2. * 3f64.sqrt());
                let p = mixed(a + t * step, kind, fraction);
                if p > 0. {
                    h -= p * p.ln() * step;
                }
            }
        }
    }
    h
}
#[unsafe(no_mangle)]
pub extern "C" fn entropy_stats(seed: u32, count: u32, kind: u32, fraction: f64) -> *const f32 {
    let count = count.clamp(1, 32768) as usize;
    normal::output(2 + count, |data| {
        let max_h = 0.5 * (1. + (2. * PI).ln());
        data[0] = if fraction == 0. {
            0.
        } else {
            (max_h - entropy(kind, fraction)).max(0.) as f32
        };
        let mut rng = SplitMix64(seed.into());
        let mut h = 0.;
        for out in &mut data[2..] {
            let u = rng.open_unit();
            let [z, _, _] = rng.next_point();
            let x = if rng.open_unit() >= fraction {
                z as f64
            } else if kind == 0 {
                (2. * u.min(1. - u)).ln().copysign(u - 0.5) / SQRT_2
            } else {
                (2. * u - 1.) * 3f64.sqrt()
            };
            h -= mixed(x, kind, fraction).ln();
            *out = x as f32;
        }
        data[1] = (h / count as f64) as f32;
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::TAU;
    #[test]
    fn disk_integrates_to_two_pi() {
        for r in [0.2, 1., 2., 4.] {
            let target = TAU * (1. - (-0.5_f64 * r * r).exp());
            assert!((integrate(42, 65536, r) - target).abs() < 0.05);
        }
    }
    #[test]
    fn replay_regenerates_identical_prefixes() {
        let mut cache = Sums::default();
        let mut data = vec![0.; 4096];
        for kind in 0..5 {
            cache.generate(42, 7, kind, 0.2, &mut data);
            let initial = data.clone();
            cache.generate(42, 70, kind, 0.8, &mut data);
            cache.generate(42, 7, kind, 0.2, &mut data);
            assert_eq!(initial, data);
        }
    }

    fn finite_mean(seed: u32, i: usize, n: u32, kind: u32, rho: f64) -> [f32; 2] {
        let mut t = Trial::new(seed, i, kind);
        let rho = if kind == 4 { rho } else { 0. };
        let shared = rho.sqrt() * t.shared;
        let value = |x: f64| (shared + (1. - rho).sqrt() * x) as f32;
        let first = value(t.increment(kind));
        for _ in 1..n {
            t.increment(kind);
        }
        [first, value(t.total / n as f64)]
    }

    #[test]
    fn standard_laws_and_dependence() {
        for kind in [0, 1, 2, 4] {
            let stats: Vec<_> = (0..12000)
                .map(|i| finite_mean(3, i, 16, kind, 0.5))
                .collect();
            let ms = stats.iter().map(|p| f64::from(p[1]).powi(2)).sum::<f64>() / 12000.;
            let target = if kind == 4 { 0.5 + 0.5 / 16. } else { 1. / 16. };
            assert!((ms / target - 1.).abs() < 0.04);
        }
        let mut data = vec![0.; 17 * 1024];
        board(4, 0.5, 16, &mut data);
        let right = data.chunks_exact(17).map(|path| path[16]).sum::<f32>() / 1024.;
        assert!((right - 8.).abs() < 0.15);
        let central = (0..8000)
            .filter(|&i| finite_mean(5, i, 32, 3, 0.)[1].abs() <= 1.)
            .count();
        assert!((central as f64 / 8000. - 0.5).abs() < 0.02);
    }
    #[test]
    fn entropy_maximum_and_endpoints() {
        let h = 0.5 * (1. + TAU.ln());
        assert!((entropy(0, 0.) - h).abs() < 1e-9);
        assert!((entropy(0, 1.) - 1. - SQRT_2.ln()).abs() < 1e-6);
        assert!((entropy(1, 1.) - (2. * 3f64.sqrt()).ln()).abs() < 1e-6);
        for k in 1..=10 {
            for i in 0..2 {
                assert!(entropy(i, k as f64 / 10.) < h);
            }
        }
    }
}
