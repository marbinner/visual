//! Radius and variance sampling for Gaussian experiments. Inputs are
//! positive degrees of freedom, from 1 through 10000.
pub mod basis;
pub mod wishart;
use sampling::Variates;
use std::f64::consts::{LN_2, PI};

/// Move to the asymptotic region by the recurrence Γ(x+1) = xΓ(x).
pub fn log_gamma(mut x: f64) -> f64 {
    if x <= 0. {
        return f64::NAN;
    }
    let mut shift = 0.;
    while x < 12. {
        shift += x.ln();
        x += 1.;
    }
    let t = x.recip();
    let s = t * t;
    let correction =
        t * (1. / 12. + s * (-1. / 360. + s * (1. / 1260. + s * (-1. / 1680. + s / 1188.))));
    (x - 0.5) * x.ln() - x + 0.5 * (2. * PI).ln() + correction - shift
}

/// Return both regularized tails, evaluating the more delicate one directly.
fn gamma_tails(a: f64, x: f64) -> (f64, f64) {
    if x <= 0. {
        return (0., 1.);
    }
    if x == f64::INFINITY {
        return (1., 0.);
    }
    let scale = (a * x.ln() - x - log_gamma(a)).exp();
    if x < a + 1. {
        // Positive terms, normalized lower incomplete gamma.
        let mut term = a.recip();
        let mut total = term;
        for n in 1..=2048 {
            term *= x / (a + f64::from(n));
            total += term;
            if term <= total * f64::EPSILON {
                break;
            }
        }
        let p = (scale * total).min(1.);
        (p, 1. - p)
    } else {
        // Upper incomplete gamma continued fraction, modified Lentz iteration.
        let floor = |x: f64| {
            if x.abs() < 1e-290 {
                1e-290_f64.copysign(x)
            } else {
                x
            }
        };
        let mut b = x + 1. - a;
        let mut d = 1. / b;
        let mut c = 1e290;
        let mut h = d;
        for i in 1..=2048 {
            let n = f64::from(i);
            let u = n * (a - n);
            b += 2.;
            d = 1. / floor(b + u * d);
            c = floor(b + u / c);
            let ratio = c * d;
            h *= ratio;
            if (ratio - 1.).abs() < 4. * f64::EPSILON {
                break;
            }
        }
        let q = (h * scale).min(1.);
        (1. - q, q)
    }
}

pub fn radial_pdf(df: u32, r: f64) -> f64 {
    let d = f64::from(df);
    if r <= 0. {
        return if r == 0. && df == 1 {
            (2. / PI).sqrt()
        } else {
            0.
        };
    }
    ((d - 1.) * r.ln() - 0.5 * r * r + (1. - 0.5 * d) * LN_2 - log_gamma(0.5 * d)).exp()
}
pub fn radial_tails(df: u32, r: f64) -> (f64, f64) {
    gamma_tails(0.5 * f64::from(df), 0.5 * r.max(0.).powi(2))
}
pub fn radial_mass(df: u32, a: f64, b: f64) -> f64 {
    if b <= a {
        return 0.;
    }
    let (pa, qa) = radial_tails(df, a);
    let (pb, qb) = radial_tails(df, b);
    if pa < 0.5 { pb - pa } else { qa - qb }
}
pub fn radial_quantile(df: u32, p: f64) -> f64 {
    if p <= 0. {
        return 0.;
    }
    if p >= 1. {
        return f64::INFINITY;
    }
    let mut lo = 0.;
    let mut hi = f64::from(df).sqrt() + 16.;
    for _ in 0..56 {
        let r = (lo + hi) * 0.5;
        let (left, right) = radial_tails(df, r);
        if if p <= 0.5 { left < p } else { right > 1. - p } {
            lo = r;
        } else {
            hi = r;
        }
    }
    (lo + hi) * 0.5
}

/// Marsaglia and Tsang, Gamma(df/2,1) sampling by normal rejection.
/// df=1 uses the defining square directly. Cost stays bounded in expectation
/// as the dimension grows.
pub fn chi_square(rng: &mut impl Variates, df: u32) -> f64 {
    if df == 0 {
        return 0.;
    }
    if df == 1 {
        return f64::from(rng.normal()).powi(2);
    }
    let d = 0.5 * f64::from(df) - 1. / 3.;
    let c = 1. / (9. * d).sqrt();
    loop {
        let z = f64::from(rng.normal());
        let t = 1. + c * z;
        if t <= 0. {
            continue;
        }
        let v = t * t * t;
        let u = rng.uniform();
        if u < 1. - 0.0331 * z.powi(4) || u.ln() < 0.5 * z * z + d * (1. - v + v.ln()) {
            return 2. * d * v;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use sampling::SplitMix64;
    #[test]
    fn half_normal_and_rayleigh_are_closed_forms() {
        assert!((log_gamma(0.5) - 0.5 * PI.ln()).abs() < 1e-13);
        assert!(log_gamma(1.).abs() < 1e-13);
        for r in [0., 0.3, 1.5, 2., 6., 10.] {
            let tail = (-0.5_f64 * r * r).exp();
            assert!((radial_pdf(1, r) - (2. / PI).sqrt() * tail).abs() < 1e-13);
            assert!((radial_pdf(2, r) - r * tail).abs() < 1e-13);
            assert!((radial_tails(2, r).1 / tail - 1.).abs() < 1e-12);
        }
        assert!(radial_mass(2, 10., 11.) > 0.);
    }
    #[test]
    fn inverse_survives_both_tails_across_four_orders_of_magnitude() {
        for d in [1, 2, 3, 16, 997, 10_000] {
            for p in [1e-6, 0.025, 0.5, 0.975, 0.999999] {
                assert!((radial_tails(d, radial_quantile(d, p)).0 - p).abs() < 2e-11);
            }
        }
        assert!((radial_quantile(1, 0.95) - 1.959963984540054).abs() < 1e-12);
    }
    #[test]
    fn chi_square_moments() {
        let mut rng = SplitMix64(604);
        for d in [1, 2, 3, 21, 10_000] {
            let mut s = 0.;
            let mut q = 0.;
            for _ in 0..50_000 {
                let z = (chi_square(&mut rng, d) - f64::from(d)) / (2. * f64::from(d)).sqrt();
                s += z;
                q += z * z;
            }
            assert!(s.abs() < 1000. && (q - 50_000.).abs() < 2500.);
        }
    }
}
