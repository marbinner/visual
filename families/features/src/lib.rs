//! Gaussian random features, noise and comparison of maxima.
mod hermite;
use distributions::wishart;
use sampling::SplitMix64;
normal::export_math!();

#[unsafe(no_mangle)]
pub extern "C" fn normals(seed: u32, count: u32) -> *const f32 {
    normal::output(count.min(500_000) as usize, |out| {
        SplitMix64(seed.into()).fill_standard(out)
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn spectrum(seed: u32, d: u32, n: u32) -> *const f32 {
    normal::output(d.clamp(2, 256) as usize, |out| {
        wishart::eigenvalues(seed, n.clamp(2, 4096), out)
    })
}

/// For d independent standard normals the maximum has CDF Φ(x)^d.
#[unsafe(no_mangle)]
pub extern "C" fn mean_max(d: u32) -> f64 {
    let d = d.clamp(1, 64) as i32;
    let m = 1024;
    let h = 18. / f64::from(m);
    let mut mean = 0.;
    for i in 0..=m {
        let x = f64::from(i) * h - 9.;
        let factor = if i == 0 || i == m {
            1.
        } else if i % 2 == 1 {
            4.
        } else {
            2.
        };
        mean += factor * x * normal::pdf(x) * normal::cdf(x).powi(d - 1);
    }
    mean * f64::from(d) * h / 3.
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::f64::consts::PI;
    #[test]
    fn independent_extremes() {
        assert!(mean_max(1).abs() < 1e-13);
        assert!((mean_max(2) - 1. / PI.sqrt()).abs() < 1e-13);
        assert!((mean_max(3) - 1.5 / PI.sqrt()).abs() < 1e-13);
        assert!((mean_max(64) - 2.3437).abs() < 0.001);
    }
}
