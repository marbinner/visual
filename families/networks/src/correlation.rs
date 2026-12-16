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

fn trajectory(seed: u32, width: u32, kind: u32, start: f64, bias: f64, out: &mut [f32]) {
    let mut rng = SplitMix64(seed.into());
    let mut c = start;
    out[0] = c as f32;
    for out in &mut out[1..] {
        let scale = (1. - c * c).max(0.).sqrt();
        let (mut xx, mut yy, mut xy) = (0., 0., 0.);
        for _ in 0..width {
            let [x, z, _] = rng.next_point();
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
