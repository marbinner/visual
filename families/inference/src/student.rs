//! Sampling statistics for a standard Gaussian population.
use distributions::{chi_square, log_gamma};
use sampling::{Variates, replay};
use std::f64::consts::PI;

pub(super) fn simulate(seed: u32, n: u32, values: &mut [f32]) {
    let df = n - 1;
    // Five words for a mean/variance pair plus room for rejected proposals.
    replay(seed, 3 * values.len(), |rng| {
        for row in values.chunks_exact_mut(2) {
            // Independence lets us draw the two sufficient statistics directly.
            row[0] = rng.normal() / (n as f32).sqrt();
            row[1] = (chi_square(rng, df) / f64::from(df)) as f32;
        }
    });
}

#[unsafe(no_mangle)]
pub extern "C" fn statistics(seed: u32, n: u32, count: u32) -> *const f32 {
    normal::output(2 * count.min(65536) as usize, |out| {
        simulate(seed, n.clamp(3, 512), out)
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn chi_density(df: u32, x: f64) -> f64 {
    if x < 0. {
        return 0.;
    }
    let a = f64::from(df.max(2)) * 0.5;
    if x == 0. {
        return if df == 2 { 0.5 } else { 0. };
    }
    ((a - 1.) * x.ln() - 0.5 * x - a * 2_f64.ln() - log_gamma(a)).exp()
}
#[unsafe(no_mangle)]
pub extern "C" fn t_density(df: u32, t: f64) -> f64 {
    let v = f64::from(df.max(1));
    (log_gamma((v + 1.) * 0.5)
        - log_gamma(v * 0.5)
        - 0.5 * (PI * v).ln()
        - 0.5 * (v + 1.) * (t * t / v).ln_1p())
    .exp()
}

/// P(|T| ≤ t). Substitution x=√ν tan θ gives an integral of cos^(ν−1).
/// Reduce the power by two and normalize by its value at θ=π/2.
#[unsafe(no_mangle)]
pub extern "C" fn t_mass(df: u32, t: f64) -> f64 {
    if t <= 0. {
        return 0.;
    }
    let v = df.clamp(1, 512);
    let theta = (t / f64::from(v).sqrt()).atan();
    let (sin, cos) = theta.sin_cos();
    let (mut k, mut value, mut full, mut term) = if v % 2 == 1 {
        (2, theta, PI / 2., sin * cos)
    } else {
        (3, sin, 1., sin * cos * cos)
    };
    while k < v {
        let x = f64::from(k);
        value = (term + (x - 1.) * value) / x;
        full *= (x - 1.) / x;
        term *= cos * cos;
        k += 2;
    }
    (value / full).min(1.)
}
#[unsafe(no_mangle)]
pub extern "C" fn critical(df: u32, prob: f64) -> f64 {
    if prob <= 0. {
        return 0.;
    }
    if prob >= 1. {
        return f64::INFINITY;
    }
    let mut hi = 1.;
    while hi < 1e18 && t_mass(df, hi) < prob {
        hi *= 2.;
    }
    let mut lo = 0.;
    for _ in 0..52 {
        let t = (lo + hi) * 0.5;
        if t_mass(df, t) < prob {
            lo = t;
        } else {
            hi = t;
        }
    }
    (lo + hi) * 0.5
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn changing_degrees_of_freedom_preserves_the_seeded_statistics() {
        let mut values = [0.; 2048];
        for (seed, n) in [(0, 3), (0, 200), (42, 8), (42, 3), (42, 4), (0, 6)] {
            simulate(seed, n, &mut values);
            let mut stream = sampling::SplitMix64(seed.into());
            for pair in values.chunks_exact(2) {
                assert_eq!(pair[0], stream.next_point()[0] / (n as f32).sqrt());
                assert_eq!(
                    pair[1],
                    (chi_square(&mut stream, n - 1) / f64::from(n - 1)) as f32
                );
            }
        }
    }
    #[test]
    fn reference_t_quantiles_and_special_cases() {
        for (v, t) in [
            (1, 12.7062047364),
            (2, 4.3026527297),
            (9, 2.2621571629),
            (30, 2.0422724563),
            (120, 1.9799304051),
        ] {
            assert!((critical(v, 0.95) - t).abs() < 1e-9);
        }
        assert!((t_density(1, 0.) - PI.recip()).abs() < 1e-13);
        assert!((chi_density(2, 2.) - 0.5 * (-1_f64).exp()).abs() < 1e-13);
        assert!(t_mass(4, 1.96) < 0.89);
    }
    #[test]
    fn simulated_coverage_small_samples() {
        let mut cases = vec![0.; 100_000];
        simulate(43, 4, &mut cases);
        let target = critical(3, 0.95);
        let mut covered = 0;
        for pair in cases.chunks_exact(2) {
            if 2. * f64::from(pair[0]).abs() <= target * f64::from(pair[1]).sqrt() {
                covered += 1;
            }
        }
        assert!((covered as f64 / 50000. - 0.95).abs() < 0.005);
    }
}
