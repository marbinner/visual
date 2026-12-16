//! Grid version of the Karhunen–Loève expansion.
use distributions::basis::{Basis, decompose, reflected};
use sampling::SplitMix64;
use std::f64::consts::{PI, SQRT_2};
normal::export_math!();

const N: usize = 49;
#[unsafe(no_mangle)]
pub extern "C" fn nodes() -> usize {
    N
}

fn kernel(x: f64, y: f64, kind: u32, length: f64, period: f64) -> f64 {
    let r = (x - y).abs() / length;
    match kind {
        1 => (-r).exp(),
        2 => {
            let u = 3_f64.sqrt() * r;
            (1. + u) * (-u).exp()
        }
        3 => (-(SQRT_2 * (PI * (x - y) / period).sin() / length).powi(2)).exp(),
        4 => 1. + (2. * x - 1.) * (2. * y - 1.),
        5 => x.min(y),
        _ => (-0.5 * r * r).exp(),
    }
}

fn grid(kind: u32, length: f64, period: f64) -> Vec<f64> {
    let mut k = vec![0.; N * N];
    let t = |i: usize| i as f64 / (N - 1) as f64;
    for i in 0..N {
        for j in 0..=i {
            let value = kernel(t(i), t(j), kind, length, period);
            k[i * N + j] = value;
            k[j * N + i] = value;
        }
    }
    k
}

fn expansion(kind: u32, k: Vec<f64>) -> Basis {
    if kind == 5 {
        decompose(k, N)
    } else {
        reflected(&k, N)
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn components(kind: u32, length: f64, period: f64) -> *const f32 {
    let Basis { values, modes } = expansion(kind, grid(kind, length, period));
    normal::output(N + N * N, |out| {
        for (i, &lambda) in values.iter().enumerate() {
            out[i] = lambda as f32;
            let scale = lambda.sqrt();
            for j in 0..N {
                out[N + i * N + j] = (scale * modes[i * N + j]) as f32;
            }
        }
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn weights(seed: u32, count: u32) -> *const f32 {
    normal::output(N * count.min(64) as usize, |out| {
        SplitMix64(seed.into()).fill_standard(out)
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn expansion_recovers_covariance_and_trace() {
        for kind in 0..=5 {
            for length in [0.06, 0.31, 0.95] {
                let k = grid(kind, length, 0.5);
                let b = expansion(kind, k.clone());
                assert!(b.values.windows(2).all(|pair| pair[0] >= pair[1]));
                if kind == 4 {
                    assert_eq!(b.values.iter().filter(|v| **v > 0.).count(), 2);
                }
                if kind == 3 {
                    assert!(b.values.iter().filter(|v| **v > 0.).count() <= 24);
                }
                let trace: f64 = (0..N).map(|i| k[i * N + i]).sum();
                assert!((b.values.iter().sum::<f64>() - trace).abs() < 1e-9);
                for i in 0..N {
                    for j in 0..N {
                        let cov: f64 = (0..N)
                            .map(|p| b.values[p] * b.modes[p * N + i] * b.modes[p * N + j])
                            .sum();
                        assert!((cov - k[i * N + j]).abs() < 1e-10);
                    }
                }
            }
        }
    }
}
