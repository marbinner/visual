//! Geometry of isotropic Gaussian vectors without allocating d coordinates.
use distributions::{chi_square, log_gamma, radial_mass, radial_pdf, radial_quantile, wishart};
use sampling::{Variates, replay};
use std::f64::consts::PI;
normal::export_math!();

fn dim(d: u32) -> u32 {
    d.clamp(2, 10_000)
}

#[unsafe(no_mangle)]
pub extern "C" fn radial(d: u32, x: f64) -> f64 {
    radial_pdf(dim(d), x)
}
#[unsafe(no_mangle)]
pub extern "C" fn region(d: u32, a: f64, b: f64) -> f64 {
    radial_mass(dim(d), a, b)
}
#[unsafe(no_mangle)]
pub extern "C" fn median(d: u32) -> f64 {
    radial_quantile(dim(d), 0.5)
}

/// Density of the angle between two independent directions, per degree.
#[unsafe(no_mangle)]
pub extern "C" fn angular(d: u32, theta: f64) -> f64 {
    if !(0.0..=180.).contains(&theta) {
        return 0.;
    }
    let d = f64::from(dim(d));
    if d == 2. {
        return 1. / 180.;
    }
    let sine = theta.to_radians().sin();
    (log_gamma(0.5 * d) - log_gamma(0.5 * (d - 1.)) - 0.5 * PI.ln() + (d - 2.) * sine.ln()).exp()
        * PI
        / 180.
}

fn sample(seed: u32, d: u32, kind: u32, values: &mut [f32]) {
    let words = match kind {
        1 => 6,
        2 => 2,
        _ => 4,
    };
    replay(seed, words * values.len(), |rng| {
        for out in values {
            *out = match kind {
                // Rotate the first direction to the x-axis. The remaining d−1
                // coordinates of the second vector contribute an independent χ length.
                1 => {
                    let z = f64::from(rng.normal());
                    chi_square(rng, d - 1).sqrt().atan2(z).to_degrees()
                }
                2 => f64::from(rng.normal()),
                _ => chi_square(rng, d).sqrt(),
            } as f32;
        }
    });
}
#[unsafe(no_mangle)]
pub extern "C" fn ensemble(seed: u32, d: u32, kind: u32, count: u32) -> *const f32 {
    normal::output(count.min(65_536) as usize, |out| {
        sample(seed, dim(d), kind, out)
    })
}
#[unsafe(no_mangle)]
pub extern "C" fn spectrum(seed: u32, d: u32, n: u32) -> *const f32 {
    normal::output(d.clamp(2, 256) as usize, |out| {
        wishart::eigenvalues(seed, n.clamp(2, 4096), out)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn cosine_second_moment_is_inverse_dimension() {
        let mut angles = vec![0.; 20_000];
        for d in [2, 3, 50, 10_000] {
            sample(42, d, 1, &mut angles);
            let sum: f64 = angles
                .iter()
                .map(|x| f64::from(*x).to_radians().cos().powi(2))
                .sum();
            assert!((sum * f64::from(d) / angles.len() as f64 - 1.).abs() < 0.035);
            let area: f64 = (0..18000)
                .map(|i| angular(d, (f64::from(i) + 0.5) * 0.01) * 0.01)
                .sum();
            assert!((area - 1.).abs() < 2e-8);
        }
    }
    #[test]
    fn shell_and_median() {
        assert!(region(10_000, 98., 102.) > 0.99);
        assert!(region(2, 0., median(2)).abs() > 0.49);
        assert!((region(10_000, 0., median(10_000)) - 0.5).abs() < 1e-10);
    }
}
