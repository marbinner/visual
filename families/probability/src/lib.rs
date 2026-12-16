//! Seeded, independent normals and a Cholesky transform for the Gaussian views.
//! The browser owns one Wasm instance for the active family. It reads each
//! output buffer before the next call that might reallocate it.

use std::cell::RefCell;
use std::f64::consts::TAU;

const MAX_SAMPLES: usize = 1_000_000;

struct SplitMix64(u64);

impl SplitMix64 {
    fn open_unit(&mut self) -> f64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        z ^= z >> 31;
        ((z >> 12) as f64 + 0.5) * (1.0 / (1_u64 << 52) as f64)
    }

    fn normal_pair(&mut self) -> [f32; 2] {
        let r = (-2.0 * self.open_unit().ln()).sqrt();
        let (sin, cos) = (TAU * self.open_unit()).sin_cos();
        [(r * cos) as f32, (r * sin) as f32]
    }
}

type Points = Vec<[f32; 2]>;

thread_local! {
    static BASE: RefCell<Points> = const { RefCell::new(Vec::new()) };
    static PROJECTED: RefCell<Points> = const { RefCell::new(Vec::new()) };
}

/// Return the address of interleaved x,y samples in Wasm linear memory.
#[unsafe(no_mangle)]
pub extern "C" fn sample(count: usize, seed: u32) -> *const [f32; 2] {
    if count == 0 || count > MAX_SAMPLES {
        return std::ptr::null();
    }
    let mut rng = SplitMix64(u64::from(seed));
    BASE.with_borrow_mut(|points| {
        points.clear();
        points.resize_with(count, || rng.normal_pair());
        points.as_ptr()
    })
}

/// CPU path for browsers without a GPU adapter. Keep samples fixed across edits.
#[unsafe(no_mangle)]
pub extern "C" fn project(sx: f32, sy: f32, rho: f32) -> *const [f32; 2] {
    let residual = (1.0 - rho * rho).max(0.0).sqrt();
    BASE.with_borrow(|base| {
        PROJECTED.with_borrow_mut(|out| {
            out.clear();
            out.extend(
                base.iter()
                    .map(|&[x, y]| [sx * x, sy * (rho * x + residual * y)]),
            );
            out.as_ptr()
        })
    })
}

/// Radius of a probability contour in standardized coordinates.
#[unsafe(no_mangle)]
pub extern "C" fn radius(mass: f64) -> f64 {
    (-2.0 * (-mass).ln_1p()).sqrt()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn increasing_count_preserves_the_same_sample_prefix() {
        sample(30, 42);
        let first = BASE.with_borrow(Clone::clone);
        sample(50, 42);
        BASE.with_borrow(|p| assert_eq!(first, p[..30]));
        sample(30, 43);
        BASE.with_borrow(|p| assert_ne!(first, *p));
        assert!(sample(MAX_SAMPLES + 1, 1).is_null());
    }

    #[test]
    fn empirical_covariance_matches_both_signs() {
        let n = 100_000;
        sample(n, 0);
        for rho in [-0.7, 0.0, 0.7] {
            project(2.0, 0.5, rho);
            PROJECTED.with_borrow(|points| {
                let mut moments = [0.0; 5];
                for &[x, y] in points {
                    let (x, y) = (f64::from(x), f64::from(y));
                    for (sum, term) in moments.iter_mut().zip([x, y, x * x, y * y, x * y]) {
                        *sum += term / n as f64;
                    }
                }
                for (m, expected) in moments.into_iter().zip([0.0, 0.0, 4.0, 0.25, rho as f64]) {
                    assert!((m - expected).abs() < 0.025, "{m} vs {expected}");
                }
            });
        }
    }

    #[test]
    fn contour_probabilities() {
        for mass in [0.5, 0.9, 0.99] {
            assert!((1.0 - (-0.5 * radius(mass).powi(2)).exp() - mass).abs() < 1e-12);
        }
    }
}
