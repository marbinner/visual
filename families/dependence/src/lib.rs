//! Conditional independence in a nonsingular trivariate normal model.
use sampling::SplitMix64;
normal::export_math!();

#[unsafe(no_mangle)]
pub extern "C" fn coordinates(seed: u32, count: u32) -> *const f32 {
    normal::output(3 * count.min(32_768) as usize, |data| {
        SplitMix64(seed.into()).fill_standard(data)
    })
}

// X = aZ + pU, Y = bZ + qV, with independent Z and corr(U,V)=r.
// Expand z² + (u² − 2ruv + v²)/(1 − r²) to read off the precision.
// This form preserves the exact missing XY edge when r is zero.
fn inverse_covariance(a: f64, b: f64, r: f64) -> [f64; 9] {
    let p = (1. - a * a).sqrt();
    let q = (1. - b * b).sqrt();
    let s = 1. - r * r;
    let xx = 1. / (p * p * s);
    let yy = 1. / (q * q * s);
    let xy = -r / (p * q * s);
    let xz = -a * xx - b * xy;
    let yz = -b * yy - a * xy;
    [xx, xy, xz, xy, yy, yz, xz, yz, 1. - a * xz - b * yz]
}

#[unsafe(no_mangle)]
pub extern "C" fn precision(a: f64, b: f64, r: f64) -> *const f32 {
    normal::output(9, |d| {
        d.copy_from_slice(&inverse_covariance(a, b, r).map(|v| v as f32))
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn conditional_independence_does_not_require_zero_covariance() {
        let k = inverse_covariance(0.8, -0.7, 0.);
        assert_eq!(k[1], 0.);
        assert!(k[2] < 0. && k[5] > 0.);
    }
    #[test]
    fn inverse_and_partial_correlation_agree_even_near_control_limits() {
        for a in [-0.95_f64, 0., 0.6] {
            for b in [0.95_f64, 0., -0.5] {
                for r in [0.9, 0., -0.95] {
                    let c = a * b + r * ((1. - a * a) * (1. - b * b)).sqrt();
                    let sigma = [1., c, a, c, 1., b, a, b, 1.];
                    let k = inverse_covariance(a, b, r);
                    for i in 0..3 {
                        for j in 0..3 {
                            let entry: f64 = (0..3).map(|t| sigma[3 * i + t] * k[3 * t + j]).sum();
                            assert!((entry - f64::from(i == j)).abs() < 1e-12);
                        }
                    }
                    assert!((-k[1] / (k[0] * k[4]).sqrt() - r).abs() < 1e-14);
                }
            }
        }
    }
}
