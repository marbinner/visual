//! One-hidden-layer ReLU network evaluated on a semicircle of unit inputs.
use super::correlation::relu;
use distributions::basis::{Basis, reflected};
use sampling::SplitMix64;
use std::f64::consts::PI;
const N: usize = 49;

fn row(i: usize) -> (f64, f64) {
    (PI * (i as f64 / (N - 1) as f64 - 0.5)).sin_cos()
}

fn features(seed: u32, width: usize, draws: usize, out: &mut [f32]) {
    let mut hidden = SplitMix64(seed.into());
    let mut readout = SplitMix64(u64::from(seed) ^ 0xAD52_A186_97C4_8F31);
    let mut paths = vec![0_f64; draws * N];
    let points: Vec<_> = (0..N).map(row).collect();
    let mut weights = vec![0.; draws];
    for j in 0..width {
        let [u, v, _] = hidden.next_point();
        readout.fill_standard(&mut weights);
        for (i, (x, y)) in points.iter().enumerate() {
            let a = (f64::from(u) * x + f64::from(v) * y).max(0.) * std::f64::consts::SQRT_2;
            out[j * N + i] = a as f32;
            for p in 0..draws {
                paths[p * N + i] += f64::from(weights[p]) * a;
            }
        }
    }
    let scale = (width as f64).sqrt();
    for (dest, s) in out[width * N..].iter_mut().zip(paths) {
        *dest = (s / scale) as f32;
    }
}
#[unsafe(no_mangle)]
pub extern "C" fn features_grid(seed: u32, width: u32, draws: u32) -> *const f32 {
    let width = width.clamp(1, 2048) as usize;
    let draws = draws.clamp(1, 16) as usize;
    normal::output((width + draws) * N, |out| features(seed, width, draws, out))
}

fn angular_basis() -> Basis {
    let mut k = vec![0.; N * N];
    for i in 0..N {
        for j in 0..N {
            k[i * N + j] = relu((PI * i.abs_diff(j) as f64 / (N - 1) as f64).cos());
        }
    }
    reflected(&k, N)
}
thread_local! {static LIMIT:Basis=angular_basis();}

#[unsafe(no_mangle)]
pub extern "C" fn limit_grid(seed: u32, draws: u32) -> *const f32 {
    let mut rng = SplitMix64(u64::from(seed) ^ 0x1743_9BB2_CAA7_7619);
    let mut z = [0.; N];
    LIMIT.with(|basis| {
        normal::output(N * draws.clamp(1, 16) as usize, |out| {
            for path in out.chunks_exact_mut(N) {
                rng.fill_standard(&mut z);
                let mut values = [0.; N];
                for (j, v) in z.iter().enumerate() {
                    let weight = f64::from(*v) * basis.values[j].sqrt();
                    for (value, unit) in values.iter_mut().zip(&basis.modes[j * N..(j + 1) * N]) {
                        *value += weight * unit;
                    }
                }
                for (x, val) in path.iter_mut().zip(values) {
                    *x = val as f32;
                }
            }
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn finite_kernel_approaches_analytic_covariance() {
        let width = 8192;
        let mut data = vec![0.; (width + 1) * N];
        features(255, width, 1, &mut data);
        for k in 0..N {
            let empirical: f64 = (0..width)
                .map(|i| f64::from(data[i * N] * data[i * N + k]))
                .sum::<f64>()
                / width as f64;
            let expected = relu((PI * k as f64 / (N - 1) as f64).cos());
            assert!((empirical - expected).abs() < 0.06);
        }
    }
    #[test]
    fn grid_prior_has_unit_variance_and_independent_antipodes() {
        let b = angular_basis();
        for i in 0..N {
            let entry = |j| {
                (0..N)
                    .map(|k| b.values[k] * b.modes[k * N + i] * b.modes[k * N + j])
                    .sum::<f64>()
            };
            assert!((entry(i) - 1.).abs() < 1e-10);
            assert!(
                (entry(N - 1 - i)
                    - relu((PI * (2 * i).abs_diff(N - 1) as f64 / (N - 1) as f64).cos()))
                .abs()
                    < 1e-10
            );
        }
    }
}
