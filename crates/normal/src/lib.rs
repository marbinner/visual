//! Standard normal probabilities and the output buffer shared by scalar labs.
//! Each WASM instance owns its result until the next write by that instance.
use std::cell::RefCell;

pub const PEAK: f64 = 0.398_942_280_401_432_7;

pub fn pdf(z: f64) -> f64 {
    PEAK * (-0.5 * z * z).exp()
}

/// Direct right tail for positive z. Computing 1 - cdf(z) would already
/// lose all significant digits in the interactive 9σ example.
pub fn survival(z: f64) -> f64 {
    if z < 0. {
        return 1. - survival(-z);
    }
    if z < 2. {
        // Integrate the density via R' = 1 + zR for R = (Φ - 1/2)/φ.
        let mut term = z;
        let mut sum = term;
        for i in 1..40 {
            term *= z * z / (2 * i + 1) as f64;
            sum += term;
            if term <= f64::EPSILON * sum {
                break;
            }
        }
        0.5 - pdf(z) * sum
    } else {
        // Laplace's continued fraction for the Mills ratio.
        let mut r = 0.;
        for k in (1..=112).rev() {
            r = k as f64 / (z + r);
        }
        pdf(z) / (z + r)
    }
}

pub fn cdf(z: f64) -> f64 {
    survival(-z)
}

pub fn mass(a: f64, b: f64) -> f64 {
    if a >= b {
        return 0.;
    }
    if a > 0. {
        survival(a) - survival(b)
    } else {
        cdf(b) - cdf(a)
    }
}

/// Invert the smaller tail to keep the search well conditioned.
pub fn quantile(p: f64) -> f64 {
    if !(0.0..=1.0).contains(&p) {
        return f64::NAN;
    }
    if p == 0. {
        return f64::NEG_INFINITY;
    }
    if p == 1. {
        return f64::INFINITY;
    }
    if p == 0.5 {
        return 0.;
    }
    let q = p.min(1. - p);
    let (mut low, mut high) = (0., 40.);
    for _ in 0..62 {
        let x = 0.5 * (low + high);
        if survival(x) > q {
            low = x;
        } else {
            high = x;
        }
    }
    (0.5 * (low + high)).copysign(p - 0.5)
}

thread_local! {static RESULT:RefCell<Vec<f32>>=const {RefCell::new(Vec::new())};}

/// The browser reads a bounds-checked view, never a pointer into a temporary.
pub fn output(n: usize, write: impl FnOnce(&mut [f32])) -> *const f32 {
    RESULT.with_borrow_mut(|data| {
        data.resize(n, 0.);
        write(data);
        data.as_ptr()
    })
}

#[macro_export]
macro_rules! export_math {
    () => {
        #[unsafe(no_mangle)]
        pub extern "C" fn abi_version() -> u32 {
            1
        }
        #[unsafe(no_mangle)]
        pub extern "C" fn density(z: f64) -> f64 {
            $crate::pdf(z)
        }
        #[unsafe(no_mangle)]
        pub extern "C" fn cumulative(z: f64) -> f64 {
            $crate::cdf(z)
        }
        #[unsafe(no_mangle)]
        pub extern "C" fn tail(z: f64) -> f64 {
            $crate::survival(z)
        }
        #[unsafe(no_mangle)]
        pub extern "C" fn interval(a: f64, b: f64) -> f64 {
            $crate::mass(a, b)
        }
        #[unsafe(no_mangle)]
        pub extern "C" fn inverse(p: f64) -> f64 {
            $crate::quantile(p)
        }
    };
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn right_tail_retains_small_probabilities() {
        for (z, target) in [
            (1., 0.158_655_253_931_457_05),
            (2., 0.022_750_131_948_179_21),
            (5., 2.866_515_718_791_939e-7),
            (9., 1.128_588_405_953_840_6e-19),
            (12., 1.776_482_112_077_679e-33),
        ] {
            assert!((survival(z) / target - 1.).abs() < 2e-14);
        }
        assert!(mass(9., 9.1) > 0.);
        assert_eq!(mass(-2., -1.), mass(1., 2.));
        assert!((mass(-1., 1.) - 0.682_689_492_137_085_9).abs() < 1e-14);
    }
    #[test]
    fn inverse_round_trip() {
        for z in -1000..=0 {
            let z = z as f64 / 50.;
            assert!((quantile(cdf(z)) - z).abs() < 2e-14);
        }
        assert!((quantile(0.975) - 1.959_963_984_540_054).abs() < 1e-14);
        assert_eq!(quantile(0.), f64::NEG_INFINITY);
        assert_eq!(quantile(1.), f64::INFINITY);
    }
}
