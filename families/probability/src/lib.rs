//! Seeded Gaussian samples for both the hardware and software renderers.
//! Browser views into linear memory must be refreshed if Wasm memory grows.
mod raster;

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

    fn next_point(&mut self) -> [f32; 3] {
        // Box–Muller gives us relative density exp(-r²/2) for free.
        let height = self.open_unit();
        let r = (-2.0 * height.ln()).sqrt();
        let (sin, cos) = (TAU * self.open_unit()).sin_cos();
        [(r * cos) as f32, (r * sin) as f32, height as f32]
    }
}

thread_local! {
    static BASE: RefCell<Vec<[f32; 3]>> = const { RefCell::new(Vec::new()) };
}

/// Standard-normal x, y and relative height, interleaved for the vertex buffer.
#[unsafe(no_mangle)]
pub extern "C" fn sample(count: usize, seed: u32) -> *const [f32; 3] {
    if count == 0 || count > MAX_SAMPLES {
        return std::ptr::null();
    }
    let mut rng = SplitMix64(u64::from(seed));
    BASE.with_borrow_mut(|points| {
        points.clear();
        points.resize_with(count, || rng.next_point());
        points.as_ptr()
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
    fn coordinates_and_relative_density() {
        sample(100_000, 0);
        BASE.with_borrow(|points| {
            let mut moments = [0.0; 5];
            for &[x, y, z] in points {
                let (x, y) = (f64::from(x), f64::from(y));
                assert!(((-0.5 * (x * x + y * y)).exp() - f64::from(z)).abs() < 1e-7);
                for (sum, term) in moments.iter_mut().zip([x, y, x * x, y * y, x * y]) {
                    *sum += term / points.len() as f64;
                }
            }
            for (m, expected) in moments.into_iter().zip([0., 0., 1., 1., 0.]) {
                assert!((m - expected).abs() < 0.015, "{m} vs {expected}");
            }
        });
    }

    #[test]
    fn contour_probabilities() {
        for mass in [0.5, 0.9, 0.99] {
            assert!((1.0 - (-0.5 * radius(mass).powi(2)).exp() - mass).abs() < 1e-12);
        }
    }
}
