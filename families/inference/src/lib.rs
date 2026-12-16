//! Gaussian likelihoods and posterior updates.
mod student;
use sampling::SplitMix64;
normal::export_math!();

#[unsafe(no_mangle)]
pub extern "C" fn observations(seed: u32, count: u32) -> *const f32 {
    normal::output(count.min(65536) as usize, |out| {
        SplitMix64(seed.into()).fill_standard(out)
    })
}

fn history(seed: u32, truth: f64, noise: f64, prior: f64, spread: f64, out: &mut [f32]) {
    let mut rng = SplitMix64(seed.into());
    let prior_precision = spread.powi(-2);
    let measurement_precision = noise.powi(-2);
    let mut sum = 0.;
    for (i, row) in out.chunks_exact_mut(3).enumerate() {
        let n = i as f64;
        if i > 0 {
            sum += truth + noise * f64::from(rng.next_point()[0]);
        }
        let variance = (prior_precision + n * measurement_precision).recip();
        let mean = variance * (prior_precision * prior + sum * measurement_precision);
        row[0] = (sum / n.max(1.)) as f32;
        row[1] = mean as f32;
        row[2] = variance.sqrt() as f32;
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn posterior(
    seed: u32,
    truth: f64,
    noise: f64,
    prior: f64,
    spread: f64,
    count: u32,
) -> *const f32 {
    normal::output(3 * (count.min(1024) as usize + 1), |out| {
        history(seed, truth, noise, prior, spread, out)
    })
}

// Centered isotropic prior on intercept and slope, known observation variance.
// Return posterior mean and a lower triangular factor of the covariance.
fn line(points: &[f64], prior: f64, noise: f64) -> [f64; 5] {
    let scale = noise.powi(-2);
    let mut xx = prior.powi(-2);
    let mut cc = xx;
    let (mut x, mut y, mut xy) = (0., 0., 0.);
    for row in points.chunks_exact(2) {
        let (u, v) = (row[0], row[1]);
        cc += scale;
        x += scale * u;
        xx += scale * u * u;
        y += scale * v;
        xy += scale * u * v;
    }
    let det = cc * xx - x * x;
    let a = (xx / det).sqrt();
    [
        (xx * y - x * xy) / det,
        (cc * xy - x * y) / det,
        a,
        -x / (a * det),
        xx.sqrt().recip(),
    ]
}

pub const FIXED: [f64; 8] = [-1.35, -0.72, -0.64, -0.82, -0.11, 0.22, 0.41, 0.14];
#[unsafe(no_mangle)]
pub extern "C" fn regression(x: f64, y: f64, noise: f64, prior: f64, n: u32) -> *const f32 {
    let length = n.min(4) as usize * 2;
    let mut points = [0.; 10];
    points[..length].copy_from_slice(&FIXED[..length]);
    points[length] = x;
    points[length + 1] = y;
    let inputs = &points[..length + 2];
    let solution = line(inputs, prior, noise);
    normal::output(5 + inputs.len(), |out| {
        out[..5].copy_from_slice(&solution.map(|v| v as f32));
        for (value, dest) in inputs.iter().zip(&mut out[5..]) {
            *dest = *value as f32;
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn no_data_and_equal_precisions() {
        let mut sequence = [0.; 9];
        history(42, 1., 1., -2., 1., &mut sequence);
        assert_eq!(sequence[..3], [0., -2., 1.]);
        assert!((sequence[4] - (sequence[3] - 2.) * 0.5).abs() < 1e-6);
        assert!((sequence[8].powi(2) - 1. / 3.).abs() < 1e-6);
    }
    #[test]
    fn regression_recovers_independent_parameters_on_orthogonal_design() {
        let [m, b, u, v, w] = line(&[-1., 0., 1., 2.], 1., 1.);
        for actual in [m, b] {
            assert!((actual - 2. / 3.).abs() < 1e-13);
        }
        for a in [u, w] {
            assert!((a * a - 1. / 3.).abs() < 1e-13);
        }
        assert_eq!(v, 0.);
    }
    #[test]
    fn moving_target_leaves_covariance_unchanged() {
        let first = line(&[2., -0.5], 1., 0.5);
        let next = line(&[2., 1.5], 1., 0.5);
        assert_eq!(first[2..], next[2..]);
        let [_, _, a, b, c] = first;
        // Design [1,2] updates precision to [[5,8],[8,17]].
        assert!((a * a - 17. / 21.).abs() < 1e-13);
        assert!((a * b + 8. / 21.).abs() < 1e-13);
        assert!((b * b + c * c - 5. / 21.).abs() < 1e-13);
    }
}
