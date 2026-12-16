use crate::propagation::DEPTH;
use sampling::SplitMix64;
use std::f64::consts::PI;

pub fn relu(c: f64) -> f64 {
    let c = c.clamp(-1., 1.);
    ((1. - c * c).sqrt() + (PI - c.acos()) * c) / PI
}

#[unsafe(no_mangle)]
pub extern "C" fn kernel(kind: u32, c: f64) -> f64 {
    let c = c.clamp(-1., 1.);
    match kind {
        1 => 2. * c.asin() / PI,
        2 => (1. + 2. * c * c) / 3.,
        3 => 2. * relu(c) - c,
        4 => c,
        _ => relu(c),
    }
}

fn activation(kind: u32, x: f64) -> f64 {
    match kind {
        1 => x.signum(),
        2 => x * x,
        3 => x.abs(),
        4 => x,
        _ => x.max(0.),
    }
}

// The pair (x,z) depends only on the seed and its position in the
// stream. Reuse its prefix when the correlation, activation or width
// changes. This costs 1 MiB at the largest interactive width.
struct Pairs {
    seed: u32,
    draws: Vec<f32>,
}
impl Pairs {
    fn prefix(&mut self, seed: u32, len: usize) -> &[f32] {
        if seed != self.seed || self.draws.len() < len {
            self.draws.resize(len, 0.);
            SplitMix64(seed.into()).fill_standard(&mut self.draws);
            self.seed = seed;
        }
        &self.draws[..len]
    }
}
fn trajectory(seed: u32, width: u32, kind: u32, start: f64, bias: f64, out: &mut [f32]) {
    thread_local! {static PAIRS:std::cell::RefCell<Pairs>=const {std::cell::RefCell::new(Pairs{seed:0,draws:Vec::new()})};}
    let stride = 2 * width as usize;
    PAIRS.with_borrow_mut(|pairs| {
        let rows = pairs
            .prefix(seed, stride * (out.len() - 1))
            .chunks_exact(stride);
        let mut c = start;
        out[0] = c as f32;
        for (out, row) in out[1..].iter_mut().zip(rows) {
            let scale = (1. - c * c).max(0.).sqrt();
            let (mut xx, mut yy, mut xy) = (0., 0., 0.);
            for &[x, z] in row.as_chunks::<2>().0 {
                let x = f64::from(x);
                let y = c * x + scale * f64::from(z);
                let p = activation(kind, x);
                let q = activation(kind, y);
                xx += p * p;
                yy += q * q;
                xy += p * q;
            }
            // Explicit RMS normalization of both features before adding a
            // common Gaussian bias with variance fraction b.
            let cosine = if xx * yy > 0. {
                xy / (xx * yy).sqrt()
            } else {
                0.
            };
            c = (bias + (1. - bias) * cosine).clamp(-1., 1.);
            *out = c as f32;
        }
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn correlation(
    seed: u32,
    width: u32,
    kind: u32,
    start: f64,
    bias: f64,
) -> *const f32 {
    normal::output(DEPTH + 1, |out| {
        trajectory(seed, width.clamp(16, 4096), kind, start, bias, out)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cached_stream_matches_fresh_draws_across_seed_and_size_changes() {
        let mut saved = Pairs {
            seed: 0,
            draws: Vec::new(),
        };
        for (seed, n) in [(0, 20), (0, 12), (9, 12), (9, 32), (0, 20)] {
            let mut rng = SplitMix64(seed.into());
            for pair in saved.prefix(seed, n).chunks_exact(2) {
                assert_eq!(pair, &rng.next_point()[..2]);
            }
        }
    }
    #[test]
    fn known_and_empirical_dual_activations() {
        assert!((relu(0.) - PI.recip()).abs() < 1e-14);
        assert_eq!(relu(-1.), 0.);
        assert_eq!(kernel(2, -1.), 1.);
        assert_eq!(kernel(1, -1.), -1.);
        for kind in 0..5 {
            for start in [-0.7, 0., 0.4, 1.] {
                let mut out = [0.; 2];
                trajectory(22, 50_000, kind, start, 0.1, &mut out);
                assert!((f64::from(out[1]) - 0.1 - 0.9 * kernel(kind, start)).abs() < 0.028);
            }
        }
    }
}
